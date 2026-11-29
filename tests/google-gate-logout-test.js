'use strict';
/**
 * tests/google-gate-logout-test.js
 *
 * Verifikasi deterministik sistem 2-tier Akun FIEZEL vs Login Google (Gmail),
 * sinkronisasi D1 `routeAuthSession`, rotasi sesi `routeAccountLogout` untuk Google-only,
 * serta gerbang kuota `FiezelGoogleGate` (0x masukan, 3x latihan, 60s Kawan Bicara).
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..');

function makeStorage(seed = {}) {
  const m = new Map(Object.entries(seed));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    clear: () => { m.clear(); }
  };
}

function makeMiniDom() {
  const nodesById = new Map();
  function makeEl(tag) {
    const attrs = new Map();
    const classes = new Set();
    const listeners = {};
    const el = {
      tagName: String(tag || 'div').toUpperCase(),
      id: '',
      className: '',
      innerHTML: '',
      textContent: '',
      parentNode: null,
      children: [],
      classList: {
        add: (...cs) => cs.forEach((c) => classes.add(c)),
        remove: (...cs) => cs.forEach((c) => classes.delete(c)),
        contains: (c) => classes.has(c)
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id') {
          el.id = String(v);
          nodesById.set(el.id, el);
        }
      },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      appendChild(child) {
        child.parentNode = el;
        el.children.push(child);
        if (child.id) nodesById.set(child.id, child);
        return child;
      },
      removeChild(child) {
        el.children = el.children.filter((x) => x !== child);
        if (child.id && nodesById.get(child.id) === child) nodesById.delete(child.id);
        child.parentNode = null;
        return child;
      },
      addEventListener(ev, fn) { listeners[ev] = fn; },
      querySelector() { return null; },
      closest() { return null; }
    };
    return el;
  }
  const body = makeEl('body');
  const document = {
    body,
    createElement: makeEl,
    getElementById: (id) => nodesById.get(id) || null
  };
  return { document, nodesById };
}

function makeMockD1(seed = {}) {
  const accounts = new Map(Object.entries(seed.accounts || {}));
  const oauth = new Map(Object.entries(seed.oauth || {}));
  const deletedSessions = [];
  return {
    deletedSessions,
    prepare(sql) {
      return {
        _args: [],
        bind(...args) { this._args = args; return this; },
        async run() {
          if (/DELETE FROM auth_session/i.test(sql)) {
            deletedSessions.push(this._args[0]);
          }
          return { success: true };
        },
        async first() {
          if (/FROM auth_account WHERE sub = \?1/i.test(sql)) {
            return accounts.get(this._args[0]) || null;
          }
          if (/FROM auth_oauth_identity WHERE sub = \?1 AND provider = \?2/i.test(sql)) {
            return oauth.get(`${this._args[0]}:${this._args[1]}`) || null;
          }
          return null;
        },
        async all() { return { results: [] }; }
      };
    }
  };
}

(async () => {
  let passed = 0;
  function ok(cond, msg) {
    assert.ok(cond, msg);
    passed++;
  }

  // 1. Unit Test FiezelGoogleGate (0x Masukan, 3x Latihan, 60s Kawan Bicara, Upgrade Google)
  const { document, nodesById } = makeMiniDom();
  const localStorage = makeStorage({
    'fiezel-auth-v1': JSON.stringify({ v: 1, signedIn: true, at: Date.now(), role: 'murid', via: 'akun' })
  });
  let googleEmail = '';
  let activatedVault = '';
  const win = {
    document,
    localStorage,
    location: { hostname: 'localhost', search: '?fz_real_auth=1' },
    navigator: { webdriver: false },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Date,
    Math,
    JSON,
    Object,
    String,
    Number,
    Boolean,
    state: { view: 'home' },
    FiezelAccount: {
      signedIn: () => true,
      state: () => ({ handle: 'budi_fiezel', role: 'learner' })
    },
    FiezelGoogle: {
      available: () => false,
      rememberedEmail: () => googleEmail
    },
    FiezelAuthScreen: {
      readSession: () => JSON.parse(localStorage.getItem('fiezel-auth-v1') || 'null'),
      saveSession: (_r, d) => {
        localStorage.setItem('fiezel-auth-v1', JSON.stringify({
          v: 1, signedIn: true, at: Date.now(), role: d.role || 'murid', via: d.via || 'akun'
        }));
      }
    },
    activateAccountState: (id) => { activatedVault = id; },
    save: () => {}
  };
  win.self = win;
  win.window = win;
  vm.createContext(win);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'features/auth/fiezel-google-gate.js'), 'utf8'), win);

  const G = win.FiezelGoogleGate;
  ok(G && G.MAX_PRACTICE_SESSIONS === 3 && G.MAX_VOICE_TRIAL_MS === 60000, 'Konstanta kuota tepat 3 latihan & 60 detik');
  ok(G.isTrialGated() === true && G.isGoogleVerified() === false, 'Akun FIEZEL wajib berada pada mode coba');

  // 1a. Kirim Masukan -> 0 percobaan, langsung buka Pop-up Google
  let feedbackOpened = false;
  const fbAllowed1 = G.guardFeedback(() => { feedbackOpened = true; });
  ok(fbAllowed1 === false && feedbackOpened === false, 'Masukan dari Akun FIEZEL tanpa Gmail wajib ditahan');
  const modalFb = nodesById.get('fzGoogleGateOverlay');
  ok(modalFb && modalFb.getAttribute('data-gate-reason') === 'feedback', 'Pop-up Google muncul dengan alasan feedback');
  G.closePopup();

  // 1b. Placement test dikecualikan dari kuota 3 sesi
  ok(G.guardPracticeSession({ placement: true }, () => {}) === true, 'Tes penempatan onboarding tidak memakan kuota');
  assert.strictEqual(G.getTrialSummary().practiceUsed, 0);

  // 1c. Sesi latihan 1, 2, 3 diizinkan; sesi ke-4 ditahan & memunculkan Pop-up Google
  ok(G.guardPracticeSession({ type: 'grammar' }, () => {}) === true, 'Sesi latihan ke-1 diizinkan');
  ok(G.guardPracticeSession({ type: 'vocab' }, () => {}) === true, 'Sesi latihan ke-2 diizinkan');
  ok(G.guardPracticeSession({ type: 'reading' }, () => {}) === true, 'Sesi latihan ke-3 diizinkan');
  assert.strictEqual(G.getTrialSummary().practiceRemaining, 0);

  let retried4th = false;
  ok(G.guardPracticeSession({ type: 'grammar' }, () => { retried4th = true; }) === false, 'Sesi latihan ke-4 wajib ditahan');
  const modalPrac = nodesById.get('fzGoogleGateOverlay');
  ok(modalPrac && modalPrac.getAttribute('data-gate-reason') === 'practice', 'Pop-up Google muncul dengan alasan practice');
  G.closePopup();

  // 1d. Kawan Bicara: diizinkan saat < 60 dtk, ditahan saat kuota 60.000 ms habis
  win.state.view = 'chat';
  ok(G.guardVoiceStart(() => {}) === true, 'Kawan Bicara mulai sesi coba 1 menit');
  ok(nodesById.get('fzVoiceTrialCountdownPill') !== null, 'Indikator hitung mundur Kawan Bicara muncul');
  G.stopVoiceTimer();
  localStorage.setItem('fz.trial.quota.v1:h:budi_fiezel', JSON.stringify({
    practiceCount: 3,
    voiceUsedMs: 60000,
    updatedAt: Date.now()
  }));
  ok(G.guardVoiceStart(() => {}) === false, 'Setelah 60 detik habis, Kawan Bicara wajib ditahan');
  const modalVoice = nodesById.get('fzGoogleGateOverlay');
  ok(modalVoice && modalVoice.getAttribute('data-gate-reason') === 'voice', 'Pop-up Google muncul dengan alasan voice');

  // 1e. Upgrade ke Google via Pop-up -> migrasi vault tanpa hilang & semua fitur terbuka!
  await G.finalizeGoogleUpgrade('budi.santoso@gmail.com', () => { retried4th = true; });
  googleEmail = localStorage.getItem('fz.google.email') || '';
  await new Promise((r) => setTimeout(r, 150));
  ok(G.isGoogleVerified() === true && G.isTrialGated() === false, 'Setelah taut Google, status terverifikasi penuh');
  ok(activatedVault === 'g_budi_santoso_gmail_com', 'Vault Google diaktifkan untuk migrasi progres 3 sesi');
  ok(retried4th === true, 'Callback lanjutan sesudah login Google dipanggil otomatis');
  ok(G.guardFeedback(() => { feedbackOpened = true; }) === true && feedbackOpened === false, 'Masukan kini langsung diizinkan tanpa rekursi ganda');
  ok(G.guardPracticeSession({ type: 'grammar' }, () => {}) === true, 'Sesi latihan ke-4+ kini terbuka tanpa batas');
  ok(G.guardVoiceStart(() => {}) === true, 'Kawan Bicara kini terbuka tanpa batas waktu');

  // 2. Worker D1: routeAuthSession mengakui upgrade Google pada murid Akun FIEZEL & menjaga peran Guru
  const googleRouteMod = await import(pathToFileURL(path.join(ROOT, 'workers/api/route-auth-google.js')).href);
  const d1Upgrade = makeMockD1({
    accounts: {
      sub_murid_1: { sub: 'sub_murid_1', role: 'learner', login_handle: 'budi_fiezel', status: 'active' },
      sub_guru_1: { sub: 'sub_guru_1', role: 'teacher', login_handle: 'pak_guru', status: 'active' },
      sub_susp_1: { sub: 'sub_susp_1', role: 'learner', login_handle: 'akun_beku', status: 'suspended' }
    },
    oauth: {
      'sub_murid_1:google': { provider_sub: 'google_uid_999' },
      'sub_susp_1:google': { provider_sub: 'google_uid_000' }
    }
  });

  const resUpgraded = await googleRouteMod.routeAuthSession({
    identity: { verified: true, sub: 'sub_murid_1' },
    env: { CORE_DB: d1Upgrade },
    corsHeaders: {}
  });
  const bodyUpgraded = await resUpgraded.json();
  assert.deepStrictEqual(bodyUpgraded, { ok: true, signedIn: true, via: 'google', role: 'murid' },
    'Murid Akun FIEZEL yang menautkan Google wajib terbaca via: google di /api/auth/session');
  passed++;

  const resGuru = await googleRouteMod.routeAuthSession({
    identity: { verified: true, sub: 'sub_guru_1' },
    env: { CORE_DB: d1Upgrade },
    corsHeaders: {}
  });
  const bodyGuru = await resGuru.json();
  assert.deepStrictEqual(bodyGuru, { ok: true, signedIn: true, via: 'akun', role: 'guru' },
    'Akun Guru aktif tetap mempertahankan role: guru');
  passed++;

  const resSusp = await googleRouteMod.routeAuthSession({
    identity: { verified: true, sub: 'sub_susp_1' },
    env: { CORE_DB: d1Upgrade },
    corsHeaders: {}
  });
  const bodySusp = await resSusp.json();
  assert.strictEqual(bodySusp.signedIn, false, 'Akun suspended tetap ditolak meskipun punya tautan OAuth');
  passed++;

  // 3. Worker D1: routeAccountLogout berhasil me-logout & merotasi cookie untuk pengguna Google-only (tanpa baris auth_account)
  const accountRouteMod = await import(pathToFileURL(path.join(ROOT, 'workers/api/route-account.js')).href);
  const logoutHandler = accountRouteMod.ROUTES.find(([m, p]) => m === 'POST' && p === '/api/account/logout')[2];
  const d1GoogleOnly = makeMockD1({
    accounts: {},
    oauth: { 'sub_google_only:google': { provider_sub: 'google_uid_123' } }
  });
  const ctxLogout = {
    request: new Request('https://api.fiezel.my.id/api/account/logout', { method: 'POST' }),
    identity: { verified: true, sub: 'sub_google_only' },
    cookies: [],
    env: {
      CORE_DB: d1GoogleOnly,
      SESSION_HMAC_KEY_CURRENT: 'test-signing-secret-for-logout-rotation-32b'
    },
    now: Date.now(),
    corsHeaders: {}
  };
  const resLogout = await logoutHandler(ctxLogout);
  assert.strictEqual(resLogout.status, 200, 'Logout pengguna Google-only tidak boleh ditolak 401 oleh roleGate');
  ok(ctxLogout.cookies.some((c) => c.includes('fz_id=')) && ctxLogout.identity.sub !== 'sub_google_only',
    'Logout pengguna Google-only wajib menerbitkan cookie fz_id anonim baru dengan sub baru');

  console.log(`google-gate-logout-test: ${passed} assertions PASSED`);
})().catch((err) => {
  console.error('google-gate-logout-test FAILED:', err);
  process.exit(1);
});
