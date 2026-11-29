#!/usr/bin/env node
/**
 * tests/scholarship-radar-test.js — GERBANG KONTRAK RADAR BEASISWA SMA (Kelas 10–11).
 *
 * Menguji secara deterministik (nol jaringan):
 *   1. Keselarasan katalog Worker (`workers/api/scholarships/scholarship-catalog.js`)
 *      dengan seed offline PWA (`content/scholarships-sma-v1.json`).
 *   2. Kalkulator batas tanggal lahir & kelayakan (`evaluateEligibility`) untuk aturan
 *      Visa J-1 KL-YES/FLEX, UWC (16–19 thn), TechGirls (khusus siswi), dan BIM (Kelas 11).
 *   3. Eksekusi langsung rute Cloudflare Worker `/api/scholarships/feed` &
 *      `/api/owner/scholarships/sync` beserta perlindungan anti-bot/CAPTCHA tanpa bypass.
 *   4. Jembatan `FiezelAcademicReadiness` tetap menjaga `scorePrediction === false`.
 *   5. Deduplikasi notifikasi `FiezelInbox` (anti-spam lintas penyegaran).
 *   6. Keselarasan kunci 1:1 `beasiswa.*` antara `copy-id-feat-a.js` dan `copy-th-feat-a.js`.
 */
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

if (typeof globalThis.self === 'undefined') globalThis.self = globalThis;
globalThis.FiezelI18n = require(path.join(ROOT, 'features/i18n/fiezel-i18n.js'));
require(path.join(ROOT, 'features/i18n/copy-id-feat-a.js'));
const academic = require(path.join(ROOT, 'features/academic-readiness/fiezel-academic-readiness.js'));
globalThis.FiezelAcademicReadiness = academic;
const radar = require(path.join(ROOT, 'features/scholarship-radar/fiezel-scholarship-radar.js'));

const API_DIR = path.join(ROOT, 'workers', 'api');
const MODULE_CACHE = new Map();
const REL_SPEC = '(\\.\\.?\\/[A-Za-z0-9_.\\/-]+\\.js)';

function inlineWorkerModule(rawName, stack = []) {
  const name = String(rawName).replace(/\\/g, '/');
  if (MODULE_CACHE.has(name)) return MODULE_CACHE.get(name);
  if (stack.includes(name)) throw new Error('impor sirkular: ' + stack.concat(name).join(' -> '));
  const source = fs.readFileSync(path.join(API_DIR, name), 'utf8');
  const dir = path.posix.dirname(name);
  const resolveDep = (dep) => inlineWorkerModule(path.posix.normalize(path.posix.join(dir, dep)), stack.concat(name));
  const transformed = source.split('\n').map((line) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return line;
    return line
      .replace(new RegExp("(from\\s+')" + REL_SPEC + "(')", 'g'), (a, p, dep, s) => p + resolveDep(dep) + s)
      .replace(new RegExp("(import\\s*\\(\\s*')" + REL_SPEC + "('\\s*\\))", 'g'), (a, p, dep, s) => p + resolveDep(dep) + s)
      .replace(new RegExp("(^\\s*import\\s+')" + REL_SPEC + "(')", 'g'), (a, p, dep, s) => p + resolveDep(dep) + s);
  }).join('\n');
  const url = 'data:text/javascript;base64,' + Buffer.from(transformed, 'utf8').toString('base64');
  MODULE_CACHE.set(name, url);
  return url;
}

function memStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); }
  };
}

function fakeKv() {
  const map = new Map();
  return {
    map,
    async get(key, opts) {
      if (!map.has(key)) return null;
      const raw = map.get(key);
      return opts && opts.type === 'json' ? JSON.parse(raw) : raw;
    },
    async put(key, val) {
      map.set(key, String(val));
    }
  };
}

let failures = 0;
async function runTest(name, fn) {
  try {
    await fn();
    console.log('ok - ' + name);
  } catch (err) {
    failures += 1;
    console.error('FAIL - ' + name + '\n    ' + (err && err.stack ? err.stack : err));
  }
}

(async () => {
  const NOW_NOV_2026 = Date.parse('2026-11-27T05:00:00.000Z');
  const seed = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/scholarships-sma-v1.json'), 'utf8'));
  const catalogMod = await import(inlineWorkerModule('scholarships/scholarship-catalog.js'));
  const routeMod = await import(inlineWorkerModule('scholarships/route-scholarships.js'));

  await runTest('seed lokal dan katalog Worker sinkron 100% khusus SMA Kelas 10-11', () => {
    assert.strictEqual(seed.schema, catalogMod.SCHOLARSHIP_FEED_SCHEMA);
    assert.strictEqual(seed.items.length, catalogMod.SMA_SCHOLARSHIP_CATALOG.length);
    assert.ok(seed.items.length >= 8, 'minimal 8 program beasiswa SMA terkurasi');

    const seedIds = seed.items.map((x) => x.id).sort();
    const catIds = catalogMod.SMA_SCHOLARSHIP_CATALOG.map((x) => x.id).sort();
    assert.deepStrictEqual(seedIds, catIds);

    for (const item of seed.items) {
      assert.ok(/^https:\/\//.test(item.officialUrl), `officialUrl wajib HTTPS: ${item.id}`);
      assert.ok(Array.isArray(item.targetGrades) && item.targetGrades.length > 0, `targetGrades wajib ada: ${item.id}`);
      assert.ok(item.targetGrades.every((g) => g === 10 || g === 11 || g === 12), `hanya untuk jenjang SMA Kelas 10/11 atau Kelas 12 S1: ${item.id}`);
      assert.strictEqual(typeof item.requiresGapYear, 'boolean', `requiresGapYear wajib boolean: ${item.id}`);
    }
  });

  await runTest('jendela waktu deterministik membaca UWC & TechGirls sedang BUKA pada 27 Nov 2026', () => {
    const hydrated = radar.hydrateFeed(seed, NOW_NOV_2026);
    const byId = Object.fromEntries(hydrated.items.map((x) => [x.id, x]));
    assert.strictEqual(byId['uwc-id'].window.status, 'closing_soon', 'UWC tutup 30 Nov -> closing_soon pada 27 Nov');
    assert.strictEqual(byId['techgirls-usa'].window.status, 'open', 'TechGirls tutup 12 Des -> open pada 27 Nov');
    assert.strictEqual(byId['seaylp-usa'].window.status, 'opening_soon', 'SEAYLP buka 10 Des -> opening_soon pada 27 Nov');
  });

  await runTest('evaluasi kelayakan usia, kelas, dan gender bekerja presisi', () => {
    const hydrated = radar.hydrateFeed(seed, NOW_NOV_2026);
    const byId = Object.fromEntries(hydrated.items.map((x) => [x.id, x]));

    // BIM hanya untuk Kelas 11: siswa Kelas 10 mendapat panduan persiapan Kelas 11
    const bimGrade10 = radar.evaluateEligibility(byId['bim-persiapan'], { grade: 10, birthYear: 2011, birthMonth: 5 });
    assert.strictEqual(bimGrade10.code, 'prep_grade_11');

    // TechGirls khusus siswi perempuan
    const tgMale = radar.evaluateEligibility(byId['techgirls-usa'], { grade: 10, birthYear: 2010, birthMonth: 6, gender: 'male' });
    assert.strictEqual(tgMale.code, 'gender_female_only');
    assert.strictEqual(tgMale.eligible, false);

    // KL-YES siklus berikutnya (tutup Okt 2027 -> rentang lahir 15 Jan 2011 s.d. 1 Agt 2012)
    const yesOk = radar.evaluateEligibility(byId['kl-yes-flex'], { grade: 11, birthYear: 2011, birthMonth: 5 });
    assert.strictEqual(yesOk.code, 'eligible_now');

    const yesBoundary = radar.evaluateEligibility(byId['kl-yes-flex'], { grade: 11, birthYear: 2011, birthMonth: 1 });
    assert.strictEqual(yesBoundary.code, 'verify_day', 'Januari 2011 memiliki batas tanggal 15 Jan -> verify_day');

    const yesTooOld = radar.evaluateEligibility(byId['kl-yes-flex'], { grade: 11, birthYear: 2009, birthMonth: 6 });
    assert.strictEqual(yesTooOld.code, 'age_exceeded');
    assert.strictEqual(yesTooOld.eligible, false);

    // Presisi tanggal lahir (birthDay) pada bulan batas KL-YES (15 Jan 2011)
    const yesExactPass = radar.evaluateEligibility(byId['kl-yes-flex'], { grade: 11, birthYear: 2011, birthMonth: 1, birthDay: 20 });
    assert.strictEqual(yesExactPass.code, 'eligible_now');
    const yesExactFail = radar.evaluateEligibility(byId['kl-yes-flex'], { grade: 11, birthYear: 2011, birthMonth: 1, birthDay: 10 });
    assert.strictEqual(yesExactFail.code, 'age_exceeded');

    // Audit 6 Parameter Sistematis (evaluateDetailedEligibility) + Tips Playbook
    const detailStrong = radar.evaluateDetailedEligibility(
      byId['kl-yes-flex'],
      { grade: 11, birthYear: 2011, birthMonth: 5, birthDay: 12, gpa: 88, trackRecord: 'osis_city', schoolType: 'regular', gender: 'female' },
      { snapshot: { domains: { reading: { attempts: 20, accuracy: 82, recentAccuracy: 85 }, grammar: { attempts: 20, accuracy: 80, recentAccuracy: 82 }, vocabulary: { attempts: 25, measured: 16, mastered: 12 } } }, academicModule: academic, now: NOW_NOV_2026 }
    );
    assert.strictEqual(detailStrong.totalPillars, 6);
    assert.strictEqual(detailStrong.hardEligible, true);
    assert.strictEqual(detailStrong.scorePrediction, false);
    assert.ok(detailStrong.score >= 85, 'profil kuat memenuhi seluruh parameter utama');

    const detailAccelFail = radar.evaluateDetailedEligibility(
      byId['kl-yes-flex'],
      { grade: 11, birthYear: 2011, birthMonth: 5, birthDay: 12, gpa: 90, trackRecord: 'osis_city', schoolType: 'accelerated' },
      { now: NOW_NOV_2026 }
    );
    assert.strictEqual(detailAccelFail.hardEligible, false, 'jalur akselerasi wajib terdeteksi gugur syarat mutlak pada KL-YES');
    assert.strictEqual(radar.TIPS_PLAYBOOK.length, 9, '9 modul Tips & Trik SMA + S1 + Mandarin tersedia');

    // Verifikasi Jalur Beasiswa S1 (Kelas 12 layak mendaftar, Kelas 10/11 masuk mode persiapan dini S1)
    const s1NusGrade12 = radar.evaluateDetailedEligibility(
      byId['asean-nus-ntu-s1'],
      { grade: 12, birthYear: 2008, birthMonth: 6, birthDay: 10, gpa: 90, trackRecord: 'osis_city', schoolType: 'regular' },
      { now: NOW_NOV_2026 }
    );
    assert.strictEqual(s1NusGrade12.hardEligible, true);
    assert.strictEqual(s1NusGrade12.elig.code, 'eligible_now');

    const s1CscMandarinGrade12 = radar.evaluateDetailedEligibility(
      byId['cgs-csc-s1'],
      { grade: 12, birthYear: 2008, birthMonth: 4, birthDay: 15, gpa: 86, trackRecord: 'osis_city', schoolType: 'regular' },
      { zhState: { vocab: { w1: {}, w2: {}, w3: {}, w4: {}, w5: {}, w6: {}, w7: {}, w8: {}, w9: {}, w10: {} }, grammar: { g1: {}, g2: {}, g3: {} } }, zhBktSkillsCount: 3, now: NOW_NOV_2026 }
    );
    assert.strictEqual(s1CscMandarinGrade12.hardEligible, true);
    assert.strictEqual(s1CscMandarinGrade12.bridge.track, 'zh');
    assert.strictEqual(s1CscMandarinGrade12.pillars[5].status, 'pass', 'bukti latihan HSK & BKT Mandarin memenuhi pilar ke-6');

    const s1MextGrade10 = radar.evaluateDetailedEligibility(
      byId['mext-gakubu-s1'],
      { grade: 10, birthYear: 2010, birthMonth: 5, gpa: 86 },
      { now: NOW_NOV_2026 }
    );
    assert.strictEqual(s1MextGrade10.hardEligible, true);
    assert.strictEqual(s1MextGrade10.elig.code, 'prep_s1', 'siswa Kelas 10 mendapat panduan persiapan dini S1');

    const smaExchangeGrade12 = radar.evaluateDetailedEligibility(
      byId['kl-yes-flex'],
      { grade: 12, birthYear: 2008, birthMonth: 6, gpa: 90 },
      { now: NOW_NOV_2026 }
    );
    assert.strictEqual(smaExchangeGrade12.hardEligible, false);
    assert.strictEqual(smaExchangeGrade12.elig.code, 'sma_only', 'siswa Kelas 12 diarahkan ke jalur S1 untuk pertukaran khusus Kelas 10-11');
  });

  await runTest('jembatan kesiapan akademik menjaga scorePrediction === false dan bebas klaim skor', () => {
    const hydrated = radar.hydrateFeed(seed, NOW_NOV_2026);
    const snapshot = {
      domains: {
        reading: { attempts: 20, accuracy: 78, recentAccuracy: 80 },
        grammar: { attempts: 18, accuracy: 75, recentAccuracy: 75 },
        vocabulary: { attempts: 25, measured: 15, mastered: 9 }
      }
    };
    for (const item of hydrated.items) {
      const bridge = radar.buildReadinessBridge(item, {
        snapshot,
        state: { kana: { a: { mastered: true }, i: { mastered: true } }, vocab: { w1: {} } },
        now: NOW_NOV_2026,
        academicModule: academic
      });
      assert.strictEqual(bridge.scorePrediction, false);
      const serialized = JSON.stringify(bridge);
      assert.ok(!/\bband\s*[4-9]|\bskor\s*\d{2,3}|\bscore\s*\d{2,3}/i.test(serialized), 'dilarang memprediksi skor ujian');
    }
  });

  await runTest('notifikasi FiezelInbox terdeduplikasi (anti-spam lintas sinkronisasi)', () => {
    const hydrated = radar.hydrateFeed(seed, NOW_NOV_2026);
    const st = memStorage();
    const pushed = [];
    const fakeInbox = {
      add(entry) {
        pushed.push(entry);
        return entry;
      }
    };
    const profile = { grade: 10, birthYear: 2010, birthMonth: 5, gender: 'female', noGapOnly: false };

    const firstRun = radar.reconcileInboxAlerts(hydrated.items, profile, fakeInbox, st, NOW_NOV_2026);
    assert.ok(firstRun.length >= 2, 'UWC, TechGirls, dan YYGS sedang buka pada 27 Nov 2026');

    const secondRun = radar.reconcileInboxAlerts(hydrated.items, profile, fakeInbox, st, NOW_NOV_2026 + 60000);
    assert.strictEqual(secondRun.length, 0, 'sinkronisasi ulang pada status siklus yang sama tidak boleh mengirim duplikat');
  });

  await runTest('Worker endpoint GET /api/scholarships/feed & sinkronisasi KV menghormati anti-bot dan token owner', async () => {
    const kv = fakeKv();
    const ownerSecret = 'rahasia-owner-radar-uji-2026';
    const ownerHash = crypto.createHash('sha256').update(ownerSecret).digest('hex');

    // 1. Sebelum cron berjalan (KV kosong) -> fallback catalog_seed tetap 200 & protocol 1.7
    const resSeed = await routeMod.handleGetScholarshipFeed({
      env: { CFG: kv, FEATURE_SCHOLARSHIPS: 'on' },
      now: NOW_NOV_2026,
      corsHeaders: { 'access-control-allow-origin': 'https://fiezel.my.id' }
    });
    assert.strictEqual(resSeed.status, 200);
    const bodySeed = await resSeed.json();
    assert.strictEqual(bodySeed.protocol, '1.7');
    assert.strictEqual(bodySeed.source, 'catalog_seed');
    assert.strictEqual(bodySeed.items.length, 24);
    assert.ok(Array.isArray(radar.DEFAULT_SOURCES) && radar.DEFAULT_SOURCES.length >= 22, 'minimal 22 website resmi legal SMA + S1 (EN, JA, ZH) siap dipilih murid');

    // 2. Parser anti-bot berhenti seketika saat mendeteksi Turnstile/CAPTCHA (nol bypass)
    const botParsed = routeMod.parseOfficialAnnouncementSignals('<html><title>Just a moment...</title><div class="cf-turnstile"></div></html>');
    assert.strictEqual(botParsed.blockedByBotGate, true);
    assert.strictEqual(botParsed.verifiedWindow, null);

    // 3. Sinkronisasi harian memperbarui jadwal katalog + MENEMUKAN OTOMATIS beasiswa SMA baru dari portal sumber
    const mockFetch = async (url) => {
      if (url.includes('uwc')) {
        return new Response('<html><body>Applications are now open from 1 November to 30 November 2026.</body></html>', { status: 200 });
      }
      if (url.includes('usembassy.gov')) {
        return new Response(`
          <html><body>
            <article>
              <h3><a href="https://id.usembassy.gov/youth-ambassadors-2027/">U.S.-ASEAN Youth Ambassadors High School Exchange 2027</a></h3>
              <p>Fully funded leadership exchange program for Indonesian SMA Grade 10 and Grade 11 students. Applications are open from 20 November 2026 to 15 January 2027.</p>
            </article>
            <article>
              <h3><a href="https://id.usembassy.gov/phd-research-fellowship/">Postdoctoral Research Grant</a></h3>
              <p>PhD only postdoctoral fellowship for university faculty.</p>
            </article>
          </body></html>
        `, { status: 200 });
      }
      return new Response('<html><body>Official scholarship portal information.</body></html>', { status: 200 });
    };
    const syncRes = await routeMod.runScholarshipRadarSync(
      { CFG: kv, SCHOLARSHIP_RADAR_SYNC: 'on' },
      NOW_NOV_2026,
      mockFetch
    );
    assert.strictEqual(syncRes.ok, true);
    assert.ok(syncRes.newlyDiscovered >= 1, 'wajib menemukan otomatis beasiswa SMA baru dari halaman sumber');
    assert.strictEqual(kv.map.size, 1, 'tetap menulis tepat 1 kunci KV gabungan per siklus harian');

    // 4. Sesudah KV terisi -> feed memuat 10 katalog + 1 beasiswa baru (PhD diabaikan)
    const resKv = await routeMod.handleGetScholarshipFeed({
      env: { CFG: kv, FEATURE_SCHOLARSHIPS: 'on' },
      now: NOW_NOV_2026,
      corsHeaders: {}
    });
    const bodyKv = await resKv.json();
    assert.strictEqual(bodyKv.source, 'cloudflare_kv');
    assert.strictEqual(bodyKv.items.length, 25, '24 katalog (13 SMA + 11 S1 lintas EN/JA/ZH) + 1 temuan baru Youth Ambassadors (tanpa PhD)');
    const discoveredYouth = bodyKv.items.find((x) => /Youth Ambassadors/i.test(x.title));
    assert.ok(discoveredYouth && discoveredYouth.isDiscovered === true, 'beasiswa baru ditandai isDiscovered');
    assert.strictEqual(discoveredYouth.window.closeDate, '2027-01-15');

    // 5. Endpoint POST /api/scholarships/inspect memindai website baru & menolak SSRF
    const ssrfRes = await routeMod.handleInspectScholarshipUrl({
      request: new Request('https://api.fiezel.my.id/api/scholarships/inspect', { method: 'POST' }),
      bodyText: JSON.stringify({ url: 'https://127.0.0.1/admin' }),
      env: { CFG: kv, FEATURE_SCHOLARSHIPS: 'on' },
      now: NOW_NOV_2026,
      corsHeaders: {}
    });
    assert.strictEqual(ssrfRes.status, 400, 'SSRF localhost/IP privat wajib ditolak 400');

    const inspectRes = await routeMod.handleInspectScholarshipUrl({
      request: new Request('https://api.fiezel.my.id/api/scholarships/inspect', { method: 'POST' }),
      bodyText: JSON.stringify({ url: 'https://asean-foundation.example.org/sma-fellowship-2027' }),
      env: { CFG: kv, FEATURE_SCHOLARSHIPS: 'on' },
      now: NOW_NOV_2026,
      corsHeaders: {},
      fetch: async () => new Response(`
        <html>
          <head>
            <meta property="og:title" content="ASEAN High School Digital Fellowship 2027" />
            <meta property="og:description" content="Fully funded short exchange for SMA Kelas 10 and Kelas 11 students. Deadline: 20 February 2027." />
          </head>
          <body><h1>ASEAN High School Digital Fellowship 2027</h1></body>
        </html>
      `, { status: 200 })
    });
    assert.strictEqual(inspectRes.status, 200);
    const inspectBody = await inspectRes.json();
    assert.strictEqual(inspectBody.scanStatus, 'discovered');
    assert.strictEqual(inspectBody.items.length, 1);
    assert.strictEqual(inspectBody.items[0].window.closeDate, '2027-02-20');

    // 6. Klien inspectAndAddWebsite menambahkan beasiswa baru dari website eksternal ke daftar lokal
    const clientSt = memStorage();
    const clientScan = await radar.inspectAndAddWebsite('https://asean-foundation.example.org/sma-fellowship-2027', {
      now: NOW_NOV_2026,
      storage: clientSt,
      apiBase: 'https://api.fiezel.my.id',
      fetch: async () => ({
        ok: true,
        json: async () => inspectBody
      })
    });
    assert.strictEqual(clientScan.ok, true);
    assert.strictEqual(clientScan.mode, 'discovered');
    const clientFeed = radar.loadCachedFeed(NOW_NOV_2026, clientSt);
    assert.ok(clientFeed.items.some((x) => /ASEAN High School Digital Fellowship/i.test(x.title)));

    // 7. Endpoint paksa sync Owner menolak tanpa token (403)
    const badSync = await routeMod.handleOwnerScholarshipSync({
      request: new Request('https://api.fiezel.my.id/api/owner/scholarships/sync', { method: 'POST' }),
      env: { CFG: kv, OWNER_TOKEN_HASH: ownerHash },
      now: NOW_NOV_2026,
      corsHeaders: {}
    });
    assert.strictEqual(badSync.status, 403);
  });

  await runTest('pasangan kunci lokalisasi beasiswa.* identik 1:1 di copy-id-feat-a.js dan copy-th-feat-a.js', () => {
    const srcId = fs.readFileSync(path.join(ROOT, 'features/i18n/copy-id-feat-a.js'), 'utf8');
    const srcTh = fs.readFileSync(path.join(ROOT, 'features/i18n/copy-th-feat-a.js'), 'utf8');
    const extractKeys = (src) => [...src.matchAll(/'(beasiswa\.[a-z0-9.-]+)'\s*:/g)].map((m) => m[1]).sort();
    const keysId = extractKeys(srcId);
    const keysTh = extractKeys(srcTh);
    assert.ok(keysId.length >= 90, `kunci beasiswa.* lengkap (${keysId.length})`);
    assert.deepStrictEqual(keysId, keysTh, 'kunci beasiswa.* wajib 1:1 antara ID dan TH');
  });

  await runTest('tab khusus Beasiswa terpasang di bottomnav dan dilepas dari kartu Beranda', () => {
    const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const appJs = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
    assert.ok(/data-testid="nav-scholarships"/.test(indexHtml), 'tab nav-scholarships wajib ada di index.html');
    assert.ok(/data-view="scholarships"/.test(indexHtml), 'tab ber-data-view scholarships wajib ada di bottomnav');
    assert.ok(/data-fz-icon="scholarship"/.test(indexHtml), 'ikon duotone scholarship wajib dipakai di bottomnav');
    assert.ok(!/home-scholarship-radar-card/.test(appJs), 'kartu beasiswa tidak boleh lagi ditumpuk di Beranda');
  });

  await runTest('integrasi Onboarding Step 3 menyinkronkan profil Kelas 10/11 & lahir ke Portal Beasiswa', () => {
    require(path.join(ROOT, 'features/i18n/copy-id-feat-b.js'));
    globalThis.FiezelPersonalJourney = require(path.join(ROOT, 'features/personal-journey/fiezel-personal-journey.js'));
    const onboarding = require(path.join(ROOT, 'features/onboarding/fiezel-onboarding.js'));
    const st = memStorage();

    // Markup Step 3 saat tujuan 'scholarship' dipilih menampilkan panel profil SMA
    const step3Html = onboarding.goalMarkup(
      { localStorage: st, FiezelPersonalJourney: globalThis.FiezelPersonalJourney },
      'scholarship',
      'B1',
      'en',
      { grade: 11, birthYear: 2010, birthMonth: 5 }
    );
    assert.ok(/data-testid="ob-scholarship-panel"/.test(step3Html), 'panel profil beasiswa wajib muncul saat tujuan Beasiswa dipilih');
    assert.ok(/data-ob-sch-grade="11"/.test(step3Html), 'pemilih Kelas 11 wajib tersedia di onboarding');
    assert.ok(/data-ob-sch-year="2010"/.test(step3Html), 'pemilih tahun lahir wajib tersedia di onboarding');

    // Penyelesaian onboarding menyinkronkan otomatis ke FiezelScholarshipRadar
    const env = {
      localStorage: st,
      FiezelPersonalJourney: globalThis.FiezelPersonalJourney,
      FiezelScholarshipRadar: radar
    };
    onboarding.markCompleted(env, {
      at: NOW_NOV_2026,
      via: 'finish',
      locale: 'id',
      name: 'Raka',
      goal: 'scholarship',
      level: 'B1',
      course: 'en',
      scholarshipProfile: { grade: 11, birthYear: 2010, birthMonth: 5 }
    });

    const storedObSch = onboarding.storedScholarshipProfile(env);
    assert.deepStrictEqual(storedObSch, { grade: 11, birthYear: 2010, birthMonth: 5 });

    const syncedProfile = radar.loadProfile(st);
    assert.strictEqual(syncedProfile.grade, 11);
    assert.strictEqual(syncedProfile.birthYear, 2010);
    assert.strictEqual(syncedProfile.birthMonth, 5);
    assert.strictEqual(syncedProfile.onboardingSynced, true);
    assert.strictEqual(syncedProfile.onboardingGoal, 'scholarship');
  });

  await runTest('jembatan belajar 3 bahasa (EN, JA, ZH) membaca slot lintas-bahasa, memindahkan kursus, & memasang banner Tab Latihan', async () => {
    const st = memStorage();
    st.setItem('fiezel-v4-state@ja', JSON.stringify({
      kana: { a: { mastered: true }, ka: { mastered: true }, sa: { mastered: true } },
      vocab: { k1: {}, k2: {} }
    }));
    st.setItem('fiezel-v4-state@zh', JSON.stringify({
      vocab: { hsk1: {}, hsk2: {}, hsk3: {}, hsk4: {} },
      grammar: { svo1: {}, svo2: {} }
    }));
    st.setItem('fiezel-bkt-v1@zh', JSON.stringify({
      skills: { zh_tone_recognition: { attempts: 5, pL: 0.72 }, zh_hanzi_recognition: { attempts: 4, pL: 0.65 } }
    }));

    const hydrated = radar.hydrateFeed(seed, NOW_NOV_2026);
    const byId = Object.fromEntries(hydrated.items.map((x) => [x.id, x]));

    // 1. Walau kursus aktif belum pindah, slot @ja dan @zh tetap terbaca akurat dengan scorePrediction === false
    const jaBridgeCross = radar.buildReadinessBridge(byId['mext-gakubu-s1'], { storage: st, now: NOW_NOV_2026 });
    assert.strictEqual(jaBridgeCross.track, 'ja');
    assert.strictEqual(jaBridgeCross.kanaCount, 3);
    assert.strictEqual(jaBridgeCross.vocabCount, 2);
    assert.strictEqual(jaBridgeCross.scorePrediction, false);

    const zhBridgeCross = radar.buildReadinessBridge(byId['cgs-csc-s1'], { storage: st, now: NOW_NOV_2026 });
    assert.strictEqual(zhBridgeCross.track, 'zh');
    assert.strictEqual(zhBridgeCross.vocabCount, 4);
    assert.strictEqual(zhBridgeCross.bktSkillsCount, 2);
    assert.strictEqual(zhBridgeCross.scorePrediction, false);

    // 2. Resep belajar 3 bahasa selalu aman terhadap permukaan bahasa
    const prescZh = radar.buildStudyPrescription(byId['cgs-csc-s1']);
    assert.strictEqual(prescZh.track, 'zh');
    assert.strictEqual(prescZh.secondaryTrack, 'en');
    assert.strictEqual(prescZh.steps.length, 3);
    assert.strictEqual(prescZh.steps[0].act, 'zh_pinyin');

    // 3. Banner Tab Latihan kosong sebelum ada target, dan tampil sesudah target dipasang
    globalThis.localStorage = st;
    assert.strictEqual(radar.activeStudyBannerMarkup(NOW_NOV_2026, st), '', 'sebelum target dipasang banner Latihan wajib kosong');

    let switchedTo = '';
    let navigatedTo = '';
    let pinyinOpened = false;
    globalThis.setTargetLangPreference = async (lang) => { switchedTo = lang; return true; };
    globalThis.activeTargetLang = () => switchedTo || 'en';
    globalThis.go = (view) => { navigatedTo = view; };
    globalThis.FiezelMandarinUI = { openPinyinModal: () => { pinyinOpened = true; } };

    await radar.triggerPracticeAction('zh_pinyin', 'zh', 'cgs-csc-s1');
    await new Promise((r) => setTimeout(r, 90));
    assert.strictEqual(switchedTo, 'zh', 'klik latihan beasiswa Mandarin wajib memanggil setTargetLangPreference("zh")');
    assert.strictEqual(navigatedTo, 'latihan', 'aksi modal Mandarin membuka hub latihan sebagai dasar');
    assert.strictEqual(pinyinOpened, true, 'Pelatih 4 Nada Pinyin terbuka otomatis');
    assert.strictEqual(radar.loadProfile(st).targetScholarshipId, 'cgs-csc-s1', 'targetScholarshipId tersimpan otomatis');

    const bannerHtml = radar.activeStudyBannerMarkup(NOW_NOV_2026, st);
    assert.ok(bannerHtml.includes('data-testid="sch-latihan-active-banner"'), 'banner Target Beasiswa Aktif tampil di Tab Latihan');
    assert.ok(bannerHtml.includes('Chinese Government Scholarship'), 'judul beasiswa target tampil di banner Latihan');
  });

  await runTest('audit otonom: deduplikasi subrequest, deteksi CAPTCHA 403 + kirim email Owner (anti-spam 7 hari), & akurasi S1/tanggal', async () => {
    const kv = fakeKv();
    const sentEmails = [];
    const ownerSecret = 'owner-alert-test-secret-2026';
    const ownerHash = crypto.createHash('sha256').update(ownerSecret).digest('hex');

    // Mock jaringan:
    // - globalscholars.yale.edu terkena Cloudflare Turnstile HTTP 403 (tanpa bypass!)
    // - campuchina.org mengumumkan beasiswa S1 Mandarin baru dengan tanggal JSON-LD
    // - uwc memuat kalimat arsip 2025 yang sudah lewat (wajib ditolak agar tidak merusak jadwal 2026/2027)
    let webFetchCalls = 0;
    const mockFetchDay1 = async (url, init) => {
      if (url === 'https://api.resend.com/emails') {
        sentEmails.push({ url, body: JSON.parse(init.body), auth: init.headers.authorization });
        return new Response(JSON.stringify({ id: 'email_01' }), { status: 200 });
      }
      webFetchCalls += 1;
      if (url.includes('globalscholars.yale.edu')) {
        return new Response('<html><head><title>Just a moment...</title></head><body><div class="cf-turnstile"></div></body></html>', {
          status: 403,
          headers: { 'cf-mitigated': 'challenge' }
        });
      }
      if (url.includes('campuschina.org')) {
        return new Response(`
          <html><body>
            <article>
              <h3><a href="https://www.campuschina.org/silk-road-s1-2027">Belt and Road Undergraduate Scholarship S1 2027</a></h3>
              <p>Full bachelor scholarship in China for international freshmen. Apply by Feb. 25, 2027.</p>
            </article>
          </body></html>
        `, { status: 200 });
      }
      if (url.includes('id.uwc.org')) {
        return new Response(`
          <html><body>
            <p>Archive: Last cohort closed on Deadline: 15 March 2025.</p>
            <p>Webinar registration is open for alumni.</p>
          </body></html>
        `, { status: 200 });
      }
      return new Response('<html><body>Official portal active.</body></html>', { status: 200 });
    };

    const envWithAlert = {
      CFG: kv,
      FEATURE_SCHOLARSHIPS: 'on',
      SCHOLARSHIP_RADAR_SYNC: 'on',
      OWNER_ALERT_EMAIL: 'owner@fiezel.my.id',
      RESEND_API_KEY: 're_dummy_test_1234567890abcdef',
      OWNER_TOKEN_HASH: ownerHash
    };

    // Hari ke-1: sinkronisasi berjalan hemat subrequest & mengirim 1 email notifikasi CAPTCHA ke Owner
    const resDay1 = await routeMod.runScholarshipRadarSync(envWithAlert, NOW_NOV_2026, mockFetchDay1);
    assert.strictEqual(resDay1.ok, true);
    assert.ok(webFetchCalls <= 30, `deduplikasi URL wajib menjaga fetch unik <= 30 di Plan Gratis (aktual: ${webFetchCalls})`);
    assert.strictEqual(sentEmails.length, 1, 'wajib mengirim tepat 1 email digest saat situs terkena CAPTCHA 403');
    assert.deepStrictEqual(sentEmails[0].body.to, ['owner@fiezel.my.id']);
    assert.ok(/Anti-Bot\/CAPTCHA/i.test(sentEmails[0].body.subject), 'subjek email menyebut kendala Anti-Bot/CAPTCHA');
    assert.ok(sentEmails[0].body.html.includes('globalscholars.yale.edu'), 'isi email memuat domain yang terblokir CAPTCHA');
    assert.strictEqual(resDay1.alertReport.sent, true);
    assert.strictEqual(resDay1.alertReport.botProtectedCount, 1);

    // Verifikasi akurasi hasil feed di KV:
    const feedRes = await routeMod.handleGetScholarshipFeed({ env: envWithAlert, now: NOW_NOV_2026, corsHeaders: {} });
    const feedBody = await feedRes.json();

    // (a) Sumber Mandarin wajib mempertahankan defaultTrack === 'zh'
    const cscSource = feedBody.sources.find((s) => s.domain === 'campuschina.org');
    assert.ok(cscSource && cscSource.defaultTrack === 'zh', 'defaultTrack sumber Mandarin tidak boleh berubah jadi en');

    // (b) Beasiswa S1 baru yang ditemukan otomatis terklasifikasi akurat sebagai degreeLevel === 's1' & targetGrades [12]
    const discoveredS1 = feedBody.items.find((x) => /Belt and Road Undergraduate/i.test(x.title));
    assert.ok(discoveredS1, 'beasiswa S1 Mandarin baru ditemukan otomatis');
    assert.strictEqual(discoveredS1.degreeLevel, 's1', 'wajib diklasifikasikan sebagai jenjang S1');
    assert.deepStrictEqual(discoveredS1.targetGrades, [12], 'wajib menargetkan Kelas 12 / calon S1');
    assert.strictEqual(discoveredS1.languageTrack, 'zh');
    assert.strictEqual(discoveredS1.window.closeDate, '2027-02-25', 'format bulan bertitik Feb. 25, 2027 terbaca presisi');

    // (c) Tanggal arsip 2025 pada UWC ditolak -> UWC tetap memakai jadwal aktif November 2026
    const uwcItem = feedBody.items.find((x) => x.id === 'uwc-id');
    assert.strictEqual(uwcItem.window.closeDate, '2026-11-30', 'tanggal arsip 2025 tidak boleh merusak siklus aktif 2026');
    assert.strictEqual(uwcItem.verification.liveSignal, null, 'webinar registration is open tidak boleh salah dibaca sebagai pembukaan beasiswa');

    // (d) YYGS yang terkena CAPTCHA tetap aman bagi murid (jadwal kanon utuh, status bot_protected)
    const yygsItem = feedBody.items.find((x) => x.id === 'yygs-yale');
    assert.strictEqual(yygsItem.verification.status, 'bot_protected');
    assert.strictEqual(yygsItem.window.closeDate, '2027-01-10', 'jadwal kanon YYGS tetap aman disajikan ke murid');

    // Hari ke-2 (+24 jam): situs yang terblokir masih persis sama -> anti-spam menahan duplikat email!
    const resDay2 = await routeMod.runScholarshipRadarSync(envWithAlert, NOW_NOV_2026 + 86400000, mockFetchDay1);
    assert.strictEqual(resDay2.alertReport.sent, false, 'anti-spam 7 hari wajib menahan email berulang untuk masalah yang sama');
    assert.strictEqual(resDay2.alertReport.status, 'cooldown_active');
    assert.strictEqual(sentEmails.length, 1);

    // Hari ke-3 (+48 jam): situs KEDUA (techgirlsglobal.org) ikut terkena CAPTCHA -> masalah BARU, email langsung terkirim!
    const mockFetchDay3 = async (url, init) => {
      if (url === 'https://api.resend.com/emails') {
        sentEmails.push({ url, body: JSON.parse(init.body) });
        return new Response(JSON.stringify({ id: 'email_02' }), { status: 200 });
      }
      if (url.includes('globalscholars.yale.edu') || url.includes('techgirlsglobal.org')) {
        return new Response('<html><body><div class="hcaptcha">Verify you are human</div></body></html>', { status: 403 });
      }
      return new Response('<html><body>Official portal active.</body></html>', { status: 200 });
    };
    const resDay3 = await routeMod.runScholarshipRadarSync(envWithAlert, NOW_NOV_2026 + 2 * 86400000, mockFetchDay3);
    assert.strictEqual(resDay3.alertReport.sent, true, 'situs baru terkena CAPTCHA wajib langsung mengirim email peringatan baru');
    assert.strictEqual(resDay3.alertReport.triggerReason, 'new_issue_detected');
    assert.strictEqual(sentEmails.length, 2);
    assert.ok(sentEmails[1].body.html.includes('techgirlsglobal.org'));

    // Uji Endpoint Tes Email Owner (/api/owner/scholarships/test-alert) + Webhook Gmail alternatif
    let webhookCalled = false;
    const testAlertRes = await routeMod.handleOwnerScholarshipTestAlert({
      request: new Request('https://api.fiezel.my.id/api/owner/scholarships/test-alert', {
        method: 'POST',
        headers: { 'x-fiezel-owner-token': ownerSecret }
      }),
      env: {
        OWNER_TOKEN_HASH: ownerHash,
        ALERT_WEBHOOK_URL: 'https://script.google.com/macros/s/dummy-webhook/exec',
        OWNER_ALERT_EMAIL: 'owner@fiezel.my.id'
      },
      now: NOW_NOV_2026,
      corsHeaders: {},
      fetch: async (url, init) => {
        webhookCalled = url.includes('script.google.com') && JSON.parse(init.body).to === 'owner@fiezel.my.id';
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
    });
    assert.strictEqual(testAlertRes.status, 200);
    const testAlertJson = await testAlertRes.json();
    assert.strictEqual(testAlertJson.ok, true);
    assert.strictEqual(testAlertJson.alertReport.provider, 'webhook');
    assert.strictEqual(webhookCalled, true, 'jalur alternatif Google Apps Script Webhook berfungsi penuh');
    assert.ok(!JSON.stringify(testAlertJson).includes('owner@fiezel.my.id'), 'respons API wajib bebas PII alamat email mentah');
  });

  if (failures > 0) {
    console.error(`\nGAGAL: ${failures} pengujian merah di scholarship-radar-test.js`);
    process.exit(1);
  }
  console.log('\nLULUS: seluruh kontrak Radar Beasiswa SMA hijau.');
})();
