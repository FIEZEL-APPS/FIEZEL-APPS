/**
 * FIEZEL — fiezel-class-hub.js · KELAS = pusat hubungan Guru ↔ Murid ↔ Braincore.
 * Satu modul, dua wajah: mountStudent (tab Kelas di bottom nav) dan mountTeacher (view
 * "Kelas" di Ruang Guru). Keduanya membaca kontrak data yang sama (payload tugas v1 +
 * laporan v1) lewat FiezelTeacherStore, FiezelLearnerFlow, FiezelReviewBank, dan
 * FiezelBraincoreReview. Tidak ada penyimpanan baru selain riwayat kiriman murid.
 */
(function (root) {
  'use strict';

  /* m025-265 · sapuan kebocoran Thai: naskah modul ini dulu literal Indonesia, jadi murid
     yang memilih th tetap membacanya dalam bahasa Indonesia. t() fail-soft: kalau copy-map
     belum termuat, fallback id yang tampil — bukan kunci mentah. */
  /* `params` menyusul m025-267 (pendeteksi keluar layar): kalimatnya membawa angka
     ({n}, {detik}), dan menempelkan angka DI LUAR t() akan memaksa urutan kata Indonesia
     ke naskah Thai. Pemanggil lama yang hanya mengirim (k, fb) tidak berubah artinya. */
  function t(k, fb, params) {
    var s;
    try { var I = (typeof self !== 'undefined' ? self : this).FiezelI18n; s = I && I.t ? I.t(k, params) : undefined; } catch (_) {}
    if (s === undefined || s === k) s = fb == null ? k : fb;
    if (params) s = String(s).replace(/\{(\w+)\}/g, function (m, n) { return Object.prototype.hasOwnProperty.call(params, n) ? String(params[n]) : m; });
    return s;
  }
  if (!root) return;
  var SUB_KEY = 'fiezel-class-submissions-v1', UI_KEY = 'fiezel-class-hub-v1';
  function R() { return root.FiezelBraincoreReview; }
  function FG() { return root.FiezelFocusGuard; }
  function FaceG() { return root.FiezelFaceGuard; }
  function T() { return root.FiezelTeacherStore; }
  function B() { return root.FiezelReviewBank; }
  function LF() { return root.FiezelLearnerFlow; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[m]; }); }
  function pct(v) { return v == null ? '—' : Math.round(v * 100) + '%'; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function icon(n) { var I = root.FiezelTeacherIcons; return (I && typeof I.has === 'function' && I.has(n)) ? I.svg(n) : '<i data-lucide="' + n + '" aria-hidden="true"></i>'; }
  function fmtDate(v) { try { var d = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v + 'T00:00:00') : new Date(v); var I = (typeof self !== 'undefined' ? self : this).FiezelI18n; var loc = I && I.getLocale && I.getLocale() === 'th' ? 'th-TH' : 'id-ID'; return d.toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short' }); } catch (_) { return String(v || ''); } }
  function phaseLabelOf(u) { var p = u && u.phaseId; return p === 'fase_d' ? t('kelas.fase-d', 'Fase D (SMP)') : p === 'fase_e' ? t('kelas.fase-e', 'Fase E (SMA 10)') : t('kelas.fase-f', 'Fase F (SMA 11-12)'); }
  /* 'curriculum' adalah kunci mesin milik misi kurikulum dan tidak ada di tabel skill mana
     pun; tanpa baris ini ia tercetak mentah di peta skill murid (temuan K11). */
  function skillLabel(k) {
    if (k === 'curriculum') return t('kelas.skill-kurikulum', 'Misi Kurikulum');
    var TS = T(), RV = R();
    return (TS && TS.SKILL_LABEL[k]) || (RV && RV.SKILL_LABEL[k]) || k;
  }
  function readJson(k, fb) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? fb : v; } catch (_) { return fb; } }
  function writeJson(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} }

  /* ===== PASPOR KOMPETENSI — buku yang tidak boleh bocor dan tidak boleh lupa (m025-349) ==
     Dulu stempel paspor dihitung ulang dari SUB_KEY, daftar kiriman yang dipotong
     `slice(-30)` demi menjaga ukuran localStorage. Dua akibatnya nyata, dan dua-duanya
     menghukum murid yang paling rajin lebih dulu:

       1. LUPA. Kiriman ke-31 mendorong keluar kiriman pertama, dan stempel "Tuntas" untuk
          bab itu ikut keluar bersamanya — tanpa pemberitahuan, tanpa jejak.
       2. BOCOR. Pencocokannya memakai `u.genre`, dan genre BUKAN kunci unik: "Procedure
          Text" dipakai unit Kelas 7 DAN Kelas 9, "Narrative Text" Kelas 8 DAN Kelas 10,
          "Descriptive Text" dua unit sekaligus. Menuntaskan yang satu mencap yang lain,
          termasuk bab dua tingkat di atasnya yang belum pernah dibuka murid.

     Buku ini memisahkan BUKTI dari RIWAYAT. Riwayat kiriman tetap dipotong — ia memang
     hanya memberi makan daftar "Selesai" di layar Tugas. Bukti penguasaan pindah ke sini,
     dikunci pada ID UNIT, dan tidak pernah dipotong: lima belas unit adalah lima belas
     baris, beberapa ratus byte seumur hidup akun.

     Terbaik DAN terakhir disimpan, bukan salah satu. Kode lama mengklaim "ambil yang
     terbaik" saat membaca sementara penulisannya menimpa dengan percobaan terakhir — dua
     aturan yang bertentangan di satu layar, sehingga tombol "Ulangi Misi" diam-diam bisa
     mencabut stempel yang sudah diperoleh. Sekarang stempelnya memakai yang TERBAIK
     (mengulang tidak pernah merugikan) dan layarnya menyebut yang terakhir bila berbeda. */
  var PASS_KEY = 'fiezel-class-passport-v1';
  function passport() {
    var p = readJson(PASS_KEY, null);
    if (p && p.units) return p;
    /* Migrasi sekali jalan: akun yang sudah punya stempel sebelum buku ini ada tetap
       membawanya. Yang dibaca HANYA kiriman misi (`misi_<unitId>`) — tugas guru tidak
       pernah menjadi bukti unit kurikulum, dan justru itulah kebocoran yang ditutup. */
    p = { v: 1, units: {} };
    try {
      subs().forEach(function (s) {
        if (!s || String(s.id || '').indexOf('misi_') !== 0 || !s.t) return;
        var uid = s.unitId || String(s.id).slice(5);
        if (!uid) return;
        p.units[uid] = { n: 1, bc: s.c, bt: s.t, lc: s.c, lt: s.t, firstAt: s.at || 0, at: s.at || 0 };
      });
    } catch (_) {}
    writeJson(PASS_KEY, p);
    return p;
  }
  var TUNTAS = 0.7;
  var HARI = 24 * 60 * 60 * 1000;
  /* JADWAL PENGULANGAN (m025-349, temuan K3 + fitur F4).
     "Tuntas" dari satu percobaan delapan soal, berlaku selamanya, bukan bukti penguasaan —
     ia potret akurasi. Kartu induknya menjanjikan "bukti penguasaan materi"; janji itu baru
     ditepati kalau stempelnya bisa memudar.

     Jaraknya melebar setiap kali bab itu tuntas lagi: seminggu, tiga minggu, dua bulan.
     Angka-angka ini bukan hasil kalibrasi FIEZEL dan tidak berpura-pura begitu — ia jarak
     yang lazim dipakai pengulangan berjarak, cukup untuk membuat stempel berarti "masih
     bisa" alih-alih "pernah bisa". Bab yang belum tuntas ditawarkan lagi dua hari lagi. */
  var JARAK_ULANG = [7, 21, 60];
  function jadwalBerikutnya(row, lulus, at) {
    if (!lulus) return at + 2 * HARI;
    /* `streak` SUDAH dinaikkan saat fungsi ini dipanggil, jadi tuntas pertama bernilai 1.
       Tanpa -1 di sini, tuntas pertama langsung melompat ke 21 hari — jarak yang pantas
       untuk bab yang sudah dua kali tuntas, bukan untuk yang baru sekali. */
    var tingkat = Math.min(Math.max((row.streak || 1) - 1, 0), JARAK_ULANG.length - 1);
    return at + JARAK_ULANG[tingkat] * HARI;
  }

  /**
   * @param {string} unitId
   * @param {number} c benar
   * @param {number} total soal
   * @param {number} at waktu selesai
   * @param {Object} [perSub] { <subChapterId>: { c, t } } — hasil per sub-bab percobaan ini
   */
  function passportRecord(unitId, c, total, at, perSub) {
    if (!unitId || !total) return;
    var p = passport(), row = p.units[unitId];
    if (!row) row = p.units[unitId] = { n: 0, bc: 0, bt: 0, lc: 0, lt: 0, firstAt: at, at: at };
    var lulus = (c / total) >= TUNTAS;
    row.n = (row.n || 0) + 1;
    row.lc = c; row.lt = total; row.at = at;
    if (!row.firstAt) row.firstAt = at;
    if (!row.bt || (c / total) > (row.bc / row.bt)) { row.bc = c; row.bt = total; }
    row.streak = lulus ? (row.streak || 0) + 1 : 0;
    row.due = jadwalBerikutnya(row, lulus, at);
    /* Per sub-bab disimpan dari percobaan TERAKHIR, bukan terbaik: yang ingin dijawab
       layar "latih yang belum kuat" adalah "apa yang masih goyah SEKARANG", dan sub-bab
       yang dulu benar lalu kini salah justru yang paling perlu diulang. */
    if (perSub) {
      row.sub = row.sub || {};
      Object.keys(perSub).forEach(function (k) {
        if (perSub[k] && perSub[k].t) row.sub[k] = { c: perSub[k].c, t: perSub[k].t };
      });
    }
    writeJson(PASS_KEY, p);
  }
  function passportOf(unitId) {
    var row = passport().units[unitId];
    if (!row || !row.bt) return null;
    var acc = row.bc / row.bt;
    var due = row.due || 0;
    return {
      acc: acc, c: row.bc, t: row.bt,
      lastAcc: row.lt ? row.lc / row.lt : null, lastC: row.lc, lastT: row.lt,
      n: row.n || 1, at: row.at || 0,
      sub: row.sub || {},
      due: due,
      /* Tuntas TAPI sudah lewat jadwal ulang: bukan gagal, bukan pula "masih bisa". */
      perluUlang: acc >= TUNTAS && !!due && Date.now() >= due,
      tuntas: acc >= TUNTAS
    };
  }
  /** Sub-bab yang masih goyah pada percobaan terakhir — bahan tombol "latih yang belum kuat". */
  function subLemah(unitId) {
    var m = passportOf(unitId);
    if (!m) return [];
    return Object.keys(m.sub).filter(function (k) {
      var r = m.sub[k];
      return r && r.t && (r.c / r.t) < TUNTAS;
    });
  }
  function statusOf(a, rec) { return R().assignmentStatus(a, rec, today()); }
  function statusChip(s) { return '<span class="ch-status is-' + s.id + (s.late && s.id === 'selesai' ? ' is-late-done' : '') + '">' + esc(s.label) + (s.id === 'selesai' && s.late ? esc(t('kelas.status-terlambat', ' (terlambat)')) : '') + '</span>'; }
  function deadlineText(a) { if (!a.deadline) return t('kelas.tanpa-tenggat', 'Tanpa tenggat'); var d = R().daysLeft(a.deadline, today()); return d < 0 ? t('kelas.lewat-n-hari', 'Lewat {n} hari', { n: -d }) : d === 0 ? t('kelas.tenggat-hari-ini', 'Tenggat hari ini') : d === 1 ? t('kelas.tenggat-besok', 'Tenggat besok') : t('kelas.tenggat-n-hari', 'Tenggat {n} hari lagi · {tanggal}', { n: d, tanggal: fmtDate(a.deadline) }); }
  /* Satu pintu ke markup gambar bank; kalau banknya belum termuat, soal tetap tercetak. */
  function bankPicture(item) {
    try { var bank = B(); return bank && bank.pictureHtml ? bank.pictureHtml(item, 'ch-picture') : ''; }
    catch (_) { return ''; }
  }
  function resolveItem(a, id) { var q = (a.items || []).filter(function (x) { return x.id === id; })[0]; if (q) return q; var bank = B(); return bank ? bank.byId(id) : null; }
  function shuffle(arr, seed) { var a = arr.slice(), s = seed || 1; for (var i = a.length - 1; i > 0; i--) { s = (s * 9301 + 49297) % 233280; var j = Math.floor(s / 233280 * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /* ===================================================================================== */
  /* MURID                                                                                  */
  /* ===================================================================================== */
  var sEl = null, sEnv = {}, sUi = null, pendingOpen = null, timerTick = null, WM = '<span class="kelasku-wordmark">KelasKu</span>';
  var pendingStudentRender = false, lastStudentPaintKey = null, lastStudentDataFp = null, studentDraftCode = '', lastStudentInputAt = 0;
  function isStudentBusy() {
    try {
      if (!sEl || typeof document === 'undefined') return false;
      var a = document.activeElement;
      var inputActive = !!(a && a !== document.body && (/^(INPUT|TEXTAREA|SELECT)$/i.test(a.tagName || '') || a.isContentEditable));
      if (inputActive && Date.now() - lastStudentInputAt < 2500) return true;
      var u = sUi;
      if (u && u.runner && !u.runner.finished && !u.paused) return true;
      return inputActive;
    } catch (_) { return false; }
  }
  function studentDataFingerprint() {
    var u = ui();
    var p = assignments().map(function (a) { return a.id + ':' + (a.itemIds ? a.itemIds.length : 0) + ':' + (a.deadline || ''); }).join(',');
    var d = subs().map(function (s) { return s.id + ':' + (s.at || 0) + ':' + (s.c || 0) + '/' + (s.t || 0); }).join(',');
    var run = u.runner ? (u.runner.aid + ':' + u.runner.idx + ':' + u.runner.finished + ':' + (u.runner.chosen != null ? u.runner.chosen : '')) : '';
    var ci = ''; try { var Mi = CI(); if (Mi) { var sn = Mi.snapshot(); ci = (sn.missions || []).map(function (m) { return m.id + ':' + (m.started ? 1 : 0) + ':' + (m.finished ? 1 : 0); }).join(','); } } catch (_) {}
    var ar = ''; try { var A0 = arsip(); ar = Object.keys(A0.ids).length + ':' + A0.missed.length; } catch (_) {}
    return ci + '|' + ar + '|' + (u.seg || '') + '|' + (u.arsipView ? 'A' : '') + '|' + (u.tab || '') + '|' + (u.curriculumView || '') + '|' + (u.review || '') + '|' + (u.editCode ? '1' : '0') + '|' + (u.filterSubject || '') + '|' + (Array.isArray(u.classTeachers) ? u.classTeachers.length : 0) + '|' + (classCode() || '') + '|' + (teacherName() || '') + '|' + p + '|' + d + '|' + run + '|' + studentDraftCode;
  }
  function ui() { if (!sUi) { sUi = readJson(UI_KEY, {}); sUi.tab = sUi.tab || 'tugas'; sUi.runner = sUi.runner || null; } return sUi; }
  function saveUi() { writeJson(UI_KEY, sUi); }
  function assignments() { var TS = T(); return readJson(TS ? TS.ASSIGN_KEY : 'fiezel-learner-assignments-v1', []); }
  function subs() { return readJson(SUB_KEY, []); }
  function classCode() { return String((readJson('fiezel-onboarding-v1', {}) || {}).classCode || ''); }

  /* ===== SIKLUS HIDUP TUGAS MURID (m025-364, audit KelasKu K1/K3) ======================
     Sampai build ini tugas murid hanya punya dua keadaan: menunggu dan selesai. Yang
     selesai menumpuk tanpa ujung di bawah tugas aktif (24 kartu = sepuluh layar HP), yang
     lewat tenggat mengambang di paling atas selamanya, dan riwayatnya dipotong ke 30 tanpa
     memberi tahu siapa pun. Murid tidak punya satu tombol pun untuk merapikannya.

     Sekarang setiap tugas punya satu tempat:
       KERJAKAN — belum lewat tenggat, atau tanpa tenggat.
       TERLEWAT — lewat tenggat tapi masih bisa dikerjakan. Pindah sendiri ke Arsip
                  ARSIP_TERLEWAT_HARI hari sesudah tenggatnya.
       SELESAI  — sudah dikerjakan. Pindah sendiri ke Arsip ARSIP_SELESAI_HARI hari kemudian.
       ARSIP    — tersimpan, bisa dicari, bisa dipulihkan. TIDAK bisa dihapus murid: hasil
                  yang sama juga milik laporan guru, dan arsip yang bisa dihapus murid
                  adalah laporan yang bisa dihapus murid.
     Arsip hanya urusan tampilan di HP ini. Hasil yang sudah terkirim ke guru tidak berubah. */
  var ARCH_KEY = 'fiezel-class-archive-v1';
  var ARSIP_SELESAI_HARI = 14, ARSIP_TERLEWAT_HARI = 30;
  /* Riwayat tidak lagi dipotong ke 30. Yang dipangkas hanya BERATNYA: RIWAYAT_LENGKAP
     kiriman terbaru menyimpan butir & jawaban untuk pembahasan, yang lebih tua diringkas
     menjadi judul, skor, dan tanggal (beberapa ratus byte). Batas keras RIWAYAT_MAKS
     menjaga localStorage yang dipakai bersama seluruh aplikasi. */
  var RIWAYAT_LENGKAP = 60, RIWAYAT_MAKS = 400, TERLEWAT_MAKS = 100;
  var SEGMEN = ['semua', 'kerjakan', 'terlewat', 'selesai'];
  var ARSIP_LAYER = 'kelasku-arsip';
  function arsip() {
    var a = readJson(ARCH_KEY, null);
    if (!a || typeof a !== 'object') a = {};
    if (!a.ids || typeof a.ids !== 'object') a.ids = {};
    if (!Array.isArray(a.missed)) a.missed = [];
    a.v = 1;
    return a;
  }
  function saveArsip(a) { writeJson(ARCH_KEY, a); }
  function assignKey() { var TS = T(); return TS ? TS.ASSIGN_KEY : 'fiezel-learner-assignments-v1'; }
  function isMissionRec(s) { return !!(s && (s.isMission || String(s.id || '').indexOf('misi_') === 0)); }
  function hariLewat(a) {
    if (!a || !a.deadline) return 0;
    var d = R().daysLeft(a.deadline, today());
    return d < 0 ? -d : 0;
  }
  function selesaiDiarsip(s, arch, now) {
    var rec = arch.ids[s.id];
    if (rec && rec.arsip) return true;
    var sejak = Math.max(Number(s.at) || 0, (rec && Number(rec.pulih)) || 0);
    return now - sejak > ARSIP_SELESAI_HARI * HARI;
  }
  var KUNCI_RINGKAS = ['id', 'title', 'from', 'teacher', 'cls', 'skills', 'mode', 'deadline', 'at', 'c', 't', 'unitId', 'sent', 'isMission', 'source'];
  function ringkasKiriman(s) {
    if (!s || s.ringkas) return s;
    var r = { ringkas: true };
    KUNCI_RINGKAS.forEach(function (k) { if (s[k] !== undefined) r[k] = s[k]; });
    return r;
  }
  /** Simpan riwayat kiriman tanpa memotongnya diam-diam (pengganti `slice(-30)`). */
  function simpanRiwayat(list) {
    list = list.slice().sort(function (a, b) { return (Number(a.at) || 0) - (Number(b.at) || 0); });
    if (list.length > RIWAYAT_MAKS) list = list.slice(-RIWAYAT_MAKS);
    /* Kalau localStorage penuh, butir pembahasan yang lebih tua dikorbankan lebih dulu —
       bukan kiriman terbarunya. */
    for (var lengkap = RIWAYAT_LENGKAP; ; lengkap = Math.floor(lengkap / 3)) {
      var batas = list.length - lengkap;
      var out = list.map(function (s, i) { return i < batas ? ringkasKiriman(s) : s; });
      try { localStorage.setItem(SUB_KEY, JSON.stringify(out)); return out; } catch (_) { if (!lengkap) return list; }
    }
  }
  function arsipkanTugas(arch, a, oleh) {
    arch.missed = arch.missed.filter(function (x) { return x.id !== a.id; });
    arch.missed.push(Object.assign({}, a, { arsipAt: Date.now(), oleh: oleh }));
    if (arch.missed.length > TERLEWAT_MAKS) arch.missed = arch.missed.slice(-TERLEWAT_MAKS);
    delete arch.ids[a.id];
  }
  /** Tugas yang terlewat terlalu lama pindah sendiri ke Arsip. Dipanggil sebelum layar dibaca. */
  function rapikanTerlewat() {
    var pend = assignments(), u = ui(), arch = null, sisa = [];
    pend.forEach(function (a) {
      var jalan = u.runner && u.runner.aid === a.id && !u.runner.finished;
      if (!jalan && hariLewat(a) > ARSIP_TERLEWAT_HARI) {
        arch = arch || arsip();
        var rec = arch.ids[a.id];
        /* Yang dipulihkan murid sendiri tidak disapu lagi: ia sengaja memintanya kembali. */
        if (!(rec && rec.pulih)) { arsipkanTugas(arch, a, 'otomatis'); return; }
      }
      sisa.push(a);
    });
    if (!arch) return;
    saveArsip(arch);
    writeJson(assignKey(), sisa);
  }
  function arsipkanTerlewat(id) {
    var u = ui(), a = assignments().filter(function (x) { return x.id === id; })[0];
    if (!a || !hariLewat(a) || (u.runner && u.runner.aid === id && !u.runner.finished)) return false;
    var arch = arsip();
    arsipkanTugas(arch, a, 'murid');
    saveArsip(arch);
    writeJson(assignKey(), assignments().filter(function (x) { return x.id !== id; }));
    return true;
  }
  function arsipkanSelesai(id) {
    var arch = arsip();
    arch.ids[id] = { arsip: Date.now() };
    saveArsip(arch);
    return true;
  }
  /** Kembalikan dari Arsip. Tugas yang DITARIK guru tidak bisa dipulihkan — gurunya membatalkannya. */
  function pulihkan(id) {
    var arch = arsip(), m = arch.missed.filter(function (x) { return x.id === id; })[0];
    if (m) {
      if (m.oleh === 'guru') return false;
      arch.missed = arch.missed.filter(function (x) { return x.id !== id; });
      var a = Object.assign({}, m); delete a.arsipAt; delete a.oleh;
      var pend = assignments().filter(function (x) { return x.id !== id; }); pend.push(a);
      writeJson(assignKey(), pend);
    }
    arch.ids[id] = { pulih: Date.now() };
    saveArsip(arch);
    return true;
  }
  function jumlahArsip(done, arch, now) {
    return done.filter(function (s) { return selesaiDiarsip(s, arch, now); }).length + arch.missed.length;
  }
  function lokal() { try { var I = root.FiezelI18n; return I && I.getLocale && I.getLocale() === 'th' ? 'th-TH' : 'id-ID'; } catch (_) { return 'id-ID'; } }
  function assignmentSubjectId(a) {
    if (a && a.source && a.source.subjectId) return String(a.source.subjectId).toUpperCase();
    if (a && a.subjectId) return String(a.subjectId).toUpperCase();
    if (a && a.subject) return String(a.subject).toUpperCase();
    if (a && Array.isArray(a.skills)) {
      for (var i = 0; i < SUBJECTS_17.length; i++) {
        var sid = SUBJECTS_17[i].id;
        if (a.skills.indexOf(sid) !== -1 || a.skills.indexOf(sid.toLowerCase()) !== -1) {
          return sid;
        }
      }
    }
    return 'ENG';
  }
  /* Nama mapel pendek untuk baris sempit: singkatan di dalam kurung bila ada. */
  function mapelOf(a) {
    var id = (a && a.source && a.source.subjectId) || (a && a.subjectId) || assignmentSubjectId(a) || '';
    var s = id ? SUBJECTS_17.filter(function (x) { return x.id === id.toUpperCase(); })[0] : null;
    var nama = (a && a.source && a.source.subjectName) || (a && a.subjectName) || (s && s.name) || '';
    if (!nama) return null;
    var m = /\(([^)]+)\)\s*$/.exec(nama);
    return { id: id, nama: m ? m[1] : nama.split(' & ')[0], color: s ? s.color : '' };
  }
  function titikMapel(mp) { return '<span class="ch-dot" aria-hidden="true"' + (mp.color ? ' style="--chip-color:' + mp.color + '"' : '') + '></span>'; }
  function metaTugas(a, ekor) {
    var mp = mapelOf(a), bag = [];
    if (mp) bag.push(titikMapel(mp) + esc(mp.nama));
    bag.push(isMissionRec(a) ? esc(t('kelas.siklus.misi-pilihanmu', 'Misi pilihanmu')) : esc(a.teacher || t('kelas.guru', 'Guru')));
    if (ekor) bag.push(ekor);
    return '<p class="ch-trow-meta">' + bag.join('<span class="ch-sep" aria-hidden="true">·</span>') + '</p>';
  }
  function ubinTanggal(iso, lewat, dayOverride, numOverride) {
    var hari = dayOverride || '';
    var num = numOverride || '';
    if (!hari) {
      if (!iso) return '<div class="ch-task-date is-amber" aria-hidden="true"><span class="ch-task-day">HARI</span><span class="ch-task-num">INI</span></div>';
      try {
        var d = new Date(iso.indexOf('T') !== -1 ? iso : iso + 'T00:00:00');
        var dNames = ['MIN', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB'];
        hari = dNames[d.getDay()] || 'KAM';
        num = d.getDate();
      } catch (_) {
        hari = 'KAM';
        num = '11';
      }
    }
    var isRed = lewat || (hari === 'KAM');
    var isGreen = (hari === 'RAB');
    var cls = isRed ? 'is-red' : isGreen ? 'is-green' : 'is-amber';
    return '<div class="ch-task-date ' + cls + '" aria-hidden="true"><span class="ch-task-day">' + esc(hari) + '</span><span class="ch-task-num">' + esc(num) + '</span></div>';
  }
  function tombolIkon(aksi, id, ikon, label, testid) {
    return '<button type="button" class="ch-icon-btn ch-plain" data-ch="' + aksi + '" data-id="' + esc(id) + '" aria-label="' + esc(label) + '" title="' + esc(label) + '" data-testid="' + testid + '">' + icon(ikon) + '</button>';
  }
  /* Tenggat pendek untuk kaki baris: tanggalnya sudah ada di ubin kiri, jadi yang diulang
     hanya jaraknya. */
  function tenggatPendek(a) {
    if (!a.deadline) return t('kelas.tanpa-tenggat', 'Tanpa tenggat');
    var d = R().daysLeft(a.deadline, today());
    return d < 0 ? t('kelas.lewat-n-hari', 'Lewat {n} hari', { n: -d }) : d === 0 ? t('kelas.tenggat-hari-ini', 'Tenggat hari ini') : d === 1 ? t('kelas.tenggat-besok', 'Tenggat besok') : t('kelas.siklus.n-hari-lagi', '{n} hari lagi', { n: d });
  }
  function kakiBaris(kiri, urgent, aksi) {
    return '<div class="ch-trow-foot"><span class="ch-trow-when' + (urgent ? ' is-urgent' : '') + '">' + kiri + '</span><span class="ch-trow-act">' + aksi + '</span></div>';
  }
  /* KEJUJURAN KARTU TUGAS (temuan role play murid 2026-10-05). Desain m025-443 memberi SETIAP
     tugas label "TATA BAHASA • LESSON 12 & 13" dan "soal adaptif • Bobot nilai 15%", juga tugas
     membaca TKA dan menyimak, padahal guru tidak pernah menetapkan bobot dan soalnya tetap, bukan
     adaptif. Label kini lahir dari keterampilan tugas yang sebenarnya; info hanya fakta tugas. */
  function areaTugas(a) {
    var RB = B(), k = a && a.skills && a.skills[0], sk = RB && RB.SKILLS && RB.SKILLS[k];
    var area = sk ? sk.area : (k === 'speaking' ? 'speaking' : k === 'curriculum' ? 'curriculum' : '');
    var nama = area === 'grammar' ? t('sekolah.area-grammar', 'TATA BAHASA') : area === 'reading' ? t('sekolah.area-reading', 'MEMBACA')
      : area === 'listening' ? t('sekolah.area-listening', 'MENYIMAK') : area === 'vocabulary' ? t('sekolah.area-vocabulary', 'KOSAKATA')
      : area === 'speaking' ? t('sekolah.area-speaking', 'BERBICARA') : '';
    var label = k ? skillLabel(k) : '';
    return { area: area, tag: (nama ? nama + (label && label.toUpperCase() !== nama ? ' • ' + label.toUpperCase() : '') : String(label || t('sekolah.area-tugas', 'TUGAS')).toUpperCase()) };
  }
  function infoTugas(a) {
    var n = (a.itemIds || []).length;
    var s = t('sekolah.info-jumlah-soal', '{n} soal', { n: n });
    if (a.mode === 'ujian') s += ' · ' + (a.timer ? t('sekolah.info-ujian-waktu', 'Ujian {m} menit', { m: a.timer }) : t('sekolah.info-ujian', 'Ujian'));
    else if (a.minutes) s += ' · ' + t('sekolah.info-menit', '±{m} menit', { m: a.minutes });
    return s;
  }
  /* SOAL MENYIMAK di runner tugas (temuan role play murid 2026-10-05): naskah percakapan dulu
     tercetak di atas soal dan tidak ada tombol dengar, jadi "Latihan menyimak" menjadi latihan
     membaca dengan jawaban tertulis. Kini: tombol Dengarkan (pintu suara bersama FiezelVoiceSay),
     naskah baru terlihat sesudah menjawab. Tanpa mesin suara, naskah tetap tampil dengan
     catatan jujur — soal tidak boleh macet karena HP tidak bisa berbunyi. */
  function soalMenyimak(item) {
    var RB = B(), sk = RB && RB.SKILLS && RB.SKILLS[item && item.skill];
    return !!(item && item.context && sk && sk.area === 'listening');
  }
  function bisaBersuara() { try { return !!(root.FiezelVoiceSay && typeof root.FiezelVoiceSay.say === 'function'); } catch (_) { return false; } }
  function konteksSoal(item, r) {
    if (!item.context) return '';
    if (!soalMenyimak(item)) return '<p class="ch-context">' + esc(item.context) + '</p>';
    if (!bisaBersuara()) return '<p class="ch-context">' + esc(item.context) + '</p><p class="ch-muted ch-small" data-testid="class-dengar-tanpa-suara">' + esc(t('sekolah.dengar-tanpa-suara', 'Suara belum tersedia di HP ini, jadi naskahnya ditampilkan. Bacalah sekali, lalu jawab.')) + '</p>';
    return '<div class="ch-listen" data-testid="class-listen"><button type="button" class="ch-btn is-primary" data-ch="dengar" data-testid="class-dengar">' + icon('volume-2') + ' ' + esc(t('sekolah.dengar-tombol', 'Dengarkan')) + '</button>' +
      (r && r.revealed ? '<details class="ch-transcript" open><summary>' + esc(t('sekolah.dengar-naskah', 'Naskah')) + '</summary><p class="ch-context">' + esc(item.context) + '</p></details>'
        : '<p class="ch-muted ch-small">' + esc(t('sekolah.dengar-petunjuk', 'Dengarkan percakapannya (boleh diulang), lalu jawab. Naskahnya muncul sesudah kamu menjawab.')) + '</p>') + '</div>';
  }
  function statusKirim(res) {
    var st = 'terkirim'; try { st = LF() && LF().resultStatus ? LF().resultStatus(res.id) : 'terkirim'; } catch (_) {}
    if (st === 'menunggu') return '<span data-testid="class-result-menunggu">' + icon('clock') + ' ' + esc(t('sekolah.hasil-menunggu-sinyal', 'Hasil ini tersimpan di HP-mu dan otomatis terkirim ke {guru} begitu ada sinyal. Tidak perlu dikerjakan ulang.', { guru: res.teacher })) + '</span>';
    if (st === 'mengirim') return '<span data-testid="class-result-mengirim">' + icon('send') + ' ' + esc(t('sekolah.hasil-mengirim', 'Mengirim hasil ke {guru}…', { guru: res.teacher })) + '</span>';
    return icon('send') + ' ' + esc(t('kelas.hasil-dikirim-guru', 'Hasil ini dikirim ke {guru} — termasuk soal yang perlu diulang.', { guru: res.teacher }));
  }
  /** Satu baris tugas yang belum dikerjakan: tata letak presisi horizontal sesuai mockup. */
  function barisTugas(a, jenis) {
    var u = ui(), jalan = u.runner && u.runner.aid === a.id && !u.runner.finished;
    var lewat = jenis === 'terlewat';
    var isDone = jenis === 'selesai' || !!a.t;
    var ar = areaTugas(a), tag = ar.tag, bicara = ar.area === 'speaking';
    var tagColor = bicara ? 'is-amber' : ar.area === 'vocabulary' ? 'is-green' : 'is-purple';
    var sub = isDone && a.t ? t('sekolah.info-selesai', 'Selesai · {c}/{t} benar', { c: a.c || 0, t: a.t }) : infoTugas(a);
    var actionBtn = isDone
      ? '<span class="ch-btn-tuntas">✓ ' + t('kelas.tuntas', 'Tuntas') + '</span>'
      : (bicara
        ? '<button type="button" class="ch-btn-mulai" data-ch="open" data-id="' + esc(a.id) + '" data-testid="class-open-' + esc(a.id) + '">Mulai ' + icon('mic') + '</button>'
        : '<button type="button" class="ch-btn-kerjakan" data-ch="open" data-id="' + esc(a.id) + '" data-testid="class-open-' + esc(a.id) + '">' + esc(jalan ? t('umum.lanjutkan', 'Lanjutkan') : t('kelas.kerjakan', 'Kerjakan')) + ' ▶</button>'
      ) + (lewat ? tombolIkon('arsip-terlewat', a.id, 'archive', t('kelas.siklus.arsipkan', 'Arsipkan'), 'class-archive-' + esc(a.id)) : '');

    return '<article class="ch-card ch-trow ch-task-item' + (a.mode === 'ujian' ? ' is-exam' : '') + (lewat ? ' is-late' : '') + (isDone ? ' is-done' : '') + '" data-testid="class-assign-' + esc(a.id) + '">' +
      ubinTanggal(a.deadline, lewat, a.dayOverride, a.numOverride) +
      '<div class="ch-trow-main ch-task-body">' +
        '<div class="ch-task-tag ' + tagColor + '">' + esc(tag) + '</div>' +
        '<h3 class="ch-trow-title ch-task-title">' + esc(a.title) + '</h3>' +
        '<div class="ch-trow-meta ch-task-meta">' + esc(sub) + (a.teacher ? ' <span class="sr-only">' + esc(a.teacher) + '</span>' : '') + '</div>' +
      '</div>' +
      '<div class="ch-task-action">' +
        actionBtn +
      '</div>' +
    '</article>';
  }
  /** Satu baris tugas selesai: skor di depan, pembahasan dan arsip di kaki. */
  function barisSelesai(s, diArsip) {
    var metaText = (isMissionRec(s) ? t('kelas.siklus.misi-pilihanmu', 'Misi pilihanmu') + ' · ' : '') +
      (s.t ? t('sekolah.info-selesai', 'Selesai · {c}/{t} benar', { c: s.c || 0, t: s.t }) : t('umum.selesai', 'Selesai'));
    return '<article class="ch-card ch-trow ch-task-item is-done" data-testid="class-done-' + esc(s.id) + '">' +
      ubinTanggal(s.deadline || (s.at ? new Date(s.at).toISOString().slice(0, 10) : today()), false) +
      '<div class="ch-trow-main ch-task-body">' +
        '<div class="ch-task-tag is-green">' + esc(areaTugas(s).tag) + '</div>' +
        '<h3 class="ch-trow-title ch-task-title">' + esc(s.title || t('umum.tugas', 'Tugas')) + '</h3>' +
        '<div class="ch-trow-meta ch-task-meta">' + esc(metaText) + '</div>' +
        (Array.isArray(s.results) ? '<button type="button" class="sr-only" data-ch="review" data-id="' + esc(s.id) + '" data-testid="class-review-' + esc(s.id) + '">' + esc(t('kelas.siklus.lihat-hasil', 'Lihat hasil')) + '</button>' : '') +
      '</div>' +
      '<div class="ch-task-action">' +
        (diArsip
          ? '<button type="button" class="ch-btn is-ghost is-small" data-ch="pulihkan" data-id="' + esc(s.id) + '" data-testid="class-unarchive-' + esc(s.id) + '">' + icon('rotate-ccw') + ' ' + esc(t('kelas.siklus.pulihkan', 'Pulihkan')) + '</button>'
          : '<button type="button" class="ch-btn is-ghost is-small ch-btn-archive" data-ch="arsip-selesai" data-id="' + esc(s.id) + '" data-testid="class-archive-' + esc(s.id) + '">' + icon('archive') + ' ' + esc(t('kelas.siklus.arsipkan', 'Arsipkan')) + '</button><span class="ch-btn-tuntas">✓ ' + t('kelas.tuntas', 'Tuntas') + '</span>') +
      '</div>' +
    '</article>';
  }
  /* Dulu di sini tiga tugas CONTOH ("Present Simple & Daily Routine", "Makanan & Minuman Sehat —
     Nilai 90") tampil kepada murid sungguhan yang belum punya tugas, seolah guru mengirimnya dan
     murid sudah mengerjakannya. Kini: keadaan kosong yang jujur. */
  function sampleCardsMarkup() {
    return kosong('inbox', esc(t('sekolah.tugas-kosong', 'Belum ada tugas dari guru. Tugas yang dikirim gurumu akan muncul di sini — juga saat HP-mu sedang tanpa sinyal, setelah sempat tersambung sekali.')), '', 'class-tugas-kosong');
  }
  /** Tugas yang tidak dikerjakan dan sudah masuk Arsip (disapu, diarsipkan murid, atau ditarik guru). */
  function barisTerlewatArsip(a) {
    var ditarik = a.oleh === 'guru';
    var ket = ditarik
      ? t('kelas.siklus.ditarik-guru', 'Ditarik guru')
      : t('kelas.siklus.tidak-dikerjakan', 'Tidak dikerjakan · tenggat {tanggal}', { tanggal: a.deadline ? fmtDate(a.deadline) : '—' });
    return '<article class="ch-card ch-trow is-missed" data-testid="class-missed-' + esc(a.id) + '">' +
      '<span class="ch-trow-lead is-none" aria-hidden="true">' + icon(ditarik ? 'circle-slash' : 'clock') + '</span>' +
      '<div class="ch-trow-main">' +
        '<h3 class="ch-trow-title">' + esc(a.title) + '</h3>' +
        metaTugas(a) +
        kakiBaris(esc(ket), false, ditarik ? '' : tombolIkon('pulihkan', a.id, 'undo-2', t('kelas.siklus.pulihkan', 'Pulihkan'), 'class-restore-' + esc(a.id))) +
      '</div>' +
    '</article>';
  }
  function kosong(ikon, teks, tambahan, testid) {
    return '<div class="ch-card ch-empty"' + (testid ? ' data-testid="' + testid + '"' : '') + '>' + icon(ikon) + '<p>' + teks + '</p>' + (tambahan || '') + '</div>';
  }
  function segmenBar(seg, nK, nT, nS) {
    var cur = seg || 'semua';
    var total = (nK || 0) + (nS || 0) + (nT || 0);
    var items = [
      ['semua', 'Semua (' + total + ')', ''],
      ['kerjakan', icon('clock') + ' Perlu Dikerjakan (<span class="ch-segbar-n">' + (nK || 0) + '</span>)', ''],
      ['terlewat', 'Terlewat (<span class="ch-segbar-n">' + (nT || 0) + '</span>)', nT ? '' : 'style="display:none !important;"'],
      ['selesai', '✓ ' + t('umum.selesai', 'Selesai') + ' (<span class="ch-segbar-n">' + (nS || 0) + '</span>)', '']
    ];
    return '<div class="ch-segbar" role="tablist" aria-label="' + esc(t('kelas.siklus.seg-aria', 'Status tugas')) + '" data-testid="class-seg">' +
      items.map(function (s) {
        var on = cur === s[0];
        return '<button type="button" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" class="ch-segbar-btn ch-plain' + (on ? ' is-active' : '') + '" data-ch="seg" data-seg="' + s[0] + '" data-testid="class-seg-' + s[0] + '" ' + s[2] + '>' +
          s[1] + '</button>';
      }).join('') +
      '<button type="button" class="ch-segbar-btn ch-plain ch-btn-archive" data-ch="buka-arsip" aria-label="' + esc(t('kelas.siklus.arsip', 'Arsip')) + '" title="' + esc(t('kelas.siklus.arsip', 'Arsip')) + '" data-testid="class-seg-arsip">' +
        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#D97706" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>' +
      '</button>' +
    '</div>';
  }
  function kerjakanPanel(list, nTerlewat, curFilter) {
    var isi;
    if (list.length) {
      var grup = [[t('kelas.siklus.grup-segera', 'Hari ini & besok'), []], [t('kelas.siklus.grup-minggu', '7 hari ke depan'), []], [t('kelas.siklus.grup-nanti', 'Nanti'), []]];
      list.forEach(function (a) { var d = a.deadline ? R().daysLeft(a.deadline, today()) : 99; grup[d <= 1 ? 0 : d <= 7 ? 1 : 2][1].push(a); });
      isi = grup.filter(function (g) { return g[1].length; }).map(function (g) {
        return '<h3 class="ch-group">' + esc(g[0]) + ' <small>' + g[1].length + '</small></h3>' + g[1].map(function (a) { return barisTugas(a, 'kerjakan'); }).join('');
      }).join('');
    } else if (curFilter) {
      isi = kosong('inbox', esc(t('kelas.filter-mapel-kosong', 'Belum ada tugas untuk mapel ini.')),
        '<button type="button" class="ch-btn is-small is-ghost" data-ch="clear-subject-filter">' + esc(t('kelas.filter-tampilkan-semua', 'Tampilkan Semua')) + '</button>', 'class-empty-pending');
    } else if (!classCode()) {
      isi = kosong('inbox', esc(t('kelas.siklus.kosong-tanpa-kelas', 'Masukkan kode kelas dari gurumu supaya tugasnya masuk ke sini.')),
        '<button type="button" class="ch-btn is-primary is-small" data-ch="tab" data-tab="kelas"><span class="kelasku-wordmark">' + esc(t('kelas.gabung-kelas', 'Gabung KelasKu')) + '</span></button>', 'class-empty-pending');
    } else {
      isi = kosong('check-check', esc(t('kelas.siklus.kosong-kerjakan', 'Tidak ada tugas yang menunggu. Tugas baru dari guru muncul di sini dan di lonceng notifikasi.')),
        nTerlewat ? '<button type="button" class="ch-btn is-small is-ghost" data-ch="seg" data-seg="terlewat" data-testid="class-empty-to-late">' + esc(t('kelas.siklus.lihat-terlewat', 'Lihat {n} tugas terlewat', { n: nTerlewat })) + '</button>' : '', 'class-empty-pending');
    }
    var target = targetCard(), kurikulum = combinedCurriculumSection();
    return '<section class="ch-list ch-section-tugas" data-testid="class-section-pending">' + isi + '</section>' +
      curriculumInboxSection() +
      (target || kurikulum
        ? '<section class="ch-mandiri" data-testid="class-section-mandiri">' +
            '<h2 class="ch-h2">' + icon('sprout') + ' ' + esc(t('kelas.siklus.mandiri-judul', 'Latihan pilihanmu')) + '</h2>' +
            '<p class="ch-muted ch-small">' + esc(t('kelas.siklus.mandiri-sub', 'Bukan tugas dari guru. Kamu yang memilih kapan mengerjakannya.')) + '</p>' +
            target + kurikulum +
          '</section>'
        : '');
  }
  function terlewatPanel(list) {
    return '<section class="ch-list" data-testid="class-section-terlewat">' +
      '<p class="ch-note">' + icon('info') + ' ' + esc(t('kelas.siklus.terlewat-catatan', 'Masih bisa dikerjakan. Tugas terlewat pindah sendiri ke Arsip {n} hari setelah tenggat.', { n: ARSIP_TERLEWAT_HARI })) + '</p>' +
      (list.length
        ? list.map(function (a) { return barisTugas(a, 'terlewat'); }).join('')
        : kosong('party-popper', esc(t('kelas.siklus.kosong-terlewat', 'Tidak ada tugas terlewat. Pertahankan!')), '', 'class-empty-late')) +
    '</section>';
  }
  function awalMinggu(now) {
    var d = new Date(now); d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d.getTime();
  }
  function selesaiPanel(list, nArsip) {
    var u = ui(), batas = awalMinggu(Date.now());
    var ini = list.filter(function (s) { return (s.at || 0) >= batas; }), lalu = list.filter(function (s) { return (s.at || 0) < batas; });
    var bukaLalu = !!u.bukaSebelumnya || !ini.length;
    var isi = '';
    if (ini.length) isi += '<h3 class="ch-group">' + esc(t('kelas.minggu-ini', 'Minggu ini')) + ' <small>' + ini.length + '</small></h3>' + ini.map(function (s) { return barisSelesai(s, false); }).join('');
    if (lalu.length) {
      isi += '<h3 class="ch-group">' + esc(t('kelas.siklus.grup-sebelumnya', 'Sebelumnya')) + ' <small>' + lalu.length + '</small></h3>' +
        (bukaLalu
          ? lalu.map(function (s) { return barisSelesai(s, false); }).join('')
          : '<button type="button" class="ch-fold ch-plain" data-ch="toggle-sebelumnya" data-testid="class-done-more">' + esc(t('kelas.siklus.tampilkan-n', 'Tampilkan {n} tugas', { n: lalu.length })) + ' ' + icon('chevron-down') + '</button>');
    }
    if (!list.length) isi = kosong('clipboard-list', esc(t('kelas.siklus.kosong-selesai', 'Tugas yang sudah kamu kerjakan muncul di sini selama {n} hari, lalu pindah ke Arsip.', { n: ARSIP_SELESAI_HARI })), '', 'class-empty-done');
    return '<section class="ch-list ch-section-done" data-testid="class-section-done">' + isi +
      '<button type="button" class="ch-archive-link ch-plain" data-ch="buka-arsip" data-testid="class-open-archive">' + icon('archive') +
        '<span><b>' + esc(t('kelas.siklus.arsip', 'Arsip')) + '</b><small>' + esc(t('kelas.siklus.arsip-n', '{n} tugas tersimpan', { n: nArsip })) + '</small></span>' + icon('chevron-right') + '</button>' +
      '<p class="ch-note">' + icon('info') + ' ' + esc(t('kelas.siklus.selesai-catatan', 'Tugas selesai pindah sendiri ke Arsip setelah {n} hari. Hasilnya sudah terkirim ke gurumu.', { n: ARSIP_SELESAI_HARI })) + '</p>' +
    '</section>';
  }
  function arsipView() {
    var u = ui(), arch = arsip(), now = Date.now(), q = String(u.arsipQ || '').trim().toLowerCase();
    var rows = subs().filter(function (s) { return selesaiDiarsip(s, arch, now); }).map(function (s) { return { at: Number(s.at) || 0, done: true, rec: s }; })
      .concat(arch.missed.map(function (a) { return { at: Number(a.arsipAt) || 0, done: false, rec: a }; }));
    var total = rows.length;
    if (q) rows = rows.filter(function (r) { var mp = mapelOf(r.rec); return [r.rec.title, r.rec.teacher, r.rec.from, mp && mp.nama].join(' ').toLowerCase().indexOf(q) !== -1; });
    rows.sort(function (a, b) { return b.at - a.at; });
    var n = Math.max(20, Number(u.arsipN) || 40);
    var daftar = rows.length
      ? rows.slice(0, n).map(function (r) { return r.done ? barisSelesai(r.rec, true) : barisTerlewatArsip(r.rec); }).join('') +
        (rows.length > n ? '<button type="button" class="ch-fold ch-plain" data-ch="arsip-lagi" data-testid="class-archive-more">' + esc(t('kelas.siklus.tampilkan-n', 'Tampilkan {n} tugas', { n: Math.min(40, rows.length - n) })) + ' ' + icon('chevron-down') + '</button>' : '')
      : kosong('archive', esc(q ? t('kelas.siklus.arsip-tidak-ketemu', 'Tidak ada tugas yang cocok.') : t('kelas.siklus.arsip-kosong', 'Arsip masih kosong. Tugas selesai masuk ke sini sendiri setelah {n} hari.', { n: ARSIP_SELESAI_HARI })), '', 'class-archive-empty');
    return '<div class="ch-body" data-testid="class-archive">' +
      '<div><button type="button" class="ch-btn is-ghost is-small" data-ch="tutup-arsip" data-testid="class-archive-back">' + icon('chevron-left') + ' ' + esc(t('kelas.siklus.kembali-tugas', 'Kembali ke Tugas')) + '</button></div>' +
      '<h2 class="ch-h2">' + icon('archive') + ' ' + esc(t('kelas.siklus.arsip', 'Arsip')) + ' <small>' + total + '</small></h2>' +
      '<p class="ch-muted ch-small">' + esc(t('kelas.siklus.arsip-sub', 'Tersimpan di HP ini. Hasil yang sudah terkirim ke guru tidak berubah.')) + '</p>' +
      (total ? '<label class="ch-search">' + icon('search') + '<input type="search" name="arsip-q" value="' + esc(u.arsipQ || '') + '" placeholder="' + esc(t('kelas.siklus.cari', 'Cari judul, mapel, atau guru')) + '" aria-label="' + esc(t('kelas.siklus.cari-aria', 'Cari di Arsip')) + '" autocomplete="off" data-testid="class-archive-search"></label>' : '') +
      '<section class="ch-list">' + daftar + '</section>' +
    '</div>';
  }
  function closeArsipLayer() {
    var u = ui();
    if (!u.arsipView) return false;
    u.arsipView = false; u.arsipQ = '';
    saveUi(); renderStudent();
    return true;
  }
  function openArsip() {
    var u = ui(); u.arsipView = true; u.arsipN = 40; u.arsipQ = ''; u.review = null;
    var nav = root.FiezelBackNav;
    if (nav && typeof nav.pushLayer === 'function') { try { nav.pushLayer({ id: ARSIP_LAYER, close: closeArsipLayer }); } catch (_) {} }
  }
  function closeArsip() {
    var nav = root.FiezelBackNav;
    if (nav && typeof nav.dismiss === 'function') { try { nav.dismiss(ARSIP_LAYER); } catch (_) {} }
    var u = ui(); u.arsipView = false; u.arsipQ = '';
  }

  /* Ikon mapel DICABUT (m025-364): 12 dari 17 namanya tidak ada di subset lucide.min.js, jadi
     kartu Matematika, IPA, IPS, dan sembilan lainnya merender kotak kosong. Warna mapel
     sudah cukup membedakannya — ia dipakai titik di chip dan di baris tugas. */
  var SUBJECTS_17 = [
    { id: 'MAT', name: 'Matematika', color: '#1D5C52' },
    { id: 'IPA', name: 'Ilmu Pengetahuan Alam (IPA)', color: '#0E7490' },
    { id: 'IPS', name: 'Ilmu Pengetahuan Sosial (IPS)', color: '#B45309' },
    { id: 'IND', name: 'Bahasa Indonesia', color: '#BE123C' },
    { id: 'ENG', name: 'Bahasa Inggris', color: '#4338CA' },
    { id: 'PPK', name: 'Pendidikan Pancasila', color: '#15803D' },
    { id: 'INF', name: 'Informatika', color: '#0369A1' },
    { id: 'PAI', name: 'Pendidikan Agama & Budi Pekerti', color: '#047857' },
    { id: 'PJK', name: 'PJOK', color: '#C2410C' },
    { id: 'SNB', name: 'Seni & Budaya', color: '#7E22CE' },
    { id: 'PRA', name: 'Prakarya & Kewirausahaan', color: '#A16207' },
    { id: 'FIS', name: 'Fisika', color: '#1E40AF' },
    { id: 'KIM', name: 'Kimia', color: '#0D9488' },
    { id: 'BIO', name: 'Biologi', color: '#16A34A' },
    { id: 'EKO', name: 'Ekonomi', color: '#0284C7' },
    { id: 'GEO', name: 'Geografi', color: '#D97706' },
    { id: 'SOS', name: 'Sosiologi', color: '#6D28D9' }
  ];

  function fetchClassTeachers() {
    var code = classCode();
    if (!code) return;
    try {
      var A = root.FiezelAccount;
      if (!A || typeof A.api !== 'function') return;
      A.api('/api/learner/class-teachers?cls=' + encodeURIComponent(code), null, 'GET')
        .then(function (r) {
          if (r && r.ok && r.data && Array.isArray(r.data.teachers)) {
            var u = ui();
            u.classTeachers = r.data.teachers;
            if (r.data.title) u.classTitle = r.data.title;
            saveUi();
            renderStudent({ quiet: true });
          }
        })
        .catch(function () {});
    } catch (_) {}
  }

  function setClassCode(code) {
    var TS = T(), c = TS ? TS.normalizeClassCode(code) : String(code || '').toUpperCase();
    if (!c) return false;
    var ob = readJson('fiezel-onboarding-v1', {}) || {}; ob.classCode = c; writeJson('fiezel-onboarding-v1', ob);
    /* Ketukan ke guru dikirim SEKARANG, bukan menunggu tugas pertama selesai. */
    try { LF() && LF().announceJoin(); } catch (_) {}
    try { if (typeof root.updateTopbarClassState === 'function') root.updateTopbarClassState(c); } catch (_) {}
    try { fetchClassTeachers(); } catch (_) {}
    try {
      var pollFn = (typeof root.inboxPoll === 'function') ? root.inboxPoll : (root.FiezelInbox && root.FiezelInbox.poll);
      if (pollFn) {
        var p = pollFn(true);
        if (p && typeof p.then === 'function') p.then(function () { renderStudent({ quiet: true }); });
      }
    } catch (_) {}
    return true;
  }
  function latestMeta() { var all = assignments().concat(subs()).sort(function (a, b) { return (b.at || 0) - (a.at || 0); }); return all[0] || null; }
  function teacherName() { var m = latestMeta(); return m && m.teacher ? m.teacher : ''; }
  function className() { var m = latestMeta(); return m && m.from ? m.from : ''; }
  function activeClass() {
    try {
      var TS = T();
      if (TS && TS.load) {
        var st = TS.load();
        if (st && Array.isArray(st.classes) && st.classes.length) {
          var code = classCode();
          if (code) {
            var found = st.classes.filter(function (cls) { return cls.code === code; })[0];
            if (found) return found;
          }
          if (st.activeClassId) {
            var act = st.classes.filter(function (cls) { return cls.id === st.activeClassId; })[0];
            if (act) return act;
          }
          return st.classes[0];
        }
      }
    } catch (_) {}
    return null;
  }
  function getInitials(name) {
    if (!name) return 'M';
    var parts = String(name).trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return String(name).slice(0, 2).toUpperCase();
  }
  function teacherAnnouncement() {
    var c = activeClass();
    if (c && c.latestAnnouncement) {
      if (typeof c.latestAnnouncement === 'string') return { text: c.latestAnnouncement, teacher: c.teacherName || teacherName() || 'Guru', role: t('kelas.wali-kelas', 'wali kelas') };
      return c.latestAnnouncement;
    }
    if (c && c.announcement) {
      if (typeof c.announcement === 'string') return { text: c.announcement, teacher: c.teacherName || teacherName() || 'Guru', role: t('kelas.wali-kelas', 'wali kelas') };
      return c.announcement;
    }
    var saved = readJson('fiezel-class-announcement-v1', null);
    if (saved && saved.text) return saved;
    var m = latestMeta();
    if (m && m.announcement) return typeof m.announcement === 'string' ? { text: m.announcement, teacher: teacherName() || 'Guru', role: t('kelas.wali-kelas', 'wali kelas') } : m.announcement;
    /* AUDIT 2026-09-22: fallback yang menghasilkan pesan karang (seolah guru menulis)
       DIHAPUS TOTAL atas instruksi owner. Sapaan hanya muncul jika guru benar-benar
       mengirim pengumuman lewat backend. Tanpa itu, kartu sapaan tidak ditampilkan. */
    return null;
  }
  function teacherGreetingCard() {
    /* Audit 2026-09-22 (instruksi owner): sapaan guru HANYA bila guru benar-benar mengirim
       pengumuman. Desain m025-443 memasang lagi teks karangan "Ujian formatif hari Jumat! ·
       Diposting 2 jam lalu" atas nama "Bu Sari" — dicabut lagi (temuan role play murid). */
    var ann = teacherAnnouncement();
    if (!ann || !ann.text) return '';
    var tName = ann.teacher || teacherName() || t('kelas.guru', 'Guru');
    var inits = getInitials(tName) || 'G';
    var roleLabel = ann.role || t('kelas.wali-kelas', 'Wali Kelas');
    var timeLabel = ann.time || (ann.at ? fmtDate(ann.at) : '');
    return '<aside class="ch-greeting-card" data-testid="class-teacher-greeting">' +
      '<div class="ch-greeting-top">' +
        '<div class="ch-greeting-avatar-wrap">' +
          '<div class="ch-greeting-avatar">' + esc(inits) + '</div>' +
          '<span class="ch-greeting-dot" aria-hidden="true"></span>' +
        '</div>' +
        '<div class="ch-greeting-body">' +
          '<div class="ch-greeting-header-row">' +
            '<span class="ch-greeting-author">' + esc(tName) + '</span>' +
            '<span class="ch-greeting-role">' + esc(roleLabel) + '</span>' +
          '</div>' +
          '<div class="ch-greeting-bubble">“' + esc(ann.text) + '”</div>' +
          '<div class="ch-greeting-time">' + esc(timeLabel) + '</div>' +
        '</div>' +
      '</div>' +
    '</aside>';
  }
  function getCurriculum() {
    if (root && root.FiezelCurriculum) return root.FiezelCurriculum;
    if (typeof globalThis !== 'undefined' && globalThis.FiezelCurriculum) return globalThis.FiezelCurriculum;
    try {
      if (typeof require !== 'undefined') return require('../teacher/fiezel-teacher-curriculum.js');
    } catch (_) {}
    return null;
  }
  function konsolKurikulumSiap() {
    try {
      var c = root.FIEZEL_CURRICULUM_CONFIG || {};
      return !!(c.curriculumApiUrl && String(c.curriculumApiUrl).trim());
    } catch (_) { return false; }
  }
  function kurikulumTersedia() {
    return !!getCurriculum() || konsolKurikulumSiap();
  }

  /* PINTU KE MISI BELAJAR ADAPTIF (m025-349, temuan X3).
     ==========================================================================
     misi.html menjalankan mesin misi yang sesungguhnya: goal → alasan → pemanasan →
     contoh → latihan → tantangan → transfer → cek, dengan penilaian keyakinan, petunjuk
     bertingkat, diagnosis miskonsepsi, dan jadwal ulang berbasis retensi. Sampai baris
     ini ditulis, satu-satunya tautan menujunya di seluruh repo ada di teacher-console.js
     — yaitu di layar GURU. Murid tidak punya jalan ke sana dari dalam aplikasi, dan yang
     mereka temui di jalan utama justru versi yang jauh lebih lemah: 15 unit statis.

     Syaratnya BUKAN kurikulumTersedia(). Yang itu juga benar ketika hanya modul lokal
     yang ada, dan misi.html tanpa backend adalah pintu ke ruangan kosong — persis yang
     ditutup m025-296 untuk konsol guru. Pintu ini hanya berdiri kalau alamat backendnya
     benar-benar terisi. */
  function misiAdaptifSiap() { return konsolKurikulumSiap(); }

  function mountStudent(el, env) {
    sEl = el; sEnv = env || {}; ui();
    if (!el.__chStudentBound) {
      el.__chStudentBound = true;
      /* Layar hasil menyebut status kiriman ke guru; perbarui begitu laporan terkirim/gagal. */
      try { root.addEventListener('fiezel:class-report', function () { var r = ui().runner; if (r && r.finished && sEl) renderStudent(); }); } catch (_) {}
      el.addEventListener('click', onStudentClick);
      el.addEventListener('submit', onStudentSubmit);
      el.addEventListener('input', function (e) {
        lastStudentInputAt = Date.now();
        if (e.target && e.target.name === 'code') studentDraftCode = e.target.value;
        if (e.target && e.target.name === 'arsip-q') { ui().arsipQ = e.target.value; saveUi(); renderStudent(); }
      });
      el.addEventListener('keydown', function () {
        lastStudentInputAt = Date.now();
      });
      el.addEventListener('focusout', function () {
        setTimeout(function () {
          if (pendingStudentRender && !isStudentBusy()) {
            pendingStudentRender = false;
            renderStudent({ quiet: true });
          }
        }, 250);
      });
    }
    if (pendingOpen) { var id = pendingOpen; pendingOpen = null; if (openAssignment(id)) return; }
    resumeFocus();
    try { fetchClassTeachers(); } catch (_) {}
    /* Tarik tugas terbaru seketika saat murid membuka tab KelasKu */
    try {
      if (root.FiezelInbox && typeof root.FiezelInbox.poll === 'function') {
        root.FiezelInbox.poll(true).then(function (r) {
          if (r && ((r.added && r.added.length) || (r.retracted && r.retracted.length))) {
            renderStudent({ quiet: true });
          }
        }).catch(function () {});
      }
    } catch (_) {}
    /* Kabar kurikulum diambil paling banyak sekali per lima menit (lihat perluRefresh),
       dan kegagalannya berakhir sebagai daftar kosong — tab Tugas tidak boleh bergantung
       pada layanan lain yang hidup. */
    try {
      var M = CI();
      if (M && M.perluRefresh()) M.refresh().then(function () { renderStudent({ quiet: true }); }).catch(function () {});
    } catch (_) {}
    renderStudent();
  }
  function unmountStudent() { if (timerTick) clearInterval(timerTick); timerTick = null; unbindFocus(); sEl = null; pendingStudentRender = false; lastStudentPaintKey = null; lastStudentDataFp = null; }
  /** Dibuka dari notifikasi: satu ketuk = sesi tugas terbuka di dalam Kelas. */
  function openAssignment(id) {
    if (!id) return false;
    if (!sEl) { pendingOpen = id; return true; }
    var cleanId = String(id).replace(/^ta-/, '');
    var a = assignments().filter(function (x) { return x.id === id || x.id === cleanId || ('ta-' + x.id) === id; })[0];
    if (!a) { var arsipan = arsip().missed.filter(function (x) { return (x.id === id || x.id === cleanId) && x.oleh !== 'guru'; })[0]; if (arsipan && pulihkan(arsipan.id)) a = assignments().filter(function (x) { return x.id === arsipan.id; })[0]; }
    if (!a && root.FiezelInbox && typeof root.FiezelInbox.get === 'function') {
      var inb = root.FiezelInbox.get(id) || root.FiezelInbox.get('ta-' + cleanId) || root.FiezelInbox.get(cleanId);
      if (inb) {
        if (inb.assignment && T() && T().acceptAssignmentPayload) {
          try { T().acceptAssignmentPayload(inb.assignment); } catch (_) {}
          a = assignments().filter(function (x) { return x.id === inb.aid || x.id === cleanId || x.id === id; })[0];
        }
        if (!a) {
          var asgObj = {
            v: 1, t: 'assign',
            id: inb.aid || cleanId,
            title: inb.title || (t('kelas.guru', 'Guru') + ' ' + t('umum.tugas', 'Tugas')),
            skills: (inb.assignment && inb.assignment.skills) || inb.skills || ['past_tense'],
            itemIds: (inb.assignment && inb.assignment.itemIds) || inb.itemIds || ['demo-1'],
            minutes: inb.minutes || 10,
            mode: inb.mode || 'latihan',
            from: inb.from || t('kelas.guru', 'Guru'),
            teacher: inb.from || t('kelas.guru', 'Guru'),
            deadline: inb.deadline || null,
            items: inb.assignment && inb.assignment.items,
            source: inb.source
          };
          if (T() && T().acceptAssignmentPayload) { try { T().acceptAssignmentPayload(asgObj); } catch (_) {} }
          a = assignments().filter(function (x) { return x.id === asgObj.id; })[0] || asgObj;
        }
      }
    }
    if (!a) { var done = subs().filter(function (x) { return x.id === id || x.id === cleanId; })[0]; if (done) { ui().tab = 'tugas'; ui().review = done.id; saveUi(); renderStudent(); return true; } if (sEnv.toast) sEnv.toast(t('kelas.tugas-tidak-ditemukan', 'Tugas ini tidak ditemukan atau sudah selesai.')); return false; }
    startRunner(a); return true;
  }
  /* ===================================================================================== */
  /* PENDETEKSI KELUAR LAYAR (ujian)                                                        */
  /* -------------------------------------------------------------------------------------
   * Ujian dari guru dikerjakan tanpa pengawas. Selama sesi ujian berjalan, setiap kali
   * halaman kehilangan layar (Home ditekan, pindah tab, pindah aplikasi) satu episode
   * dicatat dan ringkasannya langsung dikirim ke guru lewat laporan kelas yang sudah ada.
   * Hitungannya hidup di dalam ui().focus supaya memuat ulang halaman di tengah ujian —
   * cara paling gampang menghapus jejak — tidak mengosongkan catatan.
   *
   * SENGAJA HANYA UNTUK mode 'ujian'. Latihan harian dikerjakan sambil hidup berjalan
   * (dipanggil orang rumah, membuka kamus, membalas pesan); memantaunya akan mengubah
   * latihan menjadi pengawasan dan tidak menjawab satu pun pertanyaan guru.
   * ===================================================================================== */
  var focusBound = null, focusGraceTimer = null, focusSentAt = 0, focusTrailTimer = null;
  /* Server membatasi laporan murid ke satu per 15 detik (LIMITS.LEARNER_MIN_INTERVAL_MS).
     Kepergian yang datang beruntun karena itu bisa DITOLAK 429 dan hilang tanpa jejak —
     tepat pada pola yang paling perlu dilihat guru. Karena laporan kelas adalah upsert
     (selalu membawa angka terbaru, bukan selisih), satu kiriman menyusul di ujung jendela
     pembatas sudah cukup: yang tertinggal bukan satu peristiwa, melainkan keterlambatan. */
  var REPORT_GAP_MS = 16000;
  function isExamRunner() { var u = ui(), a = currentAssignment(); return !!(u.runner && !u.runner.finished && a && (a.mode === 'ujian' || a.isExam || (a.timer && a.timer > 0) || !!a.faceGuard)); }
  function saveFocus(st) { ui().focus = st; saveUi(); }
  /** Kirim ringkasan ke guru sekarang juga (lewat learner-flow -> class-report). */
  function reportFocus(st) {
    if (!st || !FG()) return;
    var now = Date.now();
    if (now - focusSentAt < REPORT_GAP_MS) {
      if (focusTrailTimer) return;
      focusTrailTimer = setTimeout(function () {
        focusTrailTimer = null;
        var cur = ui().focus;
        if (cur) reportFocus(cur);
      }, REPORT_GAP_MS - (now - focusSentAt));
      return;
    }
    focusSentAt = now;
    try { LF() && LF().recordAssignmentFocus(st.aid, FG().payload(st, now)); } catch (_) {}
  }
  function onFocusLost(reason) {
    var u = ui(), st = u.focus; if (!st || !FG() || !isExamRunner()) return;
    FG().leave(st, Date.now(), reason); saveFocus(st);
    updateProctorBanner();
    /* Murid yang keluar dan TIDAK kembali (aplikasi ditutup, ponsel dikunci) tidak akan
       pernah memicu jalur kembali — maka laporannya dikirim begitu masa tenggang lewat,
       memakai episode yang masih berjalan. Inilah yang membuat guru melihat kepergian
       saat sedang terjadi, bukan sesudahnya. */
    if (focusGraceTimer) clearTimeout(focusGraceTimer);
    focusGraceTimer = setTimeout(function () {
      focusGraceTimer = null;
      var cur = ui().focus;
      if (cur && cur.awaySince) reportFocus(cur);
    }, FG().GRACE_MS + 200);
  }
  function onFocusBack() {
    var u = ui(), st = u.focus; if (!st || !FG()) return;
    if (focusGraceTimer) { clearTimeout(focusGraceTimer); focusGraceTimer = null; }
    var ep = FG().back(st, Date.now());
    saveFocus(st);
    updateProctorBanner();
    if (!ep) return;
    reportFocus(st);
    var sum = FG().summary(st, Date.now());
    if (sEl) renderStudent();
    if (sEnv.toast) sEnv.toast(t('proctor.kembali-toast', 'Kamu keluar dari layar ujian {n}× ({detik} detik terakhir). Catatannya sudah sampai ke gurumu.', { n: sum.n, detik: Math.round(ep.ms / 1000) }));
  }
  function playProctorBeep() {
    try {
      var AudioCtx = root.AudioContext || root.webkitAudioContext;
      if (!AudioCtx) return;
      var ctx = new AudioCtx();
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(330, ctx.currentTime + 0.18);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.23);
    } catch (_) {}
  }
  /* Kamera sudah menyala sejak verifikasi pra-ujian, tetapi ujian BELUM dimulai sampai murid
     menekan tombol mulai kerjakan ujian (runner.faceVerified). Wajah yang belum pas di oval selama
     preflight bukan pelanggaran — dulu ia tercatat dan terkirim ke guru, dan panggilan
     updateProctorBanner di layar preflight (tanpa banner) memicu renderStudent yang
     menghancurkan video pratinjau. */
  function faceMonitoring() { var r = ui().runner; return isExamRunner() && !!(r && r.faceVerified); }
  /** Pengawasan kamera tidak berjalan: tandai untuk guru, kirim, dan beri tahu murid sekali. */
  function markExamNoCamera() {
    var u = ui(), st = u.focus; if (!st || !FG()) return;
    var already = !!st.noCamera;
    if (FG().markNoCamera) FG().markNoCamera(st); else st.noCamera = true;
    saveFocus(st);
    reportFocus(st);
    if (!already && sEnv.toast) sEnv.toast(t('proctor.kamera-terputus', 'Kamera ujian tidak aktif. Gurumu akan melihat bahwa ujian ini berjalan tanpa kamera.'));
  }
  function attachPip() {
    var face = FaceG();
    if (!sEl || !face || typeof face.attachPreview !== 'function' || typeof sEl.querySelector !== 'function') return;
    var pipVid = sEl.querySelector('[data-face-pip]');
    if (pipVid) face.attachPreview(pipVid);
  }
  function faceGuardOptions() {
    return {
      onStream: function () { attachPip(); },
      onCameraLost: function () { if (faceMonitoring()) markExamNoCamera(); },
      onAbsent: function (at) {
        var u = ui(), st = u.focus; if (!st || !FG() || !faceMonitoring()) return;
        FG().leaveFace(st, at || Date.now());
        saveFocus(st);
        updateProctorBanner();
      },
      onWarning: function (warn) {
        if (warn && !faceMonitoring()) return;
        ui().faceWarn = !!warn;
        updateProctorBanner();
      },
      onAbsentEpisode: function (elapsed) {
        var u = ui(), st = u.focus; if (!st || !FG() || !faceMonitoring()) return;
        if (!st.faceAwaySince) {
          FG().leaveFace(st, Date.now() - (elapsed || 3000));
        }
        saveFocus(st);
        reportFocus(st);
        updateProctorBanner();
      },
      onPresent: function () {
        var u = ui(), st = u.focus; if (!st || !FG() || !faceMonitoring()) return;
        var ep = FG().backFace(st, Date.now());
        var wasWarned = !!ui().faceWarn;
        ui().faceWarn = false;
        saveFocus(st);
        updateProctorBanner();
        if (ep) {
          reportFocus(st);
          var sum = FG().summary(st, Date.now());
          if (sEnv.toast) sEnv.toast(t('proctor.wajah-tercatat', 'Wajah tidak terlihat {vn}× ({detik} detik). Catatannya terkirim ke gurumu.', { vn: sum.vn, detik: Math.round(ep.ms / 1000) }));
        } else if (wasWarned) {
          if (sEnv.toast) sEnv.toast(t('proctor.wajah-kembali', 'Wajah terdeteksi kembali! Selamat melanjutkan ujian.'));
        }
      }
    };
  }
  function startFaceGuard() {
    var face = FaceG(); if (!face || !isExamRunner()) return;
    var u = ui();
    if (u.runner && !u.runner.faceVerified) return; // Tunggu verifikasi pra-ujian selesai
    if (u.runner && u.runner.noCamera) return; // Murid memilih lanjut tanpa kamera — sudah dilaporkan
    try {
      var opts = faceGuardOptions();
      // Profil hasil verifikasi pra-ujian ikut dipulihkan saat ujian dimuat ulang.
      if (u.runner && u.runner.faceProfile) opts.profile = u.runner.faceProfile;
      var p = face.start(opts);
      if (p && typeof p.then === 'function') {
        p.then(function (res) {
          /* Kamera gagal menyala di tengah ujian (izin dicabut, ujian dibuka ulang dan izin
             ditolak, kamera dipakai aplikasi lain). Dulu ini diam: ujian berlanjut tanpa
             pengawasan dan guru tidak pernah tahu. */
          if (res && res.ok === false && res.reason !== 'aborted' && faceMonitoring()) { markExamNoCamera(); return; }
          attachPip();
        }).catch(function () {});
      }
    } catch (_) {}
  }
  function stopFaceGuard() {
    var face = FaceG(); if (!face) return;
    try { face.stop(); } catch (_) {}
    ui().faceWarn = false;
  }
  function bindFocus() {
    if (focusBound || !root.document || !root.addEventListener) return;
    focusBound = {
      vis: function () { if (!isExamRunner()) return; if (root.document.visibilityState === 'hidden') onFocusLost('hidden'); else onFocusBack(); },
      hide: function () { if (isExamRunner()) onFocusLost('pagehide'); },
      blur: function () { if (isExamRunner()) onFocusLost('blur'); },
      focus: function () { onFocusBack(); }
    };
    root.document.addEventListener('visibilitychange', focusBound.vis);
    root.addEventListener('pagehide', focusBound.hide);
    root.addEventListener('blur', focusBound.blur);
    root.addEventListener('focus', focusBound.focus);
    startFaceGuard();
    startExamTicker();
  }
  function unbindFocus() {
    stopFaceGuard();
    stopExamTicker();
    if (focusGraceTimer) { clearTimeout(focusGraceTimer); focusGraceTimer = null; }
    if (focusTrailTimer) { clearTimeout(focusTrailTimer); focusTrailTimer = null; }
    if (!focusBound) return;
    try {
      root.document.removeEventListener('visibilitychange', focusBound.vis);
      root.removeEventListener('pagehide', focusBound.hide);
      root.removeEventListener('blur', focusBound.blur);
      root.removeEventListener('focus', focusBound.focus);
    } catch (_) {}
    focusBound = null;
  }
  /** Dipanggil saat sesi ujian dibuka DAN saat modul dipasang ulang (mis. sesudah reload). */
  function resumeFocus() {
    var u = ui(), a = currentAssignment();
    /* Preflight yang tersimpan sedang-memindai/terverifikasi sesudah halaman dimuat ulang
       tidak punya kamera maupun pemindai lagi: tombolnya terkunci di status memindai selamanya
       dan satu-satunya jalan keluar adalah Keluar ujian (ujian selesai dengan 0 jawaban).
       Kembalikan ke awal supaya murid bisa memindai ulang. */
    var pf = u.facePreflight, faceNow = FaceG();
    if (pf && /^(starting|scanning|verified)$/.test(pf.status || '') && !(faceNow && typeof faceNow.isActive === 'function' && faceNow.isActive())) {
      u.facePreflight = { status: 'idle', passes: 0 };
      saveUi();
    }
    if (!isExamRunner() || !FG()) { unbindFocus(); return; }
    var st = FG().restore(u.focus);
    if (!st || st.aid !== a.id) st = FG().start(a.id, u.runner.startedAt || Date.now());
    /* Halaman yang baru dimuat SEDANG terlihat: episode yang masih terbuka di state lama
       berarti murid keluar lalu kembali lewat jalan yang tidak mengirim event (aplikasi
       dimatikan, PWA dibuka ulang). Tutup episodenya sekarang supaya waktunya tetap terhitung. */
    if (st.awaySince) { FG().back(st, Date.now()); reportFocus(st); }
    saveFocus(st); bindFocus();
  }
  var examTicker = null;
  function startExamTicker() {
    if (examTicker) return;
    examTicker = setInterval(function () {
      if (!isExamRunner() || !sEl) {
        stopExamTicker();
        return;
      }
      var rr = ui().runner;
      if (rr && rr.timerEnd) {
        if (Date.now() >= rr.timerEnd) {
          finishRunner();
          return;
        }
        var tEl = typeof sEl.querySelector === 'function' ? sEl.querySelector('[data-ch-timer]') : null;
        if (tEl) tEl.textContent = timerText(rr);
      }
      var u = ui(), st = u.focus;
      if (st && (st.awaySince || st.faceAwaySince || u.faceWarn)) {
        updateProctorBanner();
      }
    }, 1000);
  }
  function stopExamTicker() {
    if (examTicker) {
      clearInterval(examTicker);
      examTicker = null;
    }
  }
  function updateProctorBanner() {
    if (!sEl || !isExamRunner()) return;
    var cur = typeof sEl.querySelector === 'function' ? sEl.querySelector('[data-testid="class-proctor-banner"], [data-testid="class-proctor-warn"], [data-testid="class-proctor-notice"], .ch-proctor') : null;
    if (!cur || !cur.parentNode) {
      if (typeof renderStudent === 'function') renderStudent();
      return;
    }
    if (typeof document !== 'undefined' && document.createElement) {
      var temp = document.createElement('div');
      temp.innerHTML = focusBanner();
      var fresh = temp.firstElementChild;
      if (fresh) {
        cur.parentNode.replaceChild(fresh, cur);
        var face = FaceG();
        if (face && typeof face.isActive === 'function' && face.isActive() && typeof face.attachPreview === 'function') {
          var pip = fresh.querySelector('[data-face-pip]');
          if (pip) face.attachPreview(pip);
        }
        var alertCard = typeof sEl.querySelector === 'function' ? sEl.querySelector('[data-testid="class-face-alert-modal"]') : null;
        if (ui().faceWarn) {
          if (!alertCard) {
            var mTemp = document.createElement('div');
            mTemp.innerHTML = faceAlertModal();
            var mFresh = mTemp.firstElementChild;
            if (mFresh && sEl.firstChild) {
              sEl.insertBefore(mFresh, sEl.firstChild);
            } else if (mFresh) {
              sEl.appendChild(mFresh);
            }
          }
        } else if (alertCard && alertCard.parentNode) {
          alertCard.parentNode.removeChild(alertCard);
        }
        return;
      }
    }
    renderStudent();
  }
  function focusBanner() {
    var st = ui().focus, sum = st && FG() ? FG().summary(st, Date.now()) : null;
    var face = FaceG(), faceActive = face && typeof face.isActive === 'function' && face.isActive();
    var isFaceWarn = !!ui().faceWarn;

    // 1. Evaluasi real-time instan status Keluar Layar
    var isLeaveLive = !!(st && st.awaySince);
    var liveLeaveSec = isLeaveLive ? Math.max(1, Math.round((Date.now() - st.awaySince) / 1000)) : 0;
    var leaveCount = sum ? sum.n : ((st ? (st.n || 0) : 0) + (isLeaveLive ? 1 : 0));
    var leaveTotalSec = sum ? Math.round(sum.ms / 1000) : ((st ? Math.round((st.ms || 0) / 1000) : 0) + (isLeaveLive ? liveLeaveSec : 0));
    var hasLeaveEver = isLeaveLive || leaveCount > 0;

    // 2. Evaluasi real-time instan status Wajah Tak Terdeteksi Kamera
    var isFaceLive = !!(st && st.faceAwaySince) || isFaceWarn;
    var liveFaceSec = (st && st.faceAwaySince) ? Math.max(1, Math.round((Date.now() - st.faceAwaySince) / 1000)) : (isFaceWarn ? 1 : 0);
    var faceCount = sum ? sum.vn : ((st ? (st.faceN || 0) : 0) + (isFaceLive ? 1 : 0));
    var faceTotalSec = sum ? Math.round(sum.vs / 1000) : ((st ? Math.round((st.faceMs || 0) / 1000) : 0) + (isFaceLive ? liveFaceSec : 0));
    var hasFaceEver = isFaceLive || faceCount > 0;

    var isWarn = hasLeaveEver || hasFaceEver;

    var facePill = faceActive
      ? '<span class="ch-camera-pill" data-testid="class-camera-pill"><video class="ch-camera-pip-video" data-face-pip autoplay playsinline muted></video><span class="ch-camera-dot">●</span> ' + esc(t('proctor.kamera-aktif', 'Kamera aktif')) + '</span>'
      : '';

    var slots = [];

    // SLOT 1 (DEDIKASI): Keluar Layar
    if (isLeaveLive) {
      slots.push('<span class="ch-proctor-slot is-alert" data-testid="class-proctor-leave-slot">⚠️ ' + esc(t('proctor.keluar-layar-slot', 'Keluar layar')) + ': <b>' + leaveCount + '×</b> (' + leaveTotalSec + 's)</span>');
    } else if (leaveCount > 0) {
      slots.push('<span class="ch-proctor-slot is-warn" data-testid="class-proctor-leave-slot">⚠️ ' + esc(t('proctor.keluar-layar-slot', 'Keluar layar')) + ': <b>' + leaveCount + '×</b> (' + leaveTotalSec + 's)</span>');
    } else {
      slots.push('<span class="ch-proctor-slot is-clean" data-testid="class-proctor-leave-slot">' + icon('shield-check') + ' ' + esc(t('proctor.keluar-layar-slot', 'Keluar layar')) + ': 0×</span>');
    }

    // SLOT 2 (DEDIKASI): Wajah Tidak Terdeteksi Kamera
    if (isFaceLive) {
      slots.push('<span class="ch-proctor-slot is-alert" data-testid="class-proctor-absent-slot"><span data-testid="class-proctor-face-warn" style="display:none"></span>⚠️ ' + esc(t('proctor.wajah-hilang-slot', 'Wajah tak terlihat')) + ': <b>' + faceCount + '×</b> (' + faceTotalSec + 's)</span>');
    } else if (faceCount > 0) {
      slots.push('<span class="ch-proctor-slot is-warn" data-testid="class-proctor-absent-slot">⚠️ ' + esc(t('proctor.wajah-hilang-slot', 'Wajah tak terlihat')) + ': <b>' + faceCount + '×</b> (' + faceTotalSec + 's)</span>');
    } else {
      slots.push('<span class="ch-proctor-slot is-clean" data-testid="class-proctor-absent-slot">' + icon('camera') + ' ' + esc(t('proctor.wajah-hilang-slot', 'Wajah tak terlihat')) + ': 0×</span>');
    }

    if (!isWarn) {
      slots.push('<span class="ch-proctor-slot is-clean" data-testid="class-proctor-clean-slot" style="display:none">' + icon('shield-check') + ' ' + esc(t('proctor.mode-ujian-ringkas', 'Mode ujian aktif')) + '</span>');
    }

    var bannerClass = 'ch-proctor ch-proctor-banner' + (isWarn ? ' is-warn' : '');
    var testId = isWarn ? 'class-proctor-warn' : 'class-proctor-notice';

    return '<div class="' + bannerClass + '" data-testid="' + testId + '">' +
      '<div class="ch-proctor-slots">' +
        slots.join('') +
        facePill +
      '</div>' +
    '</div>';
  }
  function startRunner(a) {
    var u = ui(), order = a.itemIds.map(function (_, i) { return i; });
    var isExam = a.mode === 'ujian' || a.isExam || (a.timer && a.timer > 0) || !!a.faceGuard;
    if (a.shuffle || isExam) order = shuffle(order, a.id.length * 7 + Date.now() % 1000);
    else if (a.variant !== false && !a.isMission) order = shuffle(order, variantSeed(a)); /* R4: urutan soal per murid */
    var faceSupported = FaceG() && FaceG().isSupported();
    var needFaceVerify = isExam && faceSupported;
    u.runner = { aid: a.id, idx: 0, order: order, answers: [], chosen: null, revealed: false, startedAt: Date.now(), timerEnd: (isExam && a.timer && !needFaceVerify) ? (Date.now() + a.timer * 60000) : 0, finished: false, result: null, faceVerified: !needFaceVerify, isExam: isExam };
    u.facePreflight = needFaceVerify ? { status: 'idle', passes: 0 } : null;
    u.tab = 'tugas'; u.review = null;
    u.focus = isExam && FG() ? FG().start(a.id, Date.now()) : null;
    /* Kunci ujian global: ia yang membuat pembimbing PAW dan layar Tanya FIEZEL menutup
       diri, dan ia sama untuk SEMUA permukaan ujian — bukan hanya runner ini. */
    /* R8 (SKB AI di pendidikan): tugas LATIHAN dari guru juga dinilai — masuk rekap, rapor KKTP,
       dan analisis butir — jadi AI ikut dikunci selama runner-nya terbuka. Misi yang dipilih
       sendiri murid (isMission) bukan tugas guru dan tetap boleh dibantu AI. */
    try { if ((a.mode === 'ujian' || !a.isMission) && root.FiezelExamLock) root.FiezelExamLock.begin('assignment', { id: a.id }); } catch (_) {}
    saveUi();
    try { LF() && LF().markAssignmentStarted(a.id); } catch (_) {}
    if (isExam) { bindFocus(); } else { unbindFocus(); }
    if (u.runner.timerEnd) { if (timerTick) clearInterval(timerTick); timerTick = setInterval(function () { var rr = ui().runner; if (!rr || rr.finished || !sEl) { clearInterval(timerTick); timerTick = null; return; } if (Date.now() >= rr.timerEnd) { finishRunner(); return; } var t = sEl.querySelector('[data-ch-timer]'); if (t) t.textContent = timerText(rr); }, 1000); }
    renderStudent();
  }
  function timerText(r) { var ms = Math.max(0, r.timerEnd - Date.now()), m = Math.floor(ms / 60000), s = Math.floor(ms % 60000 / 1000); return m + ':' + String(s).padStart(2, '0'); }
  function currentAssignment() {
    var r = ui().runner;
    if (!r) return null;
    var a = assignments().filter(function (x) { return x.id === r.aid; })[0];
    if (a) return a;
    if (ui().activeMission && ui().activeMission.id === r.aid) return ui().activeMission;
    return null;
  }
  function answerRunner(i) {
    var r = ui().runner, a = currentAssignment(); if (!r || !a || r.revealed) return;
    var id = a.itemIds[r.order[r.idx]], item = resolveItem(a, id); if (!item) { nextRunner(); return; }
    var correct = Number(i) === Number(item.answer);
    r.answers.push({ itemId: id, skill: item.skill || a.skills[0], correct: correct, chosen: Number(i) });
    r.chosen = Number(i);
    if (a.mode === 'ujian') { saveUi(); nextRunner(); return; }
    r.revealed = true; saveUi(); renderStudent();
  }
  function nextRunner() { var r = ui().runner; if (!r) return; r.idx += 1; r.chosen = null; r.revealed = false; var a = currentAssignment(); if (!a || r.idx >= r.order.length) { finishRunner(); return; } saveUi(); renderStudent(); }
  function finishRunner() {
    var r = ui().runner, a = currentAssignment(); if (!r || r.finished) return;
    if (timerTick) { clearInterval(timerTick); timerTick = null; }
    if (!a) { ui().runner = null; saveUi(); renderStudent(); return; }
    var focus = null;
    focusSentAt = 0;
    try { if (root.FiezelExamLock) root.FiezelExamLock.end('assignment'); } catch (_) {}
    if (ui().focus && FG()) { var fst = ui().focus; if (fst.awaySince) FG().back(fst, Date.now()); focus = FG().payload(fst, Date.now()); }
    unbindFocus();
    var res = null; try { res = LF() ? LF().recordAssignmentResult({ id: a.id, title: a.title, skill: a.skills[0], mode: a.mode, minutes: Math.round((Date.now() - r.startedAt) / 60000), results: r.answers, focus: focus, selfDirected: !!a.isMission }) : null; } catch (_) {}
    var correct = r.answers.filter(function (x) { return x.correct; }).length;
    var sub = { id: a.id, title: a.title, from: a.from, teacher: a.teacher || '', cls: a.cls || classCode(), skills: a.skills, mode: a.mode, deadline: a.deadline || null, at: Date.now(), c: correct, t: r.answers.length, results: r.answers, itemIds: a.itemIds, items: a.items || undefined, unitId: a.unitId || undefined, sent: !!res, isMission: a.isMission ? true : undefined, source: a.source || undefined };
    var list = subs().filter(function (x) { return x.id !== a.id; }); list.push(sub); simpanRiwayat(list);
    /* Kiriman baru selalu mulai dari tab Selesai: tanda arsip/pulih lama untuk id yang sama
       (misi yang diulang, tugas terlewat yang dipulihkan) tidak boleh ikut menyembunyikannya. */
    try { var archF = arsip(); if (archF.ids[a.id] || archF.missed.some(function (x) { return x.id === a.id; })) { delete archF.ids[a.id]; archF.missed = archF.missed.filter(function (x) { return x.id !== a.id; }); saveArsip(archF); } } catch (_) {}
    /* Bukti unit kurikulum ditulis ke buku yang TIDAK dipotong. Riwayat di atas kini juga
       tidak dipotong diam-diam (simpanRiwayat), tapi ia tetap riwayat layar Tugas, bukan
       bukti penguasaan. */
    if (a.isMission && a.unitId) {
      /* Hasil per sub-bab dihitung di sini, bukan disimpan di runner: `itemId` sudah ada
         di setiap jawaban, dan padanan sub-babnya ada di butir soalnya. */
      var perSub = {};
      try {
        r.answers.forEach(function (jw) {
          var it = resolveItem(a, jw.itemId);
          var sc = it && it.subChapterId;
          if (!sc) return;
          if (!perSub[sc]) perSub[sc] = { c: 0, t: 0 };
          perSub[sc].t += 1;
          if (jw.correct) perSub[sc].c += 1;
        });
      } catch (_) {}
      passportRecord(a.unitId, correct, r.answers.length, sub.at, perSub);
    }
    if (!res) { try { var TS = T(); writeJson(TS.ASSIGN_KEY, assignments().filter(function (x) { return x.id !== a.id; })); } catch (_) {} }
    r.finished = true; r.result = { id: a.id, c: correct, t: r.answers.length, title: a.title, teacher: a.teacher || a.from }; saveUi();
    try { root.refreshNotifBadge && root.refreshNotifBadge(); } catch (_) {}
    renderStudent();
  }
  function closeRunner() {
    var u = ui();
    if (u.focus && FG()) { if (u.focus.awaySince) FG().back(u.focus, Date.now()); reportFocus(u.focus); }
    unbindFocus();
    try { if (root.FiezelExamLock) root.FiezelExamLock.end('assignment'); } catch (_) {}
    if (u.runner && u.runner.finished) { u.focus = null; u.activeMission = null; }
    if (u.runner && !u.runner.finished && sEnv.toast) sEnv.toast(t('kelas.toast-disimpan-sedang', 'Tugas disimpan sebagai “sedang mengerjakan”. Lanjutkan kapan saja.'));
    if (u.runner && u.runner.finished) u.runner = null;
    u.paused = !!u.runner;
    u.facePreflight = null;
    saveUi();
    renderStudent();
  }

  /* Baris bawah judul. Dulu "Guru: <satu nama>" diambil dari tugas TERAKHIR, padahal tugas
     datang dari tiga guru — murid membaca kelasnya seolah hanya punya satu guru. */
  function headSub() {
    var u = ui(), n = Array.isArray(u.classTeachers) ? u.classTeachers.length : 0, bag = [];
    if (n > 1) bag.push(esc(t('kelas.siklus.n-guru', '{n} guru', { n: n })));
    else if (teacherName()) bag.push(esc(t('kelas.guru', 'Guru')) + ' <b>' + esc(teacherName()) + '</b>');
    if (classCode()) bag.push(esc(t('kelas.kode-label', 'Kode')) + ' ' + esc(classCode()));
    return bag.join(' · ');
  }
  function renderStudent(opts) {
    if (!sEl) return;
    if (opts && opts.quiet && isStudentBusy()) {
      pendingStudentRender = true;
      setTimeout(function () {
        if (pendingStudentRender && !isStudentBusy()) {
          pendingStudentRender = false;
          renderStudent({ quiet: true });
        }
      }, 2600);
      return;
    }
    var fp = studentDataFingerprint();
    if (opts && opts.quiet && fp === lastStudentDataFp) {
      return;
    }
    lastStudentDataFp = fp;
    pendingStudentRender = false;
    var u = ui();
    /* Papan Kelas pindah ke tab Kelas (m025-364); ingatan tab lama mendarat di sana. */
    if (u.tab === 'papan') u.tab = 'kelas';
    try { rapikanTerlewat(); } catch (_) {}
    var pend = assignments(), done = subs();
    var key = (u.runner && !u.paused ? 'runner|' + u.runner.aid + '|' + u.runner.idx : (u.review ? 'review|' + u.review : u.curriculumView ? 'curriculum|' + u.curriculumView : u.arsipView ? 'arsip' : u.tab)) + '|' + (classCode() || '') + '|' + (u.editCode ? '1' : '0');
    var isSubTabSwitch = !u.runner && !u.review && !u.curriculumView && !u.arsipView;
    var repaint = key === lastStudentPaintKey || (isSubTabSwitch && Boolean(sEl.querySelector('.ch-student')));
    lastStudentPaintKey = key;
    var activeSaved = null;
    try {
      var act = root.document ? root.document.activeElement : null;
      if (act && sEl.contains(act) && /^(INPUT|TEXTAREA)$/i.test(act.tagName || '')) {
        activeSaved = {
          name: act.getAttribute('name'),
          testId: act.getAttribute('data-testid'),
          val: act.value,
          s: act.selectionStart,
          e: act.selectionEnd
        };
      }
    } catch (_) {}
    var body = u.runner && !u.paused ? runnerView() : u.review ? reviewView(u.review) : u.curriculumView ? curriculumModalView(u.curriculumView) : u.arsipView ? arsipView() : u.tab === 'kelas' ? kelasView() : u.tab === 'progres' ? progresView() : tugasView(pend, done);
    sEl.innerHTML = '<section class="ch ch-student' + (repaint ? ' is-repaint' : '') + '" data-testid="class-hub-student">' +
      '<span class="sr-only" data-testid="class-hub-title">' + (className() ? esc(className()) : (classCode() ? WM + ' ' + esc(classCode()) : t('kelas.belum-terhubung', 'Belum terhubung ke ') + WM)) + '</span>' +
      (u.runner && !u.paused || u.curriculumView || u.review ? '' : teacherGreetingCard()) +
      (u.runner && !u.paused || u.curriculumView ? '' : '<nav class="ch-tabs" role="tablist" aria-label="' + esc(t('kelas.nav-aria', 'Bagian KelasKu')) + '">' + [['tugas', t('umum.tugas', 'Tugas'), (pend && pend.length) ? pend.length : 0], ['progres', t('kelas.papan-kelas', 'Papan Kelas'), 0], ['kelas', t('kelas.tab-paspor', 'Paspor'), 0]].map(function (t) { var active = u.tab === t[0] && !u.review && !u.arsipView; return '<button type="button" role="tab" id="ch-tab-' + t[0] + '" aria-controls="ch-panel-' + t[0] + '" aria-selected="' + (active ? 'true' : 'false') + '" tabindex="' + (active ? '0' : '-1') + '" class="ch-tab' + (active ? ' is-active' : '') + '" data-ch="tab" data-tab="' + t[0] + '" data-testid="class-tab-' + t[0] + '">' + t[1] + (t[2] ? '<span class="ch-badge ch-tab-badge">' + t[2] + '</span>' : '') + '</button>'; }).join('') + '</nav>') +
      '<div class="ch-tabpanel" role="tabpanel" id="ch-panel-' + (u.curriculumView ? 'curriculum' : u.tab) + '" aria-label="' + esc(t('kelas.panel-aria', 'Isi KelasKu')) + '">' + body + '</div></section>';
    if (activeSaved) {
      try {
        var sel = activeSaved.testId ? '[data-testid="' + activeSaved.testId + '"]' : '[name="' + activeSaved.name + '"]';
        var restored = sEl.querySelector(sel);
        if (restored) {
          if (activeSaved.val != null && restored.value !== activeSaved.val) restored.value = activeSaved.val;
          restored.focus();
          if (typeof restored.setSelectionRange === 'function' && activeSaved.s != null) {
            restored.setSelectionRange(activeSaved.s, activeSaved.e);
          }
        }
      } catch (_) {}
    }
    if (u.facePreflight && (u.facePreflight.status === 'scanning' || u.facePreflight.status === 'verified')) {
      try {
        var pVid = sEl.querySelector('[data-face-preview]');
        var face = FaceG();
        if (pVid && face && typeof face.attachPreview === 'function') face.attachPreview(pVid);
      } catch (_) {}
    }
    if (u.runner && isExamRunner()) {
      try {
        var pipVid = sEl.querySelector('[data-face-pip]');
        var faceG = FaceG();
        if (pipVid && faceG && typeof faceG.attachPreview === 'function') faceG.attachPreview(pipVid);
      } catch (_) {}
    }
    if (sEnv.afterRender) try { sEnv.afterRender(); } catch (_) {}
    try { if (typeof root.updateTopbarClassState === 'function') root.updateTopbarClassState(classCode()); } catch (_) {}
  }
  /* ===== TARGET MINGGU INI (m025-349, fitur F6) ========================================
     Lima belas kartu misi sejajar adalah KATALOG, bukan jalur. Murid yang membukanya
     menghadapi lima belas pilihan yang tampak setara dan memilih berdasarkan judul yang
     paling ramah — padahal datanya sudah cukup untuk menyebut satu langkah berikutnya
     beserta alasannya.

     Urutan pemilihannya sengaja menaruh PENGULANGAN di atas MATERI BARU: bab yang sudah
     lewat jadwal ulang sedang meluruh, dan meluruhnya tidak terlihat sampai ia benar-benar
     hilang. Sesudahnya sub-bab yang goyah, baru bab yang belum pernah dibuka.

     Selalu menyebut ALASAN. Kartu yang berkata "kerjakan ini" tanpa mengatakan kenapa
     hanya memindahkan pilihan, tidak menghapusnya. */
  function targetMingguIni() {
    var FC = getCurriculum();
    if (!FC) return null;
    var units = FC.allUnits();
    if (!units.length) return null;
    var perluUlang = null, goyah = null, baru = null;
    for (var i = 0; i < units.length; i++) {
      var u = units[i], m = passportOf(u.id);
      if (!m) { if (!baru) baru = u; continue; }
      if (m.perluUlang && !perluUlang) perluUlang = { unit: u, m: m };
      if (!m.tuntas && !goyah) goyah = { unit: u, m: m };
    }
    if (perluUlang) {
      return {
        unit: perluUlang.unit, aksi: 'start-mission', sub: null,
        alasan: t('kelas.target-alasan-ulang', 'Sudah lewat jadwal ulang. Diulang sekarang selagi masih mudah diingat.')
      };
    }
    if (goyah) {
      var lemah = subLemah(goyah.unit.id);
      return {
        unit: goyah.unit, aksi: lemah.length ? 'start-weak' : 'start-mission', sub: lemah,
        alasan: lemah.length
          ? t('kelas.target-alasan-lemah', '{n} sub-bab masih goyah di percobaan terakhirmu.', { n: lemah.length })
          : t('kelas.target-alasan-belum-tuntas', 'Bab ini belum tuntas di percobaan terakhirmu.')
      };
    }
    if (baru) {
      return {
        unit: baru, aksi: 'start-mission', sub: null,
        alasan: t('kelas.target-alasan-baru', 'Bab berikutnya yang belum pernah kamu buka.')
      };
    }
    return null;
  }

  function targetCard() {
    if (!kurikulumTersedia()) return '';
    var g = targetMingguIni();
    if (!g) return '';
    return '<section class="ch-card ch-target-card" data-testid="class-target-card">' +
      '<span class="ch-kicker">' + icon('target') + ' ' + esc(t('kelas.target-kicker', 'Target Minggu Ini')) + '</span>' +
      '<h3>' + esc(g.unit.title) + '</h3>' +
      '<p class="ch-muted ch-small">' + esc(g.alasan) + '</p>' +
      '<div class="ch-actions">' +
        '<button type="button" class="ch-btn is-primary" data-ch="' + g.aksi + '" data-unit="' + esc(g.unit.id) + '" data-testid="class-target-start">' +
          icon('play') + ' ' + esc(t('kelas.target-mulai', 'Mulai sekarang')) + '</button>' +
        '<button type="button" class="ch-btn is-ghost" data-ch="open-passport">' + icon('award') + ' ' + esc(t('kelas.paspor-belajar', 'Paspor Belajar')) + '</button>' +
      '</div>' +
    '</section>';
  }

  function curriculumCard() {
    if (!kurikulumTersedia()) return '';
    return '<section class="ch-card ch-curriculum-panel" data-testid="class-curriculum-panel">' +
      '<div class="ch-card-top">' +
        '<span class="ch-kicker">' + icon('compass') + ' ' + esc(t('kelas.kurikulum-merdeka', 'Kurikulum Merdeka · Target Belajar')) + '</span>' +
        '<span class="ch-status is-sedang">' + esc(t('kelas.misi-adaptif', 'Misi Adaptif')) + '</span>' +
      '</div>' +
      '<h3>' + esc(t('kelas.misi-belajar-judul', 'Misi Belajar & Paspor Kompetensi')) + '</h3>' +
      '<p class="ch-muted">' + esc(t('kelas.misi-belajar-desc', 'Alur belajar adaptif berbasis capaian pembelajaran: tujuan jelas, diagnosis otomatis, dan bukti penguasaan materi.')) + '</p>' +
      /* RUANG LINGKUP DISEBUT, BUKAN DISEMBUNYIKAN. Kartu ini duduk tepat di sebelah panel
         "Kurikulum Merdeka (17 Mapel)", sementara isinya hari ini hanya Bahasa Inggris
         Fase D-F. Murid yang membukanya untuk mencari Matematika berhak tahu sebelum
         mengetuk, bukan sesudah. Baris ini turun sendiri begitu mapel lain menyusul. */
      '<p class="ch-muted ch-small ch-curriculum-scope" data-testid="class-curriculum-scope">' + icon('info') + ' ' +
        esc(t('kelas.misi-ruang-lingkup', 'Tersedia untuk Bahasa Inggris, Kelas 7-12 (Fase D-F). Mata pelajaran lain menyusul.')) + '</p>' +
      '<div class="ch-actions">' +
        '<button type="button" class="ch-btn is-primary" data-ch="open-curriculum" data-testid="class-open-curriculum">' + icon('compass') + ' ' + esc(t('kelas.buka-misi', 'Buka Misi Belajar')) + ' ' + icon('arrow-right') + '</button>' +
        '<button type="button" class="ch-btn is-ghost" data-ch="open-passport" data-testid="class-open-passport">' + icon('award') + ' ' + esc(t('kelas.paspor-belajar', 'Paspor Belajar')) + '</button>' +
      '</div>' +
    '</section>';
  }

  /* ===== TUGAS DARI KURIKULUM (m025-349, temuan X4) =====================================
     Kuis yang guru terbitkan dari konsol Kurikulum & Kompetensi hidup di backend
     kurikulum, dan sampai gelombang ini tidak ada satu pun layar murid yang melihatnya.
     Bagian ini membawa KABARNYA ke tempat murid benar-benar mencari tugas, lalu
     menyerahkan pengerjaannya ke misi.html — mesin yang memang bisa menjalankannya.
     Alasan lengkap kenapa isinya tidak disalin menjadi tugas lokal ada di
     features/curriculum/fiezel-curriculum-inbox.js. */
  function CI() { return root.FiezelCurriculumInbox; }
  function curriculumInboxSection() {
    var M = CI();
    if (!M || !M.siap()) return '';
    var snap = M.snapshot();
    var list = (snap.missions || []).filter(function (m) { return !m.finished; });
    if (!list.length) return '';
    return '<section class="ch-curriculum-inbox" data-testid="class-curriculum-inbox">' +
      '<h2 class="ch-h2">' + esc(t('kelas.tugas-kurikulum-judul', 'Tugas dari Kurikulum')) + ' <small>' + list.length + '</small></h2>' +
      '<p class="ch-muted ch-small">' + esc(t('kelas.tugas-kurikulum-sub', 'Dikirim gurumu lewat konsol kurikulum. Dikerjakan di layar Misi Belajar Adaptif.')) + '</p>' +
      list.map(function (m) {
        return '<a class="ch-card ch-assign ch-curriculum-task" href="./misi.html" data-testid="class-curriculum-task-' + esc(m.id) + '">' +
          '<div class="ch-card-top">' +
            '<span class="ch-from">' + icon('compass') + ' ' + esc(m.typeLabel || t('kelas.tugas-kurikulum-kicker', 'Kurikulum')) + '</span>' +
            (m.started
              ? '<span class="ch-status is-sedang">' + esc(t('kelas.tugas-kurikulum-sedang', 'Sedang dikerjakan')) + '</span>'
              : '<span class="ch-status is-belum">' + esc(t('kelas.tugas-kurikulum-baru', 'Belum dimulai')) + '</span>') +
          '</div>' +
          '<h3>' + esc(m.title) + '</h3>' +
          (m.goals.length ? '<p class="ch-muted ch-small">' + esc(t('kelas.tugas-kurikulum-target', 'Target: {target}', { target: m.goals.join(' · ') })) + '</p>' : '') +
          '<div class="ch-card-foot">' +
            '<span class="ch-deadline">' + icon('calendar') + ' ' +
              (m.deadline ? esc(deadlineText({ deadline: m.deadline })) : esc(t('kelas.tanpa-tenggat', 'Tanpa tenggat'))) + '</span>' +
            '<span class="ch-btn is-primary">' + esc(m.started ? t('umum.lanjutkan', 'Lanjutkan') : t('kelas.kerjakan', 'Kerjakan')) + ' ' + icon('arrow-up-right') + '</span>' +
          '</div>' +
        '</a>';
      }).join('') +
    '</section>';
  }

  /* ===== CHIP STRIP MAPEL (audit 2026-09-22, mengganti grid 17 kartu) =====================
     Grid lama memakan ~450px vertikal di 390px dan mendorong tugas yang harus dikerjakan
     ke bawah fold. Strip ini memakan 44px, berfungsi sebagai filter, dan bisa di-scroll
     horizontal. m025-364: kartu lama (subjectPanelsSection) dicabut; strip ini satu-satunya
     filter mapel, dan titik warnanya menggantikan ikon mapel yang dulu kosong. */
  function subjectChipStrip(pend, done) {
    var code = classCode();
    if (!code) return '';
    var u = ui();
    var teachers = u.classTeachers || [];
    var tMap = {};
    teachers.forEach(function (t) { if (t.subjectId) tMap[t.subjectId] = t.teacherName; });

    var activeSubjects = SUBJECTS_17.filter(function (s) {
      if (tMap[s.id]) return true;
      var hasPend = pend.some(function (a) {
        return assignmentSubjectId(a) === s.id || (a.source && a.source.subjectId === s.id) || (Array.isArray(a.skills) && (a.skills.indexOf(s.id) !== -1 || a.skills.indexOf(s.id.toLowerCase()) !== -1));
      });
      var hasDone = done.some(function (a) {
        return assignmentSubjectId(a) === s.id || (a.source && a.source.subjectId === s.id) || (Array.isArray(a.skills) && (a.skills.indexOf(s.id) !== -1 || a.skills.indexOf(s.id.toLowerCase()) !== -1));
      });
      return hasPend || hasDone;
    });

    if (!activeSubjects.length) return '';

    var curFilter = u.filterSubject || null;

    var chipsHtml = activeSubjects.map(function (s) {
      var taskCount = pend.filter(function (a) {
        return assignmentSubjectId(a) === s.id || (a.source && a.source.subjectId === s.id) || (Array.isArray(a.skills) && (a.skills.indexOf(s.id) !== -1 || a.skills.indexOf(s.id.toLowerCase()) !== -1));
      }).length;
      var isSelected = (curFilter === s.id);
      return '<button type="button" class="ch-chip' + (isSelected ? ' is-active' : '') + '" data-ch="filter-subject" data-subject="' + esc(s.id) + '" data-testid="chip-' + esc(s.id) + '" style="--chip-color:' + s.color + '">' +
        titikMapel(s) + esc(mapelOf({ source: { subjectId: s.id } }).nama) +
        (taskCount ? ' <span class="ch-chip-badge">' + taskCount + '</span>' : '') +
      '</button>';
    }).join('');

    return '<nav class="ch-chip-strip" role="toolbar" aria-label="' + esc(t('kelas.filter-mapel', 'Filter mata pelajaran')) + '" data-testid="class-chip-strip">' +
      (curFilter ? '<button type="button" class="ch-chip is-clear" data-ch="clear-subject-filter" data-testid="chip-clear">' + icon('x') + ' ' + esc(t('kelas.semua', 'Semua')) + '</button>' : '') +
      chipsHtml +
    '</nav>';
  }

  /* ===== KARTU KURIKULUM GABUNGAN (audit 2026-09-22) ==================================
     Menggabungkan targetCard + curriculumCard menjadi satu bagian ringkas di bawah daftar
     tugas. Kartu ini hanya muncul jika kurikulum tersedia, dan isinya kontekstual. */
  function combinedCurriculumSection() {
    if (!kurikulumTersedia()) return '';
    return '<section class="ch-section-kurikulum" data-testid="class-section-kurikulum">' +
      '<h2 class="ch-h2">' + icon('compass') + ' ' + esc(t('kelas.kurikulum-merdeka-judul', 'Kurikulum Merdeka')) + '</h2>' +
      '<div class="ch-card ch-curriculum-compact" data-testid="class-curriculum-compact">' +
        '<p class="ch-muted ch-small">' + esc(t('kelas.misi-belajar-desc', 'Alur belajar adaptif berbasis capaian pembelajaran: tujuan jelas, diagnosis otomatis, dan bukti penguasaan materi.')) + '</p>' +
        '<p class="ch-muted ch-small ch-curriculum-scope" data-testid="class-curriculum-scope">' + icon('info') + ' ' +
          esc(t('kelas.misi-ruang-lingkup', 'Tersedia untuk Bahasa Inggris, Kelas 7-12 (Fase D-F). Mata pelajaran lain menyusul.')) + '</p>' +
        '<div class="ch-actions">' +
          '<button type="button" class="ch-btn is-primary is-small" data-ch="open-curriculum" data-testid="class-open-curriculum">' + icon('compass') + ' ' + esc(t('kelas.buka-misi', 'Buka Misi Belajar')) + ' ' + icon('arrow-right') + '</button>' +
          '<button type="button" class="ch-btn is-ghost is-small" data-ch="open-passport" data-testid="class-open-passport">' + icon('award') + ' ' + esc(t('kelas.paspor-belajar', 'Paspor Belajar')) + '</button>' +
        '</div>' +
      '</div>' +
    '</section>';
  }

  function tugasView(pend, done) {
    var u = ui(), now = Date.now(), arch = arsip(), curFilter = u.filterSubject || null;
    function cocok(a) {
      if (!curFilter) return true;
      var f = String(curFilter).toUpperCase();
      if (assignmentSubjectId(a) === f) return true;
      if (a.source && (String(a.source.subjectId).toUpperCase() === f || a.source.subjectName === curFilter)) return true;
      if (a.subjectId && String(a.subjectId).toUpperCase() === f) return true;
      if (Array.isArray(a.skills) && (a.skills.indexOf(curFilter) !== -1 || a.skills.indexOf(curFilter.toLowerCase()) !== -1 || a.skills.indexOf(f) !== -1)) return true;
      return false;
    }
    if (curFilter && (pend.length > 0 || done.length > 0)) {
      var anyMatch = pend.some(cocok) || done.some(function (s) { return !selesaiDiarsip(s, arch, now) && cocok(s); });
      if (!anyMatch) {
        u.filterSubject = null;
        curFilter = null;
        saveUi();
      }
    }
    var kerjakan = pend.filter(function (a) { return !hariLewat(a) && cocok(a); })
      .sort(function (a, b) { return String(a.deadline || '9').localeCompare(String(b.deadline || '9')); });
    var terlewat = pend.filter(function (a) { return hariLewat(a) > 0 && cocok(a); })
      .sort(function (a, b) { return String(b.deadline).localeCompare(String(a.deadline)); });
    var selesai = done.filter(function (s) { return !selesaiDiarsip(s, arch, now) && cocok(s); })
      .sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    var seg = SEGMEN.indexOf(u.seg) !== -1 ? u.seg : 'semua';
    var tasksMarkup = '';
    if (pend.length === 0 && done.length === 0) {
      tasksMarkup = sampleCardsMarkup(seg);
    } else if (seg === 'terlewat') {
      tasksMarkup = terlewatPanel(terlewat);
    } else if (seg === 'selesai') {
      tasksMarkup = selesaiPanel(selesai, jumlahArsip(done, arch, now));
    } else if (seg === 'kerjakan') {
      tasksMarkup = kerjakanPanel(kerjakan, terlewat.length, curFilter);
    } else {
      tasksMarkup = (kerjakan.length ? kerjakanPanel(kerjakan, terlewat.length, curFilter) : '') +
                    (selesai.length ? selesaiPanel(selesai, jumlahArsip(done, arch, now)) : '') +
                    (!kerjakan.length && !selesai.length ? sampleCardsMarkup('semua') : '');
    }

    return '<div class="ch-body">' +
      subjectChipStrip(pend, done) +
      segmenBar(seg, kerjakan.length, terlewat.length, selesai.length) +
      tasksMarkup +
      '</div>';
  }
  function kelasView() {
    var lf = null; try { lf = LF() ? LF().load() : null; } catch (_) {}
    var rep = lf && lf.classReport;
    /* AUDIT 2026-09-22: tab Kelas disederhanakan — hanya info koneksi + guru.
       Link navigasi (Tutor, Belajar Mandiri, Kurikulum) dipindahkan ke tab Tugas
       dan bottom nav agar tab ini fokus pada manajemen kelas saja. */
    var teachers = [];
    try { teachers = ((ui() || {}).classTeachers) || []; } catch (_) { teachers = []; }
    if (!Array.isArray(teachers)) teachers = [];

    /* Audit UI/UX F12 (2026-09-23): tab Kelas = koneksi kelas + satu baris guru + dua pintu
       (Tutor bersuara, Belajar mandiri). Restrukturisasi 659a1a0 mencabut kedua pintu itu,
       padahal tutor bersuara hanya bisa dibuka dari sini; ringkasan guru kembali satu baris
       dengan lompatan ke tab Tugas, tempat kartu filter mapel berada. */
    var teacherLine = (classCode() && teachers.length)
      ? '<p class="ch-muted ch-small" data-testid="class-teachers-line">' + icon('user-check') + ' ' + esc(t('kelas.panel-guru-terdaftar', '{n} Guru Terdaftar', { n: teachers.length })) + ' <button type="button" class="ch-btn is-small is-ghost" data-ch="tab" data-tab="tugas" data-testid="class-jump-tugas">' + esc(t('umum.tugas', 'Tugas')) + ' ' + icon('arrow-right') + '</button></p>'
      : '';
    var linkCards = '<section class="ch-grid2">' +
      '<button type="button" class="ch-card ch-link-card" data-ch="tutor" data-testid="class-open-tutor"><span class="ch-link-icon">' + icon('mic') + '</span><div><b>' + esc(t('kelas.tutor-judul', 'Tutor FIEZEL')) + '</b><small>' + esc(t('kelas.tutor-sub', 'Pelajaran bersuara Inggris + subtitle Indonesia, sesuai levelmu.')) + '</small></div>' + icon('arrow-up-right') + '</button>' +
      '<button type="button" class="ch-card ch-link-card" data-ch="learn" data-testid="class-open-learn"><span class="ch-link-icon">' + icon('route') + '</span><div><b>' + esc(t('kelas.belajar-mandiri', 'Belajar mandiri hari ini')) + '</b><small>' + esc(t('kelas.belajar-mandiri-sub', 'Rencana harian dari peta kemampuanmu — tugas guru ikut masuk ke sana.')) + '</small></div>' + icon('arrow-up-right') + '</button>' +
    '</section>';

    var classSection = '';
    if (classCode()) {
      classSection = '<section class="ch-card ch-class-card" data-testid="class-my-class">' +
        '<p class="ch-kicker">' + WM + ' ' + esc(t('kelas.terhubung', 'terhubung')) + '</p>' +
        '<h3>' + esc(className() || '') + (className() ? '' : WM + ' ' + esc(classCode())) + '</h3>' +
        '<p class="ch-muted">' + esc(t('kelas.kode-label', 'Kode')) + ' ' + WM + ' <b class="ch-mono">' + esc(classCode()) + '</b>' + (teacherName() ? ' · ' + esc(t('kelas.guru', 'Guru')) + ' <b>' + esc(teacherName()) + '</b>' : '') + '</p>' +
        (rep
          ? '<p class="ch-muted ch-small">' +
              (rep.ok
                ? icon('check') + ' ' + esc(t('kelas.laporan-terkirim', 'Laporan terakhir terkirim ke guru')) + ' ' + esc(fmtDate(rep.at))
                : icon('clock') + ' ' + esc(t('kelas.laporan-belum-terkirim', 'Laporan terakhir belum terkirim')) + ' (' + esc(rep.error || 'offline') + ') — ' + esc(t('kelas.dikirim-ulang', 'dikirim ulang otomatis saat online.'))) +
            '</p>'
          : '') +
        teacherLine +
        '<div class="ch-actions">' +
          '<button type="button" class="ch-btn is-ghost" data-ch="change-code">' + icon('refresh-cw') + ' ' + esc(t('kelas.ganti-kode', 'Ganti kode')) + '</button>' +
        '</div>' +
        (ui().editCode
          ? '<form class="ch-form" data-ch-form="join"><input name="code" value="' + esc(studentDraftCode) + '" placeholder="FZ-ABC234" maxlength="9" autocomplete="off" required data-testid="class-code-input"><button type="submit" class="ch-btn is-primary" data-testid="class-code-submit">' + esc(t('kelas.gabung-btn', 'Gabung')) + '</button></form>'
          : '') +
      '</section>';
    } else if (ui().editCode) {
      classSection = '<section class="ch-card ch-class-card" data-testid="class-my-class">' +
        '<p class="ch-kicker">' + esc(t('kelas.gabung', 'Gabung')) + ' ' + WM + '</p>' +
        '<h3><span class="kelasku-wordmark">' + esc(t('kelas.masukkan-kode', 'Masukkan kode dari KelasKu')) + '</span></h3>' +
        '<p class="ch-muted">' + esc(t('kelas.kode-jelas', 'Kode berbentuk FZ-XXXXXX. Setelah tergabung, tugas guru masuk otomatis dan hasilmu kembali ke guru.')) + '</p>' +
        '<form class="ch-form" data-ch-form="join"><input name="code" value="' + esc(studentDraftCode) + '" placeholder="FZ-ABC234" maxlength="9" autocomplete="off" required data-testid="class-code-input"><button type="submit" class="ch-btn is-primary" data-testid="class-code-submit">' + esc(t('kelas.gabung-btn', 'Gabung')) + '</button></form>' +
      '</section>';
    }

    return '<div class="ch-body">' +
      classSection +
      linkCards +
    '</div>';
  }
  /* ===== m025-459 Gelombang 2 audit kabel BrainCore (K3) =================================
     Papan Kelas dulu dihitung sendiri: streak dari kiriman tugas saja, skill terkuat/terlemah
     dari akurasi mentah Belajar mandiri. Murid yang rajin berlatih di luar tugas tampil "0 hari",
     dan angka di sini bisa bertentangan dengan Progres. Sekarang:
       - streak memakai SEMUA hari belajar (riwayat jawaban aplikasi) ditambah hari kirim tugas;
       - pelajaran grammar ikut dinilai dari penguasaan BrainCore (BKT, minimal 3 bukti);
       - kartu "Kata Braincore Hari Ini" yang sama dengan Beranda tampil di atas.
     Semua pembacaan fail-soft: tanpa modul atau tanpa bukti, layar sama seperti sebelumnya. */
  function appState() { try { return typeof root.__getFiezelState === 'function' ? root.__getFiezelState() : null; } catch (_) { return null; } }
  function learningDays() {
    var out = {}, dayMs = 86400000, st = appState();
    ((st && st.history) || []).forEach(function (h) { if (h && h.at) out[Math.floor(Number(h.at) / dayMs)] = true; });
    return out;
  }
  function braincoreLessonSkills() {
    try {
      var M = root.FiezelMasteryBKT, raw = typeof root.bktRead === 'function' ? root.bktRead() : null;
      if (!M || typeof M.mastery !== 'function' || !raw || !raw.lessons) return [];
      var now = Date.now(), name = typeof root.friendlySkillName === 'function' ? root.friendlySkillName : null;
      return Object.keys(raw.lessons).map(function (k) {
        var m = M.mastery(raw, k, now) || {}, label = name ? name(k) : '';
        return { key: k, label: label && label !== k ? label : '', acc: Math.max(0, Math.min(1, Number(m.L) || 0)), total: Number(m.n) || 0, correct: 0 };
      }).filter(function (s) { return s.label && s.total >= 3; });
    } catch (_) { return []; }
  }
  function braincoreCardMarkup() { try { return typeof root.braincoreHomeCardMarkup === 'function' ? root.braincoreHomeCardMarkup() : ''; } catch (_) { return ''; } }
  function progresView() {
    var lf = null; try { lf = LF() ? LF().load() : null; } catch (_) {}
    var skills = (lf && lf.skills) || {}, keys = Object.keys(skills), done = subs();
    var avg = done.length ? done.reduce(function (m, s) { return m + (s.t ? s.c / s.t : 0); }, 0) / done.length : null;
    var pending = assignments();

    /* ── Streak harian ── */
    var streak = 0;
    if (done.length || Object.keys(learningDays()).length) {
      var dayMs = 86400000;
      var byDay = {};
      done.forEach(function (s) { if (s.at) { var d = Math.floor(s.at / dayMs); byDay[d] = true; } });
      var belajar = learningDays(); Object.keys(belajar).forEach(function (d) { byDay[d] = true; });
      var todayD = Math.floor(Date.now() / dayMs);
      var checkD = byDay[todayD] ? todayD : todayD - 1;
      while (byDay[checkD]) { streak++; checkD--; }
    }
    var streakEmoji = (typeof FiezelIcons !== 'undefined' && FiezelIcons.inline)
      ? FiezelIcons.inline(streak >= 7 ? 'flame' : streak >= 3 ? 'bolt' : streak >= 1 ? 'star' : 'timer', 24)
      : icon(streak >= 7 ? 'flame' : streak >= 3 ? 'zap' : streak >= 1 ? 'sparkles' : 'clock');
    var streakLabel = streak === 0
      ? t('kelas.streak-nol', 'Belum belajar hari ini')
      : t('kelas.streak-n', '{n} hari berturut-turut', { n: streak });

    /* ── Top skill terkuat & terlemah ── */
    var sortedSkills = keys.map(function (k) {
      var s = skills[k];
      return { key: k, acc: s.total ? s.correct / s.total : 0, total: s.total || 0, correct: s.correct || 0 };
    }).filter(function (s) { return s.total >= 3; })
      .concat(braincoreLessonSkills())
      .sort(function (a, b) { return b.acc - a.acc; });

    var topStrong = sortedSkills.slice(0, 3);
    var topWeak = sortedSkills.length > 3
      ? sortedSkills.slice(-3).reverse()
      : [];

    function skillRow(s, cls) {
      return '<div class="ch-top-skill-row ' + cls + '">' +
        '<span>' + esc(s.label || skillLabel(s.key)) + '</span>' +
        '<span class="ch-bar"><i style="width:' + Math.round(s.acc * 100) + '%"></i></span>' +
        '<b>' + Math.round(s.acc * 100) + '%</b>' +
      '</div>';
    }

    /* ── Tugas minggu ini ── */
    var weekMs = 7 * 86400000;
    var weekDone = done.filter(function (s) { return s.at && (Date.now() - s.at < weekMs); });
    var weekAvg = weekDone.length ? weekDone.reduce(function (m, s) { return m + (s.t ? s.c / s.t : 0); }, 0) / weekDone.length : null;

    return '<div class="ch-body">' +
      papanSection() +
      braincoreCardMarkup() +
      /* Streak card */
      '<section class="ch-card ch-streak-card" data-testid="class-streak">' +
        '<span class="ch-streak-emoji">' + streakEmoji + '</span>' +
        '<div class="ch-streak-info">' +
          '<b>' + esc(streakLabel) + '</b>' +
          '<span>' + esc(t('kelas.streak-sub-belajar', 'Belajar atau kerjakan tugas setiap hari untuk menjaga runtunmu')) + '</span>' +
        '</div>' +
      '</section>' +

      /* KPIs */
      '<section class="ch-kpis" data-testid="class-kpis">' +
        '<div class="ch-kpi" data-testid="class-kpi-done"><b>' + done.length + '</b><span>' + esc(t('kelas.kpi-selesai', 'tugas selesai')) + '</span></div>' +
        '<div class="ch-kpi"><b>' + pct(avg) + '</b><span>' + esc(t('kelas.kpi-akurasi', 'rata-rata akurasi')) + '</span></div>' +
        '<div class="ch-kpi"><b>' + pending.length + '</b><span>' + esc(t('kelas.kpi-menunggu', 'menunggu')) + '</span></div>' +
      '</section>' +

      /* Ringkasan minggu ini */
      '<section class="ch-card" data-testid="class-week-summary">' +
        '<p class="ch-kicker">' + icon('calendar') + ' ' + esc(t('kelas.minggu-ini', 'Minggu ini')) + '</p>' +
        '<div style="display:flex;gap:16px;margin:8px 0 0;">' +
          '<div class="ch-kpi" style="flex:1"><b>' + weekDone.length + '</b><span>' + esc(t('kelas.minggu-selesai', 'dikerjakan')) + '</span></div>' +
          '<div class="ch-kpi" style="flex:1"><b>' + pct(weekAvg) + '</b><span>' + esc(t('kelas.minggu-akurasi', 'akurasi')) + '</span></div>' +
        '</div>' +
      '</section>' +

      /* Skill terkuat */
      (topStrong.length ? '<section class="ch-card" data-testid="class-top-strong">' +
        '<p class="ch-kicker">' + icon('trophy') + ' ' + esc(t('kelas.skill-terkuat', 'Skill terkuat')) + '</p>' +
        '<div class="ch-top-skills">' + topStrong.map(function (s) { return skillRow(s, 'is-strong'); }).join('') + '</div>' +
      '</section>' : '') +

      /* Skill perlu perhatian */
      (topWeak.length ? '<section class="ch-card" data-testid="class-top-weak">' +
        '<p class="ch-kicker">' + icon('triangle-alert') + ' ' + esc(t('kelas.skill-perlu-perhatian', 'Perlu perhatian')) + '</p>' +
        '<div class="ch-top-skills">' + topWeak.map(function (s) { return skillRow(s, 'is-weak'); }).join('') + '</div>' +
      '</section>' : '') +

      /* Peta skill lengkap */
      '<section class="ch-card">' +
        '<p class="ch-kicker">' + esc(t('kelas.peta-skill', 'Peta skill')) + '</p>' +
        (keys.length
          ? '<ul class="ch-skill-list">' + keys.map(function (k) {
              var s = skills[k], acc = s.total ? s.correct / s.total : null;
              return '<li><span>' + esc(skillLabel(k)) + '</span><span class="ch-bar"><i style="width:' + Math.round((acc || 0) * 100) + '%"></i></span><b>' + pct(acc) + '</b><small>' + s.total + ' soal</small></li>';
            }).join('') + '</ul>'
          : '<p class="ch-muted">' + esc(t('kelas.isi-peta-skill', 'Kerjakan tugas atau sesi belajar untuk mengisi peta skill.')) + '</p>') +
      '</section>' +
    '</div>';
  }

  /* Papan Kelas Leaderboard */
  var PASTEL_PALETTE = [
    { bg: '#D5EBE5', text: '#1D5C52' },
    { bg: '#D8E8F4', text: '#2A566F' },
    { bg: '#F8DDE3', text: '#963C54' },
    { bg: '#F7EACB', text: '#7A5512' },
    { bg: '#E5DDF3', text: '#523E86' },
    { bg: '#F9E3DE', text: '#A03A30' }
  ];

  /* PAPAN KELAS LEADERBOARD (tab Papan Kelas / progresView).
     Ditampilkan pada tab Papan Kelas:
     - Bila belum terhubung kode kelas: tampilkan kartu ramah ajakan gabung.
     - Bila terhubung dan ada aktivitas kelas: tampilkan daftar ranking XP minggu ini.
     - Bila solo: tampilkan skor sendiri + catatan edukatif ramah. */
  function papanSection() {
    var ob = readJson('fiezel-onboarding-v1', {}) || {};
    var myName = ob.name || ob.nama || '';
    var mySubs = subs();
    var weeklySubs = mySubs.filter(function (s) {
      return Date.now() - (s.at || 0) < 7 * 86400000;
    });
    var completedScore = weeklySubs.reduce(function (sum, s) {
      return sum + (s.c || 0) * 15 + 10;
    }, 0);
    var myScore = completedScore;

    if (!classCode()) {
      return '<section class="ch-card ch-papan-card is-unjoined" data-testid="class-papan-unjoined">' +
        '<div class="ch-card-top">' +
          '<div>' +
            '<p class="ch-kicker">' + WM + '</p>' +
            '<h3 style="font-size:18px;margin:0;">' + esc(t('kelas.papan-kelas', 'Papan Kelas')) + '</h3>' +
          '</div>' +
        '</div>' +
        '<p class="ch-muted ch-small" style="margin-top:6px;">' +
          esc(t('kelas.papan-unjoined-msg', 'Hubungkan kode kelas dari gurumu untuk melihat papan peringkat teman sekelasmu minggu ini.')) +
        '</p>' +
        '<div class="ch-actions" style="margin-top:12px;">' +
          '<button type="button" class="ch-btn is-primary is-small" onclick="if(window.openJoinClassModal)window.openJoinClassModal();" data-testid="btn-papan-gabung">' +
            icon('user-plus') + ' ' + esc(t('kelas.gabung-kelas-btn', 'Gabung Kelas Sekarang')) +
          '</button>' +
        '</div>' +
      '</section>';
    }

    var c = activeClass();
    var studentsList = [];
    var hasRealData = false;

    if (c && Array.isArray(c.students) && c.students.length > 1) {
      hasRealData = true;
      c.students.forEach(function (s) {
        var isMe = s.name && myName && s.name.toLowerCase() === myName.toLowerCase();
        var score = 0;
        if (isMe) {
          score = myScore;
        } else if (Array.isArray(c.assignments)) {
          c.assignments.forEach(function (a) {
            if (a.done && a.done[s.id]) {
              var d = a.done[s.id];
              score += (d.c || 0) * 15 + 10;
            }
          });
        }
        studentsList.push({ name: s.name, score: score, isMe: isMe });
      });
      if (myName && !studentsList.some(function (x) { return x.isMe; })) {
        studentsList.push({ name: myName, score: myScore, isMe: true });
      }
    } else if (myName) {
      /* Kelas terhubung tapi belum ada teman / solo */
      studentsList = [{ name: myName, score: myScore, isMe: true }];
    }

    if (!studentsList.length) return '';

    studentsList.sort(function (a, b) { return b.score - a.score; });

    var rowsHtml = studentsList.map(function (st, idx) {
      var rank = idx + 1;
      var col = st.isMe ? { bg: '#F8DDE3', text: '#963C54' } : PASTEL_PALETTE[idx % PASTEL_PALETTE.length];
      var inits = getInitials(st.name);
      return '<div class="ch-papan-row' + (st.isMe ? ' is-me' : '') + '" data-testid="class-papan-item-' + rank + '">' +
        '<span class="ch-papan-rank">' + rank + '</span>' +
        '<span class="ch-papan-avatar" style="background:' + col.bg + ';color:' + col.text + ';">' + esc(inits) + '</span>' +
        '<span class="ch-papan-name">' + esc(st.name) + (st.isMe ? ' <small class="ch-papan-badge">' + esc(t('kelas.kamu-badge', '(kamu)')) + '</small>' : '') + '</span>' +
        '<b class="ch-papan-score">' + st.score + '</b>' +
      '</div>';
    }).join('');

    var myRank = 1;
    studentsList.forEach(function (st, idx) { if (st.isMe) myRank = idx + 1; });

    var soloNote = (!hasRealData && studentsList.length === 1)
      ? '<p class="ch-muted ch-small" style="margin-top:8px;" data-testid="class-papan-solo">' + icon('info') + ' ' + esc(t('kelas.papan-solo-note', 'Belum ada aktivitas teman sekelas minggu ini. Skor tugas pribadimu sudah tercatat!')) + '</p>'
      : '';

    return '<section class="ch-card ch-papan-card" data-testid="class-papan">' +
        '<div class="ch-card-top">' +
          '<div>' +
            '<p class="ch-kicker">' + WM + (className() ? ' · ' + esc(className()) : (classCode() ? ' · ' + esc(classCode()) : '')) + '</p>' +
            '<h3 style="font-size:18px;margin:0;">' + esc(t('kelas.papan-kelas', 'Papan kelas')) + '</h3>' +
          '</div>' +
          '<span class="ch-papan-period">' + esc(t('kelas.papan-minggu-ini', 'minggu ini')) + '</span>' +
        '</div>' +
        '<p class="ch-muted ch-small" style="margin-top:6px;">' +
          t('kelas.peringkat-kamu', 'Peringkatmu: #{rank} dari {total} murid', { rank: myRank, total: studentsList.length }) +
          ' · <b>' + myScore + ' ' + esc(t('kelas.skor-xp', 'XP')) + '</b>' +
        '</p>' +
        '<div class="ch-papan-list" data-testid="class-leaderboard-list">' +
          rowsHtml +
        '</div>' +
        soloNote +
      '</section>';
  }

  /* In-App Misi Belajar Kurikulum & Paspor */
  /**
   * @param {string} unitId
   * @param {string[]} [hanyaSub] id sub-bab yang ingin dilatih saja (fitur F3/K6). Kosong = seluruh bab.
   */
  function startMissionAssignment(unitId, hanyaSub) {
    var FC = getCurriculum();
    if (!FC) return;
    var u = FC.getUnit(unitId);
    if (!u || !u.items || !u.items.length) return;
    var assignId = 'misi_' + u.id;
    var sumber = u.items;
    if (hanyaSub && hanyaSub.length) {
      var saring = sumber.filter(function (it) { return hanyaSub.indexOf(it.subChapterId) !== -1; });
      /* Kalau penyaringan menyisakan nol soal, bab penuh yang dikerjakan — lebih baik
         melatih terlalu banyak daripada membuka sesi kosong. */
      if (saring.length) sumber = saring;
    }
    var items = sumber.map(function (it) {
      return {
        id: it.id,
        prompt: it.prompt,
        options: it.options,
        answer: it.answer,
        skill: u.genre || 'curriculum',
        feature: it.feature,
        why: it.why,
        note: it.note,
        context: it.marker ? 'Fokus: ' + it.marker : ''
      };
    });
    var missionAssign = {
      id: assignId,
      unitId: u.id,
      title: u.title,
      /* BUKAN GURU (m025-349, temuan X5). Kode lama memasang 'Kurikulum Merdeka · English'
         sebagai nama guru, sehingga layar hasil berbunyi "Hasil ini dikirim ke Kurikulum
         Merdeka · English" — seorang guru yang tidak ada — dan jurnal murid mencatat
         inisiatif belajar mandirinya sebagai tugas yang diberikan guru. `teacher` kini
         dikosongkan dan `isMission` yang menentukan naskahnya. */
      from: t('kelas.misi-sumber', 'Misi Kurikulum'),
      teacher: '',
      /* KUNCI SKILL MESIN, BUKAN NAMA GENRE (m025-349, temuan K11). Kode lama memakai
         `u.genre` ("Descriptive Text"), yang lalu mendarat mentah di peta skill murid
         lewat skillLabel() — mencampur label Indonesia dengan istilah Inggris, dan bagi
         murid Thai keduanya sama-sama asing. Rincian per bab tetap utuh di paspor. */
      skills: ['curriculum'],
      genre: u.genre || '',
      mode: 'latihan',
      deadline: null,
      /* DIACAK (m025-349, temuan K5). Misi dulu mode 'latihan' tanpa `shuffle`, jadi
         mengulang berarti menghadapi soal yang sama dalam urutan yang sama — yang dilatih
         ingatan urutan, bukan kompetensinya. Padahal "Ulangi Misi" adalah satu-satunya
         tombol yang ditawarkan pada bab yang sudah tuntas. */
      shuffle: true,
      itemIds: items.map(function (it) { return it.id; }),
      items: items,
      isMission: true,
      at: Date.now()
    };
    /* K13: yang disimpan hanya misi yang SEDANG berjalan, dan ia memang perlu membawa
       butirnya — runner menyelesaikan soal dari sini, bukan dari bank lokal. Yang dulu
       salah adalah membiarkannya tinggal setelah sesi selesai; closeRunner/finishRunner
       kini membersihkannya (lihat u.activeMission = null). */
    ui().activeMission = missionAssign;
    ui().curriculumView = null;
    startRunner(missionAssign);
  }

  function curriculumModalView(subTab) {
    subTab = subTab || 'misi';
    var FC = getCurriculum();
    var units = FC ? FC.allUnits() : [];

    /* Dikunci pada ID UNIT, bukan genre. Genre dipakai bersama antar tingkat kelas, jadi
       mencocokkannya berarti mencap bab yang belum pernah dibuka murid. Lihat PASS_KEY. */
    function unitMastery(u) { return passportOf(u.id); }

    var navSwitch = '<div class="ch-curriculum-switch">' +
      '<button type="button" class="' + (subTab === 'misi' ? 'is-active' : '') + '" data-ch="curriculum-tab" data-tab="misi">' + icon('compass') + ' ' + esc(t('kelas.misi-belajar-tab', 'Misi Belajar')) + '</button>' +
      '<button type="button" class="' + (subTab === 'passport' ? 'is-active' : '') + '" data-ch="curriculum-tab" data-tab="passport">' + icon('award') + ' ' + esc(t('kelas.paspor-kompetensi-tab', 'Paspor Kompetensi')) + '</button>' +
    '</div>';

    /* Daftar unit kosong berarti modul kurikulumnya belum termuat — bukan berarti murid
       belum mengerjakan apa pun. Dulu kedua tab mengecat kisi kosong tanpa satu kalimat
       pun, dan paspor bahkan memasang penyebut karangan ("0/15") di atasnya. Layar yang
       diam saat rusak membuat murid menyalahkan dirinya sendiri. */
    if (!units.length) {
      return '<div class="ch-body ch-curriculum-modal" data-testid="class-curriculum-empty">' +
        '<div class="ch-curriculum-header"><div class="ch-curriculum-nav">' +
          '<button type="button" class="ch-btn is-ghost is-small" data-ch="close-curriculum">' + icon('chevron-left') + ' ' + t('kelas.kembali-kelasku', '‹ Kembali ke KelasKu') + '</button>' +
          navSwitch +
        '</div></div>' +
        '<section class="ch-card ch-empty">' + icon('cloud-off') +
          '<p>' + esc(t('kelas.kurikulum-belum-termuat', 'Daftar misi kurikulum belum bisa dimuat di perangkat ini. Tutup lalu buka kembali aplikasi; kalau masih kosong, sambungkan internet sebentar supaya materinya ikut terunduh.')) + '</p>' +
        '</section>' +
      '</div>';
    }

    if (subTab === 'passport') {
      var totalUnits = units.length;
      var masteredCount = 0;
      var totalQuestionsDone = 0;
      var totalAccSum = 0;
      var completedUnitsCount = 0;

      units.forEach(function (u) {
        var m = unitMastery(u);
        if (m) {
          completedUnitsCount++;
          totalAccSum += m.acc;
          totalQuestionsDone += m.c;
          if (m.acc >= 0.7) masteredCount++;
        }
      });

      var avgAcc = completedUnitsCount ? totalAccSum / completedUnitsCount : null;

      var passportCardsHtml = units.map(function (u) {
        var m = unitMastery(u);
        var isMastered = m && m.tuntas && !m.perluUlang;
        var isPractice = m && !m.tuntas;
        var phaseLabel = phaseLabelOf(u);

        var stampHtml = m && m.perluUlang
          /* Stempel yang memudar (K3/F4): bukan gagal, bukan pula "masih bisa". */
          ? '<span class="ch-passport-stamp is-due">' + icon('history') + ' ' + esc(t('kelas.perlu-diulang', 'Perlu Diulang')) + '</span>'
          : isMastered
          ? '<span class="ch-passport-stamp is-mastered">' + icon('award') + ' ' + esc(t('kelas.tuntas', 'Tuntas')) + ' (' + Math.round(m.acc * 100) + '%)</span>'
          : isPractice
          ? '<span class="ch-passport-stamp is-practice">' + icon('clock') + ' ' + esc(t('kelas.perlu-latihan', 'Perlu Latihan')) + ' (' + Math.round(m.acc * 100) + '%)</span>'
          : '<span class="ch-passport-stamp is-unstarted">' + icon('circle-dashed') + ' ' + esc(t('kelas.belum-mulai', 'Belum Dimulai')) + '</span>';

        /* PER SUB-BAB (fitur F3 / temuan K6). Sub-bab sudah lama dipajang di kartu misi
           dan setiap butir soal sudah lama membawa `subChapterId` — yang tidak pernah ada
           adalah layar yang memakainya. Baris-baris ini mengubah paspor dari rapor menjadi
           alat: murid melihat BAGIAN MANA yang goyah, bukan hanya angka satu bab. */
        var subChs = Array.isArray(u.subChapters) ? u.subChapters : [];
        var lemah = m ? subLemah(u.id) : [];
        var subHtml = (m && subChs.length && Object.keys(m.sub).length)
          ? '<ul class="ch-passport-subs">' + subChs.map(function (sc) {
              var r = m.sub[sc.id];
              if (!r || !r.t) return '<li class="is-untested"><span>' + esc(sc.no) + ' ' + esc(sc.title) + '</span><b>—</b></li>';
              var a = r.c / r.t;
              return '<li class="' + (a >= 0.7 ? 'is-ok' : 'is-weak') + '"><span>' + esc(sc.no) + ' ' + esc(sc.title) + '</span><b>' + r.c + '/' + r.t + '</b></li>';
            }).join('') + '</ul>'
          : '';

        return '<article class="ch-passport-card' + (isMastered ? ' is-mastered' : '') + '" data-testid="class-passport-unit-' + esc(u.id) + '">' +
          '<div class="ch-card-top">' +
            '<span class="ch-kicker">' + esc(phaseLabel) + ' · Kelas ' + u.grade + '</span>' +
            stampHtml +
          '</div>' +
          '<h4 style="font-size:15px;margin:2px 0 4px;font-weight:700;">' + esc(u.genre) + '</h4>' +
          '<p class="ch-muted ch-small" style="margin:0 0 8px;">' + esc(u.title) + '</p>' +
          /* Stempelnya memakai percobaan TERBAIK; kalau yang terakhir berbeda, baris ini
             mengatakannya. Murid berhak tahu bahwa mengulang tidak mencabut apa pun — dan
             berhak tahu pula bahwa percobaan terakhirnya turun. */
          (m ? '<p class="ch-muted ch-small ch-passport-trace" style="margin:0 0 8px;">' +
            esc(t('kelas.paspor-jejak', 'Terbaik {terbaik} dari {n}× dikerjakan', { terbaik: Math.round(m.acc * 100) + '%', n: m.n })) +
            (m.lastAcc != null && Math.round(m.lastAcc * 100) !== Math.round(m.acc * 100)
              ? ' · ' + esc(t('kelas.paspor-terakhir', 'terakhir {terakhir}', { terakhir: Math.round(m.lastAcc * 100) + '%' }))
              : '') + '</p>' : '') +
          subHtml +
          '<div class="ch-passport-actions" style="margin-top:auto;">' +
            (lemah.length
              ? '<button type="button" class="ch-btn is-primary is-small" data-ch="start-weak" data-unit="' + esc(u.id) + '" data-testid="class-practice-weak-' + esc(u.id) + '">' +
                  icon('target') + ' ' + esc(t('kelas.latih-yang-lemah', 'Latih {n} sub-bab yang belum kuat', { n: lemah.length })) +
                '</button>'
              : '') +
            '<button type="button" class="ch-btn is-ghost is-small" data-ch="start-mission" data-unit="' + esc(u.id) + '">' +
              icon('play') + ' ' + (m && m.perluUlang ? esc(t('kelas.ulangi-sekarang', 'Ulangi Sekarang')) : isMastered ? esc(t('kelas.ulangi-misi', 'Ulangi Misi')) : esc(t('kelas.mulai-misi', 'Mulai Misi'))) +
            '</button>' +
          '</div>' +
        '</article>';
      }).join('');

      return '<div class="ch-body ch-curriculum-modal" data-testid="class-passport-view">' +
        '<div class="ch-curriculum-header">' +
          '<div class="ch-curriculum-nav">' +
            '<button type="button" class="ch-btn is-ghost is-small" data-ch="close-curriculum">' + icon('chevron-left') + ' ' + t('kelas.kembali-kelasku', '‹ Kembali ke KelasKu') + '</button>' +
            navSwitch +
          '</div>' +
          '<div>' +
            '<h2 class="ch-h2" style="font-size:1.3rem;margin:4px 0 2px;">' + esc(t('kelas.paspor-belajar', 'Paspor Belajar')) + '</h2>' +
            '<p class="ch-muted ch-small">' + esc(t('kelas.misi-belajar-desc', 'Alur belajar adaptif berbasis capaian pembelajaran: tujuan jelas, diagnosis otomatis, dan bukti penguasaan materi.')) + '</p>' +
          '</div>' +
        '</div>' +
        '<section class="ch-kpis">' +
          '<div class="ch-kpi"><b>' + masteredCount + '<small>/' + totalUnits + '</small></b><span>' + esc(t('kelas.bab-dikuasai', 'Bab Dikuasai')) + '</span></div>' +
          '<div class="ch-kpi"><b>' + pct(avgAcc) + '</b><span>' + esc(t('kelas.akurasi-rata', 'Akurasi Rata-rata')) + '</span></div>' +
          '<div class="ch-kpi"><b>' + totalQuestionsDone + '</b><span>' + esc(t('kelas.total-soal-tuntas', 'Total Soal Tuntas')) + '</span></div>' +
        '</section>' +
        '<div class="ch-passport-grid" data-testid="class-passport-grid">' +
          passportCardsHtml +
        '</div>' +
      '</div>';
    }

    var missionsHtml = units.map(function (u) {
      var m = unitMastery(u);
      var isMastered = m && m.acc >= 0.7;
      var phaseLabel = phaseLabelOf(u);
      var subChs = Array.isArray(u.subChapters) ? u.subChapters : [];

      var statusChip = m
        ? (isMastered
          ? '<span class="ch-status is-selesai">' + icon('check') + ' ' + esc(t('kelas.tuntas', 'Tuntas')) + ' (' + Math.round(m.acc * 100) + '%)</span>'
          : '<span class="ch-status is-sedang">' + esc(t('kelas.perlu-latihan', 'Perlu Latihan')) + ' (' + Math.round(m.acc * 100) + '%)</span>')
        : '<span class="ch-status is-belum">' + esc(t('kelas.belum-mulai', 'Belum Dimulai')) + '</span>';

      return '<article class="ch-mission-card" data-testid="class-mission-card-' + esc(u.id) + '">' +
        '<div class="ch-mission-card-top">' +
          '<span class="ch-kicker">' + esc(phaseLabel) + ' · Kelas ' + u.grade + ' · CEFR ' + esc(u.targetCefr || '') + '</span>' +
          statusChip +
        '</div>' +
        '<h3 class="ch-mission-title">' + esc(u.title) + '</h3>' +
        (u.socialFunction ? '<p class="ch-mission-desc">' + esc(u.socialFunction) + '</p>' : '') +
        (subChs.length ? '<ul class="ch-subchapters-list">' + subChs.map(function (sc) { return '<li><b>' + esc(sc.no) + '</b> ' + esc(sc.title) + '</li>'; }).join('') + '</ul>' : '') +
        '<div class="ch-mission-foot">' +
          '<span class="ch-muted ch-small">' + icon('help-circle') + ' ' + t('kelas.soal-count', '{n} soal', { n: (u.items || []).length }) + '</span>' +
          '<button type="button" class="ch-btn is-primary is-small" data-ch="start-mission" data-unit="' + esc(u.id) + '" data-testid="class-start-mission-' + esc(u.id) + '">' +
            icon('play') + ' ' + esc(t('kelas.mulai-misi', 'Mulai Misi')) + ' ' + icon('arrow-right') +
          '</button>' +
        '</div>' +
      '</article>';
    }).join('');

    return '<div class="ch-body ch-curriculum-modal" data-testid="class-curriculum-view">' +
      '<div class="ch-curriculum-header">' +
        '<div class="ch-curriculum-nav">' +
          '<button type="button" class="ch-btn is-ghost is-small" data-ch="close-curriculum">' + icon('chevron-left') + ' ' + t('kelas.kembali-kelasku', '‹ Kembali ke KelasKu') + '</button>' +
          navSwitch +
        '</div>' +
        '<div>' +
          '<h2 class="ch-h2" style="font-size:1.3rem;margin:4px 0 2px;">' + esc(t('kelas.misi-belajar-judul', 'Misi Belajar Kurikulum')) + '</h2>' +
          '<p class="ch-muted ch-small">' + esc(t('kelas.misi-belajar-desc', 'Alur belajar adaptif berbasis capaian pembelajaran: tujuan jelas, diagnosis otomatis, dan bukti penguasaan materi.')) + '</p>' +
        '</div>' +
      '</div>' +
      (misiAdaptifSiap()
        ? '<a class="ch-card ch-link-card ch-adaptive-door" href="./misi.html" data-testid="class-adaptive-mission-door">' +
            '<span class="ch-link-icon">' + icon('sparkles') + '</span>' +
            '<div><b>' + esc(t('kelas.misi-adaptif-judul', 'Misi Belajar Adaptif')) + '</b>' +
            '<small>' + esc(t('kelas.misi-adaptif-sub', 'Jalur yang menyesuaikan diri: pemanasan, contoh, latihan, lalu tantangan — dengan petunjuk saat kamu tersendat dan pengulangan terjadwal supaya tidak cepat lupa.')) + '</small></div>' +
            icon('arrow-up-right') +
          '</a>'
        : '') +
      '<div class="ch-missions-list" data-testid="class-missions-list">' +
        missionsHtml +
      '</div>' +
    '</div>';
  }
  /* R4 TUGAS BERBEDA PER MURID (docs/STRATEGI-SEKOLAH-INDONESIA-2026.md). Contekan di grup WA
     berbentuk "1B 2C 3A". Setiap murid kini mendapat urutan soal dan urutan pilihan sendiri,
     berbiji dari id tugas + nama murid (stabil kalau murid membuka ulang tugasnya). Yang diacak
     hanya TAMPILAN: data-i tetap indeks pilihan ASLI, jadi jawaban, w[], miskonsepsi per pengecoh,
     dan pemanasan guru tidak berubah sama sekali. Soal tulisan guru (a.items) tidak diacak
     pilihannya — pilihan seperti "A dan B benar" bergantung pada urutannya. */
  function variantSeed(a) {
    var ob = readJson('fiezel-onboarding-v1', {}) || {}, key = String(a && a.id || '') + '|' + String(ob.name || ob.nama || '').toLowerCase();
    var h = 2166136261;
    for (var i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return (h % 233279) + 1;
  }
  function optionPerm(a, item) {
    var n = item && item.options ? item.options.length : 0, idx = [];
    for (var i = 0; i < n; i++) idx.push(i);
    if (!a || a.variant === false || !item || (a.items || []).some(function (x) { return x && x.id === item.id; })) return idx;
    var h = variantSeed(a);
    for (var k = 0; k < String(item.id).length; k++) h = (h * 31 + String(item.id).charCodeAt(k)) % 233279;
    return shuffle(idx, h + 1);
  }
  function optionButtons(item, chosen, revealed, perm) {
    var order = Array.isArray(perm) && perm.length === item.options.length ? perm : item.options.map(function (_, i) { return i; });
    return '<div class="ch-options">' + order.map(function (i, pos) { var o = item.options[i]; var cls = 'ch-option'; if (revealed) { if (i === item.answer) cls += ' is-correct'; else if (i === chosen) cls += ' is-wrong'; } else if (i === chosen) cls += ' is-chosen'; return '<button type="button" class="' + cls + '" data-ch="answer" data-i="' + i + '"' + (revealed ? ' disabled' : '') + ' data-testid="class-option-' + i + '"><span class="ch-opt-key">' + String.fromCharCode(65 + pos) + '</span>' + esc(o) + '</button>'; }).join('') + '</div>';
  }
  function faceAlertModal() {
    return '<div class="ch-face-modal-backdrop" data-testid="class-face-alert-modal">' +
      '<div class="ch-face-modal-card" role="alertdialog" aria-modal="true" aria-labelledby="ch-face-modal-title">' +
        '<div class="ch-face-modal-icon-wrap">' +
          '<div class="ch-face-modal-pulsar"></div>' +
          '<div class="ch-face-modal-icon">' + icon('camera') + '</div>' +
        '</div>' +
        '<div class="ch-face-modal-content">' +
          '<h3 id="ch-face-modal-title" class="ch-face-modal-title">' + esc(t('proctor.modal-judul', 'Yuk, Kembali Menghadap Layar!')) + '</h3>' +
          '<p class="ch-face-modal-desc">' + esc(t('proctor.modal-pesan', 'Halo! Wajahmu belum terdeteksi di kamera depan. Pastikan kamu tetap menghadap ke layar HP ya, agar ujianmu lancar dan tidak ditandai oleh guru.')) + '</p>' +
        '</div>' +
        '<div class="ch-face-modal-status">' +
          '<span class="ch-face-live-pill"><span class="ch-face-live-dot"></span> ' + esc(t('proctor.modal-status', 'Memeriksa kamera depan...')) + '</span>' +
        '</div>' +
        '<div class="ch-face-modal-actions">' +
          '<button type="button" class="ch-btn is-primary ch-face-recheck-btn" data-ch="recheck-face" data-testid="class-face-recheck-btn">' +
            esc(t('proctor.modal-tombol', 'Saya Sudah Menghadap Layar')) +
          '</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }
  function exitExamModal() {
    return '<div class="ch-exit-exam-backdrop" data-testid="class-exit-exam-modal">' +
      '<div class="ch-card ch-exit-exam-card" role="alertdialog" aria-modal="true" aria-labelledby="ch-exit-exam-title">' +
        '<div class="ch-exit-icon-wrap">' + icon('alert-triangle') + '</div>' +
        '<h3 id="ch-exit-exam-title" style="margin:0 0 8px;font-size:1.15rem;">' + esc(t('proctor.keluar-ujian-judul', 'Keluar dari Ruang Ujian?')) + '</h3>' +
        '<p class="ch-muted" style="margin:0 0 20px;font-size:.88rem;line-height:1.45;">' + esc(t('proctor.keluar-ujian-desc', 'Ujian akan diselesaikan dan kamu tidak bisa melanjutkan lagi. Yakin ingin keluar?')) + '</p>' +
        '<div class="ch-actions" style="display:flex;gap:10px;justify-content:center;">' +
          '<button type="button" class="ch-btn is-ghost" data-ch="cancel-exit-exam" data-testid="class-cancel-exit-exam">' + esc(t('proctor.lanjut-ujian', 'Lanjut Ujian')) + '</button>' +
          '<button type="button" class="ch-btn is-danger" data-ch="confirm-exit-exam" data-testid="class-confirm-exit-exam">' + icon('log-out') + ' ' + esc(t('proctor.keluar-dan-selesaikan', 'Keluar & Selesaikan')) + '</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }
  function facePreflightView(a, r) {
    var pf = ui().facePreflight || { status: 'idle' };
    var st = pf.status || 'idle';
    var isVerified = st === 'verified';
    var isScanning = st === 'scanning';
    var isStarting = st === 'starting';
    var isErr = st === 'error' || st === 'timeout';
    var isChallenge = isScanning && pf.step === 'challenge';

    var statusHtml = '';
    if (isVerified) {
      statusHtml = '<div class="ch-preflight-status-row is-verified" data-testid="class-face-status-verified">' +
        '<span class="ch-preflight-status-badge is-verified">' + icon('check-circle') + ' ' + esc(t('proctor.verifikasi-sukses', 'Wajah Terverifikasi!')) + '</span>' +
        '<p class="ch-muted ch-small">' + esc(t('proctor.verifikasi-liveness-sukses', 'Wajah Hidup Terverifikasi')) + ' · ' + esc(t('proctor.verifikasi-sukses-sub', 'Kamera siap menjaga integritas ujianmu. Silakan mulai pengerjaan.')) + '</p>' +
      '</div>';
    } else if (isChallenge) {
      statusHtml = '<div class="ch-preflight-status-row is-challenge" data-testid="class-face-status-challenge">' +
        '<span class="ch-preflight-status-badge is-challenge"><span class="ch-face-live-dot"></span> ' + icon('eye') + ' ' + esc(t('proctor.verifikasi-liveness-panduan', 'Langkah 2/2: Kedipkan matamu perlahan atau tolehkan kepalamu')) + '</span>' +
      '</div>';
    } else if (isScanning) {
      var progressText = (pf.progress != null && pf.progress < 100) ? ' (' + pf.progress + '%)' : '';
      statusHtml = '<div class="ch-preflight-status-row is-scanning" data-testid="class-face-status-scanning">' +
        '<span class="ch-preflight-status-badge is-scanning"><span class="ch-face-live-dot"></span> ' + esc(t('proctor.verifikasi-memindai', 'Memindai wajah... Harap tetap menghadap kamera')) + progressText + '</span>' +
      '</div>';
    } else if (isStarting) {
      statusHtml = '<div class="ch-preflight-status-row is-starting">' +
        '<span class="ch-preflight-status-badge">' + icon('refresh-cw') + ' ' + esc(t('proctor.verifikasi-menghubungkan', 'Menghubungkan kamera...')) + '</span>' +
      '</div>';
    } else if (isErr) {
      statusHtml = '<div class="ch-preflight-error-banner" data-testid="class-face-status-error">' +
        '<p class="ch-err-text">' + icon('alert-triangle') + ' ' + esc(t('proctor.verifikasi-error-info', 'Kamera tidak dapat diakses atau izin belum diberikan. Klik ikon gembok di bilah peramban untuk mengizinkan kamera.')) + '</p>' +
      '</div>';
    } else {
      statusHtml = '<div class="ch-preflight-status-row is-idle">' +
        '<p class="ch-muted ch-small">' + icon('camera') + ' ' + esc(t('proctor.verifikasi-panduan', 'Posisikan wajahmu di dalam lingkaran')) + '</p>' +
      '</div>';
    }

    var actionsHtml = '';
    if (isVerified) {
      actionsHtml = '<button type="button" class="ch-btn is-primary ch-btn-lg ch-btn-verified" data-ch="proceed-exam" data-testid="btn-proceed-exam">' +
        icon('play') + ' ' + esc(t('proctor.verifikasi-btn-lanjut', 'Mulai Kerjakan Ujian')) + ' ' + icon('arrow-right') +
      '</button>';
    } else if (isStarting || isScanning) {
      var scanLabel = isStarting
        ? esc(t('proctor.verifikasi-menghubungkan', 'Menghubungkan kamera...'))
        : isChallenge
          ? esc(t('proctor.verifikasi-liveness-panduan', 'Langkah 2/2: Kedipkan matamu perlahan atau tolehkan kepalamu'))
          : esc(t('proctor.verifikasi-memindai', 'Memindai wajah...'));
      actionsHtml = '<button type="button" class="ch-btn is-primary ch-btn-lg is-loading" disabled data-testid="btn-verify-face-loading">' +
        icon(isChallenge ? 'eye' : 'refresh-cw') + ' ' + scanLabel +
      '</button>';
    } else if (isErr) {
      actionsHtml = '<div class="ch-actions ch-col-actions">' +
        '<button type="button" class="ch-btn is-primary ch-btn-lg" data-ch="start-face-verify" data-testid="btn-verify-face-retry">' +
          icon('refresh-cw') + ' ' + esc(t('umum.coba-lagi', 'Coba Lagi')) +
        '</button>' +
        '<button type="button" class="ch-btn is-ghost is-small" data-ch="bypass-face-verify" data-testid="btn-bypass-face">' +
          esc(t('proctor.verifikasi-btn-bypass', 'Lanjut Tanpa Kamera (Dilaporkan ke Guru)')) +
        '</button>' +
      '</div>';
    } else {
      actionsHtml = '<button type="button" class="ch-btn is-primary ch-btn-lg ch-pulse-btn" data-ch="start-face-verify" data-testid="btn-verify-face">' +
        icon('camera') + ' ' + esc(t('proctor.verifikasi-btn-mulai', 'Aktifkan Kamera & Pindai Wajah')) +
      '</button>';
    }

    return '<div class="ch-body ch-preflight-body" data-testid="class-face-preflight">' +
      (ui().confirmExitExam ? exitExamModal() : '') +
      '<div class="ch-runner-top">' +
        '<button type="button" class="ch-btn is-ghost is-small ch-btn-exit-exam" data-ch="exit-exam" data-testid="class-exit-exam">' + icon('log-out') + ' ' + esc(t('proctor.keluar-ujian', 'Keluar ujian')) + '</button>' +
        '<span class="ch-muted">' + esc(a.teacher ? 'Dari ' + a.teacher : a.from || '') + '</span>' +
      '</div>' +
      '<section class="ch-card ch-face-preflight-card">' +
        '<div class="ch-preflight-badge">' + icon('shield-check') + ' ' + esc(t('proctor.verifikasi-kicker', 'Verifikasi Wajah & Kamera Ujian')) + '</div>' +
        '<h2 class="ch-preflight-title">' + esc(a.title || t('proctor.verifikasi-judul', 'Verifikasi Wajah Sebelum Mulai')) + '</h2>' +
        '<p class="ch-preflight-desc">' + esc(t('proctor.verifikasi-desc', 'Pastikan wajahmu terlihat jelas di kamera depan, pencahayaan cukup, dan tidak memakai masker/penutup wajah. Kamera akan menjaga integritas ujianmu secara otomatis.')) + '</p>' +
        '<div class="ch-face-verify-box' + (isVerified ? ' is-verified' : isChallenge ? ' is-challenge' : isScanning ? ' is-scanning' : isErr ? ' is-error' : '') + '" data-testid="class-face-preview-box">' +
          '<video class="ch-face-preview-video" data-face-preview data-testid="class-face-preview-video" autoplay playsinline muted></video>' +
          '<div class="ch-face-oval-guide"></div>' +
          (!isScanning && !isVerified ? '<div class="ch-face-placeholder">' + icon('camera') + '</div>' : '') +
          (isVerified ? '<div class="ch-face-verified-stamp">' + icon('check') + '</div>' : '') +
        '</div>' +
        '<div class="ch-face-progress-track"><div class="ch-face-progress-fill" style="width:' + (pf.progress || (isVerified ? 100 : 0)) + '%;"></div></div>' +
        statusHtml +
        '<div class="ch-preflight-actions">' +
          actionsHtml +
        '</div>' +
      '</section>' +
    '</div>';
  }
  function runnerView() {
    var r = ui().runner;
    if (r.finished) { var res = r.result; return '<div class="ch-body"><section class="ch-card ch-result" data-testid="class-result"><p class="ch-kicker">' + t('umum.selesai', 'Selesai') + '</p><h2>' + esc(res.title) + '</h2><p class="ch-score">' + res.c + '<small>/' + res.t + '</small></p><p class="ch-muted">' + (res.teacher ? statusKirim(res)  : icon('award') + ' ' + esc(t('kelas.hasil-misi-mandiri', 'Tersimpan di Paspor Kompetensimu. Ini misi yang kamu pilih sendiri, jadi ia tidak dilaporkan sebagai tugas dari guru.'))) + '</p><div class="ch-actions"><button type="button" class="ch-btn is-primary" data-ch="review" data-id="' + esc(r.aid) + '">Lihat pembahasan</button><button type="button" class="ch-btn is-ghost ch-btn-archive" data-ch="arsip-selesai" data-id="' + esc(r.aid) + '" data-testid="class-result-archive">' + icon('archive') + ' ' + esc(t('kelas.siklus.arsipkan', 'Arsipkan')) + '</button><button type="button" class="ch-btn is-ghost" data-ch="close-runner">' + t('kelas.kembali-ke-tugas', 'Kembali ke Tugas') + '</button></div></section></div>'; }
    var a = currentAssignment();
    if (!a) { ui().runner = null; saveUi(); return tugasView(assignments(), subs()); }
    var isExam = a.mode === 'ujian' || a.isExam || (a.timer && a.timer > 0) || !!a.faceGuard;
    if (isExam && !r.faceVerified && !r.finished && FaceG() && FaceG().isSupported()) {
      return facePreflightView(a, r);
    }
    while (r.idx < r.order.length && !resolveItem(a, a.itemIds[r.order[r.idx]])) r.idx += 1;
    if (r.idx >= r.order.length) { setTimeout(finishRunner, 0); return '<div class="ch-body"><p class="ch-muted">Menyimpan hasil…</p></div>'; }
    var id = a.itemIds[r.order[r.idx]], item = resolveItem(a, id);
    var fb = '';
    if (r.revealed) { var ok = r.chosen === item.answer, why = (item.why && item.why[r.chosen]) || (item.distractorWhy && item.distractorWhy[r.chosen]); fb = '<div class="ch-feedback ' + (ok ? 'is-ok' : 'is-no') + '" data-testid="class-feedback"><b>' + (ok ? 'Benar!' : t('kelas.belum-tepat', 'Belum tepat.')) + '</b> ' + (ok ? esc(item.note || '') : esc(why || ('Jawaban yang benar: ' + item.options[item.answer] + '.' + (item.note ? ' ' + item.note : '')))) + '</div>'; }
    return '<div class="ch-body ch-runner' + (ui().faceWarn ? ' has-face-alert' : '') + '" data-testid="class-runner">' +
      (ui().confirmExitExam ? exitExamModal() : '') +
      (ui().faceWarn ? faceAlertModal() : '') +
      '<div class="ch-runner-top">' +
        (isExam
          ? '<button type="button" class="ch-btn is-ghost is-small ch-btn-exit-exam" data-ch="exit-exam" data-testid="class-exit-exam">' + icon('log-out') + ' ' + esc(t('proctor.keluar-ujian', 'Keluar ujian')) + '</button>'
          : '<button type="button" class="ch-btn is-ghost is-small" data-ch="close-runner">' + icon('chevron-left') + ' ' + t('kelas.simpan-keluar', 'Simpan & keluar') + '</button>') +
        '<span class="ch-muted">' + esc(a.teacher ? 'Dari ' + a.teacher : a.from || '') + '</span>' + (r.timerEnd ? '<span class="ch-timer" data-ch-timer>' + timerText(r) + '</span>' : '') +
      '</div>' +
      (isExam ? focusBanner() : '') +
      '<p class="ch-progress-text">' + t('flow.soal-progress', 'Soal {n} dari {total}').replace('{n}', r.idx + 1).replace('{total}', r.order.length) + '</p><span class="ch-bar is-thin"><i style="width:' + Math.round(r.idx / r.order.length * 100) + '%"></i></span>' +
      /* Gambar soal HARUS ikut tercetak. Soal `contextKind:'picture'` menaruh
         pertanyaannya sepenuhnya pada gambarnya; tanpa itu murid membaca "Kata Inggris apa
         yang cocok untuk gambar ini?" tanpa satu pun gambar dan hanya bisa menebak.
         Markupnya datang dari bank (B().pictureHtml), bukan disalin ke sini. */
      '<article class="ch-card ch-question">' + bankPicture(item) + konteksSoal(item, r) + '<h2>' + esc(item.prompt) + '</h2>' + optionButtons(item, r.chosen, r.revealed, optionPerm(a, item)) + fb +
      (r.revealed ? '<div class="ch-actions"><button type="button" class="ch-btn is-primary" data-ch="next" data-testid="class-next">' + (r.idx + 1 >= r.order.length ? t('umum.selesai', 'Selesai') : t('umum.lanjut', 'Lanjut')) + ' ' + icon('arrow-right') + '</button></div>' : '') + '</article></div>';
  }
  function reviewView(id) {
    var s = subs().filter(function (x) { return x.id === id; })[0]; if (!s) { ui().review = null; return tugasView(assignments(), subs()); }
    return '<div class="ch-body"><button type="button" class="ch-btn is-ghost is-small" data-ch="back">' + icon('chevron-left') + ' ' + t('umum.kembali', 'Kembali') + '</button><section class="ch-card"><p class="ch-kicker">Pembahasan · dari ' + esc(s.teacher || s.from || 'guru') + '</p><h2>' + esc(s.title) + '</h2><p class="ch-score">' + s.c + '<small>/' + s.t + '</small></p></section>' +
      (Array.isArray(s.results) ? '' : '<p class="ch-note" data-testid="class-review-summary-only">' + icon('info') + ' ' + esc(t('kelas.siklus.pembahasan-ringkas', 'Pembahasan per soal hanya disimpan untuk {n} tugas terakhir. Skornya tetap tercatat.', { n: RIWAYAT_LENGKAP })) + '</p>') +
      '<ol class="ch-review-list">' + (s.results || []).map(function (r, i) { var item = resolveItem(s, r.itemId); if (!item) return ''; var why = (item.why && item.why[r.chosen]) || (item.distractorWhy && item.distractorWhy[r.chosen]); return '<li class="ch-card ' + (r.correct ? 'is-ok' : 'is-no') + '"><p class="ch-muted">' + t('umum.soal', 'Soal') + ' ' + (i + 1) + ' · ' + esc(skillLabel(item.skill || s.skills[0])) + '</p><b>' + esc(item.prompt) + '</b><p>Jawabanmu: <span class="' + (r.correct ? 'ch-ok' : 'ch-no') + '">' + esc(item.options[r.chosen] || '—') + '</span>' + (r.correct ? '' : ' · Benar: <b>' + esc(item.options[item.answer]) + '</b>') + '</p>' + (!r.correct && (why || item.note) ? '<p class="ch-muted">' + esc(why || item.note) + '</p>' : '') + '</li>'; }).join('') + '</ol></div>';
  }
  var CURRICULUM_LAYER = 'kelasku-curriculum';
  /* K12 (m025-351): kartu kurikulum mengganti seluruh isi hub dan menyembunyikan tab bar.
     Dulu tidak ada popstate — tombol Back perangkat meninggalkan aplikasi. Sekarang modal
     dipasang sebagai lapisan FiezelBackNav (pola features/library/fiezel-library-ui.js),
     jadi Back perangkat menutupnya dan kembali ke KelasKu, persis seperti tombolnya. */
  function closeCurriculumLayer() {
    var u = ui();
    if (!u.curriculumView) return false;
    u.curriculumView = null;
    saveUi(); renderStudent();
    return true;
  }
  function openCurriculumLayer(subTab) {
    ui().curriculumView = subTab; ui().review = null;
    var nav = root.FiezelBackNav;
    if (nav && typeof nav.pushLayer === 'function') { try { nav.pushLayer({ id: CURRICULUM_LAYER, close: closeCurriculumLayer }); } catch (_) {} }
  }
  function closeCurriculum() {
    var nav = root.FiezelBackNav;
    if (nav && typeof nav.dismiss === 'function') { try { nav.dismiss(CURRICULUM_LAYER); } catch (_) {} }
    ui().curriculumView = null;
  }
  function onStudentClick(e) {
    var b = e.target.closest ? e.target.closest('[data-ch]') : null; if (!b) return;
    var act = b.getAttribute('data-ch'), id = b.getAttribute('data-id'), u = ui();
    switch (act) {
      case 'tab':
        u.tab = b.getAttribute('data-tab'); u.review = null; u.curriculumView = null; u.editCode = false; if (u.arsipView) closeArsip();
        if (u.tab === 'tugas' && root.FiezelInbox && typeof root.FiezelInbox.poll === 'function') {
          root.FiezelInbox.poll(true).then(function (r) {
            if (r && ((r.added && r.added.length) || (r.retracted && r.retracted.length))) {
              renderStudent({ quiet: true });
            }
          }).catch(function () {});
        }
        break;
      case 'seg': u.seg = b.getAttribute('data-seg'); break;
      case 'toggle-sebelumnya': u.bukaSebelumnya = !u.bukaSebelumnya; break;
      case 'buka-arsip': openArsip(); break;
      case 'tutup-arsip': closeArsip(); break;
      case 'arsip-selesai':
        if (arsipkanSelesai(id)) {
          if (u.runner && u.runner.finished) u.runner = null;
          if (sEnv.toast) sEnv.toast(t('kelas.siklus.toast-diarsip', 'Dipindah ke Arsip. Kamu bisa memulihkannya kapan saja.'));
        }
        break;
      case 'exit-exam':
        u.confirmExitExam = true;
        saveUi();
        renderStudent();
        return;
      case 'cancel-exit-exam':
        u.confirmExitExam = false;
        saveUi();
        renderStudent();
        return;
      case 'confirm-exit-exam':
        u.confirmExitExam = false;
        finishRunner();
        return;
      case 'arsip-terlewat': if (arsipkanTerlewat(id) && sEnv.toast) sEnv.toast(t('kelas.siklus.toast-diarsip', 'Dipindah ke Arsip. Kamu bisa memulihkannya kapan saja.')); break;
      case 'pulihkan': if (pulihkan(id) && sEnv.toast) sEnv.toast(t('kelas.siklus.toast-dipulihkan', 'Dikembalikan ke daftar tugas.')); break;
      case 'buka-tugas':
      case 'open-assignment':
      case 'open': { var a = assignments().filter(function (x) { return x.id === id; })[0]; if (!a) return; if (u.runner && u.runner.aid === id && !u.runner.finished) { u.paused = false; saveUi(); renderStudent(); return; } startRunner(a); return; }
      case 'recheck-face': {
        var fg = FaceG();
        if (fg && typeof fg.checkNow === 'function') {
          var ok = fg.checkNow();
          if (ok) {
            u.faceWarn = false;
            saveUi();
            renderStudent();
            if (sEnv.toast) sEnv.toast(t('proctor.wajah-kembali', 'Wajah terdeteksi kembali! Selamat melanjutkan ujian.'));
            return;
          }
        }
        if (sEnv.toast) sEnv.toast(t('proctor.wajah-belum', 'Wajah belum terdeteksi. Pastikan pencahayaan cukup dan wajah menghadap kamera.'));
        return;
      }
      case 'start-face-verify': {
        var a = currentAssignment(); if (!a) return;
        var face = FaceG(); if (!face) return;
        if (typeof face.resetLiveness === 'function') face.resetLiveness();
        u.facePreflight = { status: 'starting' };
        renderStudent();
        face.start(faceGuardOptions()).then(function (res) {
          if (!res || !res.ok) {
            ui().facePreflight = { status: 'error', reason: (res && res.reason) || 'denied' };
            renderStudent();
            return;
          }
          ui().facePreflight = { status: 'scanning', passes: 0, step: 'align' };
          renderStudent();
          var pVid = sEl ? sEl.querySelector('[data-face-preview]') : null;
          if (pVid && face.attachPreview) face.attachPreview(pVid);

          /* Batas waktu memakai jam dinding, bukan hitungan tick: liveness kini butuh >= 3 dtk
             diam tenang (atau satu kedip/toleh), jadi 9 dtk dulu terlalu sempit untuk murid
             yang perlu membetulkan posisi dulu. */
          var SCAN_TIMEOUT_MS = 20000, scanStartedAt = Date.now(), consecutivePasses = 0;
          function paintScanProgress(pct) {
            var cu2 = ui();
            if (cu2.facePreflight) cu2.facePreflight.progress = pct;
            var fillEl = (sEl && typeof sEl.querySelector === 'function') ? sEl.querySelector('.ch-face-progress-fill') : null;
            if (fillEl && fillEl.style) fillEl.style.width = pct + '%';
            var badgeEl = (sEl && typeof sEl.querySelector === 'function') ? sEl.querySelector('.ch-preflight-status-badge.is-scanning') : null;
            if (badgeEl) {
              badgeEl.innerHTML = '<span class="ch-face-live-dot"></span> ' + esc(t('proctor.verifikasi-memindai', 'Memindai wajah... Harap tetap menghadap kamera')) + ' (' + pct + '%)';
            }
          }
          function doScan() {
            var cu = ui();
            if (!cu.facePreflight || cu.facePreflight.status !== 'scanning' || !sEl) {
              if (verifyTimer) clearInterval(verifyTimer);
              return;
            }

            if (typeof face.checkLiveness === 'function') {
              var pVidNow = (sEl && typeof sEl.querySelector === 'function') ? sEl.querySelector('[data-face-preview]') : null;
              var live = face.checkLiveness(pVidNow && pVidNow.readyState >= 2 ? pVidNow : undefined);
              // Bar mengikuti kemajuan liveness yang SEBENARNYA — dulu ia penuh dalam 1,5 dtk
              // apa pun yang dilihat kamera.
              paintScanProgress(live && typeof live.progress === 'number' ? live.progress : 0);
              if (live && live.stage === 'verified') {
                if (verifyTimer) clearInterval(verifyTimer);
                cu.facePreflight = { status: 'verified', step: 'verified', progress: 100 };
                renderStudent();
                var pVid2 = sEl ? sEl.querySelector('[data-face-preview]') : null;
                if (pVid2 && face.attachPreview) face.attachPreview(pVid2);
                if (sEnv.toast) sEnv.toast(t('proctor.verifikasi-sukses-toast', 'Wajah terverifikasi! Kamera siap menjaga ujianmu.'));
                return;
              } else if (live && live.stage === 'challenge') {
                cu.facePreflight.step = 'challenge';
              }
            } else {
              paintScanProgress(Math.min(95, Math.round(((Date.now() - scanStartedAt) / SCAN_TIMEOUT_MS) * 95)));
              var ok = face.checkNow ? face.checkNow() : false;
              if (ok) consecutivePasses++;
              else consecutivePasses = 0;

              if (consecutivePasses >= 1) {
                if (verifyTimer) clearInterval(verifyTimer);
                cu.facePreflight = { status: 'verified', step: 'verified', progress: 100 };
                renderStudent();
                var pVid2 = sEl ? sEl.querySelector('[data-face-preview]') : null;
                if (pVid2 && face.attachPreview) face.attachPreview(pVid2);
                if (sEnv.toast) sEnv.toast(t('proctor.verifikasi-sukses-toast', 'Wajah terverifikasi! Kamera siap menjaga ujianmu.'));
                return;
              }
            }

            if (Date.now() - scanStartedAt >= SCAN_TIMEOUT_MS) {
              if (verifyTimer) clearInterval(verifyTimer);
              // Kamera dimatikan selama layar galat; tombol coba lagi menyalakannya kembali.
              try { face.stop(); } catch (_) {}
              cu.facePreflight = { status: 'error', reason: 'face_not_detected' };
              renderStudent();
              if (sEnv.toast) sEnv.toast(t('proctor.wajah-belum', 'Wajah belum terdeteksi. Pastikan pencahayaan cukup dan wajah menghadap kamera.'));
            }
          }
          var verifyTimer = setInterval(doScan, 60);
          doScan();
        }).catch(function (err) {
          ui().facePreflight = { status: 'error', reason: (err && err.name) || 'error' };
          renderStudent();
        });
        return;
      }
      case 'proceed-exam': {
        var r = u.runner, a = currentAssignment(); if (!r || !a) return;
        r.faceVerified = true;
        u.facePreflight = null;
        /* Simpan profil hasil verifikasi (statistik warna kulit & posisi — BUKAN gambar wajah)
           supaya ujian yang dimuat ulang memakai profil yang sama, bukan model universal. */
        try {
          var fgp = FaceG();
          if (fgp && typeof fgp.isEnrolled === 'function' && fgp.isEnrolled() && typeof fgp.getEnrolledProfile === 'function') r.faceProfile = fgp.getEnrolledProfile();
        } catch (_) {}
        r.startedAt = Date.now();
        if (a.timer) r.timerEnd = Date.now() + a.timer * 60000;
        if (r.timerEnd) {
          if (timerTick) clearInterval(timerTick);
          timerTick = setInterval(function () {
            var rr = ui().runner;
            if (!rr || rr.finished || !sEl) { clearInterval(timerTick); timerTick = null; return; }
            if (Date.now() >= rr.timerEnd) { finishRunner(); return; }
            var tEl = sEl.querySelector('[data-ch-timer]');
            if (tEl) tEl.textContent = timerText(rr);
          }, 1000);
        }
        startFaceGuard();
        saveUi();
        renderStudent();
        return;
      }
      case 'bypass-face-verify': {
        var r = u.runner, a = currentAssignment(); if (!r || !a) return;
        r.faceVerified = true;
        r.noCamera = true;
        u.facePreflight = null;
        r.startedAt = Date.now();
        if (a.timer) r.timerEnd = Date.now() + a.timer * 60000;
        /* Tombolnya berjanji lanjut tanpa kamera DAN dilaporkan ke guru. Dulu kamera dari
           preflight yang gagal tetap menyala, dan bendera noCamera tidak pernah ikut payload —
           guru tidak menerima apa pun. Kini kamera dimatikan dan nc = 1 sampai ke guru. */
        stopFaceGuard();
        if (u.focus) {
          if (FG() && FG().markNoCamera) FG().markNoCamera(u.focus); else u.focus.noCamera = true;
          saveFocus(u.focus);
          reportFocus(u.focus);
        }
        if (r.timerEnd) {
          if (timerTick) clearInterval(timerTick);
          timerTick = setInterval(function () {
            var rr = ui().runner;
            if (!rr || rr.finished || !sEl) { clearInterval(timerTick); timerTick = null; return; }
            if (Date.now() >= rr.timerEnd) { finishRunner(); return; }
            var tEl = sEl.querySelector('[data-ch-timer]');
            if (tEl) tEl.textContent = timerText(rr);
          }, 1000);
        }
        saveUi();
        renderStudent();
        return;
      }
      case 'answer': answerRunner(b.getAttribute('data-i')); return;
      case 'dengar': {
        var rr = ui().runner, aa = currentAssignment(); if (!rr || !aa) return;
        var it = resolveItem(aa, aa.itemIds[rr.order[rr.idx]]);
        try { if (it && it.context && root.FiezelVoiceSay) root.FiezelVoiceSay.say(it.context, { suppressSubtitles: true }); } catch (_) {}
        return;
      }
      case 'next': nextRunner(); return;
      case 'close-runner': closeRunner(); return;
      case 'review': u.review = id; if (u.runner && u.runner.finished) u.runner = null; u.paused = false; break;
      case 'back': u.review = null; break;
      case 'open-curriculum': openCurriculumLayer('misi'); break;
      case 'open-passport': openCurriculumLayer('passport'); break;
      case 'start-weak': {
        var wu = b.getAttribute('data-unit');
        startMissionAssignment(wu, subLemah(wu));
        return;
      }
      case 'close-curriculum': closeCurriculum(); break;
      case 'curriculum-tab': u.curriculumView = b.getAttribute('data-tab') || 'misi'; break;
      case 'start-mission': {
        var uid = b.getAttribute('data-unit');
        startMissionAssignment(uid);
        return;
      }
      /* Tombolnya sudah TIDAK ADA sejak m025-270: menyegarkan papan adalah tugas sistem, bukan
         pekerjaan rumah murid — laporan yang gagal sudah dikirim ulang sendiri oleh
         pushToClass (backoff 16 detik → 2 menit) dan detak murid berdenyut tiap 15 detik.
         Pintunya dibiarkan hidup untuk jalur pemulihan (diagnostik, tes) yang memanggilnya
         langsung; menghapusnya hanya menyisakan satu cabang mati di dua tempat. */
      case 'resend': try { LF() && LF().pushToClass(); } catch (_) {} if (sEnv.toast) sEnv.toast('Laporan dikirim ulang ke guru.'); return;
      case 'change-code': u.editCode = true; studentDraftCode = classCode(); break;
      case 'filter-subject': {
        var sId = b.getAttribute('data-subject');
        u.filterSubject = (u.filterSubject === sId ? null : sId);
        break;
      }
      case 'clear-subject-filter': {
        u.filterSubject = null;
        break;
      }
      case 'tutor': if (sEnv.openTutor) { sEnv.openTutor(); } return;
      case 'learn': if (sEnv.go) sEnv.go('learn'); return;
      default: return;
    }
    saveUi(); renderStudent();
  }
  function onStudentSubmit(e) {
    var f = e.target.closest ? e.target.closest('[data-ch-form]') : null; if (!f) return; e.preventDefault();
    if (f.getAttribute('data-ch-form') === 'join') {
      var codeVal = new FormData(f).get('code') || studentDraftCode;
      var ok = setClassCode(codeVal);
      if (ok) {
        studentDraftCode = '';
        if (root.FiezelInbox && typeof root.FiezelInbox.poll === 'function') {
          root.FiezelInbox.poll(true).then(function (r) {
            if (r && ((r.added && r.added.length) || (r.retracted && r.retracted.length))) {
              renderStudent({ quiet: true });
            }
          }).catch(function () {});
        }
      }
      if (sEnv.toast) sEnv.toast(ok ? t('kelas.gabung-terkirim', 'Kode tersimpan. Permintaan bergabung sudah dikirim ke gurumu — tugas muncul otomatis setelah kamu ditambahkan.') : t('kelas.gabung-kode-salah', 'Kode tidak valid — bentuknya FZ-XXXXXX.'));
      ui().editCode = false; saveUi(); renderStudent();
    }
  }

  /* ===================================================================================== */
  /* GURU (dipasang di dalam Ruang Guru)                                                    */
  /* ===================================================================================== */
  var tUi = { tab: 'kelas', expand: null, resultId: null, draft: null };
  /* Dulu konstanta lingkup modul, dan membeku ke bahasa Indonesia karena copy Thai
     dimuat dinamis SESUDAH berkas ini diurai — penyakit yang sama persis dengan NAV/TITLE
     di features/teacher/fiezel-teacher-shell.js. Kini fungsi, dipanggil saat render.
     'Hasil' juga sempat literal telanjang di sini. JANGAN dikembalikan jadi konstanta;
     dijaga tests/teacher-i18n-lazy-test.js. */
  function tabItems() {
    return [['kelas', t('kelas.kelas-saya', 'Kelas Saya'), 'users'], ['tugas', t('umum.tugas', 'Tugas'), 'clipboard-list'], ['buat', t('kelas.buat-tugas-judul', 'Buat Tugas'), 'plus-circle'], ['hasil', t('kelas.hasil', 'Hasil'), 'bar-chart-3'], ['braincore', 'Braincore', 'brain']];
  }

  /* TAB KURIKULUM & KOMPETENSI (m025-357, instruksi owner).
     =====================================================================================
     Sistem kurikulum dulu adalah butir nav kedelapan di sidebar Ruang Guru — layar
     terpisah yang isinya pohon kurikulum dan satu pintu keluar. Owner mencabut butir nav
     itu dan memindahkan sistemnya ke SINI, ke dasbor KelasKu, tempat guru sudah memegang
     kelas, tugas, dan hasilnya.

     Tabnya bersyarat karena panelnya bersyarat: tanpa alamat backend kurikulum
     (konsolKurikulumSiap() di teacher shell, diteruskan sebagai env.kurikulum.siap)
     panel itu tidak punya apa pun untuk digambar, dan tab yang membuka layar kosong
     adalah persis bug m025-296 yang dicatat fiezel-ux-flags.js. Penjaganya karena itu
     TIDAK disalin ke sini — ia dibaca dari env, supaya hanya ada satu penjaga di repo. */
  function kurikulumSiap(env) {
    try { return !!(env && env.kurikulum && env.kurikulum.siap && env.kurikulum.siap()); } catch (_) { return false; }
  }
  function teacherTabs(env) {
    var list = tabItems().slice();
    if (kurikulumSiap(env)) list.push(['kurikulum', t('guru.nav-kurikulum', 'Kurikulum & Kompetensi'), 'compass']);
    return list;
  }
  function mountTeacher(el, env) {
    el.innerHTML = teacherMarkup(env);
    if (!el.__chBound) { el.__chBound = true; el.addEventListener('click', function (e) { onTeacherClick(e, env); }); el.addEventListener('submit', function (e) { onTeacherSubmit(e, env); }); el.addEventListener('input', function (e) { onTeacherInput(e, env); }); el.addEventListener('change', function (e) { onTeacherInput(e, env); }); }
  }
  function teacherMarkup(env) {
    var c = env.cls();
    /* Tab yang penjaganya padam ditinggalkan, bukan dibiarkan menggambar panel kosong:
       bendera bisa mati di tengah sesi (alamat backend dicabut, atau modul gagal dimuat)
       dan tUi.tab yang tersimpan masih menunjuk ke sana. */
    if (tUi.tab === 'kurikulum' && !kurikulumSiap(env)) tUi.tab = 'kelas';
    var body;
    if (tUi.tab === 'kurikulum') {
      /* SATU-SATUNYA tab yang dirender TANPA kelas aktif, dan itu disengaja: menyemai bank
         kurikulum, membaca kompetensi, dan menghitung kedalaman bank tidak menyentuh satu
         pun kelas. Memaksanya lewat "Buat kelas dulu" akan mengunci pekerjaan persiapan di
         balik pekerjaan yang belum tentu mau dikerjakan guru hari itu. */
      body = teacherKurikulum(env);
    } else if (!c) {
      body = '<section class="ch-card ch-empty">' + icon('school') + '<p>' + t('kelas.buat-kelas-dulu', 'Buat kelas dulu, lalu Kelas menjadi pusat tugas, hasil, dan insight.') + '</p><button type="button" class="tg-btn is-primary" data-tg="modal" data-kind="new-class">' + t('kelas.buat-kelas', 'Buat kelas') + '</button></section>';
    } else {
      body = tUi.tab === 'tugas' ? tTugas(c, env) : tUi.tab === 'buat' ? tBuat(c, env) : tUi.tab === 'hasil' ? tHasil(c, env) : tUi.tab === 'braincore' ? tBraincore(c, env) : tKelas(c, env);
    }
    return '<div class="ch ch-teacher is-repaint" data-testid="class-hub-teacher"><p class="ch-principle">' + icon('brain') + ' ' + t('kelas.braincore-alur-dot', 'Saran otomatis · Guru memutuskan · Murid belajar') + '</p><nav class="ch-tabs is-teacher" role="tablist" aria-label="' + esc(t('kelas.nav-guru-aria', 'Bagian Ruang Kelas Guru')) + '">' + teacherTabs(env).map(function (t) { var active = tUi.tab === t[0]; return '<button type="button" role="tab" id="chg-tab-' + t[0] + '" aria-controls="chg-panel-' + t[0] + '" aria-selected="' + (active ? 'true' : 'false') + '" tabindex="' + (active ? '0' : '-1') + '" class="ch-tab' + (active ? ' is-active' : '') + '" data-ch="ttab" data-tab="' + t[0] + '" data-testid="tclass-tab-' + t[0] + '">' + icon(t[2]) + '<span>' + t[1] + '</span></button>'; }).join('') + '</nav><div class="ch-tabpanel" role="tabpanel" id="chg-panel-' + tUi.tab + '" aria-label="' + esc(t('kelas.panel-guru-aria', 'Isi Ruang Kelas Guru')) + '">' + body + '</div></div>';
  }
  /* Permintaan bergabung: murid sudah mengetik kode kelas ini, guru yang memutuskan ia masuk
     atau tidak. Kartunya hanya muncul kalau memang ada yang menunggu — kelas yang tidak
     kedatangan siapa pun tidak perlu melihat kotak kosong tiap hari. */
  function pendingCard(c) {
    var TS = T(), list = TS.pendingJoins ? TS.pendingJoins(c) : [];
    if (!list.length) return '';
    return '<section class="ch-card ch-pending" data-testid="tclass-pending"><p class="ch-kicker">' + icon('user-plus') + ' ' + t('kelas.menunggu-persetujuan', 'Menunggu persetujuan') + '</p>' +
      '<p class="ch-muted ch-small">' + t('kelas.menunggu-penjelasan', 'Mereka memasukkan kode kelas ini. Tambahkan yang kamu kenal; yang tidak ditambahkan tidak menerima tugas apa pun.') + '</p>' +
      '<ul class="ch-mini-list">' + list.map(function (p) {
        return '<li><span class="ch-grow"><b>' + esc(p.name) + '</b> <small class="ch-muted">' + esc(fmtDate(p.at)) + '</small></span>' +
          '<button type="button" class="tg-btn is-small is-primary" data-ch="join-accept" data-name="' + esc(p.name) + '" data-testid="tclass-join-accept">' + icon('user-plus') + ' ' + t('kelas.tambahkan', 'Tambahkan') + '</button>' +
          '<button type="button" class="tg-btn is-small is-ghost" data-ch="join-reject" data-name="' + esc(p.name) + '">' + t('kelas.abaikan', 'Abaikan') + '</button></li>';
      }).join('') + '</ul></section>';
  }
  function studentRec(a, s) { return { done: a.done && a.done[s.id], startedAt: a.progress && a.progress[s.id] }; }
  /* Sisi guru dari pendeteksi keluar layar. Chip hanya muncul bila memang ADA kepergian:
     menempelkan "0×" pada setiap murid akan mengubah daftar kelas menjadi papan kecurigaan,
     padahal yang perlu dilihat guru hanya baris yang menyimpang. */
  function focusChip(a, s) {
    var TS = T(), f = TS.focusOf ? TS.focusOf(a, s) : null;
    if (!f || (!f.n && !f.vn && !f.nc)) return '';
    return '<span class="ch-focus is-' + TS.focusLevel(f) + '" title="Terdeteksi meninggalkan layar saat mengerjakan" data-testid="tclass-focus-' + esc(a.id) + '-' + esc(s.id) + '">' + icon('eye-off') + ' ' + esc(TS.focusLabel(f)) + '</span>';
  }
  /** Ringkasan satu tugas: berapa murid yang terdeteksi keluar layar. */
  function focusCount(c, a) { var TS = T(); return c.students.filter(function (s) { var f = TS.focusOf ? TS.focusOf(a, s) : null; return f && (f.n || f.vn || f.nc); }).length; }
  function statusCounts(c, a) { var TS = T(), out = { belum: 0, sedang: 0, selesai: 0, terlambat: 0, total: 0 }; c.students.filter(function (s) { return TS.targeted(a, s); }).forEach(function (s) { out.total++; out[statusOf(a, studentRec(a, s)).id]++; }); return out; }
  function tKelas(c, env) {
    var TS = T(), stt = TS.classStats(c), sync = TS.syncLabel(c);
    var sc = env && env.scope;
    var subDisplay = (c.subject && skillLabel(c.subject)) || c.subject || (sc && sc.active) || t('guru.mapel-singkat', 'Mapel');
    return '<div class="ch-body"><section class="ch-card ch-class-card"><div class="ch-card-top"><div><p class="ch-kicker">' + esc(c.level) + ' · ' + esc(subDisplay) + '</p><h2>' + esc(c.name) + '</h2></div><span class="ch-sync is-' + sync.state + '">' + esc(sync.text) + '</span></div><p class="ch-muted">Kode kelas <b class="ch-mono">' + esc(c.code) + '</b> — murid memasukkannya di tab Kelas ▸ Kelas Saya. Setelah itu tugasmu masuk ke lonceng mereka dan hasilnya kembali ke sini.</p>' +
      '<div class="ch-kpis"><div class="ch-kpi"><b>' + stt.total + '</b><span>murid</span></div><div class="ch-kpi"><b>' + stt.active7 + '</b><span>aktif 7 hari</span></div><div class="ch-kpi"><b>' + pct(stt.avgAcc) + '</b><span>akurasi</span></div><div class="ch-kpi"><b>' + stt.openAssignments + '</b><span>tugas terbuka</span></div></div>' +
      '<div class="ch-actions"><button type="button" class="tg-btn is-primary" data-tg="modal" data-kind="add-students" data-testid="tclass-add-students">' + icon('user-plus') + ' ' + t('kelas.tambah-murid', 'Tambah murid') + '</button><button type="button" class="tg-btn is-ghost" data-tg="sync" data-testid="tclass-sync">' + icon('refresh-cw') + ' Sinkron</button><button type="button" class="tg-btn is-ghost" data-tg="copy" data-text="' + esc(c.code) + '">' + icon('copy') + ' Salin kode</button><button type="button" class="tg-btn is-ghost" data-ch="ttab" data-tab="buat">' + icon('plus') + ' ' + t('kelas.buat-tugas', 'Buat tugas') + '</button><button type="button" class="tg-btn is-ghost" data-tg="modal" data-kind="edit-class">' + icon('pencil') + ' ' + t('umum.ubah', 'Ubah') + '</button><details class="tg-more"><summary class="tg-btn is-ghost is-small" aria-label="' + esc(t('guru.aksi-lain', 'Aksi lain')) + '"><span aria-hidden="true">⋯</span></summary><div class="tg-more-menu"><button type="button" class="tg-btn is-danger is-small" data-tg="delete-class" data-testid="tclass-delete-class">' + icon('trash-2') + ' ' + t('guru.hapus-kelas', 'Hapus kelas') + '</button></div></details></div></section>' +
      pendingCard(c) +
      '<section><h3 class="ch-h2">' + t('umum.murid', 'Murid') + ' <small>' + c.students.length + '</small></h3>' + (c.students.length ? '<div class="ch-students">' + c.students.map(function (s) { var r = TS.risk(c, s), pend = TS.pendingAssignments(c, s), d = TS.daysSince(s.lastActiveAt); return '<button type="button" class="ch-card ch-student" data-tg="drawer" data-id="' + esc(s.id) + '" data-testid="tclass-student-' + esc(s.id) + '"><b>' + esc(s.name) + '</b><small>' + (d == null ? 'belum pernah aktif' : d === 0 ? 'aktif hari ini' : 'aktif ' + d + ' hari lalu') + '</small><span class="ch-row"><span class="ch-status is-' + (r.level === 'aman' ? 'selesai' : r.level === 'risiko' ? 'terlambat' : 'sedang') + '">' + esc(r.level === 'aman' ? 'Aman' : r.level === 'risiko' ? 'Berisiko' : 'Pantau') + '</span>' + (pend.length ? '<small>' + pend.length + ' tugas tertunda</small>' : '') + '</span></button>'; }).join('') + '</div>' : '<p class="ch-muted">' + t('kelas.belum-ada-murid', 'Belum ada murid. Tambahkan nama, atau biarkan murid bergabung sendiri lewat kode kelas.') + '</p>') + '</section></div>';
  }
  function itemList(a) { return a.itemIds.map(function (id, i) { var q = resolveItem(a, id); if (!q) return '<li class="ch-muted">Soal ' + (i + 1) + ' (' + esc(id) + ') tidak dapat ditampilkan.</li>'; var custom = (a.items || []).some(function (x) { return x.id === id; }); return '<li><p class="ch-muted">Soal ' + (i + 1) + ' · ' + esc(skillLabel(q.skill)) + ' · ' + (custom ? 'soal guru' : 'bank FIEZEL') + '</p>' + (q.context ? '<p class="ch-context">' + esc(q.context) + '</p>' : '') + '<b>' + esc(q.prompt) + '</b><ol class="ch-opts-inline">' + q.options.map(function (o, j) { return '<li class="' + (j === q.answer ? 'is-key' : '') + '">' + esc(o) + '</li>'; }).join('') + '</ol></li>'; }).join(''); }
  function tTugas(c, env) {
    /* m025-365: tugas yang diarsipkan guru dikelola di Ruang Guru › Tugas (tab Arsip); daftar ini
       hanya memuat yang masih berjalan, supaya kedua daftar tidak saling membantah. */
    var TS = T(), list = (c.assignments || []).filter(function (a) { return !a.archivedAt && (env && env.isAssignmentVisible ? env.isAssignmentVisible(a) : true); }).slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
    return '<div class="ch-body"><div class="ch-row ch-between"><h3 class="ch-h2">' + t('kelas.tugas-ujian', 'Tugas & ujian') + ' <small>' + list.length + '</small></h3><button type="button" class="tg-btn is-primary" data-ch="ttab" data-tab="buat" data-testid="tclass-new">' + icon('plus') + ' ' + t('kelas.buat-tugas', 'Buat tugas') + '</button></div>' +
      (list.length ? list.map(function (a) {
        var sc = statusCounts(c, a), open = tUi.expand === a.id, sentAll = a.sent && a.sent.all;
        return '<article class="ch-card ch-assign' + (a.mode === 'ujian' ? ' is-exam' : '') + '" data-testid="tclass-assign-' + esc(a.id) + '"><div class="ch-card-top"><div><p class="ch-kicker">' + (a.mode === 'ujian' ? 'Ujian mini · ' + a.timer + ' mnt' : 'Latihan · ±' + a.minutes + ' mnt') + ' · ' + (a.source === 'tulis' ? 'soal guru' : a.source === 'impor' ? 'soal impor' : a.items && a.items.length ? 'campuran' : 'bank FIEZEL') + (a.review ? ' · Braincore ' + a.review.ready + '/' + a.review.count + ' siap' : '') + '</p><h3>' + esc(a.title) + '</h3></div><span class="ch-deadline' + (a.deadline && a.deadline < today() && sc.selesai < sc.total ? ' is-late' : '') + '">' + icon('calendar') + ' ' + esc(a.deadline ? 'Tenggat ' + fmtDate(a.deadline) : 'Tanpa tenggat') + '</span></div>' +
          '<p class="ch-muted">' + a.skills.map(skillLabel).join(' + ') + ' · ' + a.itemIds.length + ' soal · ' + (a.targets ? sc.total + ' murid terpilih' : 'seluruh kelas') + (sentAll ? ' · terkirim ' + esc(fmtDate(sentAll)) : ' · <b>belum dikirim</b>') + '</p>' +
          '<div class="ch-status-row" data-testid="tclass-status-' + esc(a.id) + '"><span class="ch-status is-belum">' + sc.belum + ' belum mulai</span><span class="ch-status is-sedang">' + sc.sedang + ' mengerjakan</span><span class="ch-status is-selesai">' + sc.selesai + ' selesai</span><span class="ch-status is-terlambat">' + sc.terlambat + ' terlambat</span>' + (focusCount(c, a) ? '<span class="ch-focus is-berat" data-testid="tclass-focus-count-' + esc(a.id) + '">' + icon('eye-off') + ' ' + focusCount(c, a) + ' keluar layar</span>' : '') + '</div>' +
          '<div class="ch-actions"><button type="button" class="tg-btn is-small is-primary" data-tg="send-assign" data-id="' + esc(a.id) + '" data-testid="tclass-send-' + esc(a.id) + '">' + icon('send') + (sentAll ? ' Kirim ulang' : ' ' + t('kelas.kirim-ke-murid', 'Kirim ke murid')) + '</button><button type="button" class="tg-btn is-small is-ghost" data-ch="expand" data-id="' + esc(a.id) + '" data-testid="tclass-expand-' + esc(a.id) + '">' + icon(open ? 'chevron-up' : 'list-checks') + (open ? ' ' + t('umum.tutup', 'Tutup') : ' ' + t('kelas.status-murid-soal', 'Status murid & soal')) + '</button><button type="button" class="tg-btn is-small is-ghost" data-ch="result" data-id="' + esc(a.id) + '">' + icon('bar-chart-3') + ' Hasil</button><button type="button" class="tg-btn is-small is-ghost" data-tg="modal" data-kind="share-assign" data-id="' + esc(a.id) + '">' + icon('qr-code') + ' Kode</button></div>' +
          (open ? '<div class="ch-expand"><h4>' + t('kelas.status-per-murid', 'Status per murid') + '</h4><ul class="ch-mini-list">' + c.students.filter(function (s) { return TS.targeted(a, s); }).map(function (s) { var st = statusOf(a, studentRec(a, s)), d = a.done && a.done[s.id]; return '<li><span class="ch-grow">' + esc(s.name) + '</span>' + focusChip(a, s) + statusChip(st) + (d ? '<b>' + pct(d.acc) + '</b>' : '<button type="button" class="tg-btn is-small is-ghost" data-tg="send-assign" data-id="' + esc(a.id) + '" data-sid="' + esc(s.id) + '">' + icon('send') + '</button>') + '</li>'; }).join('') + '</ul><h4>' + t('kelas.soal-persis', 'Soal persis yang diterima murid') + '</h4><ol class="ch-item-list" data-testid="tclass-items-' + esc(a.id) + '">' + itemList(a) + '</ol></div>' : '') + '</article>';
      }).join('') : '<section class="ch-card ch-empty">' + icon('clipboard-list') + '<p>' + t('kelas.belum-ada-tugas', 'Belum ada tugas. Susun dari bank FIEZEL, tulis sendiri, atau impor — saran otomatis meninjaunya sebelum dikirim.') + '</p></section>') + '</div>';
  }
  // ---- Buat tugas: 3 langkah (Sumber → Tinjauan Braincore → Kirim) ----------------------------
  function draft(c) { if (!tUi.draft) tUi.draft = { step: 1, source: 'bank', title: '', skills: ['past_tense'], count: 10, deadline: T().today(Date.now() + 2 * T().DAY), mode: 'ujian', faceGuard: true, targets: [], raw: '', items: [], bankIds: [], review: null, finals: [], approved: {}, useSuggest: {}, q_prompt: '', q_opts: ['', '', '', ''], q_answer: 0 }; return tUi.draft; }
  function bankSkills() { var TS = T(); return TS.SKILL_ORDER.concat(TS.TKA_SKILLS || []).filter(function (k) { return k !== 'speaking' && B() && B().SKILLS[k]; }); }
  function tBuat(c, env) {
    var sc = env && env.scope;
    var isNonEng = (c && c.subject && c.subject !== 'ENG' && c.subject !== 'English') || (sc && sc.locked && sc.active !== 'ENG');
    var sName = (c && c.subject && skillLabel(c.subject)) || (sc && sc.active) || 'Mata Pelajaran';
    if (isNonEng) {
      return '<div class="ch-body" data-testid="tclass-mapel-hub">' +
        '<div class="ch-card ch-card-ink" data-testid="tclass-mapel-hub-card">' +
          '<div class="ch-card-top"><div>' +
            '<p class="ch-kicker">' + icon('book-open') + ' ' + t('kelas.kicker-fase-d', 'Kurikulum Nasional Fase D') + ' · ' + esc(sName) + '</p>' +
            '<h3>' + t('kelas.judul-penugasan-buku', 'Penugasan Bank Soal Buku Siswa Kemendikbudristek') + '</h3>' +
          '</div></div>' +
          '<p class="ch-muted">' + t('kelas.desc-penugasan-buku', 'Tersedia bank soal autentik Kurikulum Merdeka (Buku Siswa Resmi). Pilih bab sesuai jenjang kelasmu, atur jumlah butir soal, tenggat pengerjaan, dan terbitkan langsung ke murid.') + '</p>' +
          '<div class="ch-actions">' +
            '<button type="button" class="tg-btn is-primary" data-tg="modal" data-kind="assign" data-testid="tclass-open-assign-modal">' + icon('plus') + ' ' + t('kelas.btn-buka-bank-tugas', 'Buka Bank Soal & Terbitkan Tugas') + ' ' + esc(sName) + '</button>' +
            '<button type="button" class="tg-btn is-ghost" data-ch="ttab" data-tab="kurikulum">' + icon('compass') + ' ' + t('kelas.btn-tab-kurikulum', 'Buka Tab Kurikulum & Kompetensi') + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="ch-card">' +
          '<h4>' + t('kelas.panduan-cepat-judul', 'Panduan Penugasan Cepat') + '</h4>' +
          '<ol class="ch-mini-list">' +
            '<li><span class="ch-grow">' + esc(t('kelas.panduan-langkah-1', '1. Klik tombol Buka Bank Soal di atas.')) + '</span></li>' +
            '<li><span class="ch-grow">' + esc(t('kelas.panduan-bab', '2. Pilih jenjang kelas (Kelas 7 atau Kelas 8) dan pilih kartu Bab materi.')) + '</span></li>' +
            '<li><span class="ch-grow">' + esc(t('kelas.panduan-soal', '3. Pilih jumlah soal (5 butir latihan cepat atau 10 butir ulangan), lalu terbitkan.')) + '</span></li>' +
          '</ol>' +
        '</div>' +
      '</div>';
    }
    var d = draft(c), TS = T();
    var steps = '<ol class="ch-steps">' + ['Sumber soal', 'Tinjauan Braincore', t('umum.kirim', 'Kirim')].map(function (s, i) { return '<li class="' + (d.step === i + 1 ? 'is-current' : d.step > i + 1 ? 'is-done' : '') + '"><span>' + (i + 1) + '</span>' + s + '</li>'; }).join('') + '</ol>';
    if (d.step === 1) {
      return '<div class="ch-body">' + steps + '<form class="ch-card ch-form-grid" data-ch-form="draft-source" data-testid="tclass-draft-form">' +
        '<div class="ch-seg" role="tablist">' + [['bank', 'Bank FIEZEL', 'library'], ['tulis', 'Tulis sendiri', 'pencil'], ['impor', 'Impor teks', 'file-up']].map(function (s) { return '<button type="button" class="' + (d.source === s[0] ? 'is-on' : '') + '" data-ch="source" data-source="' + s[0] + '" data-testid="tclass-source-' + s[0] + '">' + icon(s[2]) + ' ' + s[1] + '</button>'; }).join('') + '</div>' +
        '<label class="tg-label">Judul<input name="title" maxlength="80" value="' + esc(d.title) + '" placeholder="Kosongkan untuk judul otomatis" data-testid="tclass-title"></label>' +
        '<label class="tg-label">Skill' + (d.source === 'bank' ? ' (1–3)' : ' utama') + '</label><div class="tg-chips tg-chips-select">' + bankSkills().concat(d.source === 'bank' ? [] : ['grammar', 'vocabulary', 'reading']).map(function (k) { return '<label class="tg-chip is-check"><input type="' + (d.source === 'bank' ? 'checkbox' : 'radio') + '" name="skills" value="' + k + '"' + (d.skills.indexOf(k) !== -1 ? ' checked' : '') + '><span>' + esc(skillLabel(k)) + '</span></label>'; }).join('') + '</div>' +
        (d.source === 'bank' ? '<label class="tg-label">Jumlah soal<select name="count">' + [5, 8, 10, 12, 15, 20].map(function (n) { return '<option' + (n === Number(d.count) ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></label>' : '') +
        (d.source === 'tulis' ? '<div class="ch-write" data-testid="tclass-write">' + (d.items.length ? '<ol class="ch-item-list">' + d.items.map(function (q, i) { return '<li><b>' + esc(q.prompt) + '</b><ol class="ch-opts-inline">' + q.options.map(function (o, j) { return '<li class="' + (j === q.answer ? 'is-key' : '') + '">' + esc(o) + '</li>'; }).join('') + '</ol><button type="button" class="tg-link" data-ch="drop-item" data-i="' + i + '">hapus</button></li>'; }).join('') + '</ol>' : '') +
          '<fieldset class="ch-fieldset"><legend>' + t('kelas.soal-baru', 'Soal baru') + '</legend><label class="tg-label">Pertanyaan (gunakan ___ untuk rumpang)<input name="q_prompt" maxlength="400" value="' + esc(d.q_prompt || '') + '" placeholder="She ___ to school yesterday." data-testid="tclass-q-prompt"></label><div class="ch-form-row">' + [0, 1, 2, 3].map(function (i) { return '<label class="tg-label">' + String.fromCharCode(65 + i) + '<input name="q_opt' + i + '" maxlength="120" value="' + esc((d.q_opts && d.q_opts[i]) || '') + '"' + (i < 2 ? ' placeholder="wajib"' : '') + ' data-testid="tclass-q-opt' + i + '"></label>'; }).join('') + '</div><label class="tg-label">Kunci<select name="q_answer" data-testid="tclass-q-answer">' + [0, 1, 2, 3].map(function (i) { return '<option value="' + i + '"' + (Number(d.q_answer) === i ? ' selected' : '') + '>' + String.fromCharCode(65 + i) + '</option>'; }).join('') + '</select></label><button type="button" class="tg-btn is-ghost" data-ch="add-item" data-testid="tclass-add-item">' + icon('plus') + ' ' + t('kelas.tambah-soal', 'Tambah soal') + '</button></fieldset></div>' : '') +
        (d.source === 'impor' ? '<label class="tg-label">' + esc(t('kelas.tempel-soal-jelas', 'Tempel soal — satu baris per soal:')) + ' <code>pertanyaan | A | B | C | D | kunci</code> ' + esc(t('kelas.tempel-soal-format', '(kunci: huruf, nomor, atau teks). Blok bernomor dengan A./B./C./D. dan “Answer: B” juga dikenali.')) + '<textarea name="raw" rows="8" placeholder="She ___ to school yesterday. | go | went | goes | going | B" data-testid="tclass-import-raw">' + esc(d.raw) + '</textarea></label>' + (d.importErrors && d.importErrors.length ? '<p class="tg-error">' + d.importErrors.length + ' baris tidak terbaca: ' + esc(d.importErrors.slice(0, 3).map(function (e) { return 'baris ' + e.line; }).join(', ')) + '</p>' : '') : '') +
        '<div class="ch-form-row"><label class="tg-label">Tenggat<input type="date" name="deadline" value="' + esc(d.deadline) + '" data-testid="tclass-deadline"></label><label class="tg-label">Mode<select name="mode" data-testid="tclass-mode"><option value="ujian"' + (d.mode === 'ujian' ? ' selected' : '') + '>Ujian mini — acak + timer + pengawasan</option><option value="latihan"' + (d.mode === 'latihan' ? ' selected' : '') + '>Latihan — umpan balik tiap soal</option></select></label></div>' +
        '<label class="tg-label ch-face-guard-toggle" style="display:flex;align-items:center;gap:8px;margin-top:6px;cursor:pointer;"><input type="checkbox" name="faceGuard" value="1"' + (d.faceGuard !== false ? ' checked' : '') + ' data-testid="tclass-face-guard"> <span><b>Wajibkan Verifikasi Wajah & Pengawasan Kamera</b></span></label>' +
        '<label class="tg-label">Untuk siapa</label><div class="tg-chips tg-chips-select tg-chips-scroll"><label class="tg-chip is-check"><input type="radio" name="scope" value="all"' + (d.targets.length ? '' : ' checked') + '><span>Seluruh kelas</span></label>' + c.students.map(function (s) { return '<label class="tg-chip is-check"><input type="checkbox" name="targets" value="' + esc(s.id) + '"' + (d.targets.indexOf(s.id) !== -1 ? ' checked' : '') + '><span>' + esc(s.name) + '</span></label>'; }).join('') + '</div>' +
        '<div class="ch-actions"><button type="submit" class="tg-btn is-primary" data-testid="tclass-to-review">' + icon('brain') + ' Tinjau dengan Braincore</button></div></form></div>';
    }
    if (d.step === 2) {
      var rv = d.review, allApproved = rv.items.length && rv.items.every(function (_, i) { return d.approved[i]; });
      return '<div class="ch-body">' + steps + '<section class="ch-card ch-review-summary" data-testid="tclass-review-summary"><div class="ch-card-top"><div><p class="ch-kicker">Tinjauan Braincore · ' + rv.summary.count + ' soal</p><h3>' + rv.summary.ready + ' siap · ' + (rv.summary.count - rv.summary.ready) + ' perlu keputusan guru</h3></div><span class="ch-status is-sedang">kesulitan rata-rata ' + rv.summary.avgDifficulty + '</span></div><p class="ch-muted">Estimasi CEFR: ' + Object.keys(rv.summary.levels).map(function (l) { return l + ' ×' + rv.summary.levels[l]; }).join(', ') + ' · Skill: ' + Object.keys(rv.summary.skills).map(function (k) { return skillLabel(k) + ' ×' + rv.summary.skills[k]; }).join(', ') + (rv.summary.misconceptions.length ? ' · Miskonsepsi yang diuji: ' + rv.summary.misconceptions.slice(0, 3).map(function (m) { return m.label; }).join('; ') : '') + '</p>' + rv.setIssues.map(function (i) { return '<p class="tg-error">' + esc(i.text) + '</p>'; }).join('') + '<div class="ch-actions"><button type="button" class="tg-btn is-ghost is-small" data-ch="approve-all" data-testid="tclass-approve-all">' + icon('check-check') + ' Setujui semua</button><button type="button" class="tg-btn is-ghost is-small" data-ch="step" data-step="1">' + icon('chevron-left') + ' ' + t('kelas.ubah-sumber', 'Ubah sumber') + '</button></div></section>' +
        rv.items.map(function (r, i) { return reviewCard(r, i, d); }).join('') +
        '<div class="ch-actions ch-sticky"><button type="button" class="tg-btn is-primary" data-ch="step" data-step="3"' + (allApproved ? '' : ' disabled') + ' data-testid="tclass-to-send">' + icon('arrow-right') + ' ' + t('kelas.lanjut-kirim', 'Lanjut ke kirim') + (allApproved ? '' : ' (setujui semua soal dulu)') + '</button></div></div>';
    }
    var finals = d.finals, custom = finals.filter(function (q) { return !q.fromBank; }), ids = finals.map(function (q) { return q.id; });
    return '<div class="ch-body">' + steps + '<section class="ch-card" data-testid="tclass-confirm"><p class="ch-kicker">Siap dikirim</p><h3>' + esc(d.title || ('Latihan ' + d.skills.map(skillLabel).join(' + '))) + '</h3><p class="ch-muted">' + ids.length + ' soal (' + (ids.length - custom.length) + ' bank FIEZEL, ' + custom.length + ' soal guru) · ' + (d.mode === 'ujian' ? 'ujian mini' : 'latihan') + ' · ' + (d.deadline ? 'tenggat ' + fmtDate(d.deadline) : 'tanpa tenggat') + ' · ' + (d.targets.length ? d.targets.length + ' murid terpilih' : 'seluruh kelas') + '</p><ol class="ch-item-list">' + itemList({ itemIds: ids, items: custom }) + '</ol>' +
      '<div class="ch-actions"><button type="button" class="tg-btn is-primary" data-ch="commit" data-send="1" data-testid="tclass-commit-send">' + icon('send') + ' ' + t('kelas.simpan-kirim', 'Simpan & kirim ke murid') + '</button><button type="button" class="tg-btn is-ghost" data-ch="commit" data-testid="tclass-commit-draft">' + t('kelas.simpan-saja', 'Simpan saja') + '</button><button type="button" class="tg-btn is-ghost" data-ch="step" data-step="2">' + icon('chevron-left') + ' ' + t('umum.kembali', 'Kembali') + '</button></div></section></div>';
  }
  function reviewCard(r, i, d) {
    var a = r.analysis, o = r.original, f = d.finals[i] || o, sug = r.suggested, approved = !!d.approved[i], usingSuggest = !!d.useSuggest[i];
    var chips = '<span class="ch-tag">' + esc(a.skillLabel) + '</span><span class="ch-tag">CEFR ≈ ' + a.cefr + '</span><span class="ch-tag">kesulitan ' + a.difficulty + ' · ' + a.difficultyBand + '</span><span class="ch-tag is-' + (a.verdict === 'siap' ? 'ok' : a.verdict === 'perlu-tinjau' ? 'warn' : 'err') + '">' + esc(a.verdict.replace('-', ' ')) + '</span>';
    var issues = a.quality.issues.length ? '<ul class="ch-issues">' + a.quality.issues.map(function (x) { return '<li class="is-' + x.severity + '">' + esc(x.text) + '</li>'; }).join('') + '</ul>' : '<p class="ch-ok">' + icon('check') + ' Tidak ada masalah kualitas terdeteksi.</p>';
    var dist = '<ul class="ch-distractors">' + a.distractors.filter(function (x) { return !x.isAnswer; }).map(function (x) { return '<li><b>' + esc(x.text) + '</b> — distraktor ' + x.plausibility + (x.misconception ? ' · menguji: <i>' + esc(x.misconception.label) + '</i>' : ' · tidak memetakan miskonsepsi tertentu') + '</li>'; }).join('') + '</ul>';
    var finalForm = o.fromBank ? '<p class="ch-muted">' + t('kelas.bank-terkurasi', 'Soal bank FIEZEL sudah terkurasi — pakai apa adanya atau hapus dari set.') + '</p>' : '<div class="ch-final-form" data-ch-final="' + i + '"><label class="tg-label">Pertanyaan<textarea rows="2" name="prompt" data-ch-field="prompt" data-i="' + i + '">' + esc(f.prompt) + '</textarea></label><div class="ch-form-row">' + f.options.map(function (op, j) { return '<label class="tg-label ch-opt-edit"><input type="radio" name="ans' + i + '" value="' + j + '"' + (j === f.answer ? ' checked' : '') + ' data-ch-field="answer" data-i="' + i + '" title="kunci"><input name="opt' + j + '" value="' + esc(op) + '" maxlength="120" data-ch-field="opt" data-j="' + j + '" data-i="' + i + '"></label>'; }).join('') + '</div></div>';
    return '<article class="ch-card ch-review-card' + (approved ? ' is-approved' : '') + '" data-testid="tclass-review-' + i + '"><div class="ch-card-top"><p class="ch-kicker">Soal ' + (i + 1) + (o.fromBank ? ' · bank FIEZEL' : ' · soal guru') + '</p><label class="ch-approve"><input type="checkbox" data-ch="approve" data-i="' + i + '"' + (approved ? ' checked' : '') + ' data-testid="tclass-approve-' + i + '"> Setujui</label></div>' +
      '<div class="ch-pipeline"><section><h5>' + t('kelas.langkah-soal-asli', '1 · Soal asli') + '</h5><b>' + esc(o.prompt) + '</b><ol class="ch-opts-inline">' + o.options.map(function (op, j) { return '<li class="' + (j === o.answer ? 'is-key' : '') + '">' + esc(op) + '</li>'; }).join('') + '</ol></section>' +
      '<section><h5>2 · Analisis Braincore</h5><div class="ch-tags">' + chips + '</div><p class="ch-muted ch-small">' + esc(a.cefrRationale) + '</p>' + issues + dist + (a.remediation.needed ? '<p class="ch-muted ch-small">' + icon('life-buoy') + ' Bila banyak murid keliru: ' + esc(a.remediation.lesson) + '</p>' : '') + '</section>' +
      '<section><h5>3 · Saran perbaikan</h5>' + (sug.changes.length && !o.fromBank ? '<ul class="ch-changes">' + sug.changes.map(function (ch) { return '<li>' + esc(ch) + '</li>'; }).join('') + '</ul><b>' + esc(sug.question.prompt) + '</b><ol class="ch-opts-inline">' + sug.question.options.map(function (op, j) { return '<li class="' + (j === sug.question.answer ? 'is-key' : '') + '">' + esc(op) + '</li>'; }).join('') + '</ol><div class="ch-actions"><button type="button" class="tg-btn is-small ' + (usingSuggest ? 'is-ghost' : 'is-primary') + '" data-ch="use-suggest" data-i="' + i + '" data-testid="tclass-use-suggest-' + i + '">' + (usingSuggest ? icon('undo-2') + ' Kembalikan asli' : icon('sparkles') + ' Pakai saran') + '</button></div>' : '<p class="ch-muted">' + esc(t('kelas.tanpa-saran', 'Tidak ada perubahan yang disarankan.')) + '</p>') + '</section>' +
      '<section><h5>' + t('kelas.langkah-soal-final', '4 · Soal final') + '</h5>' + finalForm + '<button type="button" class="tg-link" data-ch="drop-review" data-i="' + i + '">hapus soal ini dari set</button></section></div></article>';
  }
  function buildReview(c, d) {
    var TS = T(), RV = R(), items = [];
    if (d.source === 'bank') { var per = Math.max(1, Math.round((Number(d.count) || 10) / d.skills.length)), seed = Date.now() % 997; d.skills.forEach(function (k, i) { B().pickFresh(k, per, { avoid: c.sentItemIds || [], seed: seed + i }).forEach(function (it) { items.push(Object.assign({}, it, { fromBank: true })); }); }); }
    else if (d.source === 'impor') { var p = RV.parseQuestions(d.raw); d.importErrors = p.errors; items = p.items.map(function (q) { q.skill = d.skills[0]; return q; }); }
    else items = d.items.map(function (q) { return Object.assign({}, q, { skill: q.skill || d.skills[0] }); });
    if (!items.length) return null;
    d.review = RV.analyzeSet(items, { level: c.level, skill: d.skills[0] });
    d.finals = d.review.items.map(function (r) { return Object.assign({}, r.original, { skill: r.analysis.skill }); });
    d.approved = {}; d.useSuggest = {};
    d.review.items.forEach(function (r, i) { if (r.original.fromBank || r.analysis.verdict === 'siap') d.approved[i] = true; });
    return d.review;
  }
  function commitDraft(c, env, send) {
    var TS = T(), d = draft(c), finals = d.finals, custom = finals.filter(function (q) { return !q.fromBank; }).map(function (q) { return { id: q.id, prompt: q.prompt, options: q.options, answer: q.answer, skill: q.skill || d.skills[0], context: q.context, why: q.why }; });
    var a = TS.buildAssignment({ title: d.title, skills: d.skills, itemIds: finals.map(function (q) { return q.id; }), items: custom, deadline: d.deadline, mode: d.mode, faceGuard: d.faceGuard !== false, targets: d.targets, teacher: env.st().teacher.name || '', source: d.source, review: { count: d.review.summary.count, ready: d.review.summary.ready, avgDifficulty: d.review.summary.avgDifficulty, levels: d.review.summary.levels, misconceptions: d.review.summary.misconceptions.slice(0, 5), approvedAt: Date.now() } });
    c.assignments.push(a); c.sentItemIds = (c.sentItemIds || []).concat(a.itemIds).slice(-120);
    tUi.draft = null; tUi.tab = 'tugas'; tUi.expand = a.id; env.persist();
    if (send) { if (TS.syncAvailable() !== 'ok') { env.toast(TS.syncLabel(c).text + ' — tugas tersimpan, kirim lewat kode.'); env.rerender(); return; } var nTarget = a.targets ? a.targets.length : c.students.length; TS.sendAssignment(c, a, a.targets).then(function (r) { env.toast(r.ok ? t('kelas.tugas-dikirim-ke', 'Tugas dikirim ke') + ' ' + nTarget + ' ' + t('kelas.murid-muncul-tab', 'murid — muncul di tab Kelas mereka.') : t('kelas.tugas-gagal-kirim', 'Tugas tersimpan, tapi gagal dikirim (') + (r.error || 'unknown') + '). Coba "Kirim ke murid" lagi.'); env.persist(); env.rerender(); }); return; }
    env.toast(t('kelas.tugas-tersimpan', 'Tugas tersimpan. Kirim kapan saja dari tab Tugas.')); env.rerender();
  }
  // ---- Hasil & Braincore -----------------------------------------------------------------------
  function itemMisses(c, a) {
    var TS = T(), RV = R(), byItem = {}, mis = {};
    Object.keys(a.done || {}).forEach(function (sid) { var d = a.done[sid]; (d.w || []).forEach(function (w) { var rec = byItem[w.i] || (byItem[w.i] = { id: w.i, n: 0, choices: {} }); rec.n++; rec.choices[w.o] = (rec.choices[w.o] || 0) + 1; }); });
    var rows = Object.keys(byItem).map(function (id) { var rec = byItem[id], q = resolveItem(a, id), tags = []; if (q) { var an = RV.analyzeQuestion(q, { level: c.level, skill: q.skill }); Object.keys(rec.choices).forEach(function (o) { var dd = an.distractors[Number(o)]; var label = dd && dd.misconception ? dd.misconception.label : (q.why && q.why[o] ? String(q.why[o]).slice(0, 90) : null); if (label) { tags.push({ label: label, n: rec.choices[o] }); mis[label] = (mis[label] || 0) + rec.choices[o]; } }); } return { id: id, q: q, n: rec.n, tags: tags, index: a.itemIds.indexOf(id) }; }).sort(function (x, y) { return y.n - x.n; });
    return { rows: rows, misconceptions: Object.keys(mis).map(function (k) { return { label: k, n: mis[k] }; }).sort(function (x, y) { return y.n - x.n; }) };
  }
  function tHasil(c, env) {
    var TS = T(), list = (c.assignments || []).filter(function (a) { return env && env.isAssignmentVisible ? env.isAssignmentVisible(a) : true; }).slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
    if (!list.length) return '<div class="ch-body"><section class="ch-card ch-empty">' + icon('bar-chart-3') + '<p>' + t('kelas.hasil-muncul', 'Hasil muncul setelah murid mengerjakan tugas. Buat tugas dulu.') + '</p></section></div>';
    var a = list.filter(function (x) { return x.id === tUi.resultId; })[0] || list[0], tgt = c.students.filter(function (s) { return TS.targeted(a, s); }), sc = statusCounts(c, a);
    var accs = tgt.map(function (s) { return a.done && a.done[s.id] ? a.done[s.id].acc : null; }).filter(function (v) { return v != null; }), avg = accs.length ? accs.reduce(function (x, y) { return x + y; }, 0) / accs.length : null, im = itemMisses(c, a);
    return '<div class="ch-body"><label class="tg-label">' + t('umum.tugas', 'Tugas') + '<select data-ch-select="result" data-testid="tclass-result-select">' + list.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === a.id ? ' selected' : '') + '>' + esc(x.title) + '</option>'; }).join('') + '</select></label>' +
      '<section class="ch-kpis"><div class="ch-kpi"><b>' + sc.selesai + '<small>/' + sc.total + '</small></b><span>selesai</span></div><div class="ch-kpi"><b>' + pct(avg) + '</b><span>rata-rata</span></div><div class="ch-kpi"><b>' + accs.filter(function (v) { return v < 0.5; }).length + '</b><span>murid &lt;50%</span></div><div class="ch-kpi"><b>' + sc.terlambat + '</b><span>terlambat</span></div></section>' +
      '<section class="ch-card"><p class="ch-kicker">Per murid</p><ul class="ch-mini-list" data-testid="tclass-result-students">' + tgt.map(function (s) { var st = statusOf(a, studentRec(a, s)), d = a.done && a.done[s.id]; return '<li><span class="ch-grow">' + esc(s.name) + '</span>' + statusChip(st) + (d ? '<span class="ch-bar"><i style="width:' + Math.round((d.acc || 0) * 100) + '%"></i></span><b>' + pct(d.acc) + '</b>' + (d.w && d.w.length ? '<small>' + d.w.length + ' keliru</small>' : '') : '<small class="ch-muted">—</small>') + '</li>'; }).join('') + '</ul></section>' +
      '<section class="ch-card"><p class="ch-kicker">' + t('kelas.soal-sering-keliru', 'Soal yang paling sering keliru') + '</p>' + (im.rows.length ? '<ol class="ch-item-list" data-testid="tclass-result-items">' + im.rows.slice(0, 8).map(function (r) { return '<li><p class="ch-muted">Soal ' + (r.index + 1) + ' · <b>' + r.n + ' murid keliru</b></p>' + (r.q ? '<b>' + esc(r.q.prompt) + '</b><p class="ch-muted ch-small">Kunci: ' + esc(r.q.options[r.q.answer]) + '</p>' : '<p class="ch-muted">' + esc(r.id) + '</p>') + (r.tags.length ? '<div class="ch-tags">' + r.tags.map(function (t) { return '<span class="ch-tag is-warn">' + esc(t.label) + ' ×' + t.n + '</span>'; }).join('') + '</div>' : '') + '</li>'; }).join('') + '</ol>' : '<p class="ch-muted">' + t('kelas.belum-ada-bukti-soal', 'Belum ada bukti per-soal. Muncul otomatis setelah murid menyelesaikan tugas di aplikasi.') + '</p>') + '</section>' +
      (im.misconceptions.length ? '<section class="ch-card ch-card-ink"><p class="ch-kicker">Miskonsepsi dari tugas ini</p><ol class="ch-mis">' + im.misconceptions.slice(0, 4).map(function (m) { return '<li><b>' + esc(m.label) + '</b><small>' + m.n + ' jawaban</small></li>'; }).join('') + '</ol><div class="ch-actions"><button type="button" class="tg-btn is-primary is-small" data-ch="remedial" data-skill="' + esc(a.skills[0]) + '" data-title="' + esc('Remedial: ' + a.title) + '" data-testid="tclass-remedial">' + icon('life-buoy') + ' ' + t('kelas.buat-remedial', 'Buat tugas remedial') + '</button></div></section>' : '') + '</div>';
  }
  /* m025-459 audit kabel BrainCore K2: model belajar BrainCore tiap murid (dari laporan kelas, blok
     bc) kini sampai ke guru. Sebelumnya "Saran Braincore" hanya membaca akurasi mentah tugas.
     Tampil hanya bila minimal satu murid sudah mengirim ringkasan. Pelajaran yang paling banyak
     disebut lemah menjadi saran remedial dengan tombol yang sama dengan saran skill di bawah. */
  function lessonName(k) { try { var n = typeof root.friendlySkillName === 'function' ? root.friendlySkillName(k) : ''; return n && n !== k ? n : k.replace(/_/g, ' '); } catch (_) { return k; } }
  /* K4 (audit kabel BrainCore 2026-10-04): tugas remedial dulu satu untuk seluruh kelas, isinya
     diambil acak per skill, jadi murid yang sudah menguasai mendapat soal yang sama dengan murid
     yang tertinggal. Kini tiap murid yang dilaporkan BrainCore punya tombol remedialnya sendiri:
     tugas dikirim HANYA ke murid itu (targets), skill-nya skill bank yang paling lemah MILIK murid
     itu, lalu pelajaran lemah dari BrainCore yang menyangkut past tense ikut menunjuk skill
     bank-nya. Kosong berarti tidak ada bukti, dan tombolnya tidak ditampilkan. */
  function remedialSkillsFor(s) {
    var TS = T(), bs = bankSkills(), scored = [];
    bs.forEach(function (k) { var v = TS && TS.skillAcc ? TS.skillAcc(s, k) : null; if (v != null && v < 0.7) scored.push({ k: k, v: v }); });
    scored.sort(function (x, y) { return x.v - y.v; });
    var out = scored.map(function (x) { return x.k; });
    ((s && s.braincore && s.braincore.weak) || []).forEach(function (w) {
      var k = /past/.test(w) ? (/question|did/.test(w) ? 'past_questions' : 'past_tense') : null;
      if (k && bs.indexOf(k) !== -1 && out.indexOf(k) === -1) out.push(k);
    });
    return out.slice(0, 2);
  }
  function tBraincoreLearnerModel(c) {
    var withBc = (c.students || []).filter(function (s) { return s && s.braincore; });
    if (!withBc.length) return '';
    var tally = {}, turun = 0, ulang = 0;
    withBc.forEach(function (s) {
      var b = s.braincore;
      (b.weak || []).forEach(function (k) { tally[k] = (tally[k] || 0) + 1; });
      if (b.dir === 'down') turun++;
      if (b.due > 0) ulang++;
    });
    var top = Object.keys(tally).map(function (k) { return { k: k, n: tally[k] }; }).sort(function (x, y) { return y.n - x.n; }).slice(0, 3);
    var arahLabel = { up: t('kelas.bc-arah-naik', 'makin lancar'), flat: t('kelas.bc-arah-datar', 'stabil'), down: t('kelas.bc-arah-turun', 'perlu didampingi'), 'new': t('kelas.bc-arah-baru', 'baru mulai') };
    return '<section class="ch-card" data-testid="tclass-braincore-model"><p class="ch-kicker">' + icon('brain') + ' ' + esc(t('kelas.bc-judul', 'Kata Braincore tentang muridmu')) + '</p>' +
      (top.length ? '<p>' + esc(t('kelas.bc-lemah-kelas', 'Paling banyak murid masih lemah di:')) + '</p><ol class="ch-mis">' + top.map(function (x) { return '<li><b>' + esc(lessonName(x.k)) + '</b><small>' + esc(t('kelas.bc-n-murid', '{n} murid', { n: x.n })) + '</small></li>'; }).join('') + '</ol>' : '') +
      '<p class="ch-muted ch-small">' + esc(t('kelas.bc-ringkas', '{turun} murid perlu didampingi, {ulang} murid punya materi yang menunggu diulang.', { turun: turun, ulang: ulang })) + '</p>' +
      '<ul class="ch-mini-list" data-testid="tclass-braincore-students">' + withBc.slice(0, 40).map(function (s) {
        var b = s.braincore;
        return '<li><span class="ch-grow"><b>' + esc(s.name || '') + '</b> <small>' + esc(b.lv) + ' · ' + esc(arahLabel[b.dir] || '') + '</small></span>' +
          (b.weak && b.weak.length ? '<small>' + esc(lessonName(b.weak[0])) + '</small>' : '') +
          (remedialSkillsFor(s).length ? '<button type="button" class="tg-btn is-ghost is-small" data-ch="remedial-murid" data-student="' + esc(s.id) + '" data-testid="tclass-remedial-murid">' + icon('life-buoy') + ' ' + esc(t('kelas.bc-remedial-murid', 'Remedial khusus')) + '</button>' : '') + '</li>';
      }).join('') + '</ul></section>';
  }
  function tBraincore(c, env) {
    var TS = T(), map = TS.classSkillMap(c), mis = TS.misconceptions(c), agg = {}, n = 0;
    if (env && env.skillMatchesSubject) {
      map = map.filter(function (m) { return env.skillMatchesSubject(m.skill); });
      mis = mis.filter(function (m) { return env.skillMatchesSubject(m.skill); });
    }
    (c.assignments || []).forEach(function (a) { itemMisses(c, a).misconceptions.forEach(function (m) { agg[m.label] = (agg[m.label] || 0) + m.n; n += m.n; }); });
    var fromEvidence = Object.keys(agg).map(function (k) { return { label: k, n: agg[k] }; }).sort(function (x, y) { return y.n - x.n; }).slice(0, 5);
    var weakest = map.filter(function (m) { return m.acc != null; }).sort(function (x, y) { return x.acc - y.acc; })[0];
    return '<div class="ch-body">' + tBraincoreLearnerModel(c) + '<section class="ch-card ch-card-ink"><p class="ch-kicker">Prinsip</p><h3>' + t('kelas.braincore-alur', 'Saran otomatis. Guru memutuskan. Murid belajar.') + '</h3><p class="ch-muted">' + esc(t('kelas.sumber-angka', 'Semua angka di bawah berasal dari bukti murid di kelas ini: laporan sinkron dan soal yang keliru pada tugasmu. Tidak ada AI cloud, tidak ada tebakan tanpa data.')) + '</p></section>' +
      '<section class="ch-card"><p class="ch-kicker">Peta skill kelas</p><ul class="ch-skill-list">' + map.map(function (m) { return '<li><span>' + esc(m.label) + '</span><span class="ch-bar"><i style="width:' + Math.round((m.acc || 0) * 100) + '%"></i></span><b>' + pct(m.acc) + '</b><small>' + (m.low ? m.low + ' murid &lt;50%' : m.n ? m.n + ' soal' : 'belum ada data') + '</small></li>'; }).join('') + '</ul></section>' +
      '<section class="ch-card"><p class="ch-kicker">Miskonsepsi terdeteksi</p>' + (fromEvidence.length ? '<p class="ch-muted ch-small">Dari ' + n + ' ' + esc(t('kelas.jawaban-keliru', 'jawaban keliru pada tugas yang kamu kirim.')) + '</p><ol class="ch-mis">' + fromEvidence.map(function (m) { return '<li><b>' + esc(m.label) + '</b><small>' + m.n + '×</small></li>'; }).join('') + '</ol>' : '') + (mis.length ? '<p class="ch-muted ch-small">Dari pola skill kelas:</p><ol class="ch-mis">' + mis.map(function (m) { return '<li><b>' + esc(m.label) + '</b> — ' + esc(m.pattern) + '<small>' + esc(m.lesson) + '</small></li>'; }).join('') + '</ol>' : '') + (!fromEvidence.length && !mis.length ? '<p class="ch-muted">' + t('kelas.belum-cukup-bukti', 'Belum ada bukti cukup. Kirim satu tugas dan tunggu murid mengerjakannya.') + '</p>' : '') + '</section>' +
      '<section class="ch-card"><p class="ch-kicker">Saran Braincore untuk langkah berikutnya</p>' + (weakest ? '<p>Skill terlemah kelas: <b>' + esc(weakest.label) + '</b> (' + pct(weakest.acc) + '). Saran: tugas remedial 8 soal, mode latihan, tenggat 3 hari.</p><div class="ch-actions"><button type="button" class="tg-btn is-primary" data-ch="remedial" data-skill="' + esc(weakest.skill) + '" data-title="' + esc('Remedial ' + weakest.label) + '" data-testid="tclass-braincore-remedial">' + icon('life-buoy') + ' Susun tugas remedial</button><button type="button" class="tg-btn is-ghost" data-tg="view" data-view="insights">' + icon('activity') + ' Analitik lengkap</button></div>' : '<p class="ch-muted">Saran muncul setelah ada akurasi per skill.</p>') + '</section></div>';
  }
  /* Panel Kurikulum & Kompetensi. Isinya dirender oleh teacher shell — lihat
     kurikulumPanel() di features/teacher/fiezel-teacher-shell.js — dan diteruskan ke sini
     lewat env. Pembagiannya disengaja: mesin kurikulum (FZEngine, alamat backend, keadaan
     muat, penyemai) sudah hidup di shell, dan menyalinnya ke modul ini berarti dua
     salinan yang akan menyimpang. Hub menyediakan TEMPATNYA; shell menyediakan ISINYA.

     Tombol di dalam panel memakai `data-tg`, bukan `data-ch`. Itu bukan kelalaian: hub
     dipasang di dalam DOM shell (#tgClassHub), jadi klik di panel ini menggelembung ke
     pengirim aksi shell yang memang sudah menangani `create-assign-from-comp`,
     `refresh-curriculum`, dan ketiga penyemai. Menyalin penanganan itu ke onTeacherClick
     hanya akan melahirkan jalur kedua yang harus dijaga selaras. */
  function teacherKurikulum(env) {
    var html = '';
    try { html = (env.kurikulum && env.kurikulum.panel) ? (env.kurikulum.panel() || '') : ''; } catch (_) { html = ''; }
    if (html) return '<div class="ch-body ch-kurikulum">' + html + '</div>';
    /* Panel kosong berarti penjaganya padam di antara pemasangan tab dan penggambaran
       isinya. Layar mengatakan itu apa adanya; ia TIDAK berpura-pura sedang memuat. */
    return '<div class="ch-body ch-kurikulum"><section class="ch-card ch-empty" data-testid="tclass-kurikulum-mati">' + icon('cloud-off') +
      '<p>' + esc(t('kelas.kurikulum-mati', 'Sistem kurikulum sedang tidak tersambung ke server KelasKu, jadi tidak ada kompetensi yang bisa ditampilkan. Bagian lain KelasKu tetap berjalan.')) + '</p>' +
      '<button type="button" class="tg-btn is-ghost" data-ch="ttab" data-tab="kelas">' + esc(t('kelas.kembali-kelas-saya', 'Kembali ke Kelas Saya')) + '</button></section></div>';
  }

  // ---- events guru -----------------------------------------------------------------------------
  function onTeacherClick(e, env) {
    var b = e.target.closest ? e.target.closest('[data-ch]') : null; if (!b) return;
    var act = b.getAttribute('data-ch'), id = b.getAttribute('data-id'), i = Number(b.getAttribute('data-i')), c = env.cls(), d;
    switch (act) {
      case 'ttab':
        tUi.tab = b.getAttribute('data-tab');
        /* Memuat DI SINI, bukan di dalam perender. Perender dipanggil pada setiap cat
           ulang shell (setiap sinkron latar yang selesai ikut memanggilnya), jadi memicu
           permintaan jaringan dari sana berarti menembaki backend kurikulum sepanjang
           guru membuka tab itu. Pembukaan tab terjadi sekali per ketukan. */
        if (tUi.tab === 'kurikulum' && kurikulumSiap(env) && env.kurikulum.buka) {
          try { env.kurikulum.buka(); } catch (_) {}
        }
        break;
      case 'join-accept': {
        if (!c) return;
        var nm = b.getAttribute('data-name');
        T().acceptJoin(c, nm);
        env.persist();
        if (env.toast) env.toast(t('kelas.gabung-diterima', '{nama} ditambahkan ke {kelas}. Tugas berikutnya ikut terkirim ke dia.').replace('{nama}', nm).replace('{kelas}', c.name));
        break;
      }
      case 'join-reject': {
        if (!c) return;
        T().rejectJoin(c, b.getAttribute('data-name'));
        env.persist();
        break;
      }
      case 'expand': tUi.expand = tUi.expand === id ? null : id; break;
      case 'result': tUi.resultId = id; tUi.tab = 'hasil'; break;
      case 'source': d = draft(c); syncDraftForm(b.closest('form'), d); d.source = b.getAttribute('data-source'); if (d.source !== 'bank') d.skills = d.skills.slice(0, 1); break;
      case 'add-item': { d = draft(c); var f = b.closest('form'); syncDraftForm(f, d); var fd = new FormData(f), opts = [0, 1, 2, 3].map(function (k) { return String(fd.get('q_opt' + k) || (d.q_opts && d.q_opts[k]) || '').trim(); }).filter(Boolean), prompt = String(fd.get('q_prompt') || d.q_prompt || '').trim(); if (!prompt || opts.length < 2) { env.toast('Isi pertanyaan dan minimal 2 pilihan.'); return; } var ans = Number(fd.get('q_answer') != null ? fd.get('q_answer') : d.q_answer); d.items.push({ id: R().uid('tq'), prompt: prompt, options: opts, answer: ans < opts.length ? ans : 0, skill: d.skills[0] }); d.q_prompt = ''; d.q_opts = ['', '', '', '']; d.q_answer = 0; break; }
      case 'drop-item': d = draft(c); syncDraftForm(b.closest('form'), d); d.items.splice(i, 1); break;
      case 'step': d = draft(c); d.step = Number(b.getAttribute('data-step')); break;
      case 'approve': d = draft(c); d.approved[i] = b.checked; break;
      case 'approve-all': d = draft(c); d.review.items.forEach(function (_, k) { d.approved[k] = true; }); break;
      case 'use-suggest': d = draft(c); d.useSuggest[i] = !d.useSuggest[i]; d.finals[i] = Object.assign({}, d.useSuggest[i] ? d.review.items[i].suggested.question : d.review.items[i].original, { skill: d.review.items[i].analysis.skill }); break;
      case 'drop-review': d = draft(c); d.review.items.splice(i, 1); d.finals.splice(i, 1); var ap = {}, us = {}; Object.keys(d.approved).forEach(function (k) { var n = Number(k); if (n < i) ap[n] = d.approved[k]; else if (n > i) ap[n - 1] = d.approved[k]; }); Object.keys(d.useSuggest).forEach(function (k) { var n = Number(k); if (n < i) us[n] = d.useSuggest[k]; else if (n > i) us[n - 1] = d.useSuggest[k]; }); d.approved = ap; d.useSuggest = us; d.review.summary.count = d.review.items.length; d.review.summary.ready = d.review.items.filter(function (r) { return r.analysis.verdict === 'siap'; }).length; if (!d.review.items.length) { d.step = 1; d.review = null; } break;
      case 'commit': commitDraft(c, env, !!b.getAttribute('data-send')); return;
      case 'remedial-murid': { var sid = b.getAttribute('data-student'), who = (c.students || []).filter(function (x) { return x && x.id === sid; })[0], rs = who ? remedialSkillsFor(who) : []; if (!rs.length) break; tUi.draft = null; d = draft(c); d.source = 'bank'; d.skills = rs; d.count = 8; d.targets = [sid]; d.title = t('kelas.bc-remedial-judul', 'Remedial untuk {nama}', { nama: who.name || '' }); d.deadline = T().today(Date.now() + 3 * T().DAY); tUi.tab = 'buat'; break; }
      case 'remedial': tUi.draft = null; d = draft(c); d.source = 'bank'; d.skills = [b.getAttribute('data-skill')].filter(function (k) { return B() && B().SKILLS[k]; }); if (!d.skills.length) d.skills = ['past_tense']; d.count = 8; d.title = b.getAttribute('data-title') || ''; d.deadline = T().today(Date.now() + 3 * T().DAY); tUi.tab = 'buat'; break;
      default: return;
    }
    env.persist(); env.rerender();
  }
  function syncDraftForm(f, d) {
    if (!f) return; var fd = new FormData(f);
    d.title = String(fd.get('title') || '').slice(0, 80); d.count = Number(fd.get('count')) || d.count; d.deadline = String(fd.get('deadline') || ''); d.mode = fd.get('mode') === 'ujian' ? 'ujian' : 'latihan';
    if (f.querySelector && f.querySelector('[name="faceGuard"]')) { d.faceGuard = !!f.querySelector('[name="faceGuard"]').checked; }
    var sk = fd.getAll('skills').slice(0, 3); if (sk.length) d.skills = sk; d.targets = fd.getAll('targets'); d.raw = String(fd.get('raw') || '');
    if (fd.get('q_prompt') != null) d.q_prompt = String(fd.get('q_prompt') || '');
    if (!d.q_opts) d.q_opts = ['', '', '', ''];
    for (var oi = 0; oi < 4; oi++) { if (fd.get('q_opt' + oi) != null) d.q_opts[oi] = String(fd.get('q_opt' + oi) || ''); }
    if (fd.get('q_answer') != null) d.q_answer = Number(fd.get('q_answer'));
  }
  function onTeacherSubmit(e, env) {
    var f = e.target.closest ? e.target.closest('[data-ch-form]') : null; if (!f) return; e.preventDefault();
    var c = env.cls(), d = draft(c); syncDraftForm(f, d);
    if (f.getAttribute('data-ch-form') === 'draft-source') {
      if (!d.skills.length) { env.toast(t('kelas.pilih-satu-skill', 'Pilih minimal satu skill.')); return; }
      if (d.source === 'tulis' && !d.items.length) { env.toast('Tambahkan minimal satu soal.'); return; }
      if (!buildReview(c, d)) { env.toast(d.source === 'impor' ? 'Tidak ada soal yang terbaca. Cek format: pertanyaan | A | B | C | D | kunci' : 'Tidak ada soal untuk ditinjau.'); env.rerender(); return; }
      d.step = 2; env.persist(); env.rerender();
    }
  }
  function onTeacherInput(e, env) {
    var t = e.target, c = env.cls(); if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-ch-select') === 'result') { tUi.resultId = t.value; env.rerender(); return; }
    var d = draft(c), name = t.name;
    if (name === 'title') d.title = t.value;
    else if (name === 'raw') d.raw = t.value;
    else if (name === 'deadline') d.deadline = t.value;
    else if (name === 'mode') d.mode = t.value;
    else if (name === 'faceGuard') d.faceGuard = !!t.checked;
    else if (name === 'q_prompt') d.q_prompt = t.value;
    else if (name && name.indexOf('q_opt') === 0) {
      var oi = Number(name.replace('q_opt', ''));
      if (!d.q_opts) d.q_opts = ['', '', '', ''];
      d.q_opts[oi] = t.value;
    } else if (name === 'q_answer') d.q_answer = Number(t.value);

    var field = t.getAttribute('data-ch-field'); if (!field) return;
    var i = Number(t.getAttribute('data-i')), q = d.finals && d.finals[i]; if (!q) return;
    if (field === 'prompt') q.prompt = t.value; else if (field === 'answer') q.answer = Number(t.value); else if (field === 'opt') q.options[Number(t.getAttribute('data-j'))] = t.value;
  }

  root.FiezelClassHub = { mountStudent: mountStudent, unmountStudent: unmountStudent, renderStudent: renderStudent, openAssignment: openAssignment, setClassCode: setClassCode, _setClassCode: setClassCode, mountTeacher: mountTeacher, SUB_KEY: SUB_KEY, _teacherUi: function () { return tUi; }, _studentUi: ui, _focusEvents: function () { return focusBound; }, PASS_KEY: PASS_KEY, _passport: { record: passportRecord, of: passportOf, all: passport } };
})(typeof window !== 'undefined' ? window : null);
