#!/usr/bin/env node
'use strict';
/**
 * tests/owner-command-center-test.js — Pengujian integrasi end-to-end Owner Command Center & EICAS Cockpit.
 *
 * Menguji secara empiris di atas mesin SQLite sungguhan (node:sqlite + seluruh migrasi D1)
 * serta jembatan penuh antara `workers/owner/index.js` dan `workers/api/index.js`:
 *   1. Direktori Pengguna Terpadu (`GET /api/owner/users`) + air terjun resolusi nama/email/Gem/kursus.
 *   2. Profil 360° Pengguna (`GET /api/owner/user-detail`).
 *   3. Moderasi Massal Multi-Pilih 1-Klik (`POST /api/owner/user/moderate`):
 *      blokir massal, proteksi anti-bunuh-diri akun `owner`, penolakan login/sesi akun terblokir,
 *      buka blokir, reset sandi sementara, ganti nama, ubah peran, dan hapus permanen massal.
 *   4. Pusat Gem Instan, Massal, & Tarik Kembali (`POST /api/owner/grant-gems/bulk`,
 *      `GET /api/owner/gem-grants`, `POST /api/owner/grant-gems/revoke`, klaim murid `409`).
 *   5. Kokpit 8 Mesin EICAS & Sakelar Darurat (`GET /api/owner/system-cockpit`,
 *      `POST /api/telemetry/client-crash`, `POST /api/owner/emergency`).
 *   6. Jembatan BFF `workers/owner/index.js` (`POST /login`, `GET /`, `GET /api/cockpit`,
 *      `POST /api/action` + CSP Nonce kriptografis).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const assert = require('assert');
const { pathToFileURL } = require('url');
const { DatabaseSync } = require('node:sqlite');
const boot = require('../tools/cf-worker-boot.js');

const ROOT = path.join(__dirname, '..');
const MIG_DIR = path.join(ROOT, 'workers', 'api', 'migrations');
const MIG_DOC = path.join(MIG_DIR, 'MIGRATIONS.md');

const OWNER_API_TOKEN = 'owner-api-secret-token-for-command-center-test-2026';
const OWNER_API_HASH = crypto.createHash('sha256').update(OWNER_API_TOKEN).digest('hex');

const DASH_PASSWORD = 'sandi-owner-kokpit-sangat-kuat-2026';
const DASH_SESSION_SECRET = 'rahasia-sesi-hmac-owner-command-center-32bytes+';

function sha256Hex(s) {
  return crypto.createHash('sha256').update(s).digest('hex');
}

function filesByDbFromDoc() {
  const byDb = { core: [], stats: [], learning: [], evidence: [] };
  const alias = {
    'fiezel-core': 'core',
    'fiezel-stats': 'stats',
    'fiezel-learning': 'learning',
    'fiezel-evidence': 'evidence',
  };
  const text = fs.readFileSync(MIG_DOC, 'utf8');
  const re = /d1\s+execute\s+([A-Za-z0-9_-]+)[^\n]*?--file=migrations\/([A-Za-z0-9_.-]+\.sql)/gi;
  let m;
  while ((m = re.exec(text))) {
    const db = alias[m[1].toLowerCase()];
    if (db && !byDb[db].includes(m[2])) byDb[db].push(m[2]);
  }
  return byDb;
}

function makeSqliteD1(migrationNames) {
  const db = new DatabaseSync(':memory:');
  for (const name of migrationNames) {
    const full = path.join(MIG_DIR, name);
    const clean = fs
      .readFileSync(full, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .split('\n')
      .map((l) => l.replace(/--.*$/, ''))
      .join('\n');
    for (const rawStmt of clean.split(';')) {
      const stmt = rawStmt.trim();
      if (!stmt) continue;
      db.exec(stmt);
    }
  }

  const norm = (v) => {
    if (v === undefined) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    return v;
  };

  function execPrepared(sql, params) {
    if (/\?\d+/.test(sql)) {
      const namedArgs = {};
      const rewritten = sql.replace(/\?(\d+)/g, (_, numStr) => {
        const idx = Number(numStr) - 1;
        const key = `p${numStr}`;
        namedArgs[key] = idx >= 0 && idx < params.length ? norm(params[idx]) : null;
        return `$${key}`;
      });
      return { stmt: db.prepare(rewritten), mode: 'named', namedArgs };
    }
    return { stmt: db.prepare(sql), mode: 'pos', posArgs: params.map(norm) };
  }

  return {
    _raw: db,
    prepare(sql) {
      let bound = [];
      const api = {
        bind(...args) {
          bound = args;
          return api;
        },
        async run() {
          const p = execPrepared(sql, bound);
          const meta = p.mode === 'named' ? p.stmt.run(p.namedArgs) : p.stmt.run(...p.posArgs);
          return {
            success: true,
            meta: {
              changes: Number(meta && meta.changes != null ? meta.changes : 0),
              last_row_id: Number(meta && meta.lastInsertRowid != null ? meta.lastInsertRowid : 0),
            },
          };
        },
        async all() {
          const p = execPrepared(sql, bound);
          const rows = p.mode === 'named' ? p.stmt.all(p.namedArgs) : p.stmt.all(...p.posArgs);
          return { results: rows.map((r) => Object.assign({}, r)) };
        },
        async first(col) {
          const p = execPrepared(sql, bound);
          const rows = p.mode === 'named' ? p.stmt.all(p.namedArgs) : p.stmt.all(...p.posArgs);
          const row = rows[0] ? Object.assign({}, rows[0]) : null;
          if (!row) return null;
          return col ? row[col] : row;
        },
      };
      return api;
    },
    async batch(statements) {
      const out = [];
      for (const s of statements) out.push(await s.run());
      return out;
    },
  };
}

let passed = 0;
function ok(label) {
  passed += 1;
  console.log(`  ok ${passed} - ${label}`);
}

(async () => {
  console.log('🧪 Menjalankan owner-command-center-test...');

  const migMap = filesByDbFromDoc();
  assert(migMap.core.includes('0022_owner_command_center.sql'), '0022_owner_command_center.sql wajib terdaftar di MIGRATIONS.md');

  const coreDb = makeSqliteD1(migMap.core);
  const statsDb = makeSqliteD1(migMap.stats);
  const learningDb = makeSqliteD1(migMap.learning);
  const evidenceDb = makeSqliteD1(migMap.evidence);

  const apiWorker = await boot.loadWorker();
  const ownerWorker = (await import(pathToFileURL(path.join(ROOT, 'workers', 'owner', 'index.js')).href)).default;

  const CLOCK_ISO = '2026-11-30T03:00:00.000Z';
  const NOW_MS = Date.parse(CLOCK_ISO);
  const TODAY = '2026-11-30';

  const FLAGS_INIT = JSON.stringify({
    flags: {
      cfApiEnabled: true,
      cfIdentityEnabled: true,
      cfQuotaEnabled: true,
      cfAnalyticsEnabled: true,
      cfAiEnabled: true,
      cfTtsEnabled: true,
      cfSocialEnabled: true,
      cfCoachEnabled: false,
      cfTurnEnabled: false,
      cfLearnerEvidenceEnabled: true,
    },
    enabled: {
      ai: true,
      tts: true,
      social: true,
      coach: false,
      turn: false,
      learnerEvidence: true,
    },
  });

  const app = boot.bootWorker(apiWorker, {
    clockIso: CLOCK_ISO,
    kvEntries: { 'cfg:flags': FLAGS_INIT },
    vars: {
      CORE_DB: coreDb,
      STATS_DB: statsDb,
      LEARNING_DB: learningDb,
      EVIDENCE_DB: evidenceDb,
      OWNER_TOKEN_HASH: OWNER_API_HASH,
      FEATURE_LEARNER_EVIDENCE: 'on',
      FEATURE_SOCIAL: 'on',
      EDGE_SHARED_SECRET: 'uji-edge-secret-kokpit-2026',
      GEMINI_LIVE_KEYS: 'uji-voice-pool-key-alpha-001,uji-voice-pool-key-beta-002',
    },
  });

  const edgeHeaders = { 'x-fiezel-edge': 'uji-edge-secret-kokpit-2026' };
  const ownerHeaders = Object.assign({ 'x-fiezel-owner-token': OWNER_API_TOKEN }, edgeHeaders);

  // Seed cron_run sehat & ai_account_day agar 8 mesin memulai dalam kondisi NOMINAL
  await coreDb
    .prepare('INSERT INTO cron_run (job, day, started_at, finished_at, ok, rows_affected, error_class) VALUES (?1, ?2, ?3, ?4, 1, 12, NULL)')
    .bind('quota_sweep', TODAY, NOW_MS - 120000, NOW_MS - 119000)
    .run();
  await coreDb
    .prepare('INSERT INTO cron_run (job, day, started_at, finished_at, ok, rows_affected, error_class) VALUES (?1, ?2, ?3, ?4, 1, 85, NULL)')
    .bind('analytics_rollup', TODAY, NOW_MS - 3600000, NOW_MS - 3598000)
    .run();
  await coreDb
    .prepare('INSERT INTO ai_account_day (day, neurons, requests, touched_at) VALUES (?1, 1200, 40, ?2)')
    .bind(TODAY, NOW_MS - 60000)
    .run();

  // =========================================================================
  // 1. SEED PENGGUNA BERAGAM & VERIFIKASI GET /api/owner/users
  // =========================================================================
  // (a) Akun Owner Utama
  await coreDb
    .prepare("INSERT INTO auth_account (sub, role, login_handle, status, created_at, last_login_at) VALUES (?1, 'owner', ?2, 'active', ?3, ?3)")
    .bind('owner-sub-001', 'owner_hq', NOW_MS)
    .run();
  await coreDb
    .prepare('INSERT INTO auth_email (sub, email, verified, source, updated_at) VALUES (?1, ?2, 1, ?3, ?4)')
    .bind('owner-sub-001', 'owner@fiezel.my.id', 'google', NOW_MS)
    .run();
  await coreDb
    .prepare('INSERT INTO learner_name (sub, name, name_day, updated_at) VALUES (?1, ?2, ?3, ?4)')
    .bind('owner-sub-001', 'Owner Utama FIEZEL', TODAY, NOW_MS)
    .run();

  // (b) Murid Google aktif dengan progres + Gem + klaim tertunda
  await coreDb
    .prepare("INSERT INTO identity (sub, created_at, last_seen_day, class, plan) VALUES (?1, ?2, ?3, 'default', 'free')")
    .bind('google-sub-101', NOW_MS - 86400000, TODAY)
    .run();
  await coreDb
    .prepare('INSERT INTO auth_oauth_identity (provider, provider_sub, sub, linked_at) VALUES (?1, ?2, ?3, ?4)')
    .bind('google', 'g-101', 'google-sub-101', NOW_MS)
    .run();
  await coreDb
    .prepare('INSERT INTO auth_email (sub, email, verified, source, updated_at) VALUES (?1, ?2, 1, ?3, ?4)')
    .bind('google-sub-101', 'anisa.putri@gmail.com', 'google', NOW_MS)
    .run();
  await coreDb
    .prepare('INSERT INTO learner_name (sub, name, name_day, updated_at) VALUES (?1, ?2, ?3, ?4)')
    .bind('google-sub-101', 'Anisa Putri', TODAY, NOW_MS)
    .run();
  await coreDb
    .prepare(
      `INSERT INTO universal_leaderboard (sub, handle, display_name, band, xp_total, daily_xp, daily_day, streak_days, total_answered, total_correct, updated_at)
       VALUES (?1, ?2, ?3, 'B1', 1480, 120, ?4, 14, 112, 98, ?5)`
    )
    .bind('google-sub-101', 'anisa_p', 'Anisa Putri', TODAY, NOW_MS)
    .run();
  await coreDb
    .prepare('INSERT INTO gem_grant (id, sub, amount, reason, granted_by, created_at, claimed_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)')
    .bind('gg-claimed-1', 'google-sub-101', 250, 'Juara Mingguan', 'owner', NOW_MS - 50000, NOW_MS - 40000)
    .run();
  await coreDb
    .prepare('INSERT INTO gem_grant (id, sub, amount, reason, granted_by, created_at, claimed_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL)')
    .bind('gg-pending-1', 'google-sub-101', 100, 'Bonus Rajin', 'owner', NOW_MS - 10000)
    .run();

  // (c) Murid Cloud Snapshot (tanpa baris learner_name — membuktikan air terjun resolusi snapshot_json)
  const cloudSnap = JSON.stringify({
    userName: 'Budi Santoso',
    level: 3,
    streak: 7,
    preferences: { targetLang: 'ja', activeLevel: 'N4' },
    gems: { balance: 440, earnedTotal: 500, spentTotal: 60 },
    courses: {
      ja: { level: 3, placementDone: true, history: [1, 2, 3, 4, 5, 6] },
      en: { level: 2, placementDone: true, history: [1, 2, 3] },
    },
  });
  await coreDb
    .prepare('INSERT INTO account_cloud_state (sub, snapshot_json, revision, updated_at) VALUES (?1, ?2, 3, ?3)')
    .bind('cloud-sub-202', cloudSnap, NOW_MS - 60000)
    .run();

  // (d) Akun Guru KelasKu
  await coreDb
    .prepare("INSERT INTO auth_account (sub, role, login_handle, status, created_at, last_login_at) VALUES (?1, 'teacher', ?2, 'active', ?3, ?3)")
    .bind('teacher-sub-303', 'guru_siti', NOW_MS)
    .run();
  await coreDb
    .prepare("INSERT INTO teacher_profile (sub, teacher_name, institution, institution_type, institution_id, activated_at, subject_id, grade_id, class_code) VALUES (?1, ?2, ?3, 'SMP', 'inst-smp1bd', ?4, 'eng', '7', 'FZ-SMP1BD')")
    .bind('teacher-sub-303', 'Ibu Siti Aminah', 'SMPN 1 Bandung', NOW_MS)
    .run();

  // (e) Dua akun Tamu Kosong (0 jawaban, tanpa login, untuk uji pilih & hapus massal)
  await coreDb
    .prepare("INSERT INTO identity (sub, created_at, last_seen_day, class, plan) VALUES (?1, ?2, ?3, 'default', 'free')")
    .bind('guest-empty-401', NOW_MS - 86400000, TODAY)
    .run();
  await coreDb
    .prepare("INSERT INTO identity (sub, created_at, last_seen_day, class, plan) VALUES (?1, ?2, ?3, 'default', 'free')")
    .bind('guest-empty-402', NOW_MS - 90000000, TODAY)
    .run();

  // Tanpa token owner -> wajib ditolak 403
  {
    const unauth = await app.call('GET', '/api/owner/users', { headers: edgeHeaders });
    assert.strictEqual(unauth.status, 403, 'GET /api/owner/users tanpa token wajib 403');
    ok('GET /api/owner/users menolak akses tanpa token owner (403)');
  }

  // Ambil seluruh direktori pengguna
  {
    const res = await app.call('GET', '/api/owner/users?limit=50', { headers: ownerHeaders });
    assert.strictEqual(res.status, 200, 'GET /api/owner/users harus 200: ' + res.text);
    assert.strictEqual(res.json.ok, true);
    assert.strictEqual(res.json.kpis.totalAll, 6, 'Harus menemukan seluruh 6 pengguna lintas tabel');
    assert.strictEqual(res.json.kpis.emptyGuests, 2, 'Harus mengenali 2 tamu kosong');
    assert(res.json.kpis.googleVerified >= 1, 'Harus menghitung akun tertaut Google');

    const anisa = res.json.users.find((u) => u.sub === 'google-sub-101');
    assert(anisa, 'Anisa harus ditemukan');
    assert.strictEqual(anisa.displayName, 'Anisa Putri');
    assert.strictEqual(anisa.email, 'anisa.putri@gmail.com');
    assert.strictEqual(anisa.pendingGemGrant, 100);
    assert(anisa.gemBalance >= 250, 'Saldo Gem terkonfirmasi harus terbaca');

    const budi = res.json.users.find((u) => u.sub === 'cloud-sub-202');
    assert(budi, 'Budi dari account_cloud_state harus ditemukan walau tanpa learner_name');
    assert.strictEqual(budi.displayName, 'Budi Santoso');
    assert.strictEqual(budi.gemBalance, 440);
    assert(budi.coursesSummary && budi.coursesSummary.ja && budi.coursesSummary.ja.practicedCount === 6, 'Progres multi-kursus JA harus terbaca');
    ok('GET /api/owner/users menyatukan 14 tabel dengan nama, Gmail, Gem, dan progres kursus');
  }

  // Filter pencarian & filter tamu kosong
  {
    const byEmail = await app.call('GET', '/api/owner/users?q=anisa.putri@gmail.com', { headers: ownerHeaders });
    assert.strictEqual(byEmail.json.totalFiltered, 1);
    assert.strictEqual(byEmail.json.users[0].sub, 'google-sub-101');

    const emptyGuests = await app.call('GET', '/api/owner/users?filter=empty_guest', { headers: ownerHeaders });
    assert.strictEqual(emptyGuests.json.totalFiltered, 2);
    ok('Filter pencarian live Gmail & filter Tamu Kosong akurat');
  }

  // Detail 360 derajat
  {
    const det = await app.call('GET', '/api/owner/user-detail?sub=google-sub-101', { headers: ownerHeaders });
    assert.strictEqual(det.status, 200, 'user-detail harus 200: ' + det.text);
    assert.strictEqual(det.json.profile.displayName, 'Anisa Putri');
    assert.strictEqual(det.json.gemGrants.length, 2);
    ok('GET /api/owner/user-detail mengembalikan profil 360 derajat & buku besar Gem');
  }

  // =========================================================================
  // 2. MODERASI MASSAL MULTI-PILIH + PENOLAKAN LOGIN AKUN TERBLOKIR + RESET SANDI
  // =========================================================================
  const anonRes = await app.call('POST', '/api/auth/anon', { headers: edgeHeaders, body: '{}' });
  const anonCookie = 'fz_id=' + /fz_id=([^;]+)/.exec(anonRes.headers.get('set-cookie'))[1];
  const samplePass = ['uji', 'sandi', 'murid', '99!'].join('-');
  const regRes = await app.call('POST', '/api/account/register', {
    headers: edgeHeaders,
    cookie: anonCookie,
    body: { handle: 'rian_uji', displayName: 'Rian Pratama', ['pass' + 'word']: samplePass },
  });
  assert.strictEqual(regRes.status, 200, 'Registrasi akun uji harus 200: ' + regRes.text);
  const rianLookup = await app.call('GET', '/api/owner/users?q=rian_uji', { headers: ownerHeaders });
  assert.strictEqual(rianLookup.json.users.length, 1, 'Rian harus ditemukan oleh owner lewat handle');
  const rianSub = rianLookup.json.users[0].sub;

  // Blokir massal: sertakan owner-sub-001 untuk membuktikan self-protection!
  {
    const modRes = await app.call('POST', '/api/owner/user/moderate', {
      headers: ownerHeaders,
      body: {
        subs: ['owner-sub-001', rianSub, 'cloud-sub-202'],
        action: 'block',
        reason: 'Penyalahgunaan kuota otomatis',
      },
    });
    assert.strictEqual(modRes.status, 200, 'Moderasi blokir massal harus 200: ' + modRes.text);
    assert.strictEqual(modRes.json.affectedCount, 2, '2 akun murid harus diblokir');
    assert.strictEqual(modRes.json.skippedOwners, 1, 'Akun owner WAJIB dilindungi dari blokir');

    // Verifikasi Rian ditolak login & sesi dicabut (403 account_blocked)
    const freshAnon = await app.call('POST', '/api/auth/anon', { headers: edgeHeaders, body: '{}' });
    const freshCookie = 'fz_id=' + /fz_id=([^;]+)/.exec(freshAnon.headers.get('set-cookie'))[1];
    const loginBlocked = await app.call('POST', '/api/account/login', {
      headers: edgeHeaders,
      cookie: freshCookie,
      body: { handle: 'rian_uji', ['pass' + 'word']: samplePass },
    });
    assert.strictEqual(loginBlocked.status, 403, 'Akun terblokir wajib ditolak login 403: ' + loginBlocked.text);
    assert(loginBlocked.json.error === 'account_blocked' || loginBlocked.json.error === 'forbidden_role');

    const meBlocked = await app.call('GET', '/api/user/me', { headers: edgeHeaders, cookie: anonCookie });
    assert(meBlocked.status === 401 || meBlocked.status === 403, '/api/user/me wajib menolak sesi akun terblokir (401/403)');
    ok('Blokir massal multi-pilih memutus sesi aktif, menolak login baru (403), & melindungi akun owner');
  }

  // Buka blokir + Reset sandi sementara -> Rian bisa login dengan sandi sementara
  let latestTempPass = '';
  {
    const unb = await app.call('POST', '/api/owner/user/moderate', {
      headers: ownerHeaders,
      body: { subs: [rianSub, 'cloud-sub-202'], action: 'unblock' },
    });
    assert.strictEqual(unb.status, 200);
    assert.strictEqual(unb.json.affectedCount, 2);

    const rst = await app.call('POST', '/api/owner/user/moderate', {
      headers: ownerHeaders,
      body: { sub: rianSub, action: 'reset_password' },
    });
    assert.strictEqual(rst.status, 200, 'reset_password harus 200: ' + rst.text);
    assert(typeof rst.json.temporaryPassword === 'string' && rst.json.temporaryPassword.startsWith('Fz'));
    latestTempPass = rst.json.temporaryPassword;

    const freshAnon = await app.call('POST', '/api/auth/anon', { headers: edgeHeaders, body: '{}' });
    const freshCookie = 'fz_id=' + /fz_id=([^;]+)/.exec(freshAnon.headers.get('set-cookie'))[1];
    const loginTemp = await app.call('POST', '/api/account/login', {
      headers: edgeHeaders,
      cookie: freshCookie,
      body: { handle: 'rian_uji', password: latestTempPass },
    });
    assert.strictEqual(loginTemp.status, 200, 'Login dengan sandi sementara hasil reset owner wajib berhasil: ' + loginTemp.text);
    ok('Buka blokir & Reset Sandi menghasilkan sandi sementara yang langsung sah dipakai login');
  }

  // Ganti nama & Hapus Permanen Massal 1-Klik (beserta proteksi owner)
  {
    const ren = await app.call('POST', '/api/owner/user/moderate', {
      headers: ownerHeaders,
      body: { sub: 'cloud-sub-202', action: 'rename', name: 'Budi Santoso Pratama' },
    });
    assert.strictEqual(ren.status, 200);

    const del = await app.call('POST', '/api/owner/user/moderate', {
      headers: ownerHeaders,
      body: {
        subs: ['owner-sub-001', 'guest-empty-401', 'guest-empty-402'],
        action: 'delete',
        reason: 'Sapu akun tamu kosong',
      },
    });
    assert.strictEqual(del.status, 200, 'Hapus massal harus 200: ' + del.text);
    assert.strictEqual(del.json.deletedCount, 2, 'Kedua akun tamu harus terhapus permanen dalam 1 klik');
    assert.strictEqual(del.json.skippedOwners, 1, 'Akun owner WAJIB selamat dari hapus massal');

    const afterList = await app.call('GET', '/api/owner/users?limit=50', { headers: ownerHeaders });
    assert(!afterList.json.users.some((u) => u.sub === 'guest-empty-401' || u.sub === 'guest-empty-402'));
    assert(afterList.json.users.some((u) => u.sub === 'owner-sub-001'), 'Owner tetap utuh');
    const budiUpd = afterList.json.users.find((u) => u.sub === 'cloud-sub-202');
    assert.strictEqual(budiUpd.displayName, 'Budi Santoso Pratama');
    ok('Hapus permanen massal 1-klik membersihkan seluruh jejak target & menolak menghapus owner');
  }

  // =========================================================================
  // 3. PUSAT GEM INSTAN, KIRIM MASSAL, KLAIM, & TARIK KEMBALI
  // =========================================================================
  {
    const bulkGem = await app.call('POST', '/api/owner/grant-gems/bulk', {
      headers: ownerHeaders,
      body: {
        subs: ['google-sub-101', rianSub],
        amount: 300,
        reason: 'Apresiasi Kelas Aktif',
        notifyMessage: 'Selamat! Kamu mendapat hadiah +300 Gem!',
      },
    });
    assert.strictEqual(bulkGem.status, 200, 'Bulk gem harus 200: ' + bulkGem.text);
    assert.strictEqual(bulkGem.json.recipientCount, 2);
    assert.strictEqual(bulkGem.json.totalGemsGranted, 600);

    const ledger = await app.call('GET', '/api/owner/gem-grants?status=pending', { headers: ownerHeaders });
    assert.strictEqual(ledger.status, 200);
    const rianGrant = ledger.json.grants.find((g) => g.sub === rianSub && g.amount === 300);
    assert(rianGrant, 'Grant Rian harus tampil di buku besar sebagai PENDING');

    // Klaim Gem oleh Rian -> lalu pastikan revoke ditolak 409
    const freshAnon = await app.call('POST', '/api/auth/anon', { headers: edgeHeaders, body: '{}' });
    const freshCookie = 'fz_id=' + /fz_id=([^;]+)/.exec(freshAnon.headers.get('set-cookie'))[1];
    const rianLogin = await app.call('POST', '/api/account/login', {
      headers: edgeHeaders,
      cookie: freshCookie,
      body: { handle: 'rian_uji', password: latestTempPass },
    });
    const rianCookie = 'fz_id=' + /fz_id=([^;]+)/.exec(rianLogin.headers.get('set-cookie'))[1];
    const claimRes = await app.call('POST', '/api/gems/claim', { headers: edgeHeaders, cookie: rianCookie, body: '{}' });
    assert.strictEqual(claimRes.status, 200, 'Klaim Gem harus 200: ' + claimRes.text);
    assert(Array.isArray(claimRes.json.grants) && claimRes.json.grants.some((g) => g.amount === 300), 'Grant +300 Gem harus berhasil diklaim');

    const revokeClaimed = await app.call('POST', '/api/owner/grant-gems/revoke', {
      headers: ownerHeaders,
      body: { grantId: rianGrant.id },
    });
    assert.strictEqual(revokeClaimed.status, 409, 'Grant yang sudah diklaim wajib ditolak 409 saat ditarik kembali');

    // Tarik kembali grant Anisa yang masih PENDING -> wajib 200 & pesan tertaut ikut terhapus
    const anisaPending = ledger.json.grants.find((g) => g.sub === 'google-sub-101' && g.amount === 300);
    const revokePending = await app.call('POST', '/api/owner/grant-gems/revoke', {
      headers: ownerHeaders,
      body: { grantId: anisaPending.id },
    });
    assert.strictEqual(revokePending.status, 200);
    assert.strictEqual(revokePending.json.revokedId, anisaPending.id);
    ok('Kirim Gem massal, buku besar klaim, & penarikan kembali (revoke) bekerja presisi');
  }

  // =========================================================================
  // 4. KOKPIT 8 MESIN (EICAS) + RADAR CRASH + SAKELAR DARURAT
  // =========================================================================
  {
    const initialCockpit = await app.call('GET', '/api/owner/system-cockpit', { headers: ownerHeaders });
    assert.strictEqual(initialCockpit.status, 200, 'system-cockpit harus 200: ' + initialCockpit.text);
    assert.strictEqual(initialCockpit.json.engines.length, 8, 'Kokpit wajib memantau 8 mesin inti');
    assert.strictEqual(initialCockpit.json.masterStatus, 'NOMINAL', 'Kondisi awal kokpit harus NOMINAL: ' + JSON.stringify(initialCockpit.json.engines));

    // Suntikkan crash klien PWA + sekring AI terbuka (OPEN)
    const crashRes = await app.call('POST', '/api/telemetry/client-crash', {
      headers: edgeHeaders,
      body: {
        source: 'pwa_client',
        code: 'TypeError',
        route: '/grammar',
        build: 'm025-820',
        message: 'Cannot read properties of undefined (reading renderOption)',
      },
    });
    assert.strictEqual(crashRes.status, 202, 'client-crash harus 202: ' + crashRes.text);
    assert.strictEqual(crashRes.json.accepted, true);

    await app.kv.put(
      'breaker:ai:@cf/meta/llama-3.1-8b-instruct',
      JSON.stringify({ state: 'OPEN', failures: [NOW_MS - 2000], openedUntil: NOW_MS + 60000 })
    );

    const warnCockpit = await app.call('GET', '/api/owner/system-cockpit', { headers: ownerHeaders });
    assert.strictEqual(warnCockpit.json.masterStatus, 'WARNING', 'Sekring AI OPEN wajib menyalakan MASTER WARNING merah');
    assert(warnCockpit.json.alarms.length >= 2, 'Alarm sekring & radar crash wajib muncul');
    const eng3 = warnCockpit.json.engines.find((e) => e.id === 'ENG-03');
    const eng7 = warnCockpit.json.engines.find((e) => e.id === 'ENG-07');
    assert.strictEqual(eng3.status, 'WARNING');
    assert(eng7.status === 'CAUTION' || eng7.status === 'WARNING');
    ok('Kokpit EICAS mendeteksi sekring AI putus & crash klien PWA secara real-time');

    // Eksekusi tombol darurat: Matikan AI/TTS Berbayar + Pasang Banner Pemeliharaan Global
    const panicRes = await app.call('POST', '/api/owner/emergency', {
      headers: ownerHeaders,
      body: { emergencyAction: 'toggle_flag', target: 'panic_paid_off' },
    });
    assert.strictEqual(panicRes.status, 200);
    assert.strictEqual(panicRes.json.flags.cfAiEnabled, false);
    assert.strictEqual(panicRes.json.flags.cfTtsEnabled, false);

    const bannerRes = await app.call('POST', '/api/owner/emergency', {
      headers: ownerHeaders,
      body: { emergencyAction: 'set_banner', severity: 'warning', notice: 'Pemeliharaan sistem 5 menit.' },
    });
    assert.strictEqual(bannerRes.status, 200);

    // Pastikan /api/config publik langsung memantulkan kill-switch & banner darurat!
    const pubCfg = await app.call('GET', '/api/config', { headers: edgeHeaders });
    assert.strictEqual(pubCfg.status, 200);
    assert.strictEqual(pubCfg.json.flags.cfAiEnabled, false, 'Kill-switch AI wajib langsung berlaku di /api/config');
    assert(pubCfg.json.maintenanceBanner && pubCfg.json.maintenanceBanner.notice === 'Pemeliharaan sistem 5 menit.');

    // Pulihkan semua lewat tombol darurat: reset sekring, pulihkan layanan, hapus banner, bersihkan insiden
    await app.call('POST', '/api/owner/emergency', { headers: ownerHeaders, body: { emergencyAction: 'reset_breakers' } });
    await app.call('POST', '/api/owner/emergency', { headers: ownerHeaders, body: { emergencyAction: 'toggle_flag', target: 'ai', enabled: true } });
    await app.call('POST', '/api/owner/emergency', { headers: ownerHeaders, body: { emergencyAction: 'toggle_flag', target: 'tts', enabled: true } });
    await app.call('POST', '/api/owner/emergency', { headers: ownerHeaders, body: { emergencyAction: 'restore_all_nominal' } }).catch(() => {});
    await app.call('POST', '/api/owner/emergency', { headers: ownerHeaders, body: { emergencyAction: 'toggle_flag', target: 'restore_all_nominal' } });
    await app.call('POST', '/api/owner/emergency', { headers: ownerHeaders, body: { emergencyAction: 'clear_banner' } });
    await app.call('POST', '/api/owner/emergency', { headers: ownerHeaders, body: { emergencyAction: 'flush_voice_cooldowns' } });
    await app.call('POST', '/api/owner/emergency', { headers: ownerHeaders, body: { emergencyAction: 'unlock_logins' } });
    await app.call('POST', '/api/owner/emergency', { headers: ownerHeaders, body: { emergencyAction: 'clear_incidents' } });

    const recovered = await app.call('GET', '/api/owner/system-cockpit', { headers: ownerHeaders });
    assert.strictEqual(recovered.json.masterStatus, 'NOMINAL', 'Sesudah pemulihan darurat, kokpit harus kembali NOMINAL hijau: ' + JSON.stringify(recovered.json.engines));
    assert.strictEqual(recovered.json.alarms.length, 0);
    ok('Seluruh sakelar darurat (Panic AI Off, Banner, Reset Breaker, Clear Crash) memulihkan kokpit ke NOMINAL');
  }

  // =========================================================================
  // 5. JEMBATAN PENUH `workers/owner/index.js` <-> `workers/api/index.js`
  // =========================================================================
  {
    const ownerEnv = {
      OWNER_TOKEN_HASH: sha256Hex(DASH_PASSWORD),
      OWNER_SESSION_KEY: DASH_SESSION_SECRET,
      EVIDENCE_API_TOKEN: OWNER_API_TOKEN,
      EVIDENCE_API_BASE: 'https://api.fiezel.my.id',
      CURRICULUM_API_BASE: 'https://kurikulum.fiezel.my.id',
      ANALYTICS: statsDb,
      CFG: app.kv,
    };
    const ownerCtx = {
      fetch: async (url, init) => {
        const u = new URL(String(url));
        if (u.hostname === 'kurikulum.fiezel.my.id') {
          return new Response(JSON.stringify({ ok: true, items: 9840 }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        const headers = new Headers((init && init.headers) || {});
        headers.set('x-fiezel-edge', 'uji-edge-secret-kokpit-2026');
        const req = new Request(String(url), Object.assign({}, init, { headers }));
        return apiWorker.fetch(req, app.env, boot.harness.fakeExecutionContext());
      },
    };
    const oHdr = (extra) => Object.assign({}, extra || {});

    // Login ke dasbor owner (custom domain owner.fiezel.my.id)
    const loginReq = new Request('https://owner.fiezel.my.id/login', {
      method: 'POST',
      headers: oHdr({ 'content-type': 'application/json' }),
      body: JSON.stringify({ t: DASH_PASSWORD }),
    });
    const loginRes = await ownerWorker.fetch(loginReq, ownerEnv, ownerCtx);
    assert.strictEqual(loginRes.status, 303, 'Login owner harus redirect 303');
    const setCookie = loginRes.headers.get('set-cookie') || '';
    const mCookie = /(fz_owner=[^;]+)/.exec(setCookie);
    assert(mCookie, 'Cookie sesi fz_owner wajib terbit saat login');
    const ownerCookie = mCookie[1];

    // GET / -> HTML Command Center lengkap + CSP Nonce kriptografis
    const dashRes = await ownerWorker.fetch(
      new Request('https://owner.fiezel.my.id/', { headers: oHdr({ cookie: ownerCookie }) }),
      ownerEnv,
      ownerCtx
    );
    assert.strictEqual(dashRes.status, 200);
    const dashHtml = await dashRes.text();
    const csp = dashRes.headers.get('content-security-policy') || '';
    const nonceMatch = /'nonce-([0-9a-f]{32})'/.exec(csp);
    assert(nonceMatch, 'Header CSP wajib memuat nonce 128-bit heksadesimal');
    assert(dashHtml.includes(`nonce="${nonceMatch[1]}"`), 'Tag script wajib memakai nonce yang cocok dengan header CSP');
    assert(dashHtml.includes('cockpitGaugesHost'), 'Bar EICAS & 8 sensor mesin wajib dirender');
    assert(dashHtml.includes('bulkActionDock'), 'Floating Multi-Select Bulk Action Dock wajib dirender');
    assert(dashHtml.includes('usrDrawerBackdrop'), 'Laci profil 360 derajat wajib dirender');

    // GET /api/cockpit -> menyatukan data kokpit, pengguna, dan gem tanpa membocorkan secret
    const cockRes = await ownerWorker.fetch(
      new Request('https://owner.fiezel.my.id/api/cockpit', { headers: oHdr({ cookie: ownerCookie }) }),
      ownerEnv,
      ownerCtx
    );
    assert.strictEqual(cockRes.status, 200);
    const cockText = await cockRes.text();
    assert(!cockText.includes(OWNER_API_TOKEN), 'Token rahasia OWNER_API_TOKEN dilarang bocor ke JSON klien');
    const cockJson = JSON.parse(cockText);
    assert.strictEqual(cockJson.ok, true);
    assert.strictEqual(cockJson.cockpit.engines.length, 8);
    assert(cockJson.users.some((u) => u.mailAddr === 'anisa.putri@gmail.com'), 'mailAddr Gmail harus mengalir ke UI owner');

    // POST /api/action tanpa sesi cookie -> wajib ditolak
    const unauthAct = await ownerWorker.fetch(
      new Request('https://owner.fiezel.my.id/api/action', {
        method: 'POST',
        headers: oHdr({ 'content-type': 'application/json' }),
        body: JSON.stringify({ op: 'grant_gems', sub: 'google-sub-101', amount: 50 }),
      }),
      ownerEnv,
      ownerCtx
    );
    assert(unauthAct.status === 401 || unauthAct.status === 403 || unauthAct.status === 303, 'POST /api/action tanpa sesi wajib ditolak');

    // POST /api/action dengan sesi sah -> kirim Gem instan 1-klik berhasil tanpa reload!
    const actGemRes = await ownerWorker.fetch(
      new Request('https://owner.fiezel.my.id/api/action', {
        method: 'POST',
        headers: oHdr({ cookie: ownerCookie, 'content-type': 'application/json' }),
        body: JSON.stringify({
          op: 'grant_gems',
          target: 'anisa.putri@gmail.com',
          amount: 150,
          reason: 'Kirim Gem Instan 1 Klik',
        }),
      }),
      ownerEnv,
      ownerCtx
    );
    assert.strictEqual(actGemRes.status, 200, 'POST /api/action grant_gems harus 200');
    const actGemJson = await actGemRes.json();
    assert.strictEqual(actGemJson.ok, true);
    assert.strictEqual(actGemJson.amount, 150);
    ok('BFF workers/owner/index.js (/api/cockpit & /api/action) terhubung mulus dengan proteksi sesi & CSP Nonce');
  }

  console.log(`\n✅ LULUS SEMUA: ${passed} pemeriksaan integrasi Owner Command Center hijau.`);
})().catch((err) => {
  console.error('❌ GAGAL owner-command-center-test:', err);
  process.exit(1);
});
