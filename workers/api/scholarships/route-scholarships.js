/**
 * workers/api/scholarships/route-scholarships.js — SLOT 17: RADAR & AUTONOMOUS DISCOVERY BEASISWA SMA & S1.
 *
 * Menyediakan:
 *   1. GET  /api/scholarships/feed               -> feed katalog + beasiswa baru hasil penemuan otomatis & website terpantau.
 *   2. POST /api/scholarships/inspect            -> pemindai website baru ber-guard SSRF & anti-bot; mengekstrak info beasiswa
 *                                                   dan menambahkannya secara otomatis ke radar KV.
 *   3. POST /api/owner/scholarships/sync         -> pemicu sinkronisasi & discovery manual ber-token OWNER_TOKEN_HASH.
 *   4. POST /api/owner/scholarships/sources      -> manajemen daftar website sumber resmi yang dipantau harian.
 *   5. POST /api/owner/scholarships/test-alert   -> uji kirim email notifikasi Owner secara langsung (ber-token OWNER_TOKEN_HASH).
 *   6. runScholarshipRadarSync()                 -> job cron harian (00:05 WIB) dengan deduplikasi URL per-siklus,
 *                                                   anggaran subrequest aman Plan Gratis, pembersihan override kedaluwarsa,
 *                                                   serta notifikasi email otomatis ke Owner saat situs terhalang Anti-Bot/CAPTCHA.
 */

import { ctEq } from '../mw-edge.js';
import { readJsonFromCtx } from '../mw-guard.js';
import { jsonResponse, jsonError, ERR } from '../errors.js';
import {
  SMA_SCHOLARSHIP_CATALOG,
  SCHOLARSHIP_KV_KEY,
  buildCatalogFeed,
  resolveActiveOrNextWindow
} from './scholarship-catalog.js';
import {
  DEFAULT_DISCOVERY_SOURCES,
  detectAntiBotGate,
  stripHtmlToPlain,
  validatePublicScholarshipUrl,
  extractDateSignals,
  extractJsonLdDates,
  extractScholarshipsFromDocument
} from './scholarship-discovery.js';
import {
  evaluateAlertNeed,
  dispatchScholarshipOwnerAlert
} from './scholarship-alert-mailer.js';

export const SCHOLARSHIP_FEED_PATH = '/api/scholarships/feed';
export const SCHOLARSHIP_INSPECT_PATH = '/api/scholarships/inspect';
export const SCHOLARSHIP_OWNER_SYNC_PATH = '/api/owner/scholarships/sync';
export const SCHOLARSHIP_OWNER_SOURCES_PATH = '/api/owner/scholarships/sources';
export const SCHOLARSHIP_OWNER_TEST_ALERT_PATH = '/api/owner/scholarships/test-alert';

const OWNER_TOKEN_HEADER = 'x-fiezel-owner-token';
const FETCH_TIMEOUT_MS = 4500;
const KV_CACHE_TTL_S = 300;
const MAX_DISCOVERED_ITEMS = 30;
const MAX_CUSTOM_SOURCES = 25;
// Batas aman di bawah plafon keras 50 subrequest Cloudflare Workers Plan Gratis (menyisakan ruang redirect + 1 panggilan API email)
const MAX_UNIQUE_FETCHES_PER_RUN = 30;
const FETCH_CONCURRENCY = 4;

function normalizeLangTrack(code) {
  return code === 'ja' ? 'ja' : (code === 'zh' ? 'zh' : 'en');
}

function normalizeUrlKey(rawUrl) {
  return String(rawUrl || '').trim().replace(/\/$/, '').toLowerCase();
}

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(String(text || ''));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Mengekstrak sinyal buka/tutup dan rentang tanggal eksplisit (termasuk JSON-LD) bila tertera jelas di halaman resmi.
 * Tidak pernah menerobos proteksi anti-bot/CAPTCHA.
 */
export function parseOfficialAnnouncementSignals(rawHtml, nowMs = Date.now(), status = 200, headers = null) {
  const html = String(rawHtml || '');
  if (detectAntiBotGate(html, status, headers)) {
    return { blockedByBotGate: true, liveSignal: null, verifiedWindow: null, plainText: '' };
  }
  const jsonLdWindow = extractJsonLdDates(html, nowMs);
  const plain = stripHtmlToPlain(html);
  const { liveSignal, verifiedWindow } = extractDateSignals(plain, nowMs);
  return {
    blockedByBotGate: false,
    liveSignal,
    verifiedWindow: verifiedWindow || jsonLdWindow || null,
    plainText: plain
  };
}

async function verifyOwnerToken(request, env) {
  const expected = String((env && env.OWNER_TOKEN_HASH) || '').trim().toLowerCase();
  if (!expected || expected.length !== 64) return false;
  const rawToken = String(request.headers.get(OWNER_TOKEN_HEADER) || '').trim();
  if (!rawToken) return false;
  const actual = await sha256Hex(rawToken);
  return ctEq(actual, expected);
}

const OFFICIAL_MIRROR_FALLBACKS = Object.freeze({
  'https://seleksibinaantarbudaya.or.id': 'https://bina-antarbudaya.or.id',
  'https://www.campuschina.org': 'https://id.china-embassy.gov.cn/eng/',
  'https://taiwanscholarship.moe.gov.tw': 'https://www.roc-taiwan.org/id_id/index.html',
  'https://www.studyinkorea.go.kr': 'https://overseas.mofa.go.kr/id-id/index.do',
  'https://www.id.uwc.org': 'https://www.uwc.org/howtoapply'
});

/**
 * Mengambil dokumen publik dengan deteksi akurat terhadap tantangan Anti-Bot / CAPTCHA pada status 401/403/429/503,
 * serta otomatis mencoba cermin resmi kedutaan/komite nasional (`OFFICIAL_MIRROR_FALLBACKS`) bila URL utama terhalang.
 */
async function fetchPublicDocument(url, fetchFn, allowMirrorFallback = true) {
  const check = validatePublicScholarshipUrl(url);
  if (!check.ok) return { ok: false, blockedByBotGate: false, reason: check.reason };
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, FETCH_TIMEOUT_MS) : null;
  try {
    const resp = await fetchFn(check.url, {
      method: 'GET',
      redirect: 'follow',
      signal: ctrl ? ctrl.signal : undefined,
      headers: {
        'accept': 'text/html,application/xhtml+xml,application/rss+xml,application/xml;q=0.9,*/*;q=0.5',
        'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
        'user-agent': 'FIEZEL-ScholarshipRadar/2.1 (+https://fiezel.my.id)'
      }
    });
    if (!resp) {
      return { ok: false, blockedByBotGate: false, reason: 'http_0', url: check.url, domain: check.domain };
    }

    const status = Number(resp.status) || 0;
    const headers = resp.headers || null;

    if (!resp.ok) {
      let errSnippet = '';
      if (status === 401 || status === 403 || status === 429 || status === 503) {
        try { errSnippet = (await resp.text()).slice(0, 32000); } catch (_) { errSnippet = ''; }
      }
      if (detectAntiBotGate(errSnippet, status, headers)) {
        const mirrorUrl = allowMirrorFallback ? OFFICIAL_MIRROR_FALLBACKS[normalizeUrlKey(check.url)] : null;
        if (mirrorUrl) {
          const mirrorDoc = await fetchPublicDocument(mirrorUrl, fetchFn, false);
          if (mirrorDoc && mirrorDoc.ok) return { ...mirrorDoc, usedOfficialMirror: mirrorUrl };
        }
        return {
          ok: false,
          blockedByBotGate: true,
          reason: 'bot_challenge_http_' + status,
          status,
          url: check.url,
          domain: check.domain
        };
      }
      const mirrorOnHttpErr = allowMirrorFallback ? OFFICIAL_MIRROR_FALLBACKS[normalizeUrlKey(check.url)] : null;
      if (mirrorOnHttpErr) {
        const mirrorDoc = await fetchPublicDocument(mirrorOnHttpErr, fetchFn, false);
        if (mirrorDoc && mirrorDoc.ok) return { ...mirrorDoc, usedOfficialMirror: mirrorOnHttpErr };
      }
      return { ok: false, blockedByBotGate: false, reason: 'http_' + status, status, url: check.url, domain: check.domain };
    }

    const text = (await resp.text()).slice(0, 140000);
    if (detectAntiBotGate(text, status, headers)) {
      const mirrorUrl = allowMirrorFallback ? OFFICIAL_MIRROR_FALLBACKS[normalizeUrlKey(check.url)] : null;
      if (mirrorUrl) {
        const mirrorDoc = await fetchPublicDocument(mirrorUrl, fetchFn, false);
        if (mirrorDoc && mirrorDoc.ok) return { ...mirrorDoc, usedOfficialMirror: mirrorUrl };
      }
      return {
        ok: false,
        blockedByBotGate: true,
        reason: 'bot_challenge_page',
        status,
        url: check.url,
        domain: check.domain
      };
    }

    return {
      ok: true,
      blockedByBotGate: false,
      status,
      url: check.url,
      domain: check.domain,
      headers,
      contentType: String((headers && headers.get && headers.get('content-type')) || ''),
      html: text
    };
  } catch (_) {
    return { ok: false, blockedByBotGate: false, reason: 'network_timeout', url: check.url, domain: check.domain };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function isFreshOverrideWindow(win, nowMs) {
  if (!win || !win.openDate || !win.closeDate) return false;
  const closeMs = Date.parse(win.closeDate + 'T23:59:59Z');
  return Number.isFinite(closeMs) && closeMs >= nowMs - 7 * 86400000;
}

function mergeSourcesList(customSources = [], sourceTelemetry = {}) {
  const seen = new Set();
  const combined = [];
  for (const s of [...DEFAULT_DISCOVERY_SOURCES, ...(Array.isArray(customSources) ? customSources : [])]) {
    if (!s || !s.url) continue;
    const check = validatePublicScholarshipUrl(s.url);
    if (!check.ok) continue;
    const key = normalizeUrlKey(check.url);
    if (seen.has(key)) continue;
    seen.add(key);
    const tel = sourceTelemetry[key] || {};
    combined.push({
      id: s.id || ('src-' + check.domain.replace(/[^a-z0-9]+/g, '-')),
      label: String(s.label || check.domain).slice(0, 80),
      domain: check.domain,
      url: check.url,
      defaultCountry: s.defaultCountry || 'GLOBAL',
      defaultTrack: normalizeLangTrack(s.defaultTrack),
      builtIn: s.builtIn === true,
      status: tel.status || s.status || 'monitored',
      lastCheckedAt: tel.lastCheckedAt || s.lastCheckedAt || null,
      foundCount: Number(tel.foundCount ?? s.foundCount ?? 0)
    });
  }
  return combined;
}

function mergeDiscoveredPool(existingList, newItems, nowMs) {
  const byUrl = new Map();
  const canonicalUrls = new Set(SMA_SCHOLARSHIP_CATALOG.map((p) => normalizeUrlKey(p.officialUrl)));
  const canonicalIds = new Set(SMA_SCHOLARSHIP_CATALOG.map((p) => p.id));

  const ingest = (item) => {
    if (!item || !item.officialUrl || !item.title) return;
    const check = validatePublicScholarshipUrl(item.officialUrl);
    if (!check.ok) return;
    const normUrl = normalizeUrlKey(check.url);
    if (canonicalUrls.has(normUrl) || canonicalIds.has(item.id)) return;
    // Buang temuan dinamis yang tenggat terverifikasinya sudah lewat > 14 hari agar feed selalu segar
    if (item.verifiedWindow && item.verifiedWindow.closeDate) {
      const cMs = Date.parse(item.verifiedWindow.closeDate + 'T23:59:59Z');
      if (Number.isFinite(cMs) && cMs < nowMs - 14 * 86400000) return;
    }
    const prev = byUrl.get(normUrl);
    byUrl.set(normUrl, {
      ...(prev || {}),
      ...item,
      languageTrack: normalizeLangTrack(item.languageTrack || (prev && prev.languageTrack)),
      officialUrl: check.url,
      sourceDomain: item.sourceDomain || check.domain,
      isDiscovered: true,
      lastCheckedAt: item.lastCheckedAt || new Date(nowMs).toISOString()
    });
  };

  for (const oldItem of (Array.isArray(existingList) ? existingList : [])) ingest(oldItem);
  for (const freshItem of (Array.isArray(newItems) ? newItems : [])) ingest(freshItem);

  return [...byUrl.values()]
    .sort((a, b) => String(b.discoveredAt || '').localeCompare(String(a.discoveredAt || '')))
    .slice(0, MAX_DISCOVERED_ITEMS);
}

/**
 * Memilih antrean URL unik dengan prioritas program yang sedang buka / segera buka + kursor bergilir,
 * lalu mengambilnya secara paralel terbatas agar hemat waktu & tidak pernah menembus plafon 50 subrequest.
 */
async function fetchUniqueUrlBatch(uniqueDescriptors, startCursor, fetchFn) {
  const total = uniqueDescriptors.length;
  const docCache = new Map();
  if (total === 0) return { docCache, nextCursor: 0, fetchedUniqueCount: 0 };

  let selected = uniqueDescriptors;
  let nextCursor = 0;
  if (total > MAX_UNIQUE_FETCHES_PER_RUN) {
    const priority = uniqueDescriptors.filter((d) => d.highPriority);
    const regular = uniqueDescriptors.filter((d) => !d.highPriority);
    const chosen = [...priority.slice(0, MAX_UNIQUE_FETCHES_PER_RUN)];
    const slotsLeft = MAX_UNIQUE_FETCHES_PER_RUN - chosen.length;
    if (slotsLeft > 0 && regular.length > 0) {
      const safeStart = ((Number(startCursor) || 0) % regular.length + regular.length) % regular.length;
      for (let i = 0; i < Math.min(slotsLeft, regular.length); i += 1) {
        chosen.push(regular[(safeStart + i) % regular.length]);
      }
      nextCursor = (safeStart + slotsLeft) % regular.length;
    }
    selected = chosen;
  }

  for (let i = 0; i < selected.length; i += FETCH_CONCURRENCY) {
    const chunk = selected.slice(i, i + FETCH_CONCURRENCY);
    /* eslint-disable no-await-in-loop */
    const results = await Promise.all(chunk.map(async (desc) => {
      const doc = await fetchPublicDocument(desc.url, fetchFn);
      return [desc.key, doc];
    }));
    for (const [key, doc] of results) {
      docCache.set(key, doc);
    }
  }

  return { docCache, nextCursor, fetchedUniqueCount: selected.length };
}

/**
 * Job sinkronisasi & penemuan otomatis harian:
 *   1. Mengambil URL unik lintas katalog & portal resmi secara terdeduplikasi (hemat subrequest 2x lipat).
 *   2. Memperbarui jadwal terverifikasi & membersihkan override tahun lalu yang sudah kedaluwarsa.
 *   3. Menemukan otomatis beasiswa SMA & S1 baru (Inggris, Jepang, Mandarin).
 *   4. Mengirim email notifikasi langsung ke Owner bila ada situs yang terhalang Anti-Bot/CAPTCHA atau gagal diakses.
 *   5. Menyimpan seluruh state ke 1 kunci KV (`scholarships:feed:v1`).
 */
export async function runScholarshipRadarSync(env, nowMs = Date.now(), customFetch = null, syncOpts = {}) {
  if (!env || String(env.SCHOLARSHIP_RADAR_SYNC || 'off') !== 'on') {
    return { skipped: 'flag_off' };
  }
  const kv = env.CFG || null;
  if (!kv || typeof kv.put !== 'function') {
    return { skipped: 'no_kv_binding' };
  }
  const fetchFn = customFetch || (typeof fetch === 'function' ? fetch : null);
  if (!fetchFn) {
    return { skipped: 'no_fetch' };
  }

  let prevKv = {};
  try {
    prevKv = (await kv.get(SCHOLARSHIP_KV_KEY, { type: 'json' })) || {};
  } catch (_) {
    prevKv = {};
  }

  const previousOverrides = (prevKv && prevKv.overrides && typeof prevKv.overrides === 'object') ? prevKv.overrides : {};
  const customSources = Array.isArray(prevKv.customSources) ? prevKv.customSources : [];
  const prevDiscovered = Array.isArray(prevKv.discoveredItems) ? prevKv.discoveredItems : [];
  const prevTelemetry = (prevKv && prevKv.sourceTelemetry && typeof prevKv.sourceTelemetry === 'object') ? prevKv.sourceTelemetry : {};
  const prevCursor = Number(prevKv.syncCursor) || 0;
  const prevAlertMeta = (prevKv && prevKv.alertMeta && typeof prevKv.alertMeta === 'object') ? prevKv.alertMeta : null;

  const allSources = mergeSourcesList(customSources, prevTelemetry);
  const checkedIso = new Date(nowMs).toISOString();

  // Bangun peta URL unik (24 katalog + 22 portal berbagi 20 URL yang sama -> hanya 26 fetch unik!)
  const uniqueMap = new Map();
  for (const prog of SMA_SCHOLARSHIP_CATALOG) {
    const key = normalizeUrlKey(prog.officialUrl);
    const win = resolveActiveOrNextWindow(prog.windowRule, nowMs, null);
    const isImminent = win.status === 'open' || win.status === 'closing_soon' || win.status === 'opening_soon';
    uniqueMap.set(key, {
      key,
      url: prog.officialUrl,
      label: prog.shortTitle || prog.title,
      highPriority: isImminent
    });
  }
  for (const src of allSources) {
    const key = normalizeUrlKey(src.url);
    if (!uniqueMap.has(key)) {
      uniqueMap.set(key, {
        key,
        url: src.url,
        label: src.label,
        highPriority: false
      });
    }
  }

  const { docCache, nextCursor, fetchedUniqueCount } = await fetchUniqueUrlBatch(
    [...uniqueMap.values()],
    prevCursor,
    fetchFn
  );

  const botBlockedMap = new Map();
  const unreachableMap = new Map();
  const recordFailure = (url, domain, label, doc) => {
    const key = normalizeUrlKey(url);
    if (doc.blockedByBotGate) {
      if (!botBlockedMap.has(key)) {
        botBlockedMap.set(key, { url, domain: domain || doc.domain || '', label, reason: doc.reason || 'bot_protected' });
      }
    } else if (!unreachableMap.has(key)) {
      unreachableMap.set(key, { url, domain: domain || doc.domain || '', label, reason: doc.reason || 'unreachable' });
    }
  };

  // Tahap 1: Verifikasi katalog inti (24 program SMA & S1)
  const overrides = {};
  let checkedCount = 0;
  let reachableCount = 0;

  for (const prog of SMA_SCHOLARSHIP_CATALOG) {
    const key = normalizeUrlKey(prog.officialUrl);
    const prevEntry = previousOverrides[prog.id] || {};
    const validPrevWindow = isFreshOverrideWindow(prevEntry.verifiedWindow, nowMs) ? prevEntry.verifiedWindow : null;

    if (!docCache.has(key)) {
      // Tidak masuk giliran batch hari ini: pertahankan override segar terakhir
      overrides[prog.id] = {
        ...prevEntry,
        verifiedWindow: validPrevWindow,
        liveSignal: validPrevWindow ? (prevEntry.liveSignal || null) : null
      };
      continue;
    }

    checkedCount += 1;
    const doc = docCache.get(key);
    if (!doc.ok) {
      recordFailure(prog.officialUrl, doc.domain, prog.shortTitle || prog.title, doc);
      overrides[prog.id] = {
        verificationStatus: doc.blockedByBotGate ? 'bot_protected' : 'manual_check_advised',
        lastCheckedAt: checkedIso,
        verifiedWindow: validPrevWindow,
        liveSignal: validPrevWindow ? (prevEntry.liveSignal || null) : null
      };
      continue;
    }

    const parsed = parseOfficialAnnouncementSignals(doc.html, nowMs, doc.status, doc.headers);
    if (parsed.blockedByBotGate) {
      recordFailure(prog.officialUrl, doc.domain, prog.shortTitle || prog.title, { blockedByBotGate: true, reason: 'bot_challenge_page' });
      overrides[prog.id] = {
        verificationStatus: 'bot_protected',
        lastCheckedAt: checkedIso,
        verifiedWindow: validPrevWindow,
        liveSignal: validPrevWindow ? (prevEntry.liveSignal || null) : null
      };
      continue;
    }

    reachableCount += 1;
    const hash = (await sha256Hex(parsed.plainText.slice(0, 20000))).slice(0, 16);
    const nextWindow = parsed.verifiedWindow || validPrevWindow || null;
    const nextSignal = parsed.liveSignal || (nextWindow ? prevEntry.liveSignal || null : null);
    overrides[prog.id] = {
      verificationStatus: nextWindow ? 'verified_dates' : 'live_reachable',
      lastCheckedAt: checkedIso,
      contentHash: hash,
      liveSignal: nextSignal,
      verifiedWindow: nextWindow
    };
  }

  // Tahap 2: Autonomous Discovery pada portal resmi & website kustom terdaftar
  const existingUrls = new Set(SMA_SCHOLARSHIP_CATALOG.map((p) => normalizeUrlKey(p.officialUrl)));
  const existingIds = new Set(SMA_SCHOLARSHIP_CATALOG.map((p) => p.id));
  const newlyDiscovered = [];
  const sourceTelemetry = { ...prevTelemetry };
  let sourcesScannedCount = 0;

  for (const src of allSources) {
    const key = normalizeUrlKey(src.url);
    if (!docCache.has(key)) continue;
    sourcesScannedCount += 1;
    const doc = docCache.get(key);

    if (!doc.ok) {
      recordFailure(src.url, src.domain, src.label, doc);
      sourceTelemetry[key] = {
        status: doc.blockedByBotGate ? 'bot_protected' : 'unreachable',
        reason: doc.reason || null,
        lastCheckedAt: checkedIso,
        foundCount: 0
      };
      continue;
    }

    const extracted = extractScholarshipsFromDocument({
      url: doc.url,
      html: doc.html,
      status: doc.status,
      headers: doc.headers,
      contentType: doc.contentType,
      nowMs,
      existingUrls,
      existingIds,
      sourceLabel: src.label,
      defaultCountry: src.defaultCountry,
      defaultTrack: src.defaultTrack,
      allowSingleFallback: !src.builtIn
    });

    if (extracted.blockedByBotGate) {
      recordFailure(src.url, src.domain, src.label, { blockedByBotGate: true, reason: 'bot_challenge_page' });
      sourceTelemetry[key] = { status: 'bot_protected', reason: 'bot_challenge_page', lastCheckedAt: checkedIso, foundCount: 0 };
      continue;
    }

    for (const item of extracted.items) {
      existingUrls.add(normalizeUrlKey(item.officialUrl));
      existingIds.add(item.id);
      newlyDiscovered.push(item);
    }
    sourceTelemetry[key] = {
      status: 'active',
      reason: null,
      lastCheckedAt: checkedIso,
      foundCount: extracted.items.length
    };
  }

  const mergedDiscovered = mergeDiscoveredPool(prevDiscovered, newlyDiscovered, nowMs);

  // Tahap 3: Evaluasi & Pengiriman Email Notifikasi Otomatis ke Owner bila ada kendala CAPTCHA / Gagal Akses
  const botBlockedList = [...botBlockedMap.values()];
  const unreachableList = [...unreachableMap.values()];
  const alertEval = evaluateAlertNeed({
    botBlocked: botBlockedList,
    unreachable: unreachableList,
    prevAlertMeta,
    nowMs,
    forceAlert: syncOpts && syncOpts.forceAlert === true
  });

  let alertReport = {
    sent: false,
    provider: 'none',
    status: alertEval.reason,
    botProtectedCount: botBlockedList.length,
    unreachableCount: unreachableList.length
  };
  let nextAlertMeta = prevAlertMeta || null;

  if (botBlockedList.length === 0 && unreachableList.length === 0 && !(syncOpts && syncOpts.forceAlert)) {
    // Semua situs sehat -> reset sidik jari agar bila besok ada situs yang terkena CAPTCHA, email langsung terkirim seketika
    nextAlertMeta = { fingerprint: '', lastHealthyAt: checkedIso, lastSentAt: prevAlertMeta ? prevAlertMeta.lastSentAt || null : null };
  } else if (alertEval.shouldSend) {
    const dispatchRes = await dispatchScholarshipOwnerAlert(env, {
      botBlocked: botBlockedList,
      unreachable: unreachableList,
      checkedCount: fetchedUniqueCount,
      reachableCount,
      newlyDiscoveredCount: newlyDiscovered.length,
      syncedIso: checkedIso,
      isTest: Boolean(syncOpts && syncOpts.forceAlert && botBlockedList.length === 0 && unreachableList.length === 0)
    }, fetchFn);

    alertReport = {
      sent: dispatchRes.sent,
      provider: dispatchRes.provider,
      status: dispatchRes.status,
      triggerReason: alertEval.reason,
      botProtectedCount: botBlockedList.length,
      unreachableCount: unreachableList.length
    };

    if (dispatchRes.sent) {
      nextAlertMeta = {
        fingerprint: alertEval.fingerprint,
        lastSentAt: checkedIso,
        provider: dispatchRes.provider
      };
    }
  }

  const storedPayload = {
    schema: 'fiezel-scholarships-kv-v2',
    lastSyncedAt: checkedIso,
    syncCursor: nextCursor,
    overrides,
    customSources: customSources.slice(0, MAX_CUSTOM_SOURCES),
    sourceTelemetry,
    discoveredItems: mergedDiscovered,
    alertMeta: nextAlertMeta
  };

  await kv.put(SCHOLARSHIP_KV_KEY, JSON.stringify(storedPayload));

  return {
    ok: true,
    checked: checkedCount,
    reachable: reachableCount,
    uniqueFetched: fetchedUniqueCount,
    sourcesScanned: sourcesScannedCount,
    newlyDiscovered: newlyDiscovered.length,
    totalDiscovered: mergedDiscovered.length,
    alertReport,
    lastSyncedAt: checkedIso
  };
}

export async function handleGetScholarshipFeed(ctx) {
  const env = (ctx && ctx.env) || {};
  const nowMs = Number.isFinite(ctx && ctx.now) ? ctx.now : Date.now();
  const headers = { ...(ctx && ctx.corsHeaders ? ctx.corsHeaders : {}), 'cache-control': 'no-store' };

  if (String(env.FEATURE_SCHOLARSHIPS || 'on') === 'off') {
    return jsonError(503, ERR.UNAVAILABLE, {}, { headers });
  }

  let kvState = null;
  try {
    if (env.CFG && typeof env.CFG.get === 'function') {
      kvState = await env.CFG.get(SCHOLARSHIP_KV_KEY, { type: 'json', cacheTtl: KV_CACHE_TTL_S });
    }
  } catch (_) {
    kvState = null;
  }

  const overrides = kvState && kvState.overrides && typeof kvState.overrides === 'object'
    ? kvState.overrides
    : {};
  const customSources = kvState && Array.isArray(kvState.customSources) ? kvState.customSources : [];
  const sourceTelemetry = kvState && kvState.sourceTelemetry && typeof kvState.sourceTelemetry === 'object'
    ? kvState.sourceTelemetry
    : {};
  const discoveredItems = kvState && Array.isArray(kvState.discoveredItems) ? kvState.discoveredItems : [];
  const sources = mergeSourcesList(customSources, sourceTelemetry);
  const source = kvState && kvState.lastSyncedAt ? 'cloudflare_kv' : 'catalog_seed';

  const feed = buildCatalogFeed(nowMs, overrides, {
    source,
    lastSyncedAt: (kvState && kvState.lastSyncedAt) || null,
    discoveredItems,
    sources
  });

  return jsonResponse(feed, { status: 200, headers });
}

/**
 * POST /api/scholarships/inspect
 * Memindai URL website beasiswa baru secara live di edge Worker, mengekstrak daftar beasiswa
 * yang ada di halaman/feed tersebut, dan menyimpannya ke pool radar bila valid.
 */
export async function handleInspectScholarshipUrl(ctx) {
  const env = (ctx && ctx.env) || {};
  const nowMs = Number.isFinite(ctx && ctx.now) ? ctx.now : Date.now();
  const headers = { ...(ctx && ctx.corsHeaders ? ctx.corsHeaders : {}), 'cache-control': 'no-store' };

  if (String(env.FEATURE_SCHOLARSHIPS || 'on') === 'off') {
    return jsonError(503, ERR.UNAVAILABLE, {}, { headers });
  }

  const bodyRes = await readJsonFromCtx(ctx, { headers });
  if (!bodyRes.ok) return bodyRes.response;
  const payload = bodyRes.value || {};

  const urlCheck = validatePublicScholarshipUrl(payload.url);
  if (!urlCheck.ok) {
    return jsonError(400, ERR.BAD_REQUEST, {}, { headers });
  }

  const fetchFn = (ctx && ctx.fetch) || (typeof fetch === 'function' ? fetch : null);
  if (!fetchFn) {
    return jsonError(503, ERR.UNAVAILABLE, {}, { headers });
  }

  const doc = await fetchPublicDocument(urlCheck.url, fetchFn);
  if (!doc.ok) {
    return jsonResponse({
      protocol: '1.7',
      ok: true,
      scanStatus: doc.blockedByBotGate ? 'bot_protected' : 'unreachable',
      source: { url: urlCheck.url, domain: urlCheck.domain, label: String(payload.label || urlCheck.domain).slice(0, 80) },
      items: []
    }, { status: 200, headers });
  }

  const existingUrls = new Set(SMA_SCHOLARSHIP_CATALOG.map((p) => normalizeUrlKey(p.officialUrl)));
  const existingIds = new Set(SMA_SCHOLARSHIP_CATALOG.map((p) => p.id));

  const extracted = extractScholarshipsFromDocument({
    url: doc.url,
    html: doc.html,
    status: doc.status,
    headers: doc.headers,
    contentType: doc.contentType,
    nowMs,
    existingUrls,
    existingIds,
    sourceLabel: String(payload.label || urlCheck.domain).slice(0, 80),
    allowSingleFallback: true
  });

  if (extracted.blockedByBotGate) {
    return jsonResponse({
      protocol: '1.7',
      ok: true,
      scanStatus: 'bot_protected',
      source: { url: urlCheck.url, domain: urlCheck.domain, label: String(payload.label || urlCheck.domain).slice(0, 80) },
      items: []
    }, { status: 200, headers });
  }

  // Simpan ke KV bila binding tersedia dan ditemukan beasiswa valid
  const kv = env.CFG || null;
  if (kv && typeof kv.get === 'function' && typeof kv.put === 'function' && extracted.items.length > 0) {
    try {
      const prevKv = (await kv.get(SCHOLARSHIP_KV_KEY, { type: 'json' })) || {};
      const prevCustom = Array.isArray(prevKv.customSources) ? prevKv.customSources : [];
      const normKey = normalizeUrlKey(urlCheck.url);
      const alreadyInSources = [...DEFAULT_DISCOVERY_SOURCES, ...prevCustom]
        .some((s) => s && normalizeUrlKey(s.url) === normKey);
      const nextCustom = alreadyInSources || prevCustom.length >= MAX_CUSTOM_SOURCES
        ? prevCustom
        : prevCustom.concat([{
            id: 'src-' + urlCheck.domain.replace(/[^a-z0-9]+/g, '-'),
            label: String(payload.label || urlCheck.domain).slice(0, 80),
            domain: urlCheck.domain,
            url: urlCheck.url,
            addedAt: new Date(nowMs).toISOString()
          }]);
      const nextTelemetry = {
        ...(prevKv.sourceTelemetry || {}),
        [normKey]: {
          status: 'active',
          lastCheckedAt: new Date(nowMs).toISOString(),
          foundCount: extracted.items.length
        }
      };
      const nextDiscovered = mergeDiscoveredPool(prevKv.discoveredItems, extracted.items, nowMs);
      await kv.put(SCHOLARSHIP_KV_KEY, JSON.stringify({
        schema: 'fiezel-scholarships-kv-v2',
        lastSyncedAt: prevKv.lastSyncedAt || new Date(nowMs).toISOString(),
        syncCursor: prevKv.syncCursor || 0,
        overrides: prevKv.overrides || {},
        customSources: nextCustom,
        sourceTelemetry: nextTelemetry,
        discoveredItems: nextDiscovered,
        alertMeta: prevKv.alertMeta || null
      }));
    } catch (_) {}
  }

  // Hidrasi item hasil ekstraksi agar siap ditampilkan langsung di klien
  const tempFeed = buildCatalogFeed(nowMs, {}, {
    source: 'live_inspect',
    discoveredItems: extracted.items
  });
  const onlyExtracted = tempFeed.items.filter((it) => it.isDiscovered === true);

  return jsonResponse({
    protocol: '1.7',
    ok: true,
    scanStatus: onlyExtracted.length > 0 ? 'discovered' : 'no_match',
    source: {
      url: urlCheck.url,
      domain: urlCheck.domain,
      label: String(payload.label || urlCheck.domain).slice(0, 80),
      lastCheckedAt: new Date(nowMs).toISOString()
    },
    items: onlyExtracted
  }, { status: 200, headers });
}

export async function handleOwnerScholarshipSync(ctx) {
  const headers = { ...(ctx && ctx.corsHeaders ? ctx.corsHeaders : {}), 'cache-control': 'no-store' };
  const authorized = await verifyOwnerToken(ctx.request, ctx.env);
  if (!authorized) {
    return jsonError(403, ERR.FORBIDDEN_ORIGIN, {}, { headers });
  }
  const bodyRes = await readJsonFromCtx(ctx, { headers });
  const body = bodyRes.ok ? (bodyRes.value || {}) : {};
  const nowMs = Number.isFinite(ctx && ctx.now) ? ctx.now : Date.now();
  const envWithSync = Object.assign(Object.create(null), ctx.env || {}, { SCHOLARSHIP_RADAR_SYNC: 'on' });
  const syncResult = await runScholarshipRadarSync(
    envWithSync,
    nowMs,
    ctx.fetch || null,
    { forceAlert: body.forceAlert === true }
  );
  return jsonResponse({ protocol: '1.7', ...syncResult }, { status: 200, headers });
}

export async function handleOwnerScholarshipTestAlert(ctx) {
  const headers = { ...(ctx && ctx.corsHeaders ? ctx.corsHeaders : {}), 'cache-control': 'no-store' };
  const authorized = await verifyOwnerToken(ctx.request, ctx.env);
  if (!authorized) {
    return jsonError(403, ERR.FORBIDDEN_ORIGIN, {}, { headers });
  }
  const nowMs = Number.isFinite(ctx && ctx.now) ? ctx.now : Date.now();
  const dispatchRes = await dispatchScholarshipOwnerAlert(ctx.env || {}, {
    botBlocked: [],
    unreachable: [],
    checkedCount: 26,
    reachableCount: 26,
    newlyDiscoveredCount: 0,
    syncedIso: new Date(nowMs).toISOString(),
    isTest: true
  }, ctx.fetch || null);

  return jsonResponse({
    protocol: '1.7',
    ok: dispatchRes.sent,
    alertReport: {
      sent: dispatchRes.sent,
      provider: dispatchRes.provider,
      status: dispatchRes.status
    }
  }, { status: 200, headers });
}

export async function handleOwnerScholarshipSources(ctx) {
  const headers = { ...(ctx && ctx.corsHeaders ? ctx.corsHeaders : {}), 'cache-control': 'no-store' };
  const authorized = await verifyOwnerToken(ctx.request, ctx.env);
  if (!authorized) {
    return jsonError(403, ERR.FORBIDDEN_ORIGIN, {}, { headers });
  }
  const kv = (ctx.env && ctx.env.CFG) || null;
  if (!kv || typeof kv.put !== 'function') {
    return jsonError(503, ERR.UNAVAILABLE, {}, { headers });
  }
  const bodyRes = await readJsonFromCtx(ctx, { headers });
  if (!bodyRes.ok) return bodyRes.response;
  const body = bodyRes.value || {};
  const action = String(body.action || 'add');
  const urlCheck = validatePublicScholarshipUrl(body.url);
  if (!urlCheck.ok) {
    return jsonError(400, ERR.BAD_REQUEST, {}, { headers });
  }

  const nowMs = Number.isFinite(ctx && ctx.now) ? ctx.now : Date.now();
  const prevKv = (await kv.get(SCHOLARSHIP_KV_KEY, { type: 'json' })) || {};
  let customSources = Array.isArray(prevKv.customSources) ? prevKv.customSources : [];
  const normTarget = normalizeUrlKey(urlCheck.url);

  if (action === 'remove') {
    customSources = customSources.filter((s) => normalizeUrlKey(s && s.url) !== normTarget);
  } else {
    const exists = customSources.some((s) => normalizeUrlKey(s && s.url) === normTarget);
    if (!exists && customSources.length < MAX_CUSTOM_SOURCES) {
      customSources.push({
        id: 'src-' + urlCheck.domain.replace(/[^a-z0-9]+/g, '-'),
        label: String(body.label || urlCheck.domain).slice(0, 80),
        domain: urlCheck.domain,
        url: urlCheck.url,
        defaultCountry: String(body.defaultCountry || 'GLOBAL').slice(0, 8),
        defaultTrack: normalizeLangTrack(body.defaultTrack),
        addedAt: new Date(nowMs).toISOString()
      });
    }
  }

  await kv.put(SCHOLARSHIP_KV_KEY, JSON.stringify({
    schema: 'fiezel-scholarships-kv-v2',
    lastSyncedAt: prevKv.lastSyncedAt || null,
    syncCursor: prevKv.syncCursor || 0,
    overrides: prevKv.overrides || {},
    customSources,
    sourceTelemetry: prevKv.sourceTelemetry || {},
    discoveredItems: prevKv.discoveredItems || [],
    alertMeta: prevKv.alertMeta || null
  }));

  return jsonResponse({
    protocol: '1.7',
    ok: true,
    customSourcesCount: customSources.length,
    sources: mergeSourcesList(customSources, prevKv.sourceTelemetry || {})
  }, { status: 200, headers });
}

export const ROUTES = [
  ['GET', SCHOLARSHIP_FEED_PATH, handleGetScholarshipFeed],
  ['POST', SCHOLARSHIP_INSPECT_PATH, handleInspectScholarshipUrl],
  ['POST', SCHOLARSHIP_OWNER_SYNC_PATH, handleOwnerScholarshipSync],
  ['POST', SCHOLARSHIP_OWNER_SOURCES_PATH, handleOwnerScholarshipSources],
  ['POST', SCHOLARSHIP_OWNER_TEST_ALERT_PATH, handleOwnerScholarshipTestAlert]
];
