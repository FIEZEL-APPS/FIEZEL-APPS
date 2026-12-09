'use strict';
/**
 * tests/exam-focus-guard-test.js — GERBANG: PENDETEKSI KELUAR LAYAR SAAT UJIAN.
 *
 * Yang dijaga berkas ini adalah satu janji: selama murid mengerjakan UJIAN dari guru,
 * meninggalkan layar (Home ditekan, pindah tab, pindah aplikasi) tercatat dan sampai ke
 * guru saat ujian masih berjalan. Rantainya diuji ujung ke ujung karena setiap mata
 * rantai bisa putus sendiri-sendiri tanpa satu pun error terlihat di layar murid:
 *
 *   1. inti murni  — features/class-hub/fiezel-focus-guard.js (masa tenggang, idempotensi,
 *      episode yang masih berjalan, ringkasan);
 *   2. klien       — class-hub memasang pendengar HANYA di mode 'ujian', menyimpan
 *      hitungannya di ui() (tahan muat ulang halaman), dan melapor pada tiap episode;
 *   3. transport   — learner-flow.recordAssignmentFocus -> assign.f pada class-report;
 *   4. gerbang server — class-sync-core menerima f = tiga bilangan dan menolak yang lain;
 *   5. sisi guru   — ingest menyimpan f, membangunkan kabar HANYA saat angkanya naik.
 *
 * Yang SENGAJA ikut diuji sebagai batas: latihan (mode 'latihan') tidak dipantau, dan
 * kepergian di bawah masa tenggang tidak dihitung. Keduanya keputusan produk, bukan
 * detail teknis — kalau seseorang melonggarkannya, gerbang ini harus merah.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const __fzRoot = path.join(__dirname, '..');
const ROOT = process.env.FIEZEL_ROOT || __fzRoot;
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const FG = require('../features/class-hub/fiezel-focus-guard.js');

const tests = [];
const test = (n, fn) => tests.push([n, fn]);

/* ---------------------------------------------------------------- 1 · inti murni --- */

test('guard: kepergian di bawah masa tenggang dibuang, di atasnya dihitung', () => {
  const s = FG.start('a1', 0);
  FG.leave(s, 1000, 'hidden');
  assert.strictEqual(FG.back(s, 1000 + FG.GRACE_MS - 1), null, 'gangguan sistem tidak dihitung');
  assert.strictEqual(s.n, 0);
  FG.leave(s, 5000, 'hidden');
  const ep = FG.back(s, 5000 + FG.GRACE_MS);
  assert.ok(ep && ep.ms === FG.GRACE_MS && ep.r === 'hidden');
  assert.strictEqual(s.n, 1);
  assert.strictEqual(s.episodes.length, 1);
});

test('guard: wajah hilang di bawah masa tenggang dibuang, di atasnya dicatat', () => {
  const s = FG.start('a1', 0);
  FG.leaveFace(s, 1000);
  assert.strictEqual(FG.backFace(s, 1000 + FG.FACE_GRACE_MS - 1), null, 'gerakan wajar di bawah masa tenggang tidak dicatat');
  assert.strictEqual(s.faceN, 0);
  FG.leaveFace(s, 5000);
  const ep = FG.backFace(s, 5000 + 15000);
  assert.ok(ep && ep.ms === 15000);
  assert.strictEqual(s.faceN, 1);
  const p = FG.payload(s, 25000);
  assert.deepStrictEqual(p, { n: 0, s: 0, x: 0, vn: 1, vs: 15, vx: 15 });
});

test('guard: blur + visibilitychange untuk satu kepergian hanya dihitung sekali', () => {
  const s = FG.start('a1', 0);
  FG.leave(s, 1000, 'blur');
  FG.leave(s, 1010, 'hidden');   // pasangan event yang sama, bukan kepergian kedua
  FG.back(s, 11000);
  assert.strictEqual(s.n, 1);
  assert.strictEqual(s.ms, 10000);
  assert.strictEqual(FG.back(s, 12000), null, 'kembali tanpa episode terbuka = tidak ada apa-apa');
});

test('guard: episode yang MASIH berjalan sudah masuk ringkasan (bagian realtime)', () => {
  const s = FG.start('a1', 0);
  FG.leave(s, 1000, 'hidden');
  const belum = FG.summary(s, 1000 + FG.GRACE_MS - 1);
  assert.strictEqual(belum.n, 0); assert.strictEqual(belum.away, true);
  const jalan = FG.summary(s, 41000);
  assert.strictEqual(jalan.n, 1);
  assert.strictEqual(jalan.ms, 40000);
  assert.deepStrictEqual(FG.payload(s, 41000), { n: 1, s: 40, x: 40 });
});

test('guard: restore mengembalikan hitungan setelah halaman dimuat ulang; bentuk asing ditolak', () => {
  const s = FG.start('a1', 0);
  FG.leave(s, 1000, 'hidden'); FG.back(s, 21000);
  const kembali = FG.restore(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(kembali.n, 1); assert.strictEqual(kembali.ms, 20000); assert.strictEqual(kembali.aid, 'a1');
  assert.strictEqual(FG.restore({ n: 9 }), null);
  assert.strictEqual(FG.restore(null), null);
});

test('guard: severity bersih / ringan / berat', () => {
  assert.strictEqual(FG.severity({ n: 0, ms: 0 }), 'bersih');
  assert.strictEqual(FG.severity({ n: 1, ms: 4000 }), 'ringan');
  assert.strictEqual(FG.severity({ n: 1, ms: 45000 }), 'berat');
  assert.strictEqual(FG.severity({ n: 3, ms: 6000 }), 'berat');
});

test('guard: modul murni — tanpa DOM, jaringan, penyimpanan, atau jam internal', () => {
  const src = read('features/class-hub/fiezel-focus-guard.js');
  // Komentar dibuang dulu: berkas ini MENYEBUT localStorage/DOM justru untuk menjelaskan
  // kenapa ia tidak menyentuhnya, dan penyebutan itu bukan pelanggaran.
  const body = src.slice(src.indexOf('function num(')).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  [/\bdocument\b/, /\bwindow\./, /localStorage/, /fetch\(/, /Date\.now\(/, /setTimeout\(/].forEach((re) => {
    assert.ok(!re.test(body), 'inti harus murni, melanggar: ' + re);
  });
});

/* ------------------------------------------------------- 2 · klien (class-hub DOM) --- */

test('class-hub: ujian dipantau ujung ke ujung; latihan TIDAK dipantau', () => {
  const store = {};
  globalThis.window = globalThis;
  globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
  const docHandlers = {}, winHandlers = {};
  globalThis.document = {
    visibilityState: 'visible',
    body: { classList: { add() {}, remove() {} } },
    getElementById: () => null,
    addEventListener(t, fn) { (docHandlers[t] = docHandlers[t] || []).push(fn); },
    removeEventListener(t, fn) { docHandlers[t] = (docHandlers[t] || []).filter((f) => f !== fn); }
  };
  globalThis.addEventListener = (t, fn) => { (winHandlers[t] = winHandlers[t] || []).push(fn); };
  globalThis.removeEventListener = (t, fn) => { winHandlers[t] = (winHandlers[t] || []).filter((f) => f !== fn); };
  globalThis.fetch = () => Promise.reject(new Error('offline'));
  globalThis.btoa = (s) => Buffer.from(s, 'binary').toString('base64');
  globalThis.atob = (s) => Buffer.from(s, 'base64').toString('binary');

  require('../features/learner-flow/fiezel-review-bank.js');
  require('../features/brain/fiezel-item-prior.js');
  require('../features/teacher/fiezel-teacher-store.js');
  require('../features/learner-flow/fiezel-learner-flow.js');
  require('../features/class-hub/fiezel-focus-guard.js');
  require('../features/class-hub/fiezel-braincore-review.js');
  require('../features/class-hub/fiezel-class-hub.js');
  const Hub = globalThis.FiezelClassHub, TS = globalThis.FiezelTeacherStore, LF = globalThis.FiezelLearnerFlow, Bank = globalThis.FiezelReviewBank;
  assert.ok(Hub && TS && LF && Bank && globalThis.FiezelFocusGuard);

  const mkEl = () => { const el = { innerHTML: '', _h: {}, addEventListener(t, fn) { (el._h[t] = el._h[t] || []).push(fn); }, querySelector: () => null, fire(t, target) { (el._h[t] || []).forEach((fn) => fn({ target, preventDefault() {} })); } }; return el; };
  const btn = (attrs) => { const b = { getAttribute: (k) => (k in attrs ? attrs[k] : null) }; b.closest = (sel) => (sel === '[data-ch]' ? b : null); return b; };
  const fire = (bag, type) => (bag[type] || []).slice().forEach((fn) => fn({}));
  const ids = Bank.pick('past_tense', 3, 7).map((x) => x.id);

  store['fiezel-onboarding-v1'] = JSON.stringify({ name: 'Ani', classCode: 'FZ-AB2C3D' });
  assert.ok(TS.acceptAssignmentPayload({ v: 1, t: 'assign', id: 'ujian-1', title: 'Ujian mini', skills: ['past_tense'], itemIds: ids, minutes: 5, from: 'Kelas 8A', cls: 'FZ-AB2C3D', mode: 'ujian', timer: 5 }));
  const sEl = mkEl(); const senv = { toast(t) { senv.last = t; }, go() {}, afterRender() {} };
  Hub.mountStudent(sEl, senv);
  Hub.openAssignment('ujian-1');
  assert.ok(sEl.innerHTML.includes('class-proctor-notice'), 'murid diberi tahu layar dipantau SEBELUM keluar');
  assert.ok(docHandlers.visibilitychange && docHandlers.visibilitychange.length, 'pendengar layar terpasang saat ujian');

  // Keluar layar 20 detik: hitungan naik, kabar terkirim, pita berubah jadi peringatan.
  const u = Hub._studentUi();
  globalThis.document.visibilityState = 'hidden';
  fire(docHandlers, 'visibilitychange');
  assert.ok(u.focus.awaySince, 'episode terbuka');
  u.focus.awaySince -= 20000;                       // 20 detik berlalu di luar layar
  globalThis.document.visibilityState = 'visible';
  fire(docHandlers, 'visibilitychange');
  assert.strictEqual(u.focus.n, 1);
  assert.ok(u.focus.ms >= 20000);
  assert.ok(/keluar dari layar ujian/i.test(String(senv.last || '')), 'murid diberi tahu catatannya terkirim');
  assert.ok(sEl.innerHTML.includes('class-proctor-warn'), 'pita berubah jadi catatan tercatat');
  const laporan = (LF._state().doneAssign || []).filter((x) => x.id === 'ujian-1')[0];
  assert.ok(laporan && laporan.f && laporan.f.n === 1 && laporan.f.s >= 20, 'assign.f siap dikirim ke guru: ' + JSON.stringify(laporan));

  // Muat ulang halaman di tengah ujian tidak menghapus jejak.
  const disimpan = JSON.parse(store['fiezel-class-hub-v1']);
  assert.ok(disimpan.focus && disimpan.focus.n === 1, 'hitungan ikut tersimpan ke localStorage');

  // Selesai mengerjakan: catatan ikut ke hasil akhir, pendengar dilepas.
  for (let i = 0; i < ids.length; i++) sEl.fire('click', btn({ 'data-ch': 'answer', 'data-i': '0' }));
  const hasil = (LF._state().doneAssign || []).filter((x) => x.id === 'ujian-1')[0];
  assert.ok(hasil && hasil.t === ids.length, 'hasil tercatat');
  assert.ok(hasil.f && hasil.f.n === 1, 'catatan keluar layar TIDAK hilang saat hasil menimpa entri');
  assert.ok(!docHandlers.visibilitychange.length, 'pendengar dilepas setelah ujian selesai');

  // ---- LATIHAN: tidak dipantau sama sekali ----------------------------------------------
  sEl.fire('click', btn({ 'data-ch': 'close-runner' }));
  assert.ok(TS.acceptAssignmentPayload({ v: 1, t: 'assign', id: 'latihan-1', title: 'Latihan', skills: ['past_tense'], itemIds: ids, minutes: 5, from: 'Kelas 8A', cls: 'FZ-AB2C3D', mode: 'latihan' }));
  Hub.openAssignment('latihan-1');
  assert.ok(!sEl.innerHTML.includes('class-proctor-notice'), 'latihan harian tidak berubah jadi pengawasan');
  assert.strictEqual(Hub._studentUi().focus, null);
  assert.ok(!docHandlers.visibilitychange.length, 'tidak ada pendengar layar di mode latihan');
});

/* ------------------------------------------------------------- 3 · gerbang server --- */

test('class-sync-core: f = tiga bilangan diterima; bentuk lain ditolak', async () => {
  const core = await import('../workers/api/teacher/class-sync-core.js');
  const now = Date.now();
  const base = { cls: 'FZ-AB2C3D', name: 'Ani', skills: { past_tense: { c: 2, t: 3 } } };
  const ok = core.normalizeReport(Object.assign({ assign: [{ id: 'ujian-1', s: 1, f: { n: 2, s: 95, x: 60 } }] }, base), now);
  assert.ok(ok.ok, JSON.stringify(ok));
  assert.deepStrictEqual(ok.report.assign[0].f, { n: 2, s: 95, x: 60 });
  const tanpaF = core.normalizeReport(Object.assign({ assign: [{ id: 'ujian-1', c: 3, t: 5 }] }, base), now);
  assert.ok(tanpaF.ok && tanpaF.report.assign[0].f === undefined, 'kompatibel mundur: klien lama tanpa f tetap diterima');
  [
    { n: 2, s: 10, x: 40 },                    // terlama > total = mustahil
    { n: -1, s: 10, x: 1 },
    { n: 2, s: 10 * 3600, x: 1 },              // di luar batas tertutup
    { n: 1, s: 10, x: 1, catatan: 'buka google' }, // teks bebas TIDAK boleh menyelinap
    'dua kali'
  ].forEach((f, i) => {
    if (i === 3) return; // field asing di dalam f cukup diabaikan; yang dijaga: ia tidak ikut tersimpan
    const r = core.normalizeReport(Object.assign({ assign: [{ id: 'ujian-1', f: f }] }, base), now);
    assert.ok(!r.ok && r.reason === 'bad_assign_focus', 'ditolak: ' + JSON.stringify(f));
  });
  const asing = core.normalizeReport(Object.assign({ assign: [{ id: 'ujian-1', f: { n: 1, s: 10, x: 1, catatan: 'buka google' } }] }, base), now);
  assert.ok(asing.ok && asing.report.assign[0].f.catatan === undefined, 'tanpa teks bebas: field asing tidak tersimpan');
  const visualF = core.normalizeReport(Object.assign({ assign: [{ id: 'ujian-1', s: 1, f: { n: 0, s: 0, x: 0, vn: 1, vs: 15, vx: 15 } }] }, base), now);
  assert.ok(visualF.ok, 'assign.f dengan visual vn/vs/vx diterima');
  assert.deepStrictEqual(visualF.report.assign[0].f, { n: 0, s: 0, x: 0, vn: 1, vs: 15, vx: 15 });
  const visualFx = core.normalizeReport(Object.assign({ fx: { k: 'assignment', n: 0, s: 0, x: 0, vn: 2, vs: 25, vx: 15 } }, base), now);
  assert.ok(visualFx.ok, 'body.fx dengan visual vn/vs/vx diterima');
  assert.deepStrictEqual(visualFx.report.fx, { k: 'assignment', n: 0, s: 0, x: 0, vn: 2, vs: 25, vx: 15 });
});

/* ------------------------------------------- 3b · kiriman yang ditolak server --- */

test('learner-flow: laporan yang ditolak server DIULANG, tidak hilang diam-diam', async () => {
  const LF = globalThis.FiezelLearnerFlow, TS = globalThis.FiezelTeacherStore;
  assert.ok(LF && TS, 'modul sudah dimuat oleh gerbang DOM-stub di atas');
  const asli = TS.reportToClass;
  let kiriman = 0;
  try {
    // Urutan yang menghasilkan keluhan nyata: murid membuka ujian (laporan #1), lalu keluar
    // layar beberapa detik kemudian — laporan #2 jatuh di bawah lantai 15 detik server (429).
    TS.reportToClass = function () { kiriman++; return Promise.resolve({ ok: false, status: 429, error: 'rate_limited' }); };
    LF.recordAssignmentFocus('ujian-1', { n: 1, s: 20, x: 20 });
    await new Promise((r) => setTimeout(r, 0));
    assert.strictEqual(kiriman, 1, 'percobaan pertama terkirim');
    const tunggu = LF._retryState();
    assert.ok(tunggu.pending, 'penolakan server menjadwalkan percobaan ulang');
    assert.ok(tunggu.delay >= 16000, 'jedanya di atas lantai server, bukan langsung menghujani: ' + tunggu.delay);

    TS.reportToClass = function () { kiriman++; return Promise.resolve({ ok: true }); };
    LF.pushToClass();
    await new Promise((r) => setTimeout(r, 0));
    assert.strictEqual(kiriman, 2);
    assert.ok(!LF._retryState().pending, 'kiriman yang berhasil menghentikan pengulangan');
  } finally { TS.reportToClass = asli; }
});

/* ----------------------------------------------------------------- 4 · sisi guru --- */

test('teacher store: f tersimpan per murid dan kabar hanya lahir saat angkanya naik', () => {
  const TS = globalThis.FiezelTeacherStore || require('../features/teacher/fiezel-teacher-store.js');
  const c = TS.normalizeClass({ id: 'c1', code: 'FZ-AB2C3D', name: 'Kelas 8A', level: 'A2', students: [TS.newStudent('Ani')], assignments: [] });
  const a = TS.buildAssignment({ title: 'Ujian mini', skills: ['past_tense'], itemIds: ['x1', 'x2'], mode: 'ujian' });
  c.assignments.push(a);
  const laporan = (f) => TS.parseLearnerPayload({ v: 1, name: 'Ani', at: Date.now(), skills: { past_tense: { c: 1, t: 2 } }, lessons: 1, cls: 'FZ-AB2C3D', assign: [{ id: a.id, s: 1, f: f }] });

  const r1 = TS.ingest(c, laporan({ n: 1, s: 20, x: 20 }));
  assert.strictEqual(r1.focusEvents.length, 1, 'kepergian pertama membangunkan guru');
  assert.strictEqual(r1.focusEvents[0].kind, 'focus_exit');
  assert.deepStrictEqual([c.assignments[0].focus[r1.student.id].n, c.assignments[0].focus[r1.student.id].s], [1, 20]);

  const r2 = TS.ingest(c, laporan({ n: 1, s: 20, x: 20 }));
  assert.strictEqual(r2.focusEvents.length, 0, 'laporan yang sama dikirim ulang tidak membangunkan guru dua kali');

  const r3 = TS.ingest(c, laporan({ n: 2, s: 75, x: 55 }));
  assert.strictEqual(r3.focusEvents.length, 1, 'angka naik = kabar baru');
  assert.strictEqual(TS.focusLevel(c.assignments[0].focus[r1.student.id]), 'berat');
  assert.ok(/2×/.test(TS.focusLabel(c.assignments[0].focus[r1.student.id])));
  assert.strictEqual(TS.focusLabel({ n: 0, s: 0, x: 0 }), 'Tidak keluar layar');
  const kabar = TS.inboxText(Object.assign({ at: Date.now() }, r3.focusEvents[0]));
  assert.ok(/^⚠/.test(kabar), 'kabar dibaca sebagai PERINGATAN, bukan catatan administratif: ' + kabar);
  assert.ok(/Ani/.test(kabar) && /Ujian mini/.test(kabar) && /2×/.test(kabar), 'menyebut siapa, sedang apa, seberapa sering: ' + kabar);
  assert.ok(!/curang|menyontek/i.test(kabar), 'menyebut fakta, tidak memvonis');

  // Wajah tak terlihat (visual proctoring) juga melahirkan kabar peringatan mandiri
  const rFace = TS.ingest(c, laporan({ n: 2, s: 75, x: 55, vn: 1, vs: 15, vx: 15 }));
  assert.strictEqual(rFace.focusEvents.length, 1, 'wajah tak terlihat naik = kabar baru');
  const kabarFace = TS.inboxText(Object.assign({ at: Date.now() }, rFace.focusEvents[0]));
  assert.ok(/wajah tak terlihat/i.test(kabarFace), 'kabar menyebut fakta wajah tak terlihat: ' + kabarFace);

  // Kabar generik tidak boleh lahir bersama peringatan untuk murid yang sama — dulu ia yang
  // terbaca duluan di kotak masuk, dan peringatannya tertutup.
  const src = read('features/teacher/fiezel-teacher-store.js');
  assert.ok(/!\(res\.focusEvents \|\| \[\]\)\.length\) events\.push\(\{ kind: 'report_in'/.test(src), 'report_in ditahan saat ada focus_exit');
});

test('sisi guru: chip keluar-layar muncul di daftar status murid, cangkang mendahulukan kabarnya', () => {
  const hub = read('features/class-hub/fiezel-class-hub.js');
  assert.ok(/function focusChip/.test(hub) && /focusChip\(a, s\) \+ statusChip\(st\)/.test(hub), 'chip di baris murid');
  assert.ok(/tclass-focus-count-/.test(hub), 'ringkasan per tugas');
  assert.ok(/REPORT_GAP_MS/.test(hub) && /focusTrailTimer/.test(hub), 'kiriman yang kena pembatas laju server disusulkan, tidak dibuang');
  const shell = read('features/teacher/fiezel-teacher-shell.js');
  assert.ok(/function focusPanel/.test(shell) && /tg-focus-list/.test(shell), 'laci murid memuat catatan keluar layar (tujuan ketukan kabar)');
  assert.ok(/if \(!rows\.length\) return '';/.test(shell), 'murid tanpa catatan tidak memunculkan bagian apa pun');
  assert.ok(/kind === 'focus_exit'; \}\)\[0\] \|\| total\.events\.filter/.test(shell), 'toast mendahulukan kabar keluar layar');
  assert.ok(/'focus_exit' \? 'eye-off'/.test(shell), 'ikon kabar di kotak masuk guru');
});

test('realtime: detak murid tidak boleh jauh lebih lambat daripada detak guru', () => {
  const app = read('app.js'), inbox = read('features/notify/fiezel-inbox.js'), shell = read('features/teacher/fiezel-teacher-shell.js');
  const murid = Number((app.match(/const NOTIF_POLL_MS=(\d+)/) || [])[1]);
  const remKlien = Number((inbox.match(/var MIN_GAP_MS = (\d+)/) || [])[1]);
  const guru = Number((shell.match(/var SYNC_EVERY_MS = (\d+)/) || [])[1]);
  assert.ok(murid && remKlien && guru, 'ketiga detak terbaca');
  /* Keluhan yang menutup angka lama: papan guru hidup sendiri tiap 10 detik sementara layar
     murid menunggu satu menit penuh, jadi murid harus menutup-buka aplikasi. Batas 1,5×
     membuat jarak itu tidak bisa melebar lagi tanpa seseorang menyadarinya. */
  assert.ok(murid <= guru * 1.5, 'detak murid (' + murid + ') tidak boleh jauh di atas detak guru (' + guru + ')');
  assert.ok(remKlien <= murid, 'rem klien (' + remKlien + ') tidak boleh membuang tanya yang sudah dijadwalkan (' + murid + ')');
  assert.ok(murid >= 5000 && remKlien >= 5000, 'tetap di atas lantai server 5 detik');
});

test('papan guru: detak otomatis TIDAK boleh mati saat akun guru belum siap', () => {
  // Modul cangkang guru dimuat di atas root yang sudah dipalsukan gerbang DOM-stub.
  // Perencana detaknya dimuat lebih dulu, urutan yang sama dengan index.html.
  require('../features/notify/fiezel-sync-plan.js');
  require('../features/teacher/fiezel-teacher-shell.js');
  const Shell = globalThis.FiezelTeacherShell;
  assert.ok(Shell && Shell._autoSyncPlan, 'cangkang guru memuat rencana detaknya');
  const plan = Shell._autoSyncPlan, T = Shell._syncTicks();
  const dasar = { mounted: true, hidden: false, syncing: false, avail: 'ok', failStreak: 0, tickIndex: 0, now: 1000, syncingSince: 0 };
  const dg = (o) => plan(Object.assign({}, dasar, o));

  assert.strictEqual(dg({}), 'sync');
  /* INI kerusakannya: FiezelAccount memulihkan sesi secara asinkron, jadi saat Ruang Guru
     dipasang, perannya sering belum terbaca. Dulu itu membuat startAutoSync pulang SEBELUM
     timer dipasang — papan guru mati untuk sisa sesi dan hanya hidup kalau tombol Sinkron
     ditekan tangan. 'wait' berarti: jangan sentuh jaringan, tapi detaknya tetap berdenyut. */
  assert.strictEqual(dg({ avail: 'no_account' }), 'wait');
  assert.strictEqual(dg({ avail: 'not_teacher' }), 'wait');
  assert.strictEqual(dg({ avail: 'offline' }), 'wait');
  assert.strictEqual(dg({ hidden: true }), 'skip', 'layar tak dipandang tidak perlu jaringan');
  assert.strictEqual(dg({ mounted: false }), 'idle');
  assert.strictEqual(dg({ syncing: true, now: 5000, syncingSince: 4000 }), 'skip', 'ronde yang masih wajar dibiarkan selesai');
  /* Permintaan yang menggantung dulu mengunci ui.syncing selamanya, dan detaknya berhenti
     dengan cara yang sama diamnya. */
  assert.strictEqual(dg({ syncing: true, now: 100000, syncingSince: 1000 }), 'reset');
  // Rem menanjak sesudah gagal beruntun tetap ada, tapi ia melewati ronde — bukan mematikannya.
  assert.strictEqual(dg({ failStreak: 3, tickIndex: 1 }), 'skip');
  assert.strictEqual(dg({ failStreak: 3, tickIndex: 4 }), 'sync');
  assert.ok(T.every > 3000 && T.every <= 10000, 'detak guru di atas lantai server 3 detik: ' + T.every);

  // Satu aturan untuk dua papan: cangkang guru TIDAK boleh punya pengertian sendiri.
  const P = globalThis.FiezelSyncPlan;
  assert.ok(P && P.plan, 'perencana bersama termuat');
  ['ok', 'no_account', 'offline'].forEach(function (avail) {
    assert.strictEqual(dg({ avail: avail }), P.plan(Object.assign({}, dasar, { ready: avail === 'ok' })),
      'cangkang guru meneruskan keputusannya ke perencana bersama (' + avail + ')');
  });

  const src = read('features/teacher/fiezel-teacher-shell.js');
  assert.ok(!/function startAutoSync\(\) \{[\s\S]{0,200}?syncAvailable\(\) !== 'ok'\) return;/.test(src),
    'startAutoSync tidak boleh pulang sebelum timernya terpasang');
  assert.ok(/syncTimer = setInterval/.test(src) && /chipTimer = setInterval/.test(src), 'kedua detak terpasang');
  assert.ok(/\.catch\(function \(\) \{ ui\.syncing = false;/.test(src), 'galat tidak boleh meninggalkan kunci ui.syncing');
});

test('papan murid: detak yang SAMA dengan guru, tanpa tombol sinkron', () => {
  const app = read('app.js') + '\n' + read('features/social/fiezel-social-ui.js'), hub = read('features/class-hub/fiezel-class-hub.js');
  const P = require('../features/notify/fiezel-sync-plan.js');

  // Satu aturan, dua papan: keduanya menanyakan keputusannya ke modul yang sama.
  assert.ok(/FiezelSyncPlan/.test(app), 'detak murid memakai perencana bersama');
  assert.ok(/function notifSyncPlan\(\)/.test(app) && /notifSyncRound\(\)/.test(app), 'ronde murid punya penjaga sendiri');
  assert.ok(/plan==='reset'/.test(app), 'ronde murid yang menggantung bisa dilepas');
  /* Penjaga ada DI DALAM detak, bukan sebelum timernya lahir — kerusakan sisi guru persis
     lahir dari urutan yang terbalik. */
  const arm = app.slice(app.indexOf('function startNotifPolling'), app.indexOf('function startNotifPolling') + 900);
  assert.ok(/notifPollTimer=setInterval/.test(arm), 'timer murid selalu terpasang');
  assert.ok(!/if\(!notifReady\(\)\)return/.test(arm), 'tidak ada penjaga yang memulangkan pemasang timer');

  // Tombol sinkron murid HILANG: menyegarkan papan adalah tugas sistem, bukan pekerjaan murid.
  assert.ok(!/data-ch="resend"/.test(hub), 'tombol "Kirim ulang laporan" tidak lagi dirender');
  assert.ok(/case 'resend'/.test(hub), 'pintunya tetap hidup untuk jalur pemulihan');

  // Cabang "belum ada kode kelas" tidak boleh mematikan detak — ia hanya menahan jaringan.
  assert.strictEqual(P.plan({ mounted: true, ready: false, now: 1 }), 'wait');
  assert.strictEqual(P.plan({ mounted: true, ready: true, now: 1 }), 'sync');
});

/* --------------------------------------------------------- 5 · pemasangan & i18n --- */

test('pemasangan: modul terdaftar di index.html + sw.js, dan teks murid lahir dua bahasa', () => {
  const html = read('index.html'), sw = read('sw.js');
  assert.ok(html.indexOf('fiezel-focus-guard.js') > -1 && html.indexOf('fiezel-focus-guard.js') < html.indexOf('fiezel-class-hub.js'), 'inti dimuat sebelum class-hub');
  assert.ok(sw.includes('./features/class-hub/fiezel-focus-guard.js'), 'ikut precache: ujian sering dikerjakan tanpa jaringan');
  assert.ok(html.includes('copy-id-proctor.js') && sw.includes('./features/i18n/copy-id-proctor.js'));
  assert.ok(read('features/i18n/fiezel-th-loader.js').includes('copy-th-proctor.js'), 'pasangan th ikut dimuat saat locale th');
  assert.ok(html.indexOf('fiezel-sync-plan.js') > -1 && html.indexOf('fiezel-sync-plan.js') < html.indexOf('./app.js'), 'perencana detak dimuat sebelum app.js');
  assert.ok(sw.includes('./features/notify/fiezel-sync-plan.js'), 'perencana detak ikut precache');
  const idKeys = (read('features/i18n/copy-id-proctor.js').match(/'proctor\.[a-z-]+'/g) || []).sort();
  const thKeys = (read('features/i18n/copy-th-proctor.js').match(/'proctor\.[a-z-]+'/g) || []).sort();
  assert.ok(idKeys.length >= 3);
  assert.deepStrictEqual(thKeys, idKeys, 'kunci id dan th sama persis');
});

/* -------------------------------------- 6 · detektor wajah & modal ramah instan --- */

test('face-guard: fallbackCheck membedakan wajah vs kamera tertutup vs langit-langit / meja', () => {
  const FaceGuard = require('../features/class-hub/fiezel-face-guard.js');
  assert.ok(FaceGuard && typeof FaceGuard.fallbackCheck === 'function');
  // m025-565: 2 sampel/dtk (dulu 4/dtk dengan dua readback kanvas per tick) — hemat baterai murid.
  assert.strictEqual(FaceGuard.SAMPLE_INTERVAL_MS, 500);
  assert.strictEqual(FaceGuard.WARN_THRESHOLD_MS, 3000);
  assert.strictEqual(FaceGuard.ABSENT_THRESHOLD_MS, 4500);

  function makeMockCanvas(pixelFn) {
    const w = 64, h = 48;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const [r, g, b, a] = pixelFn(x, y);
        data[idx] = r; data[idx + 1] = g; data[idx + 2] = b; data[idx + 3] = a !== undefined ? a : 255;
      }
    }
    const ctx = {
      drawImage() {},
      getImageData: () => ({ data })
    };
    const video = { readyState: 2 };
    const cvs = { width: w, height: h };
    return { video, cvs, ctx };
  }

  // 1. Kamera tertutup rapat (hitam pekat / gelap)
  const dark = makeMockCanvas(() => [5, 5, 5]);
  assert.strictEqual(FaceGuard.fallbackCheck(dark.video, dark.cvs, dark.ctx), false, 'kamera tertutup harus terdeteksi absen');

  // 2. Langit-langit putih / tembok abu-abu (tidak ada spektrum warna kulit di tengah)
  const ceiling = makeMockCanvas(() => [200, 202, 205]);
  assert.strictEqual(FaceGuard.fallbackCheck(ceiling.video, ceiling.cvs, ceiling.ctx), false, 'langit-langit / dinding kosong harus terdeteksi absen');

  // 3. Wajah murid di tengah (kulit sawo matang / cerah di tengah frame 16-48 x 10-38).
  //    m025-565: fixture ini dulu persegi kulit TANPA mata — bentuk yang oleh gerbang m025-562
  //    sendiri disebut kardus. Mesin kini menuntut pita mata di model universal juga, jadi
  //    "wajah" di sini memang punya mata.
  const face = makeMockCanvas((x, y) => {
    if (x >= 18 && x <= 46 && y >= 12 && y <= 36) {
      if (y >= 20 && y <= 25 && x >= 22 && x <= 42) return [75, 62, 55]; // Alis & rongga mata
      // Kulit wajah manusia: R > G > B
      return [180, 130, 100];
    }
    // Latar belakang ruangan
    return [80, 85, 90];
  });
  assert.strictEqual(FaceGuard.fallbackCheck(face.video, face.cvs, face.ctx), true, 'wajah murid di depan kamera harus terdeteksi hadir');

  // 4. Meja kayu / perabot warna hangat (tidak boleh lolos sebagai wajah!)
  const wood = makeMockCanvas(() => [160, 110, 65]);
  assert.strictEqual(FaceGuard.fallbackCheck(wood.video, wood.cvs, wood.ctx), false, 'meja kayu / permukaan datar harus ditolak');

  // 5. Telapak tangan menutupi kamera secara merata (tanpa fitur mata/wajah)
  const palm = makeMockCanvas(() => [175, 125, 95]);
  assert.strictEqual(FaceGuard.fallbackCheck(palm.video, palm.cvs, palm.ctx), false, 'telapak tangan menutupi lensa harus ditolak');

  // 6. Murid berpaling / meninggalkan kamera (hanya tersisa ujung rambut di tepi)
  const away = makeMockCanvas((x, y) => {
    if (x >= 55 && y >= 40) return [40, 35, 30];
    return [130, 130, 130];
  });
  assert.strictEqual(FaceGuard.fallbackCheck(away.video, away.cvs, away.ctx), false, 'murid berpaling / tidak menghadap kamera harus terdeteksi absen');
});

test('face-guard: modal ramah popup instan saat wajah tak terdeteksi dan auto-dismiss saat kembali', () => {
  const Hub = globalThis.FiezelClassHub, TS = globalThis.FiezelTeacherStore, Bank = globalThis.FiezelReviewBank;
  assert.ok(Hub && TS && Bank);
  const ids = Bank.pick('past_tense', 3, 7).map((x) => x.id);
  assert.ok(TS.acceptAssignmentPayload({ v: 1, t: 'assign', id: 'ujian-2', title: 'Ujian mini 2', skills: ['past_tense'], itemIds: ids, minutes: 5, from: 'Kelas 8A', cls: 'FZ-AB2C3D', mode: 'ujian', timer: 5 }));

  const sEl = { innerHTML: '', _h: {}, addEventListener(t, fn) { (this._h[t] = this._h[t] || []).push(fn); }, querySelector: () => null, fire(t, target) { (this._h[t] || []).forEach((fn) => fn({ target, preventDefault() {} })); } };
  const senv = { toast(t) { senv.last = t; }, go() {}, afterRender() {} };
  Hub.mountStudent(sEl, senv);
  Hub.openAssignment('ujian-2');

  const u = Hub._studentUi();
  // Set faceWarn = true (simulasi deteksi wajah tak terlihat)
  u.faceWarn = true;
  Hub.renderStudent();

  assert.ok(sEl.innerHTML.includes('class-face-alert-modal'), 'modal popup ramah muncul di layar saat wajah tak terlihat');
  assert.ok(sEl.innerHTML.includes('class-face-recheck-btn'), 'tombol periksa ulang tersedia');
  assert.ok(sEl.innerHTML.includes('Yuk, Kembali Menghadap Layar'), 'kalimat judul ramah dan tidak menuduh');

  // Simulasi klik tombol Saya Sudah Menghadap Layar
  const btn = { getAttribute: (k) => (k === 'data-ch' ? 'recheck-face' : null), closest: (sel) => (sel === '[data-ch]' ? btn : null) };
  sEl.fire('click', btn);

  // Saat wajah kembali, faceWarn disetel false dan modal auto-dismiss
  u.faceWarn = false;
  Hub.renderStudent();
  assert.ok(!sEl.innerHTML.includes('class-face-alert-modal'), 'modal otomatis tertutup saat wajah terdeteksi kembali');
});

test('face-guard: active liveness menolak foto statis dan meluluskan kedip mata / toleh kepala', () => {
  const FaceGuard = require('../features/class-hub/fiezel-face-guard.js');
  assert.ok(typeof FaceGuard.checkLiveness === 'function');
  assert.ok(typeof FaceGuard.resetLiveness === 'function');

  function makeFaceCanvas(opts) {
    const w = 64, h = 48;
    const { eyesOpen = true, shiftX = 0, leftEye = null } = opts || {};
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const adjustedX = x - shiftX;
        if (adjustedX >= 18 && adjustedX <= 46 && y >= 12 && y <= 36) {
          if (y >= 20 && y <= 26 && adjustedX >= 22 && adjustedX <= 42) {
            if (leftEye && adjustedX < 32) {
              data[idx] = leftEye[0]; data[idx + 1] = leftEye[1]; data[idx + 2] = leftEye[2];
            } else if (eyesOpen) {
              data[idx] = 40; data[idx + 1] = 30; data[idx + 2] = 25;
            } else {
              data[idx] = 180; data[idx + 1] = 130; data[idx + 2] = 100;
            }
          } else {
            data[idx] = 180; data[idx + 1] = 130; data[idx + 2] = 100;
          }
        } else {
          data[idx] = 80; data[idx + 1] = 85; data[idx + 2] = 90;
        }
        data[idx + 3] = 255;
      }
    }
    const ctx = {
      drawImage() {},
      getImageData: () => ({ data })
    };
    const video = { readyState: 2 };
    const cvs = { width: w, height: h };
    return { video, cvs, ctx };
  }

  // 1. Uji Foto Statis (kamera melihat foto/kertas cetak diam)
  FaceGuard.resetLiveness();
  const staticPhoto = makeFaceCanvas({ eyesOpen: true, shiftX: 0 });

  // Panggilan ke-1 & ke-2: kalibrasi baseline (aligning)
  let res1 = FaceGuard.checkLiveness(staticPhoto.video, staticPhoto.cvs, staticPhoto.ctx);
  assert.strictEqual(res1.stage, 'aligning');
  let res2 = FaceGuard.checkLiveness(staticPhoto.video, staticPhoto.cvs, staticPhoto.ctx);
  assert.strictEqual(res2.stage, 'aligning');

  // Panggilan ke-3 sampai ke-10: foto statis tidak berkedip dan tidak menoleh -> TETAP di stage challenge
  for (let i = 0; i < 8; i++) {
    let res = FaceGuard.checkLiveness(staticPhoto.video, staticPhoto.cvs, staticPhoto.ctx);
    assert.strictEqual(res.stage, 'challenge', 'foto statis harus tertahan di stage challenge');
    assert.strictEqual(res.ok, true);
  }
  assert.strictEqual(FaceGuard.isLivenessVerified(), false, 'foto statis tidak boleh lolos liveness');

  // 2. Uji Kedip Mata Manusia
  FaceGuard.resetLiveness();
  const openFace = makeFaceCanvas({ eyesOpen: true });
  const closedFace = makeFaceCanvas({ eyesOpen: false });

  FaceGuard.checkLiveness(openFace.video, openFace.cvs, openFace.ctx);
  FaceGuard.checkLiveness(openFace.video, openFace.cvs, openFace.ctx);
  let rC = FaceGuard.checkLiveness(openFace.video, openFace.cvs, openFace.ctx);
  assert.strictEqual(rC.stage, 'challenge');

  FaceGuard.checkLiveness(closedFace.video, closedFace.cvs, closedFace.ctx);
  return new Promise((resolve, reject) => {
    setTimeout(() => { try {
      let rBlink = FaceGuard.checkLiveness(openFace.video, openFace.cvs, openFace.ctx);
      assert.strictEqual(rBlink.stage, 'verified', 'kedipan mata biologis harus meluluskan verifikasi liveness');
      assert.strictEqual(FaceGuard.isLivenessVerified(), true);

      // 3. Foto yang DIGESER (translasi 2D) bukan tolehan kepala — dulu ini meluluskan
      //    verifikasi, persis cara foto cetak digerakkan di depan kamera (m025-560).
      FaceGuard.resetLiveness();
      const centerFace = makeFaceCanvas({ eyesOpen: true, shiftX: 0 });
      const slidPhoto = makeFaceCanvas({ eyesOpen: true, shiftX: 5 });
      FaceGuard.checkLiveness(centerFace.video, centerFace.video, centerFace.ctx);
      FaceGuard.checkLiveness(centerFace.video, centerFace.video, centerFace.ctx);
      let rSlide = FaceGuard.checkLiveness(slidPhoto.video, slidPhoto.video, slidPhoto.ctx);
      assert.notStrictEqual(rSlide.stage, 'verified', 'foto yang digeser tidak boleh dihitung tolehan kepala');
      assert.strictEqual(FaceGuard.isLivenessVerified(), false);

      // 4. Toleh kepala 3D: rotasi wajah mengubah terang rongga mata kiri vs kanan.
      FaceGuard.resetLiveness();
      const turnedFace = makeFaceCanvas({ eyesOpen: true, leftEye: [75, 65, 60] });
      FaceGuard.checkLiveness(centerFace.video, centerFace.video, centerFace.ctx);
      FaceGuard.checkLiveness(centerFace.video, centerFace.video, centerFace.ctx);
      let rTurn = FaceGuard.checkLiveness(turnedFace.video, turnedFace.video, turnedFace.ctx);
      assert.strictEqual(rTurn.stage, 'verified', 'toleh kepala 3D harus meluluskan verifikasi liveness');
      assert.strictEqual(rTurn.turn, true);
      resolve();
    } catch (e) { reject(e); } }, 100);
  });
});

test('face-guard: tahapan verifikasi wajah (preflight) sebelum mulai ujian', async () => {
  const Hub = globalThis.FiezelClassHub, TS = globalThis.FiezelTeacherStore, Bank = globalThis.FiezelReviewBank;
  assert.ok(Hub && TS && Bank);
  const ids = Bank.pick('past_tense', 3, 8).map((x) => x.id);
  assert.ok(TS.acceptAssignmentPayload({ v: 1, t: 'assign', id: 'ujian-preflight', title: 'Ujian Akhir Semester', skills: ['past_tense'], itemIds: ids, minutes: 10, from: 'Kelas 8A', cls: 'FZ-AB2C3D', mode: 'ujian', faceGuard: true, timer: 10 }));

  const origFaceG = globalThis.FiezelFaceGuard;
  const mockStream = { getTracks: () => [{ stop: () => {} }] };
  let livenessStep = 'challenge';
  globalThis.FiezelFaceGuard = {
    isSupported: () => true,
    isActive: () => true,
    start: async () => ({ ok: true, stream: mockStream }),
    stop: () => {},
    resetLiveness: () => { livenessStep = 'challenge'; },
    isLivenessVerified: () => livenessStep === 'verified',
    getStream: () => mockStream,
    attachPreview: () => {},
    verifyPresence: async () => ({ present: true }),
    checkNow: () => true,
    checkLiveness: () => {
      if (livenessStep === 'challenge') {
        livenessStep = 'verified';
        return { stage: 'challenge', ok: true };
      }
      return { stage: 'verified', ok: true, blinkCount: 1 };
    },
    checkFace: () => ({ present: true, ratio: 0.15 })
  };

  try {
    const sEl = { innerHTML: '', _h: {}, addEventListener(t, fn) { (this._h[t] = this._h[t] || []).push(fn); }, querySelector: () => null, fire(t, target) { (this._h[t] || []).forEach((fn) => fn({ target, preventDefault() {} })); } };
    const senv = { toast(t) { senv.last = t; }, go() {}, afterRender() {} };
    Hub.mountStudent(sEl, senv);
    Hub.openAssignment('ujian-preflight');

    const u = Hub._studentUi();
    Hub.renderStudent();

    // 1. Tahap verifikasi wajah harus aktif, soal belum muncul
    assert.strictEqual(u.runner.faceVerified, false, 'status faceVerified harus false di awal');
    assert.ok(sEl.innerHTML.includes('class-face-preflight'), 'layar preflight verifikasi wajah tampil');
    assert.ok(sEl.innerHTML.includes('btn-verify-face'), 'tombol aktifkan kamera & pindai wajah tersedia');
    assert.ok(!sEl.innerHTML.includes('ch-question'), 'soal ujian TIDAK bocor sebelum verifikasi');

    // 2. Klik tombol verifikasi wajah
    const btnScan = { getAttribute: (k) => (k === 'data-ch' ? 'start-face-verify' : null), closest: (sel) => (sel === '[data-ch]' ? btnScan : null) };
    sEl.fire('click', btnScan);

    // Tunggu proses start + verifyPresence async
    await new Promise((r) => setTimeout(r, 600));
    Hub.renderStudent();

    assert.strictEqual(u.facePreflight.status, 'verified', 'wajah terverifikasi di preflight');
    assert.ok(sEl.innerHTML.includes('btn-proceed-exam'), 'tombol mulai kerjakan ujian muncul');

    // 3. Klik tombol Mulai Kerjakan Ujian
    const btnProceed = { getAttribute: (k) => (k === 'data-ch' ? 'proceed-exam' : null), closest: (sel) => (sel === '[data-ch]' ? btnProceed : null) };
    sEl.fire('click', btnProceed);
    Hub.renderStudent();

    assert.strictEqual(u.runner.faceVerified, true, 'status runner faceVerified true setelah proceed');
    // 4. Masuk ke soal ujian dan timer berjalan
    assert.ok(sEl.innerHTML.includes('ch-question'), 'soal ujian 1 kini tampil setelah verifikasi sukses');
    assert.ok(u.runner.timerEnd > 0, 'timer ujian mulai berjalan');
  } finally {
    globalThis.FiezelFaceGuard = origFaceG;
  }
});

test('face-guard: pengawasan mid-exam mendeteksi saat murid menoleh / menjauh dan auto-dismiss saat kembali', async () => {
  const Hub = globalThis.FiezelClassHub, TS = globalThis.FiezelTeacherStore, Bank = globalThis.FiezelReviewBank;
  const ids = Bank.pick('past_tense', 3, 7).map((x) => x.id);
  assert.ok(TS.acceptAssignmentPayload({ v: 1, t: 'assign', id: 'ujian-mid-1', title: 'Ujian mid-exam', skills: ['past_tense'], itemIds: ids, minutes: 10, from: 'Guru', cls: 'FZ-TEST', mode: 'ujian', timer: 10, faceGuard: true }));

  const sEl = { innerHTML: '', _h: {}, addEventListener(t, fn) { (this._h[t] = this._h[t] || []).push(fn); }, querySelector: () => null, fire(t, target) { (this._h[t] || []).forEach((fn) => fn({ target, preventDefault() {} })); } };
  const senv = { toast: () => {}, go: () => {}, afterRender: () => {} };

  let registeredOptions = null;
  const mockFaceGuard = {
    isSupported: () => true,
    isActive: () => true,
    isWarning: () => false,
    start: async (opts) => { registeredOptions = opts; return { ok: true, active: true }; },
    stop: () => {},
    checkNow: () => true,
    resetLiveness: () => {},
    checkLiveness: () => ({ stage: 'verified', ok: true }),
    attachPreview: () => true
  };

  const origFaceG = globalThis.FiezelFaceGuard;
  globalThis.FiezelFaceGuard = mockFaceGuard;

  try {
    Hub.mountStudent(sEl, senv);
    Hub.openAssignment('ujian-mid-1');

    // 1. Lewati preflight
    const u = Hub._studentUi();
    u.facePreflight = { status: 'verified', step: 'verified' };
    const btnProceed = { getAttribute: (k) => (k === 'data-ch' ? 'proceed-exam' : null), closest: (sel) => (sel === '[data-ch]' ? btnProceed : null) };
    sEl.fire('click', btnProceed);
    Hub.renderStudent();

    assert.ok(u.runner && u.runner.faceVerified, 'runner aktif');
    assert.ok(registeredOptions, 'opsi pengawasan face guard terdaftar');
    assert.strictEqual(u.faceWarn, false, 'awal ujian: modal peringatan belum muncul');

    // 2. Simulasi murid menoleh / menjauh dari layar (callback onWarning dipanggil oleh FaceGuard)
    assert.ok(typeof registeredOptions.onWarning === 'function', 'onWarning callback tersedia');
    registeredOptions.onWarning(true);

    assert.strictEqual(u.faceWarn, true, 'ui.faceWarn menjadi true saat murid menoleh / tidak terlihat');
    assert.ok(sEl.innerHTML.includes('class-face-alert-modal'), 'modal peringatan ramah muncul di layar ujian');
    assert.ok(sEl.innerHTML.includes('Yuk, Kembali Menghadap Layar!'), 'judul modal ramah tampil');

    // 3. Simulasi murid kembali menghadap layar
    registeredOptions.onWarning(false);
    assert.strictEqual(u.faceWarn, false, 'ui.faceWarn kembali false saat wajah terlihat');
    assert.ok(!sEl.innerHTML.includes('class-face-alert-modal'), 'modal otomatis tertutup tanpa mengganggu ujian');
  } finally {
    globalThis.FiezelFaceGuard = origFaceG;
  }
});

/* -------------------------------------- 10 · dedicated proctor slots & fatal exit & arsip --- */

test('proctor: dedicated slots tidak saling menimpa saat keluar layar dan wajah tidak terdeteksi', () => {
  const store = {};
  globalThis.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; }
  };
  const Hub = globalThis.FiezelClassHub, TS = globalThis.FiezelTeacherStore, Bank = globalThis.FiezelReviewBank;
  const mkEl = () => { const el = { innerHTML: '', _h: {}, addEventListener(t, fn) { (el._h[t] = el._h[t] || []).push(fn); }, querySelector: () => null, fire(t, target) { (el._h[t] || []).forEach((fn) => fn({ target, preventDefault() {} })); } }; return el; };
  const ids = Bank.pick('past_tense', 3, 7).map((x) => x.id);

  store['fiezel-onboarding-v1'] = JSON.stringify({ name: 'Budi', classCode: 'FZ-TEST01' });
  assert.ok(TS.acceptAssignmentPayload({ v: 1, t: 'assign', id: 'ujian-slots-1', title: 'Ujian Slots', skills: ['past_tense'], itemIds: ids, minutes: 5, from: 'Guru', cls: 'FZ-TEST01', mode: 'ujian' }));
  const sEl = mkEl();
  const senv = { toast() {}, go() {}, afterRender() {} };
  Hub.mountStudent(sEl, senv);
  Hub.openAssignment('ujian-slots-1');

  // Bersih: slot default mode ujian
  assert.ok(sEl.innerHTML.includes('class-proctor-clean-slot'), 'slot bersih tampil');
  assert.ok(sEl.innerHTML.includes('class-proctor-notice'), 'banner dalam status notice');

  const u = Hub._studentUi();
  // Simulasi 1: keluar layar 5 detik
  u.focus.n = 1;
  u.focus.ms = 5000;
  // Simulasi 2: wajah tak terlihat 10 detik
  u.focus.faceN = 1;
  u.focus.faceMs = 10000;
  // Simulasi 3: wajah sedang tidak di depan kamera sekarang
  u.faceWarn = true;

  Hub.renderStudent();

  // Verifikasi dedicated slots muncul BERSAMAAN tanpa saling menimpa
  assert.ok(sEl.innerHTML.includes('class-proctor-warn'), 'banner dalam status warn');
  assert.ok(sEl.innerHTML.includes('class-proctor-face-warn'), 'slot peringatan wajah langsung ada');
  assert.ok(sEl.innerHTML.includes('class-proctor-leave-slot'), 'slot catatan keluar layar ada');
  assert.ok(sEl.innerHTML.includes('class-proctor-absent-slot'), 'slot catatan wajah hilang ada');
  assert.ok(sEl.innerHTML.includes('1×'), 'jumlah keluar layar dan wajah hilang tercetak jelas');
});

test('runner: ujian memakai tombol Keluar Ujian, konfirmasi modal, dan selesai permanen', () => {
  const store = {};
  globalThis.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; }
  };
  const Hub = globalThis.FiezelClassHub, TS = globalThis.FiezelTeacherStore, Bank = globalThis.FiezelReviewBank;
  const mkEl = () => { const el = { innerHTML: '', _h: {}, addEventListener(t, fn) { (el._h[t] = el._h[t] || []).push(fn); }, querySelector: () => null, fire(t, target) { (el._h[t] || []).forEach((fn) => fn({ target, preventDefault() {} })); } }; return el; };
  const btn = (attrs) => { const b = { getAttribute: (k) => (k in attrs ? attrs[k] : null) }; b.closest = (sel) => (sel === '[data-ch]' ? b : null); return b; };
  const ids = Bank.pick('past_tense', 3, 7).map((x) => x.id);

  store['fiezel-onboarding-v1'] = JSON.stringify({ name: 'Siti', classCode: 'FZ-TEST02' });
  assert.ok(TS.acceptAssignmentPayload({ v: 1, t: 'assign', id: 'ujian-exit-1', title: 'Ujian Fatal Exit', skills: ['past_tense'], itemIds: ids, minutes: 5, from: 'Guru', cls: 'FZ-TEST02', mode: 'ujian' }));
  const sEl = mkEl();
  const senv = { toast() {}, go() {}, afterRender() {} };
  Hub.mountStudent(sEl, senv);
  Hub.openAssignment('ujian-exit-1');

  // 1. Verifikasi tombol di topbar adalah 'class-exit-exam' (Keluar ujian), BUKAN 'close-runner' (Simpan & keluar)
  assert.ok(sEl.innerHTML.includes('class-exit-exam'), 'tombol Keluar Ujian ada di mode ujian');
  assert.ok(!sEl.innerHTML.includes('Simpan &amp; keluar') && !sEl.innerHTML.includes('Simpan & keluar'), 'tombol Simpan & keluar dilarang di mode ujian');

  // 2. Klik tombol Keluar Ujian -> memicu modal konfirmasi
  sEl.fire('click', btn({ 'data-ch': 'exit-exam' }));
  assert.ok(sEl.innerHTML.includes('class-exit-exam-modal'), 'modal konfirmasi keluar ujian muncul');
  assert.ok(sEl.innerHTML.includes('class-confirm-exit-exam'), 'tombol konfirmasi keluar ada');
  assert.ok(sEl.innerHTML.includes('class-cancel-exit-exam'), 'tombol batal keluar ada');

  // 3. Klik batal -> kembali ke ujian
  sEl.fire('click', btn({ 'data-ch': 'cancel-exit-exam' }));
  assert.ok(!sEl.innerHTML.includes('class-exit-exam-modal'), 'modal tertutup setelah klik batal');
  assert.strictEqual(Hub._studentUi().runner.finished, false, 'ujian belum selesai');

  // 4. Klik konfirmasi keluar -> ujian diselesaikan permanen
  sEl.fire('click', btn({ 'data-ch': 'exit-exam' }));
  sEl.fire('click', btn({ 'data-ch': 'confirm-exit-exam' }));
  assert.strictEqual(Hub._studentUi().runner.finished, true, 'ujian langsung diselesaikan');
  assert.ok(sEl.innerHTML.includes('class-result'), 'layar hasil ditampilkan');
});

test('siklus: tugas selesai memiliki tombol Arsipkan dan dapat dipulihkan dari Arsip', () => {
  const store = {};
  globalThis.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; }
  };
  const Hub = globalThis.FiezelClassHub, TS = globalThis.FiezelTeacherStore, Bank = globalThis.FiezelReviewBank;
  const mkEl = () => { const el = { innerHTML: '', _h: {}, addEventListener(t, fn) { (el._h[t] = el._h[t] || []).push(fn); }, querySelector: () => null, fire(t, target) { (el._h[t] || []).forEach((fn) => fn({ target, preventDefault() {} })); } }; return el; };
  const btn = (attrs) => { const b = { getAttribute: (k) => (k in attrs ? attrs[k] : null) }; b.closest = (sel) => (sel === '[data-ch]' ? b : null); return b; };
  const ids = Bank.pick('past_tense', 2, 5).map((x) => x.id);

  store['fiezel-onboarding-v1'] = JSON.stringify({ name: 'Rian', classCode: 'FZ-TEST03' });
  assert.ok(TS.acceptAssignmentPayload({ v: 1, t: 'assign', id: 'tugas-arsip-1', title: 'Tugas Arsip Test', skills: ['past_tense'], itemIds: ids, minutes: 5, from: 'Guru', cls: 'FZ-TEST03', mode: 'latihan' }));
  const sEl = mkEl();
  const senv = { toast() {}, go() {}, afterRender() {} };
  Hub.mountStudent(sEl, senv);
  Hub.openAssignment('tugas-arsip-1');

  // Kerjakan sampai selesai
  for (let i = 0; i < ids.length; i++) {
    sEl.fire('click', btn({ 'data-ch': 'answer', 'data-i': '0' }));
    sEl.fire('click', btn({ 'data-ch': 'next' }));
  }

  // Di layar hasil, ada tombol Arsipkan
  assert.ok(sEl.innerHTML.includes('class-result-archive'), 'tombol arsipkan ada di layar hasil');

  // Tutup runner kembali ke tab tugas
  sEl.fire('click', btn({ 'data-ch': 'close-runner' }));

  // Masuk ke tab 'selesai'
  sEl.fire('click', btn({ 'data-ch': 'seg', 'data-seg': 'selesai' }));
  assert.ok(sEl.innerHTML.includes('class-done-tugas-arsip-1'), 'baris selesai ada');
  assert.ok(sEl.innerHTML.includes('class-archive-tugas-arsip-1'), 'tombol arsipkan ada di baris selesai');

  // Klik tombol arsipkan
  sEl.fire('click', btn({ 'data-ch': 'arsip-selesai', 'data-id': 'tugas-arsip-1' }));
  assert.ok(!sEl.innerHTML.includes('class-done-tugas-arsip-1'), 'tugas hilang dari daftar selesai aktif');

  // Buka arsip
  sEl.fire('click', btn({ 'data-ch': 'buka-arsip' }));
  assert.ok(sEl.innerHTML.includes('class-archive'), 'tampilan arsip terbuka');
  assert.ok(sEl.innerHTML.includes('class-unarchive-tugas-arsip-1'), 'tombol pulihkan ada di arsip');

  // Klik pulihkan
  sEl.fire('click', btn({ 'data-ch': 'pulihkan', 'data-id': 'tugas-arsip-1' }));
  sEl.fire('click', btn({ 'data-ch': 'tutup-arsip' }));
  assert.ok(sEl.innerHTML.includes('class-done-tugas-arsip-1'), 'tugas kembali ke daftar selesai');
});

/* --------------------------------- 11 · anti-spoofing layar hp/laptop & anti-cahaya palsu --- */

test('face-guard: menolak sumber cahaya / lampu / senter dan menerima wajah di ruangan redup', () => {
  const FaceGuard = require('../features/class-hub/fiezel-face-guard.js');
  const w = 64, h = 48;
  const mkCanvas = (fn) => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const [r, g, b] = fn(x, y);
        data[idx] = r; data[idx + 1] = g; data[idx + 2] = b; data[idx + 3] = 255;
      }
    }
    return { video: { readyState: 2 }, cvs: { width: w, height: h }, ctx: { drawImage() {}, getImageData: () => ({ data }) } };
  };

  // 1. Lampu sorot / senter terang benderang di depan kamera (Bukan wajah! R,G,B > 235 tanpa eye-dip)
  const lamp = mkCanvas((x, y) => {
    if (x >= 20 && x <= 44 && y >= 12 && y <= 36) return [245, 240, 220];
    return [40, 40, 45];
  });
  assert.strictEqual(FaceGuard.fallbackCheck(lamp.video, lamp.cvs, lamp.ctx), false, 'sumber cahaya / lampu terang HARUS ditolak (bukan wajah)');

  // 2. Lampu neon putih / LED dingin (R <= B)
  const neon = mkCanvas((x, y) => {
    if (x >= 20 && x <= 44 && y >= 12 && y <= 36) return [210, 215, 225];
    return [30, 30, 35];
  });
  assert.strictEqual(FaceGuard.fallbackCheck(neon.video, neon.cvs, neon.ctx), false, 'lampu neon / cahaya putih dingin HARUS ditolak');

  // 3. Wajah manusia asli di ruangan malam redup (low-light, yLum ~36, dengan lekukan mata ~24)
  const dimFace = mkCanvas((x, y) => {
    if (x >= 18 && x <= 46 && y >= 12 && y <= 36) {
      if (y >= 20 && y <= 25 && x >= 22 && x <= 42) {
        return [28, 24, 18]; // Rongga mata lebih gelap
      }
      return [42, 36, 26]; // Kulit wajah di ruangan redup (R > G > B)
    }
    return [15, 15, 18]; // Latar belakang gelap
  });
  assert.strictEqual(FaceGuard.fallbackCheck(dimFace.video, dimFace.cvs, dimFace.ctx), true, 'wajah manusia asli di ruangan redup HARUS tetap terdeteksi');
});

test('face-guard: anti-spoofing menolak layar HP, layar laptop, wallpaper statis, dan kertas foto', () => {
  const FaceGuard = require('../features/class-hub/fiezel-face-guard.js');
  const w = 64, h = 48;
  const mkCanvas = (fn) => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const [r, g, b] = fn(x, y);
        data[idx] = r; data[idx + 1] = g; data[idx + 2] = b; data[idx + 3] = 255;
      }
    }
    return { video: { readyState: 2 }, cvs: { width: w, height: h }, ctx: { drawImage() {}, getImageData: () => ({ data }) } };
  };

  // 1. Gambar wajah di layar HP / Laptop dengan pantulan kaca luas (glass specular glare: >= 30 px jenuh R,G,B > 235)
  const screenWithGlare = mkCanvas((x, y) => {
    if (x >= 18 && x <= 46 && y >= 12 && y <= 36) {
      if (x >= 24 && x <= 40 && y >= 15 && y <= 18) {
        return [245, 245, 245]; // Glare pantulan lampu pada kaca layar
      }
      if (y >= 20 && y <= 26 && x >= 22 && x <= 42) return [40, 30, 25];
      return [180, 130, 100];
    }
    return [80, 85, 90];
  });
  assert.strictEqual(FaceGuard.fallbackCheck(screenWithGlare.video, screenWithGlare.cvs, screenWithGlare.ctx), false, 'foto di layar HP / laptop dengan glare kaca HARUS ditolak');

  // 2. Wajah manusia asli di ruangan normal dengan pencahayaan ruangan alami (rongga mata realistis Y ~ 65) WAJIB diterima
  const realFaceNormalRoom = mkCanvas((x, y) => {
    if (x >= 18 && x <= 46 && y >= 12 && y <= 36) {
      if (y >= 20 && y <= 26 && x >= 22 && x <= 42) return [75, 65, 60]; // Rongga mata manusia di ruangan normal
      return [180, 130, 100];
    }
    return [80, 85, 90];
  });
  assert.strictEqual(FaceGuard.fallbackCheck(realFaceNormalRoom.video, realFaceNormalRoom.cvs, realFaceNormalRoom.ctx), true, 'wajah manusia asli di ruangan normal HARUS diterima');

  // 3. Foto kertas diam / wallpaper dinding (statis total tanpa dinamika biologis)
  FaceGuard.resetLiveness();
  const staticPhoto = mkCanvas((x, y) => {
    if (x >= 18 && x <= 46 && y >= 12 && y <= 36) {
      if (y >= 20 && y <= 26 && x >= 22 && x <= 42) return [75, 65, 60];
      return [180, 130, 100];
    }
    return [80, 85, 90];
  });

  // Uji liveness: foto diam di dinding tertahan di stage challenge dan TIDAK PERNAH terverifikasi
  FaceGuard.checkLiveness(staticPhoto.video, staticPhoto.cvs, staticPhoto.ctx);
  FaceGuard.checkLiveness(staticPhoto.video, staticPhoto.cvs, staticPhoto.ctx);
  for (let i = 0; i < 5; i++) {
    const res = FaceGuard.checkLiveness(staticPhoto.video, staticPhoto.cvs, staticPhoto.ctx);
    assert.strictEqual(res.stage, 'challenge', 'foto di wallpaper/kertas harus tertahan di challenge');
  }
  assert.strictEqual(FaceGuard.isLivenessVerified(), false, 'foto wallpaper/kertas tidak boleh lolos liveness');
});

test('proctor: pencatatan instan keluar layar dan toleransi biometrik wajah tanpa tuduhan keliru', () => {
  const s = FG.start('a1', 0);

  // 1. Keluar layar 1 detik (1000ms) langsung tercatat (kepastian digital OS, GRACE_MS = 500ms)
  FG.leave(s, 1000, 'hidden');
  const sumLive = FG.summary(s, 1600);
  assert.strictEqual(sumLive.n, 1, 'kepergian live >= 500ms langsung masuk hitungan ringkasan');
  const ep1 = FG.back(s, 2000);
  assert.ok(ep1 && ep1.ms === 1000, 'episode keluar layar 1 detik tidak dibuang');
  assert.strictEqual(s.n, 1, 's.n bertambah menjadi 1');
  assert.strictEqual(s.ms, 1000, 's.ms tercatat 1000ms');

  // 2. Micro-movement / kedipan mata / menunduk < 3000ms (FACE_GRACE_MS): TIDAK dituduh curang
  FG.leaveFace(s, 3000);
  const sumFaceMicro = FG.summary(s, 4500); // 1500ms < 3000ms
  assert.strictEqual(sumFaceMicro.vn, 0, 'micro-movement < 3000ms tidak dicatat');
  const epIgnored = FG.backFace(s, 5000); // 2000ms < 3000ms
  assert.strictEqual(epIgnored, null, 'micro-movement di bawah masa tenggang dibuang');
  assert.strictEqual(s.faceN, 0, 's.faceN tetap 0');

  // 3. Wajah hilang nyata di atas masa tenggang (>= 3000ms, contoh 3500ms) langsung tercatat
  FG.leaveFace(s, 6000);
  const sumFaceLive = FG.summary(s, 9500); // 3500ms >= 3000ms
  assert.strictEqual(sumFaceLive.vn, 1, 'wajah hilang live >= 3000ms masuk hitungan ringkasan');
  const epFace1 = FG.backFace(s, 9500);
  assert.ok(epFace1 && epFace1.ms === 3500, 'episode wajah hilang 3.5 detik tercatat');
  assert.strictEqual(s.faceN, 1, 's.faceN bertambah menjadi 1');
  assert.strictEqual(s.faceMs, 3500, 's.faceMs tercatat 3500ms');

  // 4. Kepergian ke-2 kali secara berulang menaikkan angka tanpa desinkronisasi
  FG.leave(s, 10000, 'blur');
  const ep2 = FG.back(s, 11000);
  assert.ok(ep2 && ep2.ms === 1000);
  assert.strictEqual(s.n, 2, 'kepergian ke-2 langsung menaikkan hitungan ke 2x');
  assert.strictEqual(s.ms, 2000);

  FG.leaveFace(s, 12000);
  const epFace2 = FG.backFace(s, 16000); // 4000ms
  assert.ok(epFace2 && epFace2.ms === 4000);
  assert.strictEqual(s.faceN, 2, 'wajah hilang ke-2 langsung menaikkan hitungan ke 2x');
  assert.strictEqual(s.faceMs, 7500);
});

test('face-guard: enrollment profil biometrik awal mengunci ciri wajah dan kebal goncangan/gerakan wajar', () => {
  const FaceGuard = require('../features/class-hub/fiezel-face-guard.js');
  const w = 64, h = 48;
  const mkCanvas = (fn) => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const [r, g, b] = fn(x, y);
        data[idx] = r; data[idx + 1] = g; data[idx + 2] = b; data[idx + 3] = 255;
      }
    }
    return { video: { readyState: 2 }, cvs: { width: w, height: h }, ctx: { drawImage() {}, getImageData: () => ({ data }) } };
  };

  FaceGuard.resetLiveness();
  FaceGuard.resetEnrolledProfile();
  assert.strictEqual(FaceGuard.isEnrolled(), false, 'awal: belum ter-enroll');

  // Buat kanvas wajah murid di bawah pencahayaan hangat (lampu bohlam)
  const warmStudentFace = mkCanvas((x, y) => {
    if (x >= 18 && x <= 46 && y >= 12 && y <= 36) {
      if (y >= 20 && y <= 25 && x >= 22 && x <= 42) return [80, 60, 40]; // Mata
      return [195, 140, 95]; // Kulit hangat
    }
    return [70, 75, 80];
  });

  // Kalibrasi tahap 1 & 2
  const t1 = FaceGuard.checkLiveness(warmStudentFace.video, warmStudentFace.cvs, warmStudentFace.ctx);
  assert.strictEqual(t1.stage, 'aligning');
  const t2 = FaceGuard.checkLiveness(warmStudentFace.video, warmStudentFace.cvs, warmStudentFace.ctx);
  assert.strictEqual(t2.stage, 'aligning');

  // m025-560: kalibrasi saja BELUM mengunci profil. Profil yang terkunci mematikan uji
  // anti-foto (spoof_static), jadi ia baru boleh terkunci sesudah liveness lulus.
  assert.strictEqual(FaceGuard.isEnrolled(), false, 'kalibrasi saja tidak boleh mengunci profil (anti-foto harus tetap menyala)');
  const blinkClosed = mkCanvas((x, y) => {
    if (x >= 18 && x <= 46 && y >= 12 && y <= 36) return [195, 140, 95];
    return [70, 75, 80];
  });
  FaceGuard.checkLiveness(warmStudentFace.video, warmStudentFace.cvs, warmStudentFace.ctx);
  FaceGuard.checkLiveness(blinkClosed.video, blinkClosed.cvs, blinkClosed.ctx);
  const realNow = Date.now;
  const t0 = realNow();
  Date.now = () => t0 + 120;
  let tBlink;
  try { tBlink = FaceGuard.checkLiveness(warmStudentFace.video, warmStudentFace.cvs, warmStudentFace.ctx); } finally { Date.now = realNow; }
  assert.strictEqual(tBlink.stage, 'verified', 'kedipan meluluskan liveness');

  // Enrolled profile kini valid dan merekam warna kulit murid
  assert.strictEqual(FaceGuard.isEnrolled(), true, 'setelah liveness lulus: profil biometrik murid terkunci');
  const profile = FaceGuard.getEnrolledProfile();
  assert.ok(profile.valid, 'profile.valid = true');
  assert.ok(profile.cbMean > 0 && profile.crMean > 0, 'chrominance tersimpan');

  // Uji toleransi gerakan:
  // 1. Gerakan maju-mundur (skala wajah mengecil sedikit karena murid mundur)
  const studentLeanBack = mkCanvas((x, y) => {
    if (x >= 22 && x <= 42 && y >= 16 && y <= 32) {
      if (y >= 21 && y <= 24 && x >= 25 && x <= 39) return [80, 60, 40];
      return [195, 140, 95];
    }
    return [70, 75, 80];
  });
  assert.strictEqual(FaceGuard.fallbackCheck(studentLeanBack.video, studentLeanBack.cvs, studentLeanBack.ctx), true, 'mundur sedikit tetap terdeteksi hadir berkat profil adaptif');

  // 2. Tangan gemetar / kemiringan HP (centroid bergeser ke pinggir)
  const studentTilt = mkCanvas((x, y) => {
    if (x >= 10 && x <= 38 && y >= 14 && y <= 38) {
      if (y >= 22 && y <= 27 && x >= 14 && x <= 34) return [80, 60, 40];
      return [195, 140, 95];
    }
    return [70, 75, 80];
  });
  assert.strictEqual(FaceGuard.fallbackCheck(studentTilt.video, studentTilt.cvs, studentTilt.ctx), true, 'kemiringan wajar tetap terdeteksi');
});

/* ---------------------------- 11 · audit m025-560: celah liveness, kamera, laporan nc --- */

/* Kanvas 64x48 dengan derau sensor deterministik — kamera nyata tidak pernah menghasilkan
   dua bingkai identik; foto cetak di depan kamera pun tetap berderau, tetapi derau saja
   tidak cukup untuk lolos (lihat uji di bawah). */
function mkFaceFrame(opts) {
  const { shiftX = 0, noise = 0, leftEye = null, seed = 1 } = opts || {};
  let st = seed;
  const rnd = () => { st = (st * 1103515245 + 12345) & 0x7fffffff; return st / 0x7fffffff; };
  const w = 64, h = 48, data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, ax = x - shiftX;
      let c = [80, 85, 90];
      if (ax >= 18 && ax <= 46 && y >= 12 && y <= 36) {
        c = (y >= 20 && y <= 26 && ax >= 22 && ax <= 42) ? ((leftEye && ax < 32) ? leftEye : [75, 65, 60]) : [180, 130, 100];
      }
      const n = noise ? Math.round((rnd() - 0.5) * 2 * noise) : 0;
      data[i] = c[0] + n; data[i + 1] = c[1] + n; data[i + 2] = c[2] + n; data[i + 3] = 255;
    }
  }
  return { video: { readyState: 2 }, cvs: { width: w, height: h }, ctx: { drawImage() {}, getImageData: () => ({ data }) } };
}
/** Jalankan checkLiveness dengan jam tiruan (tick preflight 60 ms) sampai lulus atau habis. */
function runLiveness(FaceGuard, frameAt, maxMs) {
  const realNow = Date.now;
  let now = 1e12;
  Date.now = () => now;
  try {
    FaceGuard.resetLiveness();
    let res = null;
    for (let i = 0; now - 1e12 <= maxMs; i++) {
      const f = frameAt(i);
      res = FaceGuard.checkLiveness(f.video, f.cvs, f.ctx);
      if (res.stage === 'verified') return { res, ms: now - 1e12 };
      now += 60;
    }
    return { res, ms: null };
  } finally { Date.now = realNow; }
}

test('face-guard (m025-560): foto diam & foto digeser yang ditahan 10 dtk TIDAK PERNAH lolos liveness', () => {
  const FaceGuard = require('../features/class-hub/fiezel-face-guard.js');
  // Dulu: profil terkunci sesudah 2 tick mematikan spoof_static, lalu 22 tick (~1,3 dtk)
  // "diam tenang" meluluskan foto cetak. Foto yang digeser 5 px dulu lolos sebagai "toleh".
  const diam = runLiveness(FaceGuard, () => mkFaceFrame(), 10000);
  assert.strictEqual(diam.ms, null, 'foto diam tidak boleh lolos: ' + JSON.stringify(diam.res));
  assert.strictEqual(FaceGuard.isEnrolled(), false, 'profil tidak terkunci untuk foto');
  const geser = runLiveness(FaceGuard, (i) => mkFaceFrame({ shiftX: i < 3 ? 0 : 5 }), 10000);
  assert.strictEqual(geser.ms, null, 'foto digeser sekali tidak boleh lolos sebagai tolehan');
  const goyang = runLiveness(FaceGuard, (i) => mkFaceFrame({ shiftX: (i % 10) < 5 ? 0 : 3 }), 10000);
  assert.strictEqual(goyang.ms, null, 'foto yang digoyang kaku di tangan tidak boleh lolos');
});

test('face-guard (m025-560): wajah hidup lolos — diam tenang >= 3 dtk (jam dinding), kedip, atau toleh 3D', () => {
  const FaceGuard = require('../features/class-hub/fiezel-face-guard.js');
  const tenang = runLiveness(FaceGuard, (i) => mkFaceFrame({ noise: 4, seed: i + 1 }), 10000);
  assert.ok(tenang.ms !== null, 'wajah hidup yang diam tenang harus lolos: ' + JSON.stringify(tenang.res));
  assert.ok(tenang.ms >= FaceGuard.STEADY_HOLD_MS, 'diam tenang butuh >= 3 dtk nyata, bukan 1,3 dtk: ' + tenang.ms);
  assert.strictEqual(tenang.res.steady, true);
  assert.strictEqual(FaceGuard.isEnrolled(), true, 'profil baru terkunci SESUDAH liveness lulus');
  const toleh = runLiveness(FaceGuard, (i) => mkFaceFrame({ noise: 4, seed: i + 1, leftEye: i >= 6 ? [110, 95, 85] : null }), 10000);
  assert.ok(toleh.ms !== null && toleh.res.turn === true, 'toleh kepala 3D lolos: ' + JSON.stringify(toleh.res));
  // Progres preflight mengikuti liveness sebenarnya (dibatasi 95% sebelum lulus).
  const realNow = Date.now; let now = 1e12; Date.now = () => now;
  try {
    FaceGuard.resetLiveness();
    let last = null;
    for (let i = 0; i < 20; i++) { const f = mkFaceFrame({ noise: 4, seed: i + 1 }); last = FaceGuard.checkLiveness(f.video, f.cvs, f.ctx); now += 60; }
    assert.ok(last.stage === 'challenge' && last.progress > 0 && last.progress <= 95, 'progres jujur: ' + JSON.stringify(last));
  } finally { Date.now = realNow; }
});

test('face-guard (m025-560): kamera beku (bingkai identik >= 3 dtk) terdeteksi; derau kamera hidup tidak', () => {
  const FaceGuard = require('../features/class-hub/fiezel-face-guard.js');
  const sig = () => { const a = new Float32Array(192); for (let k = 0; k < 192; k++) a[k] = 100 + (k % 7); return a; };
  const beku = { sig: null, t: 0, since: 0 };
  let frozen = false;
  for (let t = 0; t <= 3500; t += 250) frozen = FaceGuard.freezeStep(beku, sig(), t);
  assert.strictEqual(frozen, true, 'stream yang berhenti (track dibisukan, kamera direbut, kamera virtual gambar diam) = tidak hadir');
  const hidup = { sig: null, t: 0, since: 0 };
  let st = 3, anyFrozen = false;
  for (let t = 0; t <= 10000; t += 250) {
    const a = sig();
    for (let k = 0; k < 192; k++) { st = (st * 1103515245 + 12345) & 0x7fffffff; if (st % 9 === 0) a[k] += 1; }
    anyFrozen = FaceGuard.freezeStep(hidup, a, t) || anyFrozen;
  }
  assert.strictEqual(anyFrozen, false, 'derau sensor sekecil apa pun = kamera hidup');
  const src = read('features/class-hub/fiezel-face-guard.js');
  assert.ok(/visibilityState === 'hidden'/.test(src), 'halaman tersembunyi tidak dihitung dua kali sebagai wajah hilang');
  assert.ok(/readyState === 'ended'/.test(src) && /tr\.muted/.test(src), 'track ended/muted = kamera tidak mengawasi');
  assert.ok(/onCameraLost/.test(src), 'kamera yang tidak bisa disambung ulang dilaporkan');
});

test('face-guard (m025-560): profil yang dipulihkan hanya menerima kunci numerik', () => {
  const FaceGuard = require('../features/class-hub/fiezel-face-guard.js');
  FaceGuard.resetLiveness();
  assert.strictEqual(FaceGuard.setEnrolledProfile({ valid: true, sampleCount: 0, cbMean: 110, crMean: 150 }), false, 'profil tanpa sampel tidak valid');
  FaceGuard.resetLiveness();
  assert.strictEqual(FaceGuard.setEnrolledProfile({ valid: true, sampleCount: 9, cbMean: 110, crMean: 150, skinCountMean: 'x', evil: '<img>' }), true);
  const p = FaceGuard.getEnrolledProfile();
  assert.strictEqual(p.cbMean, 110);
  assert.strictEqual(p.evil, undefined, 'kunci asing tidak ikut');
  assert.strictEqual(p.skinCountMean, 350, 'nilai non-numerik diabaikan');
  FaceGuard.resetLiveness();
});

test('face-guard (m025-560): start() ganda berbagi satu stream; stop() saat izin ditunggu tidak membocorkan kamera', async () => {
  const FaceGuard = require('../features/class-hub/fiezel-face-guard.js');
  const origNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const origDoc = globalThis.document;
  let calls = 0; const pending = [];
  const mkStream = () => { const s = { stopped: 0, getTracks: () => [{ stop: () => { s.stopped++; } }] }; return s; };
  Object.defineProperty(globalThis, 'navigator', { value: { mediaDevices: { getUserMedia: () => { calls++; return new Promise((r) => pending.push(r)); } } }, configurable: true, writable: true });
  const el = () => ({ style: {}, setAttribute() {}, play: () => Promise.resolve(), getContext: () => ({ drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(64 * 48 * 4) }) }) });
  globalThis.document = Object.assign({}, origDoc || {}, { visibilityState: 'visible', createElement: el, body: { appendChild() {} } });
  try {
    FaceGuard.stop();
    const p1 = FaceGuard.start({}), p2 = FaceGuard.start({});
    assert.strictEqual(calls, 1, 'panggilan kedua tidak membuka stream kedua');
    assert.strictEqual(p1, p2, 'kedua pemanggil menunggu janji yang sama');
    const s1 = mkStream(); pending[0](s1);
    const r = await p1;
    assert.ok(r.ok && FaceGuard.isActive());
    FaceGuard.stop();
    assert.strictEqual(s1.stopped, 1, 'stop mematikan track');

    const p3 = FaceGuard.start({});
    FaceGuard.stop();                       // murid keluar saat dialog izin masih terbuka
    const p4 = FaceGuard.start({});         // lalu masuk lagi
    const sLate = mkStream(), sNew = mkStream();
    pending[1](sLate); pending[2](sNew);
    const r3 = await p3, r4 = await p4;
    assert.strictEqual(r3.ok, false, 'stream yang datang sesudah stop dibuang');
    assert.strictEqual(sLate.stopped, 1, 'dan track-nya dimatikan (lampu kamera padam)');
    assert.ok(r4.ok && sNew.stopped === 0, 'start yang baru tetap jalan');
  } finally {
    FaceGuard.stop();
    if (origNav) Object.defineProperty(globalThis, 'navigator', origNav); else delete globalThis.navigator;
    globalThis.document = origDoc;
  }
});

test('laporan nc (m025-560): "Lanjut Tanpa Kamera" benar-benar sampai ke guru', async () => {
  // Dulu tombol berjanji "Dilaporkan ke Guru", tetapi noCamera tidak pernah masuk payload.
  const s = FG.start('a-nc', 0);
  assert.strictEqual(FG.payload(s, 1000).nc, undefined, 'tanpa bendera: bentuk payload lama tidak berubah');
  FG.markNoCamera(s);
  assert.strictEqual(FG.payload(s, 1000).nc, 1);
  assert.strictEqual(FG.restore(JSON.parse(JSON.stringify(s))).noCamera, true, 'bendera tahan muat ulang');

  const core = await import('../workers/api/teacher/class-sync-core.js');
  const base = { cls: 'FZ-AB2C3D', name: 'Ani', skills: { past_tense: { c: 2, t: 3 } } };
  const ok = core.normalizeReport(Object.assign({ assign: [{ id: 'ujian-nc', s: 1, f: { n: 0, s: 0, x: 0, nc: 1 } }] }, base), Date.now());
  assert.ok(ok.ok, JSON.stringify(ok));
  assert.deepStrictEqual(ok.report.assign[0].f, { n: 0, s: 0, x: 0, nc: 1 });
  const bad = core.normalizeReport(Object.assign({ assign: [{ id: 'ujian-nc', f: { n: 0, s: 0, x: 0, nc: 'kamera rusak' } }] }, base), Date.now());
  assert.ok(!bad.ok && bad.reason === 'bad_assign_focus', 'nc hanya bendera 1 — bukan teks bebas');

  const TS = globalThis.FiezelTeacherStore;
  const c = TS.normalizeClass({ id: 'c-nc', code: 'FZ-AB2C3D', name: 'Kelas 8A', level: 'A2', students: [TS.newStudent('Ani')], assignments: [] });
  const a = TS.buildAssignment({ title: 'Ujian kamera', skills: ['past_tense'], itemIds: ['x1'], mode: 'ujian' });
  c.assignments.push(a);
  const laporan = (f) => TS.parseLearnerPayload({ v: 1, name: 'Ani', at: Date.now(), skills: { past_tense: { c: 1, t: 1 } }, lessons: 1, cls: 'FZ-AB2C3D', assign: [{ id: a.id, s: 1, f: f }] });
  const r1 = TS.ingest(c, laporan({ n: 0, s: 0, x: 0, nc: 1 }));
  assert.strictEqual(r1.focusEvents.length, 1, 'ujian tanpa kamera membangunkan guru walau keluar layar 0×');
  const f = c.assignments[0].focus[r1.student.id];
  assert.strictEqual(f.nc, 1);
  assert.strictEqual(TS.focusLevel(f), 'ringan', 'tanpa kamera tidak dilabeli bersih');
  assert.ok(/kamera/i.test(TS.focusLabel(f)), TS.focusLabel(f));
  const kabar = TS.inboxText(Object.assign({ at: Date.now() }, r1.focusEvents[0]));
  assert.ok(/Ani/.test(kabar) && /Ujian kamera/.test(kabar) && /kamera/i.test(kabar), kabar);
  assert.ok(!/keluar dari layar/.test(kabar), 'tidak menuduh keluar layar yang tidak terjadi: ' + kabar);
  assert.strictEqual(TS.ingest(c, laporan({ n: 0, s: 0, x: 0, nc: 1 })).focusEvents.length, 0, 'laporan ulang tidak membangunkan guru dua kali');
  const hub = read('features/class-hub/fiezel-class-hub.js'), shell = read('features/teacher/fiezel-teacher-shell.js');
  assert.ok(/f\.n && !f\.vn && !f\.nc/.test(hub), 'chip guru muncul untuk ujian tanpa kamera');
  assert.ok(/f && \(f\.n \|\| f\.nc\)/.test(shell), 'laci murid memuat ujian tanpa kamera');
});

test('class-hub (m025-560): preflight tidak dicatat sebagai pelanggaran; bypass mematikan kamera & melapor nc', async () => {
  const Hub = globalThis.FiezelClassHub, TS = globalThis.FiezelTeacherStore, LF = globalThis.FiezelLearnerFlow, Bank = globalThis.FiezelReviewBank;
  const ids = Bank.pick('past_tense', 3, 5).map((x) => x.id);
  assert.ok(TS.acceptAssignmentPayload({ v: 1, t: 'assign', id: 'ujian-audit-nc', title: 'Ujian audit', skills: ['past_tense'], itemIds: ids, minutes: 10, from: 'Guru', cls: 'FZ-AB2C3D', mode: 'ujian', timer: 10, faceGuard: true }));
  let opts = null, stops = 0, active = false;
  const origFaceG = globalThis.FiezelFaceGuard;
  globalThis.FiezelFaceGuard = {
    isSupported: () => true, isActive: () => active,
    start: async (o) => { opts = o; active = true; return { ok: true, active: true }; },
    stop: () => { stops++; active = false; },
    resetLiveness: () => {}, checkNow: () => false, attachPreview: () => true,
    checkLiveness: () => ({ stage: 'challenge', ok: true, progress: 10 })
  };
  const sEl = { innerHTML: '', _h: {}, addEventListener(t, fn) { (this._h[t] = this._h[t] || []).push(fn); }, querySelector: () => null, fire(t, target) { (this._h[t] || []).forEach((fn) => fn({ target, preventDefault() {} })); } };
  const btn = (k) => { const b = { getAttribute: (a) => (a === 'data-ch' ? k : null) }; b.closest = (sel) => (sel === '[data-ch]' ? b : null); return b; };
  const senv = { toast(t) { senv.last = t; }, go() {}, afterRender() {} };
  try {
    Hub.mountStudent(sEl, senv);
    Hub.openAssignment('ujian-audit-nc');
    const u = Hub._studentUi();
    sEl.fire('click', btn('start-face-verify'));
    await new Promise((r) => setTimeout(r, 30));
    assert.strictEqual(u.facePreflight.status, 'scanning');
    // Murid masih membetulkan posisi di oval: kamera melapor "tidak ada wajah".
    opts.onAbsent(Date.now() - 6000);
    opts.onWarning(true, 6000);
    opts.onAbsentEpisode(6000);
    assert.strictEqual(u.focus.faceAwaySince, 0, 'preflight bukan bagian ujian — tidak membuka episode');
    assert.strictEqual(u.faceWarn, false, 'tidak ada kartu peringatan di layar preflight');
    assert.strictEqual(FG.summary(u.focus, Date.now()).vn, 0);

    u.facePreflight = { status: 'error', reason: 'face_not_detected' };
    const stopsBefore = stops;
    sEl.fire('click', btn('bypass-face-verify'));
    assert.ok(stops > stopsBefore, '"Lanjut Tanpa Kamera" benar-benar mematikan kamera');
    assert.strictEqual(u.runner.noCamera, true);
    assert.strictEqual(u.focus.noCamera, true);
    const lap = (LF._state().doneAssign || []).filter((x) => x.id === 'ujian-audit-nc')[0];
    assert.ok(lap && lap.f && lap.f.nc === 1, 'nc = 1 masuk laporan ke guru: ' + JSON.stringify(lap));

    // Hasil akhir MENIMPA entri sedang-mengerjakan: nc tidak boleh hilang di sana, baik tanpa
    // kepergian (n = 0) maupun bersama kepergian (n > 0).
    const akhir0 = LF.recordAssignmentResult({ id: 'nc-akhir-0', title: 'x', skill: 'past_tense', mode: 'ujian', results: [{ itemId: 'i1', skill: 'past_tense', correct: true, chosen: 0 }], focus: { n: 0, s: 0, x: 0, nc: 1 } });
    assert.strictEqual(akhir0.entry.f && akhir0.entry.f.nc, 1, 'hasil akhir tanpa kepergian tetap membawa nc');
    const akhir2 = LF.recordAssignmentResult({ id: 'nc-akhir-2', title: 'x', skill: 'past_tense', mode: 'ujian', results: [{ itemId: 'i1', skill: 'past_tense', correct: true, chosen: 0 }], focus: { n: 2, s: 30, x: 20, nc: 1 } });
    assert.deepStrictEqual(akhir2.entry.f, { n: 2, s: 30, x: 20, nc: 1 }, 'hasil akhir dengan kepergian tetap membawa nc');
    const akhirBersih = LF.recordAssignmentResult({ id: 'nc-akhir-b', title: 'x', skill: 'past_tense', mode: 'ujian', results: [{ itemId: 'i1', skill: 'past_tense', correct: true, chosen: 0 }], focus: { n: 0, s: 0, x: 0 } });
    assert.strictEqual(akhirBersih.entry.f, undefined, 'ujian bersih berkamera: bentuk lama tidak berubah');
  } finally {
    Hub.unmountStudent();
    globalThis.FiezelFaceGuard = origFaceG;
  }
});

test('class-hub (m025-560): muat ulang — preflight basi direset, profil verifikasi dipulihkan', async () => {
  const Hub = globalThis.FiezelClassHub, TS = globalThis.FiezelTeacherStore, Bank = globalThis.FiezelReviewBank;
  const ids = Bank.pick('past_tense', 3, 5).map((x) => x.id);
  assert.ok(TS.acceptAssignmentPayload({ v: 1, t: 'assign', id: 'ujian-audit-prof', title: 'Ujian profil', skills: ['past_tense'], itemIds: ids, minutes: 10, from: 'Guru', cls: 'FZ-AB2C3D', mode: 'ujian', timer: 10, faceGuard: true }));
  const startOpts = []; let active = false;
  const profile = { valid: true, sampleCount: 12, cbMean: 108, crMean: 152 };
  const origFaceG = globalThis.FiezelFaceGuard;
  globalThis.FiezelFaceGuard = {
    isSupported: () => true, isActive: () => active,
    start: async (o) => { startOpts.push(o); active = true; return { ok: true, active: true }; },
    stop: () => { active = false; },
    resetLiveness: () => {}, checkNow: () => true, attachPreview: () => true,
    checkLiveness: () => ({ stage: 'verified', ok: true, progress: 100 }),
    isEnrolled: () => true, getEnrolledProfile: () => Object.assign({}, profile)
  };
  const sEl = { innerHTML: '', _h: {}, addEventListener(t, fn) { (this._h[t] = this._h[t] || []).push(fn); }, querySelector: () => null, fire(t, target) { (this._h[t] || []).forEach((fn) => fn({ target, preventDefault() {} })); } };
  const btn = (k) => { const b = { getAttribute: (a) => (a === 'data-ch' ? k : null) }; b.closest = (sel) => (sel === '[data-ch]' ? b : null); return b; };
  const senv = { toast() {}, go() {}, afterRender() {} };
  try {
    Hub.mountStudent(sEl, senv);
    Hub.openAssignment('ujian-audit-prof');
    const u = Hub._studentUi();
    // Halaman dimuat ulang saat preflight "memindai": kamera & pemindainya sudah tiada.
    u.facePreflight = { status: 'scanning', step: 'align' };
    Hub.unmountStudent(); Hub.mountStudent(sEl, senv);
    assert.strictEqual(u.facePreflight.status, 'idle', 'tombol tidak terkunci "Memindai wajah..." selamanya');

    sEl.fire('click', btn('start-face-verify'));
    await new Promise((r) => setTimeout(r, 30));
    assert.strictEqual(u.facePreflight.status, 'verified');
    sEl.fire('click', btn('proceed-exam'));
    assert.deepStrictEqual(u.runner.faceProfile, profile, 'profil hasil verifikasi disimpan bersama ujian');

    active = false;                       // muat ulang: kamera mati, modul hidup lagi
    const before = startOpts.length;
    Hub.unmountStudent(); Hub.mountStudent(sEl, senv);
    assert.ok(startOpts.length > before, 'pengawasan kamera dinyalakan lagi');
    assert.deepStrictEqual(startOpts[startOpts.length - 1].profile, profile, 'dengan profil murid, bukan model universal yang paranoid');
  } finally {
    Hub.unmountStudent();
    globalThis.FiezelFaceGuard = origFaceG;
  }
});

test('face-guard (m025-562): diskriminasi wajah nyata vs bukan wajah (kardus, dinding, telapak tangan, perabot) di sesi ujian', () => {
  const FaceGuard = require('../features/class-hub/fiezel-face-guard.js');
  const w = 64, h = 48;
  const mkCanvas = (fn) => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const [r, g, b] = fn(x, y);
        data[idx] = r; data[idx + 1] = g; data[idx + 2] = b; data[idx + 3] = 255;
      }
    }
    return { video: { readyState: 2 }, cvs: { width: w, height: h }, ctx: { drawImage() {}, getImageData: () => ({ data }) } };
  };

  // 1. Enrollment profil murid saat preflight verifikasi
  FaceGuard.resetLiveness();
  FaceGuard.resetEnrolledProfile();

  const studentFace = mkCanvas((x, y) => {
    if (x >= 18 && x <= 46 && y >= 12 && y <= 36) {
      if (y >= 20 && y <= 25 && x >= 22 && x <= 42) return [80, 60, 40]; // Lekukan mata
      return [195, 140, 95]; // Kulit hangat murid
    }
    return [70, 75, 80];
  });
  const blinkClosed = mkCanvas((x, y) => {
    if (x >= 18 && x <= 46 && y >= 12 && y <= 36) return [195, 140, 95];
    return [70, 75, 80];
  });

  FaceGuard.checkLiveness(studentFace.video, studentFace.cvs, studentFace.ctx);
  FaceGuard.checkLiveness(studentFace.video, studentFace.cvs, studentFace.ctx);
  FaceGuard.checkLiveness(blinkClosed.video, blinkClosed.cvs, blinkClosed.ctx);
  const realNow = Date.now;
  Date.now = () => realNow() + 120;
  try { FaceGuard.checkLiveness(studentFace.video, studentFace.cvs, studentFace.ctx); } finally { Date.now = realNow; }

  assert.strictEqual(FaceGuard.isEnrolled(), true, 'profil murid wajib terkunci setelah preflight');

  // 2. Di dalam sesi ujian (isEnrolled = true):
  // A. Wajah murid yang menghadap layar: WAJIB DITERIMA
  assert.strictEqual(FaceGuard.fallbackCheck(studentFace.video, studentFace.cvs, studentFace.ctx), true, 'wajah murid nyata di sesi ujian wajib diterima');

  // B. Gerakan mundur / menjauh sedikit (skala wajah mengecil): WAJIB DITERIMA
  const studentLeanBack = mkCanvas((x, y) => {
    if (x >= 22 && x <= 42 && y >= 16 && y <= 32) {
      if (y >= 21 && y <= 24 && x >= 25 && x <= 39) return [80, 60, 40];
      return [195, 140, 95];
    }
    return [70, 75, 80];
  });
  assert.strictEqual(FaceGuard.fallbackCheck(studentLeanBack.video, studentLeanBack.cvs, studentLeanBack.ctx), true, 'murid mundur sedikit tetap terdeteksi');

  // C. Kemiringan kepala / ponsel (tilt): WAJIB DITERIMA
  const studentTilt = mkCanvas((x, y) => {
    if (x >= 10 && x <= 38 && y >= 14 && y <= 38) {
      if (y >= 22 && y <= 27 && x >= 14 && x <= 34) return [80, 60, 40];
      return [195, 140, 95];
    }
    return [70, 75, 80];
  });
  assert.strictEqual(FaceGuard.fallbackCheck(studentTilt.video, studentTilt.cvs, studentTilt.ctx), true, 'kemiringan kepala wajar tetap terdeteksi');

  // D. Kardus cokelat di depan kamera (warna mirip kulit tetapi tanpa rongga mata): HARUS DITOLAK
  const cardboard = mkCanvas((x, y) => {
    if (x >= 18 && x <= 46 && y >= 12 && y <= 36) return [190, 140, 95];
    return [70, 75, 80];
  });
  const resCardboard = FaceGuard.analyzeFrame(cardboard.video, cardboard.cvs, cardboard.ctx, null);
  assert.strictEqual(resCardboard.present, false, 'kardus di depan kamera harus ditolak');
  assert.strictEqual(resCardboard.reason, 'no_facial_features', 'alasan penolakan kardus adalah ketiadaan rongga mata');

  // E. Dinding / gorden warna krem/tan (permukaan luas tanpa mata): HARUS DITOLAK
  const tanWall = mkCanvas((x, y) => {
    if (x >= 10 && x <= 54 && y >= 8 && y <= 40) return [185, 138, 92];
    return [70, 75, 80];
  });
  assert.strictEqual(FaceGuard.fallbackCheck(tanWall.video, tanWall.cvs, tanWall.ctx), false, 'dinding krem di tengah harus ditolak');

  // F. Telapak tangan menutupi kamera: HARUS DITOLAK
  const handPalm = mkCanvas((x, y) => {
    if (x >= 20 && x <= 44 && y >= 10 && y <= 38) return [192, 138, 94];
    return [70, 75, 80];
  });
  assert.strictEqual(FaceGuard.fallbackCheck(handPalm.video, handPalm.cvs, handPalm.ctx), false, 'telapak tangan harus ditolak');

  // G. Kardus dengan gradien cahaya plafon (top-lit): HARUS DITOLAK
  const ceilingLitCardboard = mkCanvas((x, y) => {
    if (x >= 18 && x <= 46 && y >= 12 && y <= 36) {
      const val = 210 - (y - 12) * 2;
      return [val, Math.round(val * 0.72), Math.round(val * 0.5)];
    }
    return [70, 75, 80];
  });
  assert.strictEqual(FaceGuard.fallbackCheck(ceilingLitCardboard.video, ceilingLitCardboard.cvs, ceilingLitCardboard.ctx), false, 'kardus bergradien cahaya harus ditolak');
});

/* ------------------- 12 · m025-565: kamera sintetis 3D (tools/face-synth.js) & temporal --- */

/* Gerbang di atas memakai "wajah" berupa persegi kulit + satu pita gelap. Bentuk itu lolos
   semua ambang m025-563 — padahal probe tools/dev/probe-face-robustness.mjs membuktikan
   mesin yang sama menolak 35 dari 37 wajah 3D realistis (rambut hitam terbaca kulit, leher
   & kusen kayu memanjangkan kotak, jendela Haar proporsi tetap). Gerbang di bawah memakai
   renderer yang sama dengan probe, dengan seed tetap — deterministik. */
const FaceSynth = require('../tools/face-synth.js');
const synthCache = new Map();
function synth(sc) {
  const k = JSON.stringify(sc);
  if (!synthCache.has(k)) synthCache.set(k, FaceSynth.mockFrame(sc));
  return synthCache.get(k);
}
const SYN_BASE = { bg: 'kamar', face: { skin: 'sawo' }, seed: 1 };
const SYN_DIM = { bg: 'gelap', exposure: 0.34, wb: [1.12, 1, 0.78], noise: { luma: 4, chroma: 3 } };
const SYN_BACKLIT = { bg: 'jendela', light: { amb: 0.22, dif: 0.26 }, bloom: 0.5, noise: { luma: 2.5, chroma: 1.5 } };
const SYN_FACES = {
  'frontal (rambut hitam pendek)': SYN_BASE,
  'menunduk membaca 25°': FaceSynth.variant(SYN_BASE, { face: { pitch: 25 } }),
  'menoleh kiri 30°': FaceSynth.variant(SYN_BASE, { face: { yaw: -30 } }),
  'menoleh kanan 30°': FaceSynth.variant(SYN_BASE, { face: { yaw: 30 } }),
  'membaca: nunduk 20° + toleh 15°': FaceSynth.variant(SYN_BASE, { face: { pitch: 20, yaw: 15 } }),
  'poni menutup dahi': FaceSynth.variant(SYN_BASE, { face: { hair: 'poni' } }),
  'kerudung hitam': FaceSynth.variant(SYN_BASE, { face: { hijab: [36, 38, 50], hair: null } }),
  'kerudung putih': FaceSynth.variant(SYN_BASE, { face: { hijab: [226, 226, 228], hair: null } }),
  'kacamata + pantulan layar': FaceSynth.variant(SYN_BASE, { face: { glasses: { glare: 0.85 } } }),
  'backlight jendela': FaceSynth.variant(SYN_BASE, SYN_BACKLIT),
  'ruangan redup malam': FaceSynth.variant(SYN_BASE, SYN_DIM),
  'lampu bohlam kuning': FaceSynth.variant(SYN_BASE, { wb: [1.12, 1, 0.8] }),
  'dinding krem di belakang': FaceSynth.variant(SYN_BASE, { bg: 'kamar-krem' }),
  'kulit terang': FaceSynth.variant(SYN_BASE, { face: { skin: 'terang' } }),
  'kulit sangat gelap': FaceSynth.variant(SYN_BASE, { face: { skin: 'sangat-gelap' } })
};
const SYN_OBJECTS = {
  'kardus dipegang di depan kamera': { bg: 'kamar', occluders: [{ kind: 'buku', x0: 12, y0: 5, x1: 52, y1: 44, color: [184, 140, 96] }, { kind: 'tangan', cx: 10, cy: 38, r: 7 }] },
  'kardus penuh': { object: { kind: 'kardus', tape: true, print: true } },
  'dinding krem': { object: { kind: 'dinding' } },
  'meja kayu': { object: { kind: 'meja-kayu' } },
  'gorden': { object: { kind: 'gorden' } },
  'telapak menempel di lensa': { object: { kind: 'telapak-dekat' } },
  'telapak menutupi wajah': FaceSynth.variant(SYN_BASE, { occluders: [{ kind: 'tangan', cx: 31, cy: 25, r: 15 }] }),
  'buku menutup bagian mata': FaceSynth.variant(SYN_BASE, { occluders: [{ kind: 'buku', x0: 0, y0: 0, x1: 64, y1: 27, color: [150, 60, 50] }] }),
  'kursi kosong': { bg: 'kamar' },
  'kamar krem kosong': { bg: 'kamar-krem' }
};
/** Kunci profil murid lewat checkLiveness sungguhan (jam tiruan, tick 60 ms). */
function synthEnroll(FaceGuard, sc) {
  const realNow = Date.now;
  let now = 2e12;
  Date.now = () => now;
  try {
    FaceGuard.resetLiveness();
    for (let i = 0; i < 120; i++) {
      const f = synth(Object.assign({}, sc, { seed: 40 + (i % 12), face: Object.assign({}, sc.face, { cx: 32 + ((i * 7) % 5 - 2) * 0.2 }) }));
      if (FaceGuard.checkLiveness(f.video, f.cvs, f.ctx).stage === 'verified') return true;
      now += 60;
    }
    return false;
  } finally { Date.now = realNow; }
}
function synthPresent(FaceGuard, sc, seed) {
  const f = synth(Object.assign({}, sc, { seed }));
  return FaceGuard.analyzeFrame(f.video, f.cvs, f.ctx, null);
}

test('face-guard (m025-565): wajah 3D realistis terdeteksi — rambut, poni, kerudung, kacamata berpantulan, menunduk/menoleh, backlight, redup', () => {
  const FaceGuard = require('../features/class-hub/fiezel-face-guard.js');
  for (const [name, sc] of Object.entries(SYN_FACES)) {
    for (const seed of [1, 2, 3]) {
      FaceGuard.resetLiveness();
      const r = synthPresent(FaceGuard, sc, seed);
      assert.ok(r.present && !r.isSpoof, `pra-ujian: "${name}" (seed ${seed}) harus hadir, ditolak: ${r.reason}`);
    }
  }
  // Mode ujian: profil dikunci pada wajah frontal, lalu murid membaca/menoleh/kacamata memantul.
  assert.ok(synthEnroll(FaceGuard, SYN_BASE), 'wajah frontal lolos verifikasi');
  for (const name of ['menunduk membaca 25°', 'menoleh kiri 30°', 'menoleh kanan 30°', 'membaca: nunduk 20° + toleh 15°']) {
    for (const seed of [4, 5]) {
      const r = synthPresent(FaceGuard, SYN_FACES[name], seed);
      assert.ok(r.present, `ujian: "${name}" (seed ${seed}) harus hadir, ditolak: ${r.reason}`);
    }
  }
  // Cahaya berubah SESUDAH verifikasi (matahari pindah ke jendela di belakang murid).
  for (const seed of [6, 7]) {
    const r = synthPresent(FaceGuard, FaceSynth.variant(SYN_FACES['backlight jendela'], { face: { pitch: 20 } }), seed);
    assert.ok(r.present, 'ujian: backlight sesudah verifikasi tetap hadir, ditolak: ' + r.reason);
  }
  FaceGuard.resetLiveness();
});

test('face-guard (m025-565): rambut hitam bukan kulit — kotak wajah berhenti di garis rambut & dagu', () => {
  const FaceGuard = require('../features/class-hub/fiezel-face-guard.js');
  FaceGuard.resetLiveness();
  const r = synthPresent(FaceGuard, SYN_BASE, 1);
  // Wajah sintetis: lebar ±21 px, garis rambut → dagu ±17 px. m025-563 mengukur kotak 33x46
  // (rambut sampai ubun-ubun + kusen pintu kayu di tepi + leher sampai seragam).
  assert.ok(r.boxW >= 17 && r.boxW <= 24, 'lebar kotak = lebar wajah, bukan sampai kusen: ' + r.boxW);
  assert.ok(r.boxH >= 13 && r.boxH <= 22, 'tinggi kotak = dahi sampai dagu, tanpa rambut & leher: ' + r.boxH);
  const src = read('features/class-hub/fiezel-face-guard.js');
  assert.ok(/function detectScreenArtifacts\(d, w, minY, maxY, rMin, rMax\)/.test(src), 'silau layar dihitung di dalam siluet wajah');
  const back = synthPresent(FaceGuard, SYN_FACES['backlight jendela'], 1);
  assert.notStrictEqual(back.reason, 'spoof_screen', 'jendela terang di belakang murid bukan "foto di layar HP"');
});

test('face-guard (m025-565): bukan wajah ditolak — kardus, dinding, meja, gorden, telapak, buku, kursi kosong', () => {
  const FaceGuard = require('../features/class-hub/fiezel-face-guard.js');
  const check = (mode) => {
    for (const [name, sc] of Object.entries(SYN_OBJECTS)) {
      for (const seed of [1, 2]) {
        const r = synthPresent(FaceGuard, sc, seed);
        assert.ok(!r.present, `${mode}: "${name}" (seed ${seed}) harus ditolak`);
      }
    }
  };
  FaceGuard.resetLiveness();
  check('pra-ujian');
  assert.ok(synthEnroll(FaceGuard, SYN_BASE));
  check('ujian');
  const yawFar = synthPresent(FaceGuard, FaceSynth.variant(SYN_BASE, { face: { yaw: 75 } }), 1);
  assert.strictEqual(yawFar.present, false, 'menoleh jauh 75° (wajah tampak samping) di mode ujian');
  assert.strictEqual(yawFar.reason, 'face_turned_away');
  FaceGuard.resetLiveness();
});

test('face-guard (m025-565): foto berderau tidak lolos liveness lewat kedip/toleh palsu', () => {
  const FaceGuard = require('../features/class-hub/fiezel-face-guard.js');
  // m025-563: lokalisasi yang melompat pada wajah kecil di foto terbaca sebagai "toleh" —
  // foto cetak lolos dalam 240 ms. Kini kedip/toleh hanya dari bingkai yang stabil, jadi foto
  // paling cepat hanya bisa mencapai jalur diam-tenang (batas jujur 64x48, lihat handoff).
  const PHOTO = { bg: 'kamar', face: { skin: 'sawo' }, photo: { kind: 'cetak', x0: 14, y0: 4, x1: 50, y1: 44 }, noise: { luma: 1.2, chroma: 0.8 } };
  const r = runLiveness(FaceGuard, (i) => synth(Object.assign({}, PHOTO, { seed: 1 + (i % 16) })), FaceGuard.STEADY_HOLD_MS - 200);
  assert.strictEqual(r.ms, null, 'foto tidak boleh lolos sebelum jalur diam-tenang selesai: ' + JSON.stringify(r.res));
  FaceGuard.resetLiveness();
});

test('face-guard (m025-565): 2 sampel/dtk, satu readback per tick, debounce jam dinding + konfirmasi dua sampel', async () => {
  const FaceGuard = require('../features/class-hub/fiezel-face-guard.js');
  assert.ok(synthEnroll(FaceGuard, SYN_BASE));
  const profile = FaceGuard.getEnrolledProfile();
  const face = (t) => synth(Object.assign({}, FaceSynth.variant(SYN_BASE, { face: { pitch: 20 } }), { seed: 1 + Math.floor(t / 500) % 6 }));
  const black = synth({ bg: [0, 0, 0], noise: { luma: 0.5, chroma: 0 } });
  const away = synth({ bg: 'kamar' });

  const origNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const origDoc = globalThis.document, origSI = globalThis.setInterval, origCI = globalThis.clearInterval, realNow = Date.now;
  let current = face(0), tick = null, tickMs = 0, draws = 0, reads = 0, now = 3e12;
  const track = { readyState: 'live', muted: false, stop() {} };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  Object.defineProperty(globalThis, 'navigator', { value: { mediaDevices: { getUserMedia: () => Promise.resolve(stream) } }, configurable: true, writable: true });
  globalThis.document = { visibilityState: 'visible', body: { appendChild() {} }, createElement: (tag) => (tag === 'canvas'
    ? { getContext: () => ({ drawImage() { draws++; }, getImageData() { reads++; return { data: current.data }; } }) }
    : { style: {}, readyState: 4, paused: false, setAttribute() {}, play: () => Promise.resolve(), parentNode: { removeChild() {} } }) };
  globalThis.setInterval = (fn, ms) => { tick = fn; tickMs = ms; return 1; };
  globalThis.clearInterval = () => {};
  Date.now = () => now;
  async function run(label, ms, frameAt) {
    const ev = { warn: [], absent: [], episode: [], present: [] };
    FaceGuard.stop();
    const t0 = now;
    const res = await FaceGuard.start({
      profile,
      onWarning: (w) => { if (w) ev.warn.push(now - t0); },
      onAbsent: () => ev.absent.push(now - t0),
      onAbsentEpisode: () => ev.episode.push(now - t0),
      onPresent: (d) => ev.present.push(now - t0)
    });
    assert.ok(res.ok, label + ': start');
    for (let t = 0; t <= ms; t += tickMs) { now = t0 + t; current = frameAt(t); tick(); }
    FaceGuard.stop();
    now += 1000;
    return ev;
  }
  try {
    const calm = await run('tenang', 20000, face);
    assert.strictEqual(FaceGuard.SAMPLE_INTERVAL_MS, 500);
    assert.strictEqual(tickMs, 500, 'penjaga ujian berdetak 2x/dtk, bukan 4x');
    assert.strictEqual(draws, reads);
    assert.strictEqual(reads, Math.floor(20000 / 500) + 1, 'tepat satu drawImage + getImageData per tick');
    assert.deepStrictEqual(calm.warn, [], 'murid membaca tenang: nol peringatan');

    const drops = await run('frame drop', 20000, (t) => ((t >= 5000 && t < 5500) || (t >= 10000 && t < 11000) ? black : face(t)));
    assert.deepStrictEqual(drops.absent, [], '1–2 bingkai gagal (lag kamera) bahkan tidak membuka episode');
    assert.deepStrictEqual(drops.warn, []);

    const flaky = await run('tersendat', 20000, (t) => (Math.floor(t / 500) % 2 ? black : face(t)));
    assert.deepStrictEqual(flaky.warn, [], 'deteksi tersendat 50% tidak pernah memunculkan peringatan');

    const gone = await run('pergi', 16000, (t) => (t >= 4000 && t < 12000 ? away : face(t)));
    assert.strictEqual(gone.warn.length, 1);
    assert.ok(gone.warn[0] - 4000 >= 3000 && gone.warn[0] - 4000 <= 3500, 'peringatan 3 dtk sesudah wajah hilang: ' + gone.warn[0]);
    assert.strictEqual(gone.episode.length, 1, 'episode tercatat sesudah 4,5 dtk');
    assert.ok(gone.present.length === 1 && gone.present[0] >= 12000 && gone.present[0] <= 13000, 'kembali = episode ditutup: ' + gone.present);

    const flash = await run('kilasan', 16000, (t) => (t >= 4000 && t < 12000 ? (t % 2000 === 0 ? face(t) : away) : face(t)));
    assert.strictEqual(flash.warn.length, 1, 'kilasan "hadir" tunggal tiap 2 dtk tidak memutar balik jam');
    assert.ok(flash.warn[0] - 4000 <= 4000, 'peringatan tetap muncul: ' + flash.warn[0]);
  } finally {
    FaceGuard.stop();
    Date.now = realNow;
    globalThis.setInterval = origSI; globalThis.clearInterval = origCI;
    if (origNav) Object.defineProperty(globalThis, 'navigator', origNav); else delete globalThis.navigator;
    globalThis.document = origDoc;
    FaceGuard.resetLiveness();
  }
});

(async () => {
  let fail = 0;
  for (const [name, fn] of tests) {
    try { await fn(); console.log('ok - ' + name); } catch (e) { fail++; console.log('FAIL - ' + name + '\n  ' + (e && e.stack || e)); }
  }
  console.log(fail ? `\n${fail} gagal` : '\nSemua gerbang pendeteksi keluar layar lulus');
  process.exit(fail ? 1 : 0);
})();
