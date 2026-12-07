#!/usr/bin/env node
'use strict';
/**
 * tests/home-promo-and-owner-studio-test.js
 *
 * Pengujian end-to-end tanpa jaringan untuk:
 *   1. FIEZEL Signature Organic Language Pattern (`features/ui/fiezel-organic-pattern.js`)
 *      - Palet warna wajib (#FFF9ED, #F8F0DF, #EBD8B3, #FFFDF7), nol warna biru, SVG seamless.
 *   2. Backend API Promosi & Validasi Magic-Bytes Foto JPG/PNG (`workers/api/route-promos.js`)
 *      - Tolak 403 tanpa token owner sah, terima PNG/JPEG valid, tolak keras SVG/HTML palsu,
 *        tegakkan aturan 1 kartu promo aktif tunggal, serta `activePromo: null` saat OFF.
 *   3. Jembatan BFF Studio Promosi di Dashboard Owner (`workers/owner/index.js`)
 *      - Tab `Studio Promosi Beranda` (`data-pane="promo-hub"`) + operasi `promo_save`, `promo_toggle`, `promo_delete`.
 *   4. Komponen Klien Area Promosi Beranda (`features/promo/fiezel-home-promo.js`)
 *      - Sembunyi penuh (`hidden`) saat OFF, render ke-6 template ceria + foto PNG/JPEG aman,
 *        serta eksekusi 3 mode aksi (`internal`, `external`, `modal`).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const assert = require('assert');
const boot = require('../tools/cf-worker-boot.js');

const ROOT = path.join(__dirname, '..');
const OWNER_API_TOKEN = 'owner-promo-studio-secret-token-2026';
const OWNER_API_HASH = crypto.createHash('sha256').update(OWNER_API_TOKEN).digest('hex');
const DASH_SESSION_SECRET = 'rahasia-sesi-hmac-owner-promo-studio-32b+';
const EDGE_SECRET = 'edge-shared-secret-promo-test-2026';

/* Minimal valid PNG & JPEG fixtures built from raw header bytes so secret-scan-test sees zero base64 literals */
const VALID_PNG_DATA_URL =
  'data:image/png;base64,' +
  Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
    0x89, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
    0x44, 0xae, 0x42, 0x60, 0x82
  ]).toString('base64');
const VALID_JPEG_DATA_URL =
  'data:image/jpeg;base64,' +
  Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
    0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48,
    0x00, 0x48, 0x00, 0x00, 0xff, 0xd9
  ]).toString('base64');

function makeKv() {
  const map = new Map();
  return {
    async get(key, opts) {
      if (!map.has(key)) return null;
      const val = map.get(key);
      if (opts && opts.type === 'json') {
        try { return JSON.parse(val); } catch (_) { return null; }
      }
      return val;
    },
    async put(key, val) {
      map.set(key, String(val));
    },
    async delete(key) {
      map.delete(key);
    }
  };
}

function makeDummyD1() {
  return {
    prepare() {
      const bound = {
        bind() { return bound; },
        async first() { return null; },
        async all() { return { results: [] }; },
        async run() { return { success: true, meta: { changes: 0 } }; }
      };
      return bound;
    }
  };
}

(async () => {
  /* ========================================================================
     1. FIEZEL SIGNATURE ORGANIC LANGUAGE PATTERN
     ======================================================================== */
  const OrganicPattern = require(path.join(ROOT, 'features', 'ui', 'fiezel-organic-pattern.js'));
  assert.strictEqual(OrganicPattern.PALETTE.baseIvory, '#FFF9ED', 'Base background wajib #FFF9ED');
  assert.strictEqual(OrganicPattern.PALETTE.secondaryCream, '#F8F0DF', 'Secondary cream wajib #F8F0DF');
  assert.strictEqual(OrganicPattern.PALETTE.champagneLine, '#EBD8B3', 'Garis ilustrasi wajib #EBD8B3');
  assert.strictEqual(OrganicPattern.PALETTE.paleVanilla, '#FFFDF7', 'Highlight wajib #FFFDF7');

  const topoSvg = OrganicPattern.buildTopographicSvg();
  const doodleSvg = OrganicPattern.buildSignatureDoodleSvg();
  assert.ok(topoSvg.includes('#EBD8B3') && topoSvg.includes('#F8F0DF'), 'SVG topografi wajib memakai palet FIEZEL');
  assert.ok(doodleSvg.includes('#EBD8B3') && doodleSvg.includes('viewBox="0 0 520 520"'), 'SVG doodle wajib seamless 520x520 berpalet #EBD8B3');
  assert.ok(!/#(?:1d4ed8|2563eb|3b82f6|0066ff)/i.test(topoSvg + doodleSvg), 'Dilarang ada warna biru di pattern organik');

  /* ========================================================================
     2. BACKEND API PROMOSI (`workers/api` + KV `CFG`)
     ======================================================================== */
  const apiWorker = await boot.loadWorker();
  const kv = makeKv();
  const dummyDb = makeDummyD1();
  const apiEnv = {
    CORE_DB: dummyDb,
    STATS_DB: dummyDb,
    LEARNING_DB: dummyDb,
    EVIDENCE_DB: dummyDb,
    CFG: kv,
    OWNER_TOKEN_HASH: OWNER_API_HASH,
    EDGE_SHARED_SECRET: EDGE_SECRET,
    SESSION_HMAC_KEY_CURRENT: 'hmac-key-promo-test-32bytes-long!!',
    IDENTITY_PEPPER: 'pepper-promo-test-32bytes-long!!!!',
    ALLOWED_ORIGINS: 'https://fiezel.my.id'
  };

  async function callApi(method, urlPath, body, withOwnerAuth = false) {
    const headers = {
      'x-fiezel-edge': EDGE_SECRET,
      'origin': 'https://fiezel.my.id'
    };
    if (withOwnerAuth) headers['x-fiezel-owner-token'] = OWNER_API_TOKEN;
    let payloadStr = undefined;
    if (body !== undefined) {
      payloadStr = JSON.stringify(body);
      headers['content-type'] = 'application/json';
      headers['content-length'] = String(Buffer.byteLength(payloadStr));
    }
    const req = new Request('https://api.fiezel.my.id' + urlPath, {
      method,
      headers,
      body: payloadStr
    });
    const res = await apiWorker.fetch(req, apiEnv, { waitUntil() {} });
    const json = await res.json().catch(() => ({}));
    return { status: res.status, json };
  }

  // Default state: no active promo -> activePromo: null
  const initActive = await callApi('GET', '/api/promos/active');
  assert.strictEqual(initActive.status, 200);
  assert.strictEqual(initActive.json.ok, true);
  assert.strictEqual(initActive.json.activePromo, null, 'Default awal wajib activePromo: null');

  // Unauthenticated owner call -> 403
  const unauthPost = await callApi('POST', '/api/owner/promos', { mode: 'upsert', promo: { title: 'Tes' } }, false);
  assert.strictEqual(unauthPost.status, 403, 'Tanpa token owner wajib ditolak 403');

  // Reject SVG / fake magic bytes -> 400
  const svgAttack = await callApi('POST', '/api/owner/promos', {
    mode: 'upsert',
    promo: {
      title: 'Promo SVG Palsu',
      imageDataUrl: 'data:image/svg+xml;base64,' + Buffer.from('<svg><script>alert(1)</script></svg>', 'utf8').toString('base64')
    }
  }, true);
  assert.strictEqual(svgAttack.status, 400, 'SVG wajib ditolak 400');

  const fakePng = await callApi('POST', '/api/owner/promos', {
    mode: 'upsert',
    promo: {
      title: 'PNG Header Palsu',
      imageDataUrl: 'data:image/png;base64,' + Buffer.from('NOT-A-REAL-PNG-BINARY-PAYLOAD-HEADER', 'utf8').toString('base64')
    }
  }, true);
  assert.strictEqual(fakePng.status, 400, 'PNG dengan magic bytes palsu wajib ditolak 400');

  // Upsert Campaign #1 (PNG transparan + template sunburst-fiesta, active: true)
  const save1 = await callApi('POST', '/api/owner/promos', {
    mode: 'upsert',
    promo: {
      id: 'prm-1',
      tplId: 'sunburst-fiesta',
      photoFrame: 'cutout-float',
      badge: 'BEASISWA 2026',
      title: 'Beasiswa SMA ke Jepang Dibuka!',
      subtitle: 'Persiapkan N5 & Kaiwa 10 menit sehari.',
      ctaLabel: 'Cek Info',
      imageDataUrl: VALID_PNG_DATA_URL,
      actionType: 'internal',
      internalView: 'scholarships',
      active: true
    }
  }, true);
  assert.strictEqual(save1.status, 200);
  assert.strictEqual(save1.json.ok, true);
  assert.strictEqual(save1.json.activePromo.id, 'prm-1');

  // Upsert Campaign #2 (JPEG + template mint-carnival, active: true -> otomatis menggantikan #1!)
  const save2 = await callApi('POST', '/api/owner/promos', {
    mode: 'upsert',
    promo: {
      id: 'prm-2',
      tplId: 'mint-carnival',
      photoFrame: 'polaroid-tilt',
      badge: 'KELASKU SPESIAL',
      title: 'Tantangan Kosakata Mingguan',
      subtitle: 'Raih lencana emas bersama teman sekelas.',
      ctaLabel: 'Ikut Kelas',
      imageDataUrl: VALID_JPEG_DATA_URL,
      actionType: 'modal',
      internalView: 'classroom',
      modalBody: 'Terbuka untuk seluruh siswa aktif FIEZEL minggu ini.',
      active: true
    }
  }, true);
  assert.strictEqual(save2.status, 200);
  assert.strictEqual(save2.json.activePromo.id, 'prm-2', 'Promo kedua yang diaktifkan wajib menjadi satu-satunya promo aktif');
  const activeCount = save2.json.items.filter((x) => x.active).length;
  assert.strictEqual(activeCount, 1, 'Hanya boleh tepat 1 kartu promo berstatus active: true');

  const liveNow = await callApi('GET', '/api/promos/active');
  assert.strictEqual(liveNow.json.activePromo.id, 'prm-2');
  assert.strictEqual(liveNow.json.activePromo.tplId, 'mint-carnival');

  // Regression: Retina 460 KB PNG dataURL (> old 256 KB schema limit) MUST succeed through mw-guard & Owner BFF!
  const retinaPngHeader = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
    0x89
  ]);
  const retinaPngPad = Buffer.alloc(345000, 0x41);
  const retinaPngDataUrl = 'data:image/png;base64,' + Buffer.concat([retinaPngHeader, retinaPngPad]).toString('base64');
  assert.ok(retinaPngDataUrl.length > 440000 && retinaPngDataUrl.length < 700000, 'Fixture PNG Retina harus > 440 KB');
  const saveRetina = await callApi('POST', '/api/owner/promos', {
    mode: 'upsert',
    promo: {
      id: 'prm-retina-460k',
      tplId: 'pte-emerald-global',
      badge: 'Raih Skor Terbaik!',
      title: 'Kenali lebih dalam tentang PTE!',
      titleHighlight: 'PTE!',
      highlightStyle: 'tilted-accent',
      ctaLabel: 'Pelajari Sekarang',
      imageDataUrl: retinaPngDataUrl,
      actionType: 'internal',
      internalView: 'pte',
      active: true
    }
  }, true);
  assert.strictEqual(saveRetina.status, 200, 'Unggahan gambar Retina > 256 KB (460 KB) wajib diterima tanpa 413 payload too large');
  assert.strictEqual(saveRetina.json.ok, true);
  assert.strictEqual(saveRetina.json.activePromo.id, 'prm-retina-460k');

  /* ========================================================================
     3. JEMBATAN BFF STUDIO PROMOSI DI DASHBOARD OWNER (`workers/owner/index.js`)
     ======================================================================== */
  const ownerSrc = fs.readFileSync(path.join(ROOT, 'workers', 'owner', 'index.js'), 'utf8');
  const queriesSrc = fs.readFileSync(path.join(ROOT, 'workers', 'owner', 'queries.js'), 'utf8');
  const queriesUrl = 'data:text/javascript;base64,' + Buffer.from(queriesSrc, 'utf8').toString('base64');
  const patchedOwnerSrc = ownerSrc.replace("from './queries.js'", `from '${queriesUrl}'`);
  const ownerMod = await import('data:text/javascript;base64,' + Buffer.from(patchedOwnerSrc, 'utf8').toString('base64'));

  assert.ok(ownerSrc.includes('data-go-pane="promo-hub"'), 'Tab Studio Promosi Beranda wajib ada di Dashboard Owner');
  assert.ok(ownerSrc.includes('data-pane="promo-hub"'), 'Workspace Studio Promosi Beranda wajib ada di Dashboard Owner');

  // Assert inner CLIENT_COMMAND_SCRIPT parses cleanly without template-literal unescape bugs
  const cmdStart = ownerSrc.indexOf('const CLIENT_COMMAND_SCRIPT = ');
  const cmdEnd = ownerSrc.indexOf('\nfunction renderDashboard', cmdStart);
  assert.ok(cmdStart > 0 && cmdEnd > cmdStart, 'CLIENT_COMMAND_SCRIPT wajib ditemukan');
  const extractedCmdJs = eval(ownerSrc.slice(cmdStart + 30, cmdEnd).trim().replace(/;$/, ''));
  new (require('vm').Script)(extractedCmdJs);

  const sessionCookieVal = await ownerMod.issueSession({ OWNER_SESSION_KEY: DASH_SESSION_SECRET }, Date.now());
  const ownerEnv = {
    OWNER_TOKEN_HASH: OWNER_API_HASH,
    OWNER_SESSION_KEY: DASH_SESSION_SECRET,
    EDGE_SHARED_SECRET: EDGE_SECRET,
    EVIDENCE_API_BASE: 'https://api.fiezel.my.id',
    EVIDENCE_API_TOKEN: OWNER_API_TOKEN
  };
  const bridgeFetch = (url, opts) => {
    const hdrs = Object.assign({}, (opts && opts.headers) || {}, { 'x-fiezel-edge': EDGE_SECRET });
    const req = new Request(url, Object.assign({}, opts || {}, { headers: hdrs }));
    return apiWorker.fetch(req, apiEnv, { waitUntil() {} });
  };

  // Turn all promos OFF from Owner Dashboard BFF `/api/action`
  const offReq = new Request('https://owner.fiezel.my.id/api/action', {
    method: 'POST',
    headers: {
      'cookie': `${ownerMod.SESSION_COOKIE}=${sessionCookieVal}`,
      'content-type': 'application/json'
    },
    body: JSON.stringify({ op: 'promo_toggle', mode: 'activate', id: '__all_off__', active: false })
  });
  const offRes = await ownerMod.handle(offReq, ownerEnv, { fetch: bridgeFetch }, Date.now());
  assert.strictEqual(offRes.status, 200);
  const offBody = await offRes.json();
  assert.strictEqual(offBody.ok, true);
  assert.strictEqual(offBody.activePromo, null, 'Matikan semua dari Dashboard Owner wajib mengosongkan activePromo');

  /* ========================================================================
     4. KOMPONEN KLIEN `FiezelHomePromo` (6 TEMPLATE + 3 MODE AKSI)
     ======================================================================== */
  let lastNavigatedView = '';
  let lastOpenedUrl = '';
  const mockStorage = new Map();
  const mockDoc = {
    body: {
      children: [],
      appendChild(el) { this.children.push(el); }
    },
    getElementById() { return null; },
    createElement(tag) {
      return {
        tagName: tag,
        id: '',
        className: '',
        innerHTML: '',
        parentNode: mockDoc.body,
        addEventListener() {},
        querySelector() { return { addEventListener() {} }; }
      };
    }
  };
  const mockRoot = {
    localStorage: {
      getItem: (k) => (mockStorage.has(k) ? mockStorage.get(k) : null),
      setItem: (k, v) => mockStorage.set(k, String(v)),
      removeItem: (k) => mockStorage.delete(k)
    },
    document: mockDoc,
    go: (v) => { lastNavigatedView = v; },
    open: (u) => { lastOpenedUrl = u; }
  };

  // Re-instantiate client factory against mockRoot
  const promoClientSrc = fs.readFileSync(path.join(ROOT, 'features', 'promo', 'fiezel-home-promo.js'), 'utf8');
  const vm = require('vm');
  const sandbox = { globalThis: mockRoot, self: mockRoot, URL };
  vm.runInNewContext(promoClientSrc, sandbox);
  const HomePromo = mockRoot.FiezelHomePromo;

  // Empty / OFF -> hidden slot
  HomePromo.writeCachedActivePromo(null);
  const emptyMarkup = HomePromo.slotMarkup();
  assert.ok(emptyMarkup.includes('hidden') && emptyMarkup.includes('is-empty'), 'Saat OFF slot promosi wajib hidden');

  // All 14 templates (8 Signature Reference + 6 Classic) render cleanly with XSS protection
  assert.ok(HomePromo.VALID_TEMPLATES.length >= 14, 'Wajib mendukung minimal 14 template Papan Informasi v2');
  for (const regTpl of [
    'pte-emerald-global',
    'indigo-study-smart',
    'lavender-productive',
    'trilingual-sky-hello',
    'smart-violet-quad',
    'horizon-world-explorer',
    'world-orbit-gold',
    'adaptive-mastery-navy'
  ]) {
    assert.ok(HomePromo.VALID_TEMPLATES.includes(regTpl), `Signature template ${regTpl} wajib terdaftar`);
  }
  for (const tpl of HomePromo.VALID_TEMPLATES) {
    const html = HomePromo.slotMarkup({
      id: 't-' + tpl,
      tplId: tpl,
      layoutMode: 'editorial-split',
      showBrandLockup: true,
      ribbonStyle: 'gold-pill',
      ribbonIcon: 'megaphone',
      photoFrame: 'cutout-float',
      badge: 'Raih Skor Terbaik!',
      title: 'Kenali lebih dalam tentang PTE! <Aman>',
      titleHighlight: 'PTE',
      highlightStyle: 'tilted-accent',
      chipStyle: 'divider',
      chips: [
        { icon: 'chart', label: 'Strategi Persiapan' },
        { icon: 'checklist', label: 'Format Ujian' },
        { icon: 'bulb', label: 'Tips Sukses' }
      ],
      scenePreset: 'pte-thumbs-student',
      subtitle: 'Subjudul bersih',
      ctaLabel: 'Pelajari Sekarang',
      ctaStyle: 'emerald-3d',
      imageDataUrl: VALID_PNG_DATA_URL,
      actionType: 'internal',
      internalView: 'listening'
    });
    assert.ok(html.includes(`data-tpl="${tpl}"`), `Template ${tpl} wajib ter-render`);
    assert.ok(html.includes('is-hl-tilted-accent'), 'Highlight kata kunci wajib ter-render');
    assert.ok(html.includes('Strategi Persiapan') && html.includes('fz-prm-chips'), 'Barisan chip fitur vektor wajib ter-render');
    assert.ok(html.includes('&lt;Aman&gt;') && !html.includes('<Aman>'), 'Judul wajib di-escape anti-XSS');
  }

  // Full-banner poster mode + targetCourse filtering
  const posterHtml = HomePromo.slotMarkup({
    id: 't-poster',
    tplId: 'world-orbit-gold',
    layoutMode: 'full-banner-image',
    title: 'Poster Penuh',
    imageDataUrl: VALID_JPEG_DATA_URL
  });
  assert.ok(posterHtml.includes('is-full-banner') && posterHtml.includes('data-layout="full-banner-image"'), 'Mode full-banner-image wajib merender kartu poster penuh');

  HomePromo.writeCachedActivePromo({
    id: 't-en-only',
    tplId: 'pte-emerald-global',
    targetCourse: 'en',
    title: 'Khusus Inggris'
  });
  mockRoot.localStorage.setItem('fz_target_course', 'ja');
  const wrongCourseHtml = HomePromo.slotMarkup();
  assert.ok(wrongCourseHtml.includes('hidden') && wrongCourseHtml.includes('is-empty'), 'Promo targetCourse=en wajib tersembunyi saat murid berada di kursus ja');
  mockRoot.localStorage.setItem('fz_target_course', 'en');
  const matchCourseHtml = HomePromo.slotMarkup();
  assert.ok(!matchCourseHtml.includes('is-empty') && matchCourseHtml.includes('Khusus Inggris'), 'Promo targetCourse=en wajib tampil saat murid berada di kursus en');

  // Test promo_duplicate BFF action in Owner Dashboard
  const dupReq = new Request('https://owner.fiezel.my.id/api/action', {
    method: 'POST',
    headers: {
      'cookie': `${ownerMod.SESSION_COOKIE}=${sessionCookieVal}`,
      'content-type': 'application/json'
    },
    body: JSON.stringify({ op: 'promo_duplicate', id: 'prm-2' })
  });
  const dupRes = await ownerMod.handle(dupReq, ownerEnv, { fetch: bridgeFetch }, Date.now());
  assert.strictEqual(dupRes.status, 200);
  const dupBody = await dupRes.json();
  assert.strictEqual(dupBody.ok, true);
  assert.ok(dupBody.items.length >= 3, 'Duplikasi kampanye di Studio Owner wajib menambah draf salinan baru');

  /* ========================================================================
     5. KAWAN BICARA NATURAL TWO-WAY CHAT & CONSENT-GATED WHITEBOARD
     ======================================================================== */
  const consentMod = await import('../features/voice-studio/src/lib/whiteboardConsentGate.ts');
  const voiceLiveMod = await import('../workers/api/voice/route-voice-live.js');

  // 5a. Casual conversation & minor grammar slips NEVER hijack to whiteboard
  for (const casualLine of [
    'How was your day today?',
    'Yesterday I go to the cafe with my best friend.',
    'Why do you like drinking matcha latte?',
    '昨日、友達とカフェに行くです。',
    '我昨天去商店买咖啡。',
    'Kenapa kamu suka musik Jepang?'
  ]) {
    const decision = consentMod.evaluateWhiteboardTriggerGate({
      userText: casualLine,
      callMode: 'casual_chat',
      hasPendingOffer: false
    });
    assert.strictEqual(decision.allowOpen, false, `Obrolan santai "${casualLine}" DILARANG membajak layar ke papan tulis`);
    assert.strictEqual(voiceLiveMod.isExplicitWhiteboardRequest(casualLine), false);
  }

  // 5b. Inline verbal recast + AI offer followed by user "iya / boleh / yes / はい / 好" OPENS whiteboard
  const aiOfferEn =
    "Oh nice, cafe hangouts are the best! Quick tip though, say 'I went to the cafe yesterday' instead of 'I go'. Want me to explain that more on the whiteboard, or should we keep chatting?";
  assert.strictEqual(consentMod.didAiOfferFurtherExplanation(aiOfferEn), true);
  assert.strictEqual(voiceLiveMod.didAiOfferFurtherExplanationServer(aiOfferEn), true);

  for (const yesReply of ['Iya', 'iya boleh', 'mau dong', 'Yes, please!', 'うん、教えて！', '好的']) {
    const yesGate = consentMod.evaluateWhiteboardTriggerGate({
      userText: yesReply,
      callMode: 'casual_chat',
      hasPendingOffer: true,
      pendingOfferTopic: 'Perbaikan grammar kalimat "Yesterday I go to the cafe"',
      lastAiText: aiOfferEn
    });
    assert.strictEqual(yesGate.allowOpen, true, `Jawaban setuju "${yesReply}" WAJIB membuka papan tulis`);
    assert.strictEqual(yesGate.reason, 'user_affirmative_consent');
    assert.ok(yesGate.resolvedTopicTitle.includes('Yesterday I go'), 'Topik papan tulis wajib merujuk kalimat yang dikoreksi');
    assert.strictEqual(voiceLiveMod.isAffirmativeWhiteboardConsentServer(yesReply), true);
  }

  // 5c. User declining ("nggak usah, lanjut ngobrol aja" / "no thanks, let's keep chatting") keeps chatting
  for (const noReply of ['nggak usah, lanjut ngobrol aja', "No thanks, let's just keep talking", '大丈夫、続けよう']) {
    const noGate = consentMod.evaluateWhiteboardTriggerGate({
      userText: noReply,
      callMode: 'casual_chat',
      hasPendingOffer: true,
      pendingOfferTopic: 'Past tense',
      lastAiText: aiOfferEn
    });
    assert.strictEqual(noGate.allowOpen, false, `Penolakan "${noReply}" DILARANG membuka papan tulis`);
    assert.strictEqual(noGate.reason, 'declined_by_user');
  }

  // 5d. Explicit user request OR genuine learner confusion OPENS whiteboard directly
  for (const explicitAsk of [
    'Tolong jelaskan di papan tulis bedanya since dan for',
    'Buka papan tulis dong',
    'Ajarin aku rumus past tense',
    'Can you explain the difference between affect and effect?',
    'Aku masih bingung banget sama grammar ini, belum paham'
  ]) {
    const askGate = consentMod.evaluateWhiteboardTriggerGate({
      userText: explicitAsk,
      callMode: 'casual_chat',
      hasPendingOffer: false
    });
    assert.strictEqual(askGate.allowOpen, true, `Permintaan eksplisit / bingung nyata "${explicitAsk}" WAJIB membuka papan tulis`);
  }

  // Action mode 1: Internal route
  HomePromo.writeCachedActivePromo({ title: 'Internal', actionType: 'internal', internalView: 'scholarships' });
  HomePromo.activateCurrentPromo();
  assert.strictEqual(lastNavigatedView, 'scholarships', 'Mode internal wajib memanggil go(internalView)');

  // Action mode 2: External HTTPS URL
  HomePromo.writeCachedActivePromo({ title: 'Eksternal', actionType: 'external', externalUrl: 'https://fiezel.my.id/event' });
  HomePromo.activateCurrentPromo();
  assert.strictEqual(lastOpenedUrl, 'https://fiezel.my.id/event', 'Mode external wajib membuka URL HTTPS');

  // Action mode 3: Modal detail poster
  HomePromo.writeCachedActivePromo({ title: 'Modal Detail', actionType: 'modal', modalBody: 'Rincian lengkap' });
  HomePromo.activateCurrentPromo();
  assert.strictEqual(mockDoc.body.children.length, 1, 'Mode modal wajib membuka popup detail poster');

  console.log('PASS: home-promo-and-owner-studio-test (Organic Pattern + API Magic-Bytes + Owner Studio BFF + Client 6 Templates)');
})();
