#!/usr/bin/env node
'use strict';
/**
 * tests/aegis-self-heal-and-d1-chunk-test.js — gerbang regresi m025-826.
 *
 * Membuktikan tiga akar masalah yang terlihat di screenshot live Owner Cockpit
 * benar-benar tertutup sampai ke akarnya, bukan sekadar disembunyikan:
 *
 *  A. BATAS 100 VARIABEL D1 — D1 asli menolak pernyataan dengan >100 parameter
 *     terikat. Sebelumnya 126 murid -> kueri `IN (?1..?126)` meledak, ditelan
 *     `catch {}`, dan SEMUA nama + email Google lenyap ("0 Akun Google").
 *     Stub di sini MELEMPAR persis seperti D1 bila parameter > 100.
 *  B. AEGIS 3-LAPIS — tiga crash live (SecurityError worklet, InvalidStateError
 *     Service Worker, probe_skip) didiagnosis ke akar masalahnya, diperbaiki di
 *     server (breaker, noise purge), dan imunisasi OTA dipancarkan lewat
 *     /api/config sampai kokpit kembali NOMINAL.
 *  C. PENERIMA OTA KLIEN — fiezel-crash-sensor.js menyaring derau, menyapu cache
 *     shell basi TANPA menyentuh progres murid, tidak memanggil reg.update() saat
 *     registrasi belum punya worker aktif, dan idempoten per epoch.
 *  D. Guard sumber — CSP meta mengizinkan blob: di script-src; reg.update()
 *     di boot-tail dan update-prompt dijaga.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const assert = require('assert');
const { DatabaseSync } = require('node:sqlite');
const boot = require('../tools/cf-worker-boot.js');

const ROOT = path.join(__dirname, '..');
const MIG_DIR = path.join(ROOT, 'workers', 'api', 'migrations');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const OWNER_API_TOKEN = 'uji-owner-aegis-selfheal-token-2026';
const OWNER_API_HASH = crypto.createHash('sha256').update(OWNER_API_TOKEN).digest('hex');
const D1_MAX_BOUND = 100;

let passed = 0;
function ok(label) {
  passed += 1;
  console.log('  ok ' + passed + ' - ' + label);
}

function filesByDbFromDoc() {
  const byDb = { core: [], stats: [], learning: [], evidence: [] };
  const alias = { 'fiezel-core': 'core', 'fiezel-stats': 'stats', 'fiezel-learning': 'learning', 'fiezel-evidence': 'evidence' };
  const text = fs.readFileSync(path.join(MIG_DIR, 'MIGRATIONS.md'), 'utf8');
  const re = /d1\s+execute\s+([A-Za-z0-9_-]+)[^\n]*?--file=migrations\/([A-Za-z0-9_.-]+\.sql)/gi;
  let m;
  while ((m = re.exec(text))) {
    const db = alias[m[1].toLowerCase()];
    if (db && !byDb[db].includes(m[2])) byDb[db].push(m[2]);
  }
  return byDb;
}

/** D1 berbasis node:sqlite yang MENEGAKKAN batas 100 parameter terikat seperti Cloudflare D1. */
function makeStrictD1(migrationNames, stats) {
  const db = new DatabaseSync(':memory:');
  for (const name of migrationNames) {
    const clean = fs.readFileSync(path.join(MIG_DIR, name), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
    for (const raw of clean.split(';')) {
      const stmt = raw.trim();
      if (stmt) db.exec(stmt);
    }
  }
  const norm = (v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);
  function guard(sql, params) {
    const maxIdx = Math.max(0, ...Array.from(sql.matchAll(/\?(\d+)/g)).map((x) => Number(x[1])));
    const count = Math.max(maxIdx, params.length);
    if (count > D1_MAX_BOUND) {
      stats.rejected += 1;
      throw new Error('D1_ERROR: too many SQL variables at offset 0: SQLITE_ERROR');
    }
  }
  function prep(sql, params) {
    guard(sql, params);
    if (/\?\d+/.test(sql)) {
      const named = {};
      const rewritten = sql.replace(/\?(\d+)/g, (_, n) => {
        const i = Number(n) - 1;
        named['p' + n] = i >= 0 && i < params.length ? norm(params[i]) : null;
        return '$p' + n;
      });
      return { stmt: db.prepare(rewritten), named };
    }
    return { stmt: db.prepare(sql), pos: params.map(norm) };
  }
  return {
    _raw: db,
    prepare(sql) {
      let bound = [];
      const api = {
        bind(...args) { bound = args; return api; },
        async run() {
          const p = prep(sql, bound);
          const meta = p.named ? p.stmt.run(p.named) : p.stmt.run(...p.pos);
          return { success: true, meta: { changes: Number((meta && meta.changes) || 0), last_row_id: Number((meta && meta.lastInsertRowid) || 0) } };
        },
        async all() {
          const p = prep(sql, bound);
          const rows = p.named ? p.stmt.all(p.named) : p.stmt.all(...p.pos);
          return { results: rows.map((r) => Object.assign({}, r)) };
        },
        async first(col) {
          const p = prep(sql, bound);
          const rows = p.named ? p.stmt.all(p.named) : p.stmt.all(...p.pos);
          const row = rows[0] ? Object.assign({}, rows[0]) : null;
          if (!row) return null;
          return col ? row[col] : row;
        },
      };
      return api;
    },
    async batch(list) { const out = []; for (const s of list) out.push(await s.run()); return out; },
  };
}

function uuidFor(i) {
  const hex = crypto.createHash('sha1').update('aegis-murid-' + i).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/* ============================================================================ */
async function babD1Chunking(ctx) {
  const { core, app, ownerHeaders, NOW_MS, TODAY, d1Stats } = ctx;
  const STUDENTS = 135;
  for (let i = 0; i < STUDENTS; i += 1) {
    const sub = uuidFor(i);
    await core.prepare('INSERT INTO learner_name (sub, name, name_day, updated_at) VALUES (?1, ?2, ?3, ?4)')
      .bind(sub, 'Murid Uji ' + (i + 1), TODAY, NOW_MS - i * 1000).run();
    await core.prepare('INSERT INTO auth_email (sub, email, verified, source, updated_at) VALUES (?1, ?2, 1, ?3, ?4)')
      .bind(sub, 'murid.uji' + (i + 1) + '@gmail.com', 'google', NOW_MS - i * 1000).run();
  }

  // Bukti stub benar-benar meniru D1: kueri lama (126 placeholder) wajib MELEDAK.
  const subs126 = Array.from({ length: 126 }, (_, i) => uuidFor(i));
  const ph = subs126.map((_, i) => '?' + (i + 1)).join(', ');
  let threw = false;
  try {
    await core.prepare('SELECT sub, name FROM learner_name WHERE sub IN (' + ph + ')').bind(...subs126).all();
  } catch (e) {
    threw = /too many SQL variables/.test(String(e.message));
  }
  assert(threw, 'stub D1 wajib menolak >100 parameter (meniru bug produksi 126 murid)');
  ok('Stub D1 menolak IN(...) 126 parameter persis seperti Cloudflare D1 (akar bug "0 Akun Google")');

  const before = d1Stats.rejected;
  const res = await app.call('GET', '/api/owner/learners?days=30', { headers: ownerHeaders });
  assert.strictEqual(res.status, 200, 'learners harus 200: ' + res.text);
  const list = res.json.learners || [];
  assert(list.length >= STUDENTS, 'direktori wajib memuat >= ' + STUDENTS + ' murid, dapat ' + list.length);
  const ours = list.filter((r) => /^Murid Uji \d+$/.test(String(r.name || '')));
  const withMail = list.filter((r) => /@gmail\.com$/.test(String(r.email || '')));
  assert.strictEqual(ours.length, STUDENTS, 'SEMUA ' + STUDENTS + ' nama murid wajib kembali, dapat ' + ours.length);
  assert(withMail.length >= STUDENTS, 'SEMUA email Google wajib kembali, dapat ' + withMail.length);
  assert.strictEqual(d1Stats.rejected, before, 'directory tidak boleh memicu satu pun penolakan D1 (chunking <= 80)');
  ok(STUDENTS + ' murid: nama asli + ' + withMail.length + ' akun Google kembali utuh, nol D1_ERROR senyap');
}

/* ============================================================================ */
async function babAegis(ctx) {
  const { core, app, ownerHeaders, edgeHeaders, NOW_MS } = ctx;
  const aegis = await boot.importApiModule('aegis-remediator.js');

  // Seed tiga crash PERSIS seperti di screenshot live (build m025-822).
  const live = [
    ['inc-sec', 'SecurityError', '/app/', 'Script [url] load failed', 1],
    ['inc-sw', 'InvalidStateError', '/app/', "Failed to update a ServiceWorker for scope ('[url]') with script ('Unknown'): The object is in an invalid state.", 2],
    ['inc-probe', 'probe_skip', '/probe', 'probe_skip', 1],
  ];
  for (const [id, code, route, msg, n] of live) {
    await core.prepare(`INSERT INTO system_incident_log (id, fingerprint, source, severity, code, route, build, message, occurrences, first_at, last_at, resolved_at)
      VALUES (?1, ?2, 'pwa_client', 'error', ?3, ?4, 'm025-822', ?5, ?6, ?7, ?7, NULL)`)
      .bind(id, 'fp-' + id, code, route, msg, n, NOW_MS - 3600000).run();
  }

  // Layer 1: forensik deterministik
  const dSec = aegis.diagnoseIncident({ source: 'pwa_client', code: 'SecurityError', route: '/app/', message: 'Script [url] load failed' });
  const dSw = aegis.diagnoseIncident({ source: 'pwa_client', code: 'InvalidStateError', route: '/app/', message: live[1][3] });
  const dProbe = aegis.diagnoseIncident({ source: 'pwa_client', code: 'probe_skip', route: '/probe', message: 'probe_skip' });
  assert.strictEqual(dSec.domain, 'CSP_WORKLET');
  assert(dSec.fleetHealActions.includes('force_legacy_audio_fallback'));
  assert.strictEqual(dSw.domain, 'SW_LIFECYCLE');
  assert(dSw.fleetHealActions.includes('resync_sw_safe'));
  assert.strictEqual(dProbe.domain, 'SYNTHETIC_NOISE');
  assert(aegis.isSyntheticNoiseIncident({ code: 'x', route: '/', message: 'boom chrome-extension://abc/x.js' }));
  ok('Lapis 1 forensik: SecurityError->CSP_WORKLET, InvalidStateError->SW_LIFECYCLE, probe_skip->SYNTHETIC_NOISE');

  // Ingress: probe sintetis tidak boleh lagi tercatat
  const probeRes = await app.call('POST', '/api/telemetry/client-crash', {
    headers: edgeHeaders,
    body: { source: 'pwa_client', code: 'probe_skip', route: '/probe', build: 'm025-826', message: 'probe_skip' },
  });
  assert(probeRes.status >= 200 && probeRes.status < 300, 'probe ingress tetap dijawab sopan: ' + probeRes.status);
  const probeRows = await core.prepare("SELECT COUNT(*) AS c FROM system_incident_log WHERE code = 'probe_skip'").first();
  assert.strictEqual(Number(probeRows.c), 1, 'probe baru wajib disaring di ingress (hanya baris historis yang tersisa)');
  ok('Gerbang ingress menyaring probe_skip baru (derau tidak lagi menyalakan alarm)');

  // Breaker AI putus -> WARNING
  await app.kv.put('breaker:ai:@cf/meta/llama-3.1-8b-instruct',
    JSON.stringify({ state: 'OPEN', failures: [NOW_MS - 2000], openedUntil: NOW_MS + 600000 }));

  const warn = await app.call('GET', '/api/owner/system-cockpit', { headers: ownerHeaders });
  assert.strictEqual(warn.status, 200, warn.text);
  assert.strictEqual(warn.json.masterStatus, 'WARNING');
  const open = warn.json.incidents.open;
  assert(open.length >= 3, 'tiga insiden live wajib terlihat');
  assert(open.every((i) => i.diagnosis && i.diagnosis.domain && i.diagnosis.rootCause), 'setiap insiden wajib membawa diagnosis akar masalah');
  ok('Kokpit memuat diagnosis AEGIS di setiap baris crash (bukan sekadar pesan mentah)');

  // Perbaiki satu insiden (SW)
  const one = await app.call('POST', '/api/owner/emergency', { headers: ownerHeaders, body: { emergencyAction: 'remediate_incident', incidentId: 'inc-sw' } });
  assert.strictEqual(one.status, 200, one.text);
  assert.strictEqual(one.json.diagnosis.domain, 'SW_LIFECYCLE');
  assert(Array.isArray(one.json.stepsExecuted) && one.json.stepsExecuted.length > 0);
  assert(one.json.fleetDirective && one.json.fleetDirective.actions.includes('resync_sw_safe'));
  const swRow = await core.prepare("SELECT resolved_at FROM system_incident_log WHERE id = 'inc-sw'").first();
  assert(swRow.resolved_at, 'insiden SW wajib tertutup sesudah remediasi');
  ok('Perbaiki Akar Masalah (1 baris): SW diselesaikan + direktif OTA resync_sw_safe dipancarkan');

  // Auto-heal semua
  const all = await app.call('POST', '/api/owner/emergency', { headers: ownerHeaders, body: { emergencyAction: 'auto_heal_all' } });
  assert.strictEqual(all.status, 200, all.text);
  assert(all.json.stepsExecuted.some((s) => /Circuit Breaker/i.test(s)), 'langkah reset breaker wajib tercatat');
  assert(all.json.stepsExecuted.some((s) => /probe/i.test(s)), 'langkah pembersihan probe wajib tercatat');
  const remainProbe = await core.prepare("SELECT COUNT(*) AS c FROM system_incident_log WHERE code = 'probe_skip'").first();
  assert.strictEqual(Number(remainProbe.c), 0, 'rekaman probe historis wajib dihapus permanen');
  const fa = all.json.fleetDirective.actions;
  for (const a of ['force_legacy_audio_fallback', 'purge_stale_sw_caches', 'resync_sw_safe']) {
    assert(fa.includes(a), 'direktif OTA wajib memuat ' + a + ': ' + fa.join(','));
  }
  ok('Auto-Heal Semua: breaker direset, derau probe dihapus, direktif OTA gabungan dipancarkan');

  // Layer 3: /api/config memancarkan selfHeal
  const cfg = await app.call('GET', '/api/config', { headers: edgeHeaders });
  assert.strictEqual(cfg.status, 200);
  assert(cfg.json.selfHeal && cfg.json.selfHeal.active === true, '/api/config wajib memancarkan selfHeal aktif');
  assert(cfg.json.selfHeal.actions.includes('force_legacy_audio_fallback'));
  assert(cfg.json.selfHeal.expiresAt > NOW_MS, 'direktif wajib berumur terbatas');
  ok('Lapis 3: GET /api/config memancarkan direktif imunisasi OTA berumur 24 jam');

  // Kill-switch toggle TIDAK boleh menghapus direktif selfHeal yang aktif
  await app.call('POST', '/api/owner/emergency', { headers: ownerHeaders, body: { emergencyAction: 'toggle_flag', target: 'social', enabled: true } });
  const cfg2 = await app.call('GET', '/api/config', { headers: edgeHeaders });
  assert(cfg2.json.selfHeal && cfg2.json.selfHeal.epoch === cfg.json.selfHeal.epoch, 'toggle sakelar tidak boleh menghapus direktif selfHeal');
  ok('Menyalakan/mematikan sakelar fitur mempertahankan direktif imunisasi yang aktif');

  const healed = await app.call('GET', '/api/owner/system-cockpit', { headers: ownerHeaders });
  assert.strictEqual(healed.json.masterStatus, 'NOMINAL', 'sesudah auto-heal kokpit wajib NOMINAL: ' + JSON.stringify(healed.json.alarms));
  assert.strictEqual(healed.json.incidents.open.length, 0);
  assert(healed.json.switches.selfHeal && healed.json.switches.selfHeal.active, 'kokpit wajib menampilkan status imunisasi OTA');
  ok('Kokpit kembali NOMINAL hijau + status OTA Fleet Immunization terbaca di switches.selfHeal');
}

/* ============================================================================ */
async function babClientSensor() {
  const src = read('features/telemetry/fiezel-crash-sensor.js');
  const store = new Map([['fiezel-progress-v1', '{"xp":1234}'], ['fz_target_course', 'ja']]);
  const cacheKeys = ['fiezel-shell-m025-800', 'fiezel-shell-m025-826', 'fiezel-audio-cache'];
  const deleted = [];
  const sent = [];
  let updateCalls = 0;
  const reg = { active: null, waiting: null, installing: null, update() { updateCalls += 1; return Promise.resolve(); } };
  const listeners = {};
  const sandbox = {
    FIEZEL_PAGE_BUILD: 'm025-826',
    FIEZEL_CF: { base: 'https://api.fiezel.my.id' },
    location: { pathname: '/app/' },
    document: { visibilityState: 'visible' },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    caches: {
      keys: () => Promise.resolve(cacheKeys.slice()),
      delete: (k) => { deleted.push(k); return Promise.resolve(true); },
    },
    navigator: { serviceWorker: { getRegistration: () => Promise.resolve(reg) } },
    fetch: (url, init) => { sent.push({ url, body: init && init.body }); return Promise.resolve({ ok: true, json: () => Promise.resolve({}) }); },
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
    setTimeout: () => 0,
    console,
    Promise,
  };
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: 'fiezel-crash-sensor.js' });
  const sensor = sandbox.FiezelCrashSensor;
  assert(sensor && typeof sensor.applySelfHeal === 'function', 'FiezelCrashSensor.applySelfHeal wajib diekspor');

  // Derau tidak terkirim
  sensor.report('probe_skip', 'probe_skip', '');
  (listeners.error || []).forEach((fn) => fn({ message: 'boom', filename: 'chrome-extension://abc/inject.js', lineno: 1, error: { name: 'TypeError' } }));
  assert.strictEqual(sent.filter((s) => /client-crash/.test(s.url)).length, 0, 'derau probe/ekstensi tidak boleh dikirim');
  ok('Sensor klien menyaring probe_skip & error ekstensi peramban (nol laporan palsu)');

  // safeSwUpdate: registrasi tanpa worker aktif -> TIDAK memanggil update (akar InvalidStateError)
  const skipped = await sensor.safeSwUpdate(reg);
  assert.strictEqual(skipped, false);
  assert.strictEqual(updateCalls, 0, 'reg.update() tidak boleh dipanggil saat active/waiting null');
  ok('safeSwUpdate menolak reg.update() saat script Unknown (akar InvalidStateError tertutup)');

  const directive = { active: true, epoch: 1796300000000, expiresAt: 1796386400000, actions: ['force_legacy_audio_fallback', 'purge_stale_sw_caches', 'resync_sw_safe'] };
  const r1 = await sensor.applySelfHeal(directive);
  assert.strictEqual(r1.applied, true);
  assert.deepStrictEqual(deleted, ['fiezel-shell-m025-800'], 'hanya cache shell basi yang dihapus: ' + deleted.join(','));
  assert.strictEqual(store.get('fiezel-progress-v1'), '{"xp":1234}', 'progres murid wajib utuh 100%');
  assert.strictEqual(store.get('fz_target_course'), 'ja');
  assert.strictEqual(sandbox.__fiezelForceLegacyAudioFallback, true, 'fallback audio legacy wajib aktif');
  assert.strictEqual(updateCalls, 0, 'resync tetap aman pada registrasi tanpa worker aktif');
  ok('applySelfHeal: cache shell basi disapu, progres murid utuh, fallback audio aktif, SW aman');

  const r2 = await sensor.applySelfHeal(directive);
  assert.strictEqual(r2.applied, false);
  assert.strictEqual(r2.reason, 'already_healed');
  assert.strictEqual(deleted.length, 1);
  ok('Direktif epoch yang sama idempoten (sekali per perangkat)');

  reg.active = { state: 'activated' };
  const r3 = await sensor.safeSwUpdate(reg);
  assert.strictEqual(r3, true);
  assert.strictEqual(updateCalls, 1);
  ok('safeSwUpdate tetap memperbarui SW secara normal bila worker aktif ada');
}

/* ============================================================================ */
function babSourceGuards() {
  const html = read('index.html');
  const meta = (html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i) || [, ''])[1];
  const scriptSrc = (meta.match(/script-src([^;]*)/) || [, ''])[1];
  assert(/\bblob:/.test(scriptSrc), 'meta CSP script-src wajib mengizinkan blob: (AudioWorklet.addModule)');
  ok('index.html meta CSP script-src memuat blob: (akar SecurityError Script load failed)');

  const tail = read('features/ui/fiezel-boot-tail.js');
  assert(/reg\.active \|\| reg\.waiting/.test(tail), 'boot-tail wajib menjaga reg.update() dengan reg.active || reg.waiting');
  const prompt = read('features/ui/fiezel-update-prompt.js');
  assert(!/Promise\.resolve\(reg\.update\(\)\)/.test(prompt), 'update-prompt tidak boleh lagi memanggil Promise.resolve(reg.update()) langsung');
  assert(/reg\.active \|\| reg\.waiting/.test(prompt), 'update-prompt wajib menjaga reg.update()');
  ok('Seluruh pemanggilan reg.update() di boot-tail & update-prompt dijaga');

  const owner = read('workers/owner/index.js');
  assert(/data-aegis-heal=/.test(owner) && /auto_heal_all/.test(owner), 'UI owner wajib punya tombol Perbaiki Akar Masalah & Auto-Heal');
  const learnerBlock = (owner.match(/function renderLearnerDirectory[\s\S]*?\nfunction renderLearnerDetail/) || [''])[0];
  assert(learnerBlock.length > 0);
  assert(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(learnerBlock), 'direktori murid tidak boleh memakai emoji OS');
  ok('UI Owner: tombol AEGIS tersedia & direktori murid bebas emoji OS');

  const workflow = read('.github/workflows/quality.yml');
  assert(/node tests\/aegis-self-heal-and-d1-chunk-test\.js/.test(workflow), 'gerbang ini wajib dipanggil quality.yml');
  ok('Gerbang terdaftar di quality.yml');
}

/* ============================================================================ */
(async () => {
  console.log('Menjalankan aegis-self-heal-and-d1-chunk-test...');
  const migMap = filesByDbFromDoc();
  const d1Stats = { rejected: 0 };
  const core = makeStrictD1(migMap.core, d1Stats);
  const statsDb = makeStrictD1(migMap.stats, { rejected: 0 });

  const CLOCK_ISO = '2026-12-03T05:00:00.000Z';
  const NOW_MS = Date.parse(CLOCK_ISO);
  const TODAY = '2026-12-03';
  const apiWorker = await boot.loadWorker();
  const app = boot.bootWorker(apiWorker, {
    clockIso: CLOCK_ISO,
    kvEntries: { 'cfg:flags': boot.FLAGS_ALL_ON },
    vars: {
      CORE_DB: core,
      STATS_DB: statsDb,
      OWNER_TOKEN_HASH: OWNER_API_HASH,
      FEATURE_LEARNER_EVIDENCE: 'on',
      FEATURE_SOCIAL: 'on',
      EDGE_SHARED_SECRET: 'uji-edge-secret-aegis-2026',
      GEMINI_LIVE_KEYS: 'uji-voice-key-aegis-a,uji-voice-key-aegis-b',
    },
  });
  const edgeHeaders = { 'x-fiezel-edge': 'uji-edge-secret-aegis-2026' };
  const ownerHeaders = Object.assign({ 'x-fiezel-owner-token': OWNER_API_TOKEN }, edgeHeaders);

  await core.prepare('INSERT INTO cron_run (job, day, started_at, finished_at, ok, rows_affected, error_class) VALUES (?1, ?2, ?3, ?4, 1, 3, NULL)')
    .bind('quota_sweep', TODAY, NOW_MS - 120000, NOW_MS - 119000).run();
  await core.prepare('INSERT INTO cron_run (job, day, started_at, finished_at, ok, rows_affected, error_class) VALUES (?1, ?2, ?3, ?4, 1, 9, NULL)')
    .bind('analytics_rollup', TODAY, NOW_MS - 3600000, NOW_MS - 3598000).run();

  const ctx = { core, app, ownerHeaders, edgeHeaders, NOW_MS, TODAY, d1Stats };
  await babD1Chunking(ctx);
  await babAegis(ctx);
  await babClientSensor();
  babSourceGuards();
  console.log('\naegis-self-heal-and-d1-chunk-test: LULUS ' + passed + ' pemeriksaan.');
})().catch((err) => {
  console.error('aegis-self-heal-and-d1-chunk-test: GAGAL — ' + (err && err.stack ? err.stack : err));
  process.exit(1);
});
