/**
 * workers/api/route-promos.js — SLOT 21: Studio & Area Promosi Beranda (Owner-Controlled).
 *
 * Rute:
 *   GET  /api/promos/active — Endpoint publik ringan (baca KV ter-cache edge 60 dtk) untuk PWA murid.
 *                             Hanya mengembalikan MAKSIMAL 1 kartu promosi aktif (tanpa carousel),
 *                             atau `activePromo: null` bila dimatikan Owner / di luar jadwal.
 *   GET  /api/owner/promos  — Pustaka kampanye promosi untuk Studio Promosi di Dashboard Owner.
 *   POST /api/owner/promos  — Simpan/edit (`upsert`), aktifkan/matikan (`activate` / `master_toggle`),
 *                             dan hapus (`delete`) kampanye promosi lengkap dengan validasi magic-byte
 *                             biner foto `.jpg` (`FFD8FF`) dan `.png` (`89504E47`).
 */

import { jsonResponse, jsonError, badRequest, ERR } from './errors.js';
import { readJsonFromCtx } from './mw-guard.js';
import { roleGate } from './auth/gate.js';
import { ownerGate } from './cron-status.js';

export const PROMOS_PUBLIC_ACTIVE_PATH = '/api/promos/active';
export const PROMOS_OWNER_PATH = '/api/owner/promos';
export const PROMOS_KV_KEY = 'cfg:home_promos_v1';

const KV_EDGE_CACHE_TTL_S = 60;
const MAX_PROMO_CAMPAIGNS = 12;
const MAX_IMAGE_DATA_URL_CHARS = 240000; // ~180 KB biner tajam Retina

export const PROMO_TEMPLATES = Object.freeze([
  'sunburst-fiesta',
  'mint-carnival',
  'berry-pop',
  'royal-sky',
  'lavender-spark',
  'obsidian-gold-vip'
]);

export const PROMO_PHOTO_FRAMES = Object.freeze([
  'cutout-float',
  'polaroid-tilt',
  'glass-medallion',
  'split-banner'
]);

export const PROMO_ACTION_TYPES = Object.freeze([
  'internal',
  'external',
  'modal'
]);

export const PROMO_INTERNAL_VIEWS = Object.freeze([
  'home',
  'chat',
  'classroom',
  'scholarships',
  'latihan',
  'vocab',
  'grammar',
  'listening',
  'speaking',
  'reading',
  'writing',
  'kana',
  'story',
  'pte',
  'progress',
  'online'
]);

async function authorizeOwner(ctx) {
  const secretGate = await ownerGate(ctx);
  if (!secretGate) return null;
  const gate = await roleGate(ctx);
  if (gate && gate.ok && gate.role === 'owner') return null;
  return secretGate;
}

function cleanText(raw, maxLen = 120) {
  return String(raw == null ? '' : raw)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function cleanMultilineText(raw, maxLen = 600) {
  return String(raw == null ? '' : raw)
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function validateSafeHttpsUrl(rawUrl) {
  const s = String(rawUrl == null ? '' : rawUrl).trim();
  if (!s) return { ok: true, url: '' };
  if (s.length > 500) return { ok: false, reason: 'url_too_long' };
  let parsed = null;
  try {
    parsed = new URL(s);
  } catch {
    return { ok: false, reason: 'invalid_url' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'https_required' };
  }
  return { ok: true, url: parsed.toString() };
}

/**
 * Validasi ketat Data URL foto `.jpg`/`.jpeg` atau `.png` termasuk verifikasi
 * header magic-bytes biner sesudah base64 decode. Menolak keras SVG/HTML/skrip.
 */
export function validatePromoImageDataUrl(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return { ok: true, dataUrl: '', mime: '' };
  if (s.length > MAX_IMAGE_DATA_URL_CHARS) {
    return { ok: false, reason: 'image_too_large' };
  }
  const m = s.match(/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!m) {
    return { ok: false, reason: 'unsupported_image_format' };
  }
  const kind = m[1];
  const b64Clean = m[2].replace(/\s+/g, '');
  if (b64Clean.length < 16 || b64Clean.length % 4 !== 0) {
    return { ok: false, reason: 'corrupt_base64' };
  }
  let headBin = '';
  try {
    headBin = atob(b64Clean.slice(0, 24));
  } catch {
    return { ok: false, reason: 'corrupt_base64' };
  }
  const b = Array.from(headBin, (ch) => ch.charCodeAt(0));
  if (kind === 'jpeg') {
    if (!(b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)) {
      return { ok: false, reason: 'invalid_jpeg_magic' };
    }
  } else if (kind === 'png') {
    const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (b.length < 8 || !pngMagic.every((v, idx) => b[idx] === v)) {
      return { ok: false, reason: 'invalid_png_magic' };
    }
  }
  return {
    ok: true,
    dataUrl: `data:image/${kind};base64,${b64Clean}`,
    mime: `image/${kind}`
  };
}

function parseOptionalEpoch(raw) {
  if (raw == null || raw === '') return null;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return Math.floor(raw);
  const s = String(raw).trim();
  if (!s) return null;
  if (/^\d{10,15}$/.test(s)) return Number(s);
  const ms = Date.parse(s);
  return Number.isFinite(ms) && ms > 0 ? ms : null;
}

function normalizeStoredStore(raw) {
  const base = raw && typeof raw === 'object' ? raw : {};
  const items = Array.isArray(base.items) ? base.items.slice(0, MAX_PROMO_CAMPAIGNS) : [];
  return {
    schema: 'fiezel-home-promos-v1',
    masterEnabled: base.masterEnabled !== false,
    updatedAt: Number(base.updatedAt) || 0,
    items
  };
}

async function readPromoStore(env, useCache = false) {
  const kv = env && env.CFG;
  if (!kv || typeof kv.get !== 'function') {
    return { bound: false, store: normalizeStoredStore(null) };
  }
  try {
    const raw = useCache
      ? await kv.get(PROMOS_KV_KEY, { type: 'json', cacheTtl: KV_EDGE_CACHE_TTL_S })
      : await kv.get(PROMOS_KV_KEY, { type: 'json' });
    return { bound: true, store: normalizeStoredStore(raw) };
  } catch {
    return { bound: true, store: normalizeStoredStore(null) };
  }
}

async function writePromoStore(env, store) {
  const kv = env && env.CFG;
  if (!kv || typeof kv.put !== 'function') {
    return { ok: false, reason: 'kv_unbound' };
  }
  await kv.put(PROMOS_KV_KEY, JSON.stringify(store));
  return { ok: true };
}

export function pickSingleActivePromo(store, nowMs = Date.now()) {
  if (!store || store.masterEnabled === false || !Array.isArray(store.items)) return null;
  for (const item of store.items) {
    if (!item || item.active !== true) continue;
    if (item.startsAt && Number(item.startsAt) > nowMs) continue;
    if (item.endsAt && Number(item.endsAt) < nowMs) continue;
    return {
      id: String(item.id || ''),
      tplId: PROMO_TEMPLATES.includes(item.tplId) ? item.tplId : 'sunburst-fiesta',
      photoFrame: PROMO_PHOTO_FRAMES.includes(item.photoFrame) ? item.photoFrame : 'cutout-float',
      badge: cleanText(item.badge, 36),
      title: cleanText(item.title, 76),
      subtitle: cleanText(item.subtitle, 120),
      ctaLabel: cleanText(item.ctaLabel, 28) || 'Lihat Info',
      imageDataUrl: typeof item.imageDataUrl === 'string' ? item.imageDataUrl : '',
      imageAlt: cleanText(item.imageAlt || item.title, 76),
      imageScale: Math.max(80, Math.min(135, Math.round(Number(item.imageScale) || 100))),
      actionType: PROMO_ACTION_TYPES.includes(item.actionType) ? item.actionType : 'internal',
      internalView: PROMO_INTERNAL_VIEWS.includes(item.internalView) ? item.internalView : 'scholarships',
      externalUrl: typeof item.externalUrl === 'string' ? item.externalUrl : '',
      modalBody: cleanMultilineText(item.modalBody, 600),
      modalFollowType: item.modalFollowType === 'external' ? 'external' : 'internal',
      modalCtaLabel: cleanText(item.modalCtaLabel || item.ctaLabel, 32) || 'Buka Sekarang',
      updatedAt: Number(item.updatedAt || store.updatedAt || 0)
    };
  }
  return null;
}

export async function routePromosActive(ctx) {
  const nowMs = Number(ctx.now) || Date.now();
  const { store } = await readPromoStore(ctx.env, true);
  const activePromo = pickSingleActivePromo(store, nowMs);
  return jsonResponse(
    {
      ok: true,
      activePromo,
      updatedAt: store.updatedAt || 0
    },
    {
      headers: {
        ...ctx.corsHeaders,
        'cache-control': 'no-store'
      }
    }
  );
}

export async function routeOwnerPromosGet(ctx) {
  const denied = await authorizeOwner(ctx);
  if (denied) return denied;
  const nowMs = Number(ctx.now) || Date.now();
  const { bound, store } = await readPromoStore(ctx.env, false);
  return jsonResponse(
    {
      ok: true,
      kvBound: bound,
      masterEnabled: store.masterEnabled !== false,
      updatedAt: store.updatedAt || 0,
      activePromoId: (pickSingleActivePromo(store, nowMs) || {}).id || null,
      items: store.items,
      templates: PROMO_TEMPLATES,
      photoFrames: PROMO_PHOTO_FRAMES,
      internalViews: PROMO_INTERNAL_VIEWS
    },
    { headers: ctx.corsHeaders }
  );
}

export async function routeOwnerPromosPost(ctx) {
  const denied = await authorizeOwner(ctx);
  if (denied) return denied;

  const parsed = await readJsonFromCtx(ctx);
  if (!parsed.ok) return parsed.response;
  const body = parsed.value || {};
  const mode = String(body.mode || body.action || 'upsert').trim();
  const nowMs = Number(ctx.now) || Date.now();

  const { bound, store } = await readPromoStore(ctx.env, false);
  if (!bound) {
    return jsonError(503, ERR.SERVICE_UNAVAILABLE || 'kv_unavailable', { reason: 'kv_unbound' }, { headers: ctx.corsHeaders });
  }

  if (mode === 'master_toggle') {
    store.masterEnabled = Boolean(body.enabled);
    store.updatedAt = nowMs;
    await writePromoStore(ctx.env, store);
    return jsonResponse({
      ok: true,
      masterEnabled: store.masterEnabled,
      activePromo: pickSingleActivePromo(store, nowMs),
      items: store.items
    }, { headers: ctx.corsHeaders });
  }

  if (mode === 'activate') {
    const id = cleanText(body.id, 64);
    const turnOn = Boolean(body.active);
    if (id === '__all_off__') {
      store.masterEnabled = false;
      store.items = store.items.map((it) => Object.assign({}, it, { active: false }));
    } else {
      const exists = store.items.some((it) => it && it.id === id);
      if (!exists) return badRequest('promo_not_found', { headers: ctx.corsHeaders });
      if (turnOn) store.masterEnabled = true;
      store.items = store.items.map((it) => {
        if (!it) return it;
        if (it.id === id) return Object.assign({}, it, { active: turnOn, updatedAt: nowMs });
        return turnOn ? Object.assign({}, it, { active: false }) : it;
      });
    }
    store.updatedAt = nowMs;
    await writePromoStore(ctx.env, store);
    return jsonResponse({
      ok: true,
      masterEnabled: store.masterEnabled,
      activePromo: pickSingleActivePromo(store, nowMs),
      items: store.items
    }, { headers: ctx.corsHeaders });
  }

  if (mode === 'delete') {
    const id = cleanText(body.id, 64);
    if (!id) return badRequest('missing_promo_id', { headers: ctx.corsHeaders });
    const before = store.items.length;
    store.items = store.items.filter((it) => it && it.id !== id);
    if (store.items.length === before) return badRequest('promo_not_found', { headers: ctx.corsHeaders });
    store.updatedAt = nowMs;
    await writePromoStore(ctx.env, store);
    return jsonResponse({
      ok: true,
      masterEnabled: store.masterEnabled,
      activePromo: pickSingleActivePromo(store, nowMs),
      items: store.items
    }, { headers: ctx.corsHeaders });
  }

  if (mode === 'upsert') {
    const rawPromo = (body.promo && typeof body.promo === 'object') ? body.promo : body;
    const title = cleanText(rawPromo.title, 76);
    if (!title) {
      return badRequest('missing_promo_title', { headers: ctx.corsHeaders });
    }
    const tplId = PROMO_TEMPLATES.includes(rawPromo.tplId) ? rawPromo.tplId : 'sunburst-fiesta';
    const photoFrame = PROMO_PHOTO_FRAMES.includes(rawPromo.photoFrame) ? rawPromo.photoFrame : 'cutout-float';
    const actionType = PROMO_ACTION_TYPES.includes(rawPromo.actionType) ? rawPromo.actionType : 'internal';
    const internalView = PROMO_INTERNAL_VIEWS.includes(rawPromo.internalView) ? rawPromo.internalView : 'scholarships';

    const urlCheck = validateSafeHttpsUrl(rawPromo.externalUrl);
    if (!urlCheck.ok) {
      return badRequest(urlCheck.reason || 'invalid_external_url', { headers: ctx.corsHeaders });
    }
    if (actionType === 'external' && !urlCheck.url) {
      return badRequest('external_url_required', { headers: ctx.corsHeaders });
    }

    const imgCheck = validatePromoImageDataUrl(rawPromo.imageDataUrl);
    if (!imgCheck.ok) {
      return badRequest(imgCheck.reason || 'invalid_promo_image', { headers: ctx.corsHeaders });
    }

    const startsAt = parseOptionalEpoch(rawPromo.startsAt);
    const endsAt = parseOptionalEpoch(rawPromo.endsAt);
    if (startsAt && endsAt && endsAt <= startsAt) {
      return badRequest('invalid_schedule_window', { headers: ctx.corsHeaders });
    }

    const rawId = cleanText(rawPromo.id, 64).replace(/[^A-Za-z0-9_-]/g, '');
    const id = rawId || ('prm-' + nowMs.toString(36) + '-' + Math.random().toString(36).slice(2, 7));
    const makeActive = rawPromo.active === true;

    const existingIdx = store.items.findIndex((it) => it && it.id === id);
    if (existingIdx < 0 && store.items.length >= MAX_PROMO_CAMPAIGNS) {
      return badRequest('promo_limit_reached', { headers: ctx.corsHeaders });
    }

    const nextItem = {
      id,
      tplId,
      photoFrame,
      badge: cleanText(rawPromo.badge, 36) || 'INFO SPESIAL',
      title,
      subtitle: cleanText(rawPromo.subtitle, 120),
      ctaLabel: cleanText(rawPromo.ctaLabel, 28) || 'Lihat Info',
      imageDataUrl: imgCheck.dataUrl,
      imageAlt: cleanText(rawPromo.imageAlt || title, 76),
      imageScale: Math.max(80, Math.min(135, Math.round(Number(rawPromo.imageScale) || 100))),
      actionType,
      internalView,
      externalUrl: urlCheck.url,
      modalBody: cleanMultilineText(rawPromo.modalBody, 600),
      modalFollowType: rawPromo.modalFollowType === 'external' ? 'external' : 'internal',
      modalCtaLabel: cleanText(rawPromo.modalCtaLabel || rawPromo.ctaLabel, 32) || 'Buka Sekarang',
      startsAt,
      endsAt,
      active: makeActive,
      createdAt: existingIdx >= 0 ? (store.items[existingIdx].createdAt || nowMs) : nowMs,
      updatedAt: nowMs
    };

    if (makeActive) {
      store.masterEnabled = true;
      store.items = store.items.map((it) => Object.assign({}, it, { active: false }));
    }

    if (existingIdx >= 0) {
      store.items[existingIdx] = nextItem;
    } else {
      store.items.unshift(nextItem);
    }

    store.updatedAt = nowMs;
    await writePromoStore(ctx.env, store);

    return jsonResponse({
      ok: true,
      item: nextItem,
      masterEnabled: store.masterEnabled,
      activePromo: pickSingleActivePromo(store, nowMs),
      items: store.items
    }, { headers: ctx.corsHeaders });
  }

  return badRequest('unknown_promo_mode', { headers: ctx.corsHeaders });
}

export const ROUTES = [
  ['GET', PROMOS_PUBLIC_ACTIVE_PATH, routePromosActive],
  ['GET', PROMOS_OWNER_PATH, routeOwnerPromosGet],
  ['POST', PROMOS_OWNER_PATH, routeOwnerPromosPost]
];
