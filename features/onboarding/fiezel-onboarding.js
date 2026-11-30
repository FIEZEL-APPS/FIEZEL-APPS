/**
 * FIEZEL — pemilih bahasa pertama + onboarding enam langkah (Step 1-6). Splash hidup
 * terpisah di `fiezel-splash.js`. Pemilih bahasa bukan langkah profil: ia muncul sebelum
 * Step 1 hanya pada onboarding pertama, lalu pilihan disimpan. Step 2-6 mengikuti Step 1-5 pada
 * `FIEZEL_Complete_Design_Specification.pdf` bagian 3; Step 1 adalah tambahan m025-117.
 *
 * m025-78: dibangun ulang dari nol mengikuti spesifikasi lengkap, menggantikan versi m025-77
 * yang mengikuti sheet PDF berbeda (IELTS/TOEFL, tes panjang sebagai satu-satunya jalan).
 * Salinan teks di sini diambil sedekat mungkin dari spesifikasi. Empat tempat TIDAK diikuti
 * persis, dan bedanya ditulis terbuka karena setiap penyimpangan dari spesifikasi harus
 * bisa dijelaskan, bukan disembunyikan di balik tampilan yang meyakinkan:
 *
 * 1. GOAL SELECTION memakai profil tujuan ASLI aplikasi (Sekolah/IT/Beasiswa/Fondasi
 *    IELTS-TOEFL dari `FiezelPersonalJourney`), bukan "Travel/Work/Fun" seperti di
 *    spesifikasi. Tiga kategori itu tidak berkaitan dengan apa pun di produk - menampilkannya
 *    berarti mengumpulkan pilihan yang tidak akan pernah dipakai. Profil asli sudah py
 *    prasyarat kemampuan yang benar-benar dipakai R2-R4.
 * 2. LEVEL REVEAL adalah SELF-REPORT, bukan hasil pengukuran. Spesifikasi memintanya tampil
 *    "after goal select" tanpa menjelaskan dari mana angkanya - produk ini tidak punya cara
 *    menaksir level sebelum ada bukti jawaban. Karena itu diberi label eksplisit "perkiraan
 *    awal", disimpan terpisah dari `state.level` (yang hanya diisi tes penempatan asli), dan
 *    boleh dilewati.
 * 3. PLACEMENT TEST mengarah ke tes 25 soal yang sungguhan ada di produk, bukan "4-5
 *    pertanyaan cepat" seperti di spesifikasi. Membangun mesin kuis terpisah yang lebih
 *    ringan adalah fitur baru sendiri, bukan pekerjaan desain ulang - jumlah soal yang
 *    sebenarnya karena itu dituliskan di kartu, sama seperti m025-77.
 * 4. SCHEDULE SETUP tidak memasang pemilih hari/jam. FIEZEL belum punya jadwal yang diatur
 *    pengguna: pengingatnya dipilih mesin ALRS dari bukti belajar. Memasang pemilih yang
 *    tidak tersambung ke apa pun hanya akan menjadi tombol palsu - alasan yang sama yang
 *    sudah dipegang sejak m025-77. Pertanyaan spesifikasi "Kapan kamu ingin belajar?"
 *    dijawab jujur: dengan cara ALRS sebenarnya bekerja.
 *
 * m028-maskot OWNER: maskot PAW yang bergerak kembali ke perkenalan, ala Duolingo - satu
 * wajah besar di kepala tiap panel dengan pose yang MENJELASKAN langkahnya (bukan pose acak),
 * menggantikan lambang statis m025-80 yang terbukti bisa lahir kosong karena menunggu
 * lucide.min.js. Peta posenya:
 *
 *   Langkah 1 nama        -> greeting   (melambai sekali, lalu tenang)
 *   Langkah 2 slide 1     -> lesson-start (jatuh ke curious; isi latihan: menengok ke pilihan)
 *   Langkah 2 slide 2     -> listening  (suara neural: headphone + not + groove)
 *   Langkah 3 tanpa tujuan-> curious ; setelah tujuan dipilih -> observing (jatuh ke thinking)
 *   Langkah 4 tes         -> encouraging (varian menunjuk ke CTA tes; kelas is-pointing)
 *   Langkah 5 pengingat   -> calm       (jatuh ke sleepy; pose paling tenang, bukan ramai)
 *   Langkah 6 ringkasan   -> celebrating lalu MENETAP proud
 *
 * Fase 6 desain-ulang PAW (spesifikasi 11-splash-onboarding.md §2.2-§2.3): maskotnya bukan
 * lagi potret per langkah melainkan PENDAMPING - ia menatap apa yang murid tatap (lookAt ke
 * elemen kunci tiap langkah), bereaksi kecil pada apa yang murid lakukan (ketikan nama,
 * ketukan tujuan, chip level - dijeda ≥1,2 dtk antar-reaksi, selalu kembali ke pose dasar
 * langkahnya), menunjuk CTA tes penempatan dengan pose encouraging, dan menanggapi "Lewati"
 * dengan calm - TIDAK PERNAH sedih, melewati adalah jalan yang sah (audit 02 §2). Di ujung,
 * penyelesaian menyerahkan tongkat: PAW menyusut ke sudut dok gelembung pembimbing (§2.3)
 * dan memancarkan event 'fiezel-onboarding-paw-handoff' supaya kelahiran gelembung bisa
 * menyambungnya - kontrak eventnya didokumentasikan di emitHandoff() di bawah.
 *
 * Maskotnya adalah komponen yang sudah ada (features/mascot, <fiezel-mascot>); berkas ini
 * tidak menggambar maskot sendiri dan tidak menambah state baru ke sistem gerak. Nama state
 * baru (lesson-start, calm, excited, pointing, welcoming, welcome-back) ditulis sebagai NIAT
 * lewat MASCOT_CHAIN: begitu rig Direction C mendaratkan statenya, niat itu otomatis dipakai;
 * sebelum itu, penggantinya adalah state yang komponen benar-benar punya hari ini.
 *
 * m025-117 OWNER: "saat masuk tanya dulu nama mereka di onboarding (WAJIB)". Step 1 sekarang
 * menanyakan nama murid, dan nama itulah satu-satunya sumber sapaan di seluruh aplikasi -
 * tidak ada lagi nama yang dipaku di kode sebagai nilai bawaan. Langkah ini adalah SATU-
 * SATUNYA langkah yang tidak punya "Lewati", dan penyimpangan dari batas nomor 1 di bawah
 * itu ditulis di sini secara terbuka, bukan disembunyikan:
 *
 *   - Yang dijaga batas nomor 1 adalah "tidak ada jalan buntu", bukan "setiap langkah bisa
 *     dilewati". Step 1 tetap punya jalan keluar dan jalan keluarnya satu ketukan: isi nama,
 *     tekan Lanjut. Tombolnya menyala begitu ada satu huruf.
 *   - Melewatinya akan memaksa aplikasi kembali punya nama cadangan yang dipaku di kode -
 *     persis keadaan yang sedang diperbaiki, dan keadaan yang membuat murid lain disapa
 *     dengan nama orang lain.
 *   - Kalau murid menutup aplikasi di sini, perkenalan TIDAK ditandai selesai, jadi
 *     pertanyaannya datang lagi - bukan mengunci aplikasi selamanya.
 *
 * Tiga batas yang dijaga, sama seperti splash dan dengan alasan yang sama:
 *
 * 1. TIDAK PERNAH MENGURUNG. Tombol "Lewati" di kanan atas ada di setiap langkah kecuali
 *    Step 1 (lihat catatan m025-117 di atas) dan mengakhiri seluruh perkenalan (bukan hanya
 *    satu langkah) - gerbang notifikasi ada di bawah lapisan ini dan notifikasi wajib di
 *    produk ini. Langkah dengan aksi berat (pilih tujuan, tes penempatan) JUGA mendapat
 *    "Lewati langkah ini" supaya menunda satu langkah tidak memaksa mengakhiri semuanya.
 * 2. SEKALI SAJA, bukan sekali sehari. Sapaan yang terus datang berubah jadi penghalang.
 * 3. TIDAK MENYENTUH KEADAAN APLIKASI SENDIRI. Modul ini hanya membaca modul murni sejenis
 *    (`env.FiezelPersonalJourney`) dan memanggil balik
 *    (`onGoal`, `onPlacement`, `onFinish`) yang diberikan pemanggil, sehingga bisa diuji
 *    tanpa aplikasi dan tidak bisa diam-diam merusak state belajar.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.FiezelOnboarding = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // AI-02 F01: naskah murid diambil dari lapisan i18n (copy-id-feat-b.js). Di browser
  // runtime-nya dimuat lebih dulu (index.html); di Node (onboarding-test me-require modul
  // ini langsung) modul memuatnya sendiri supaya markup render tetap byte-identik.
  // Sebagian titik pakai MASIH literal: berada di zona yang dibekukan gerbang emas per
  // chunk (lihat impl/handoff/W2-FEAT-B.md) dan menunggu regenerasi baseline.
  var I18N = (typeof globalThis !== 'undefined' && globalThis.FiezelI18n) || null;
  if (!I18N && typeof require === 'function') {
    try {
      I18N = require('../i18n/fiezel-i18n.js');
      require('../i18n/copy-id-feat-b.js');
    } catch (loadError) { I18N = null; }
  }
  var EN_OB_FALLBACK = {
    'onboarding.ja-opt-learn-title': 'Need Furigana',
    'onboarding.ja-opt-fluent-title': 'Kana Fluent',
    'onboarding.ja-meaning-go': 'go',
    'guru.soal-count': 'questions',
    'onboarding.checking': 'Checking...',
    'social.error-handle-taken': 'That username is already taken — try a different variation.',
    'uname.checking': 'Checking username availability...',
    'uname.available': '@{handle} is available and ready to use!',
    'uname.try-suggestions': 'Available for you:'
  };
  function T(key, params, fallback) {
    if (typeof params === 'string' && fallback === undefined) {
      fallback = params;
      params = undefined;
    }
    if (I18N && typeof I18N.t === 'function') {
      var res = I18N.t(key, params, fallback);
      if (res && res !== key) return res;
    }
    try {
      var cur = I18N && typeof I18N.getLocale === 'function' ? I18N.getLocale() : 'id';
      if (cur && cur !== 'id' && EN_OB_FALLBACK[key]) return EN_OB_FALLBACK[key];
    } catch (_) {}
    return fallback !== undefined ? fallback : String(key);
  }

  var STORAGE_KEY = 'fiezel-onboarding-v1';

  // Kerangka CEFR standar (bagian 2 spesifikasi: "CEFR Leveling: A1 hingga B2, dan beyond").
  // Aplikasi sendiri memakai enam tingkat ini (lihat LEVELS di app.js); didaftarkan di sini
  // apa adanya karena ini standar eksternal, bukan logika produk yang bisa berubah diam-diam.
  var CEFR_LEVELS = Object.freeze(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
  var JLPT_LEVELS = Object.freeze(['N5', 'N4', 'N3', 'N2', 'N1']);

  // Langkah terakhir (ringkasan). Ditulis sekali supaya penjepit di goStep() dan pemeriksaan
  // "sudah di ujung" pada tombol lewati-langkah tidak bisa menyimpang satu sama lain -
  // ketidaksamaan itulah yang membuat tombol di langkah terakhir mati diam-diam.
  var LAST_STEP = 6;
  // Pemilih bahasa adalah gerbang pra-langkah, bukan bagian dari enam langkah profil.
  // Nilai 0 membuat stepper tetap jujur (Step 1 masih nama) dan menghindari pergeseran
  // kontrak placement/summary yang sudah dipakai aplikasi serta gate regresi.
  var LANGUAGE_STEP = 0;
  // Step 1 (m025-117): nama murid. Langkah wajib, dan satu-satunya langkah tanpa "Lewati".
  var NAME_STEP = 1;
  // Langkah tes penempatan. Tombol utamanya BUKAN "Lanjut" melainkan "Mulai tes penempatan",
  // jadi nomornya harus punya nama - angka lepas di dalam bind() adalah persis yang patah
  // ketika penomoran bergeser.
  var PLACEMENT_STEP = 4;
  /* m025-367 OWNER: "pilihan kursus apa yang ingin dipelajari murid, langsung muncul
     pilihannya di onboarding — Bahasa Jepang dan Bahasa Inggris". Nomornya 7 karena nomor
     langkah adalah IDENTITAS (dipakai paint, data-ob-step, dan gate regresi), bukan urutan;
     urutannya milik LEAN_SEQUENCE/FULL_SEQUENCE di bawah. */
  // SVG Flags untuk konsistensi visual lintas platform (khususnya Windows yang tidak
  // merender emoji bendera negara melainkan huruf regional indicator 'ID' / 'TH').
  var FLAG_ID = '<svg class="fiezel-flag-svg" viewBox="0 0 36 24" width="36" height="24" aria-hidden="true" focusable="false">'
    + '<rect width="36" height="12" fill="#E70011"/>'
    + '<rect y="12" width="36" height="12" fill="#FFFFFF"/>'
    + '</svg>';

  var FLAG_TH = '<svg class="fiezel-flag-svg" viewBox="0 0 36 24" width="36" height="24" aria-hidden="true" focusable="false">'
    + '<rect width="36" height="24" fill="#A51931"/>'
    + '<rect y="4" width="36" height="16" fill="#FFFFFF"/>'
    + '<rect y="8" width="36" height="8" fill="#2D2A4A"/>'
    + '</svg>';

  var FLAG_EN = '<svg class="fiezel-flag-svg" viewBox="0 0 60 40" width="36" height="24" aria-hidden="true" focusable="false">'
    + '<clipPath id="fz-flag-en"><rect width="60" height="40"/></clipPath>'
    + '<g clip-path="url(#fz-flag-en)">'
    + '<path d="M0 0v40h60V0z" fill="#012169"/>'
    + '<path d="M0 0l60 40m0-40L0 40" stroke="#fff" stroke-width="6.67"/>'
    + '<path d="M0 0l60 40m0-40L0 40" stroke="#c8102e" stroke-width="4.44"/>'
    + '<path d="M30 0v40M0 20h60" stroke="#fff" stroke-width="11.11"/>'
    + '<path d="M30 0v40M0 20h60" stroke="#c8102e" stroke-width="6.67"/>'
    + '</g></svg>';

  var FLAG_JA = '<svg class="fiezel-flag-svg" viewBox="0 0 36 24" width="36" height="24" aria-hidden="true" focusable="false">'
    + '<rect width="36" height="24" fill="#FFFFFF"/>'
    + '<circle cx="18" cy="12" r="7.2" fill="#BC002D"/>'
    + '</svg>';

  var FLAG_MS = '<svg class="fiezel-flag-svg" viewBox="0 0 36 24" width="36" height="24" aria-hidden="true" focusable="false">'
    + '<rect width="36" height="24" fill="#FFFFFF"/>'
    + '<path d="M0 0h36v2H0zm0 4h36v2H0zm0 4h36v2H0zm0 4h36v2H0zm0 4h36v2H0zm0 4h36v2H0z" fill="#CC0001"/>'
    + '<rect width="18" height="14" fill="#010066"/>'
    + '<circle cx="7.6" cy="7" r="4.2" fill="#FFCC00"/>'
    + '<circle cx="8.8" cy="7" r="3.4" fill="#010066"/>'
    + '<circle cx="12.2" cy="7" r="1.9" fill="#FFCC00"/>'
    + '</svg>';

  var FLAG_VI = '<svg class="fiezel-flag-svg" viewBox="0 0 36 24" width="36" height="24" aria-hidden="true" focusable="false">'
    + '<rect width="36" height="24" fill="#DA251D"/>'
    + '<polygon points="18,5 19.8,10.5 25.6,10.5 20.9,13.9 22.7,19.4 18,16 13.3,19.4 15.1,13.9 10.4,10.5 16.2,10.5" fill="#FFFF00"/>'
    + '</svg>';

  var FLAG_FIL = '<svg class="fiezel-flag-svg" viewBox="0 0 36 24" width="36" height="24" aria-hidden="true" focusable="false">'
    + '<rect width="36" height="12" fill="#0038A8"/>'
    + '<rect y="12" width="36" height="12" fill="#CE1126"/>'
    + '<polygon points="0,0 16,12 0,24" fill="#FFFFFF"/>'
    + '<circle cx="5.6" cy="12" r="2.2" fill="#FCD116"/>'
    + '</svg>';

  var FLAG_KM = '<svg class="fiezel-flag-svg" viewBox="0 0 36 24" width="36" height="24" aria-hidden="true" focusable="false">'
    + '<rect width="36" height="24" fill="#032EA1"/>'
    + '<rect y="6" width="36" height="12" fill="#E00025"/>'
    + '<path d="M12 15h12v-2.5h-2V10.5h-2V8.8h-4v1.7h-2v2h-2z" fill="#FFFFFF"/>'
    + '</svg>';

  var FLAG_RU = '<svg class="fiezel-flag-svg" viewBox="0 0 36 24" width="36" height="24" aria-hidden="true" focusable="false">'
    + '<rect width="36" height="8" fill="#FFFFFF"/>'
    + '<rect y="8" width="36" height="8" fill="#0039A6"/>'
    + '<rect y="16" width="36" height="8" fill="#D52B1E"/>'
    + '</svg>';

  var FLAG_ZH = '<svg class="fiezel-flag-svg" viewBox="0 0 60 40" width="36" height="24" aria-hidden="true" focusable="false">'
    + '<rect width="60" height="40" fill="#DE2910"/>'
    + '<path d="M10 6l2.35 7.23-6.15-4.47h7.6L7.65 13.23z" fill="#FFDE00"/>'
    + '<circle cx="20" cy="4" r="1.5" fill="#FFDE00"/>'
    + '<circle cx="24" cy="8" r="1.5" fill="#FFDE00"/>'
    + '<circle cx="24" cy="14" r="1.5" fill="#FFDE00"/>'
    + '<circle cx="20" cy="18" r="1.5" fill="#FFDE00"/>'
    + '</svg>';

  var COURSE_STEP = 7;
  var COURSES = Object.freeze([
    Object.freeze({ id: 'en', flag: FLAG_EN, titleKey: 'onboarding.course-en', descKey: 'onboarding.course-en-sub' }),
    Object.freeze({ id: 'ja', flag: FLAG_JA, titleKey: 'onboarding.course-ja', descKey: 'onboarding.course-ja-sub' }),
    Object.freeze({ id: 'zh', flag: FLAG_ZH, titleKey: 'onboarding.course-zh', descKey: 'onboarding.course-zh-sub' })
  ]);
  function normalizeCourse(v) { return v === 'ja' || v === 'en' || v === 'zh' ? v : ''; }
  var HSK_LEVELS = Object.freeze(['HSK 1', 'HSK 2', 'HSK 3', 'HSK 4', 'HSK 5', 'HSK 6']);
  var PLACEMENT_TIERS = Object.freeze([
    Object.freeze({ id: 'easy', labelKey: 'onboarding.tier-easy', descKey: 'onboarding.tier-easy-desc', soal: 12 }),
    Object.freeze({ id: 'normal', labelKey: 'onboarding.tier-normal', descKey: 'onboarding.tier-normal-desc', soal: 15 }),
    Object.freeze({ id: 'hard', labelKey: 'onboarding.tier-hard', descKey: 'onboarding.tier-hard-desc', soal: 18 })
  ]);
  function normalizePlacementTier(v) { return v === 'easy' || v === 'normal' || v === 'hard' ? v : 'normal'; }
  function storedPlacementTier(env) { var r = readRecord(env); return normalizePlacementTier(r && r.placementTier); }

  /* m025-246 — PERKENALAN RINGKAS (<=3 LAYAR).
     ==========================================================================
     OWNER: "Alur masuk: Splash (cold saja) -> perkenalan <=3 layar ->
     placement-lite 8-12 soal -> soal pertama <60 detik."

     Perkenalan lama enam langkah: nama, karosel dua slide, tujuan+level,
     penempatan, jadwal, ringkasan. Dihitung sebagai LAYAR yang harus ditekan
     murid, itu tujuh ketukan sebelum satu soal pun muncul.

     Yang tersisa tiga, dan alasan tiap pemotongan disebut, bukan disimpulkan:
       1  nama + peran  - WAJIB, tanpa nama Home menyapa dengan sapaan netral
                          selamanya (m025-117), dan peran memutuskan murid/guru.
       3  tujuan + level- yang mengisi model murid sebelum soal pertama.
       4  penempatan    - pintu ke placement-lite. Ini ujung perkenalan.
     Yang dipotong:
       2  karosel       - dua slide iklan fitur, nol masukan dari murid. Fitur
                          yang sama diperkenalkan tur menu, di dalam aplikasi,
                          saat murid sudah punya alasan memedulikannya.
       5  jadwal        - pengingat sudah punya undangannya sendiri di UJUNG alur
                          (startNotificationInvitation), jadi langkah ini
                          menanyakan hal yang sama dua kali.
       6  ringkasan     - layar yang mengulang apa yang baru saja diketik murid.
                          Ringkasan yang berguna ada di UJUNG SESI, bukan sebelum
                          sesi pertama - dan itu memang ditambahkan di gelombang
                          yang sama (ringkasan akhir sesi).

     Pemilih bahasa (LANGUAGE_STEP = 0) TIDAK dihitung sebagai salah satu dari
     tiga layar, dan itu bukan akal-akalan angka: ia sudah dideklarasikan sebagai
     gerbang pra-langkah sejak dibuat (lihat komentar LANGUAGE_STEP di atas), ia
     hanya muncul untuk perangkat yang bahasanya belum pernah ditentukan, dan ia
     satu ketukan. Menghapusnya akan membuat murid Thai membaca seluruh
     perkenalan dalam bahasa Indonesia.

     Langkah yang dipotong TIDAK dihapus dari berkas ini - markup dan
     penanganannya tetap utuh, dan urutan enam langkah lama kembali seluruhnya
     begitu bendera `leanIntro` dimatikan. */
  var UX_OB_FALLBACK = { leanIntro: true };
  function uxOn(flag) {
    try {
      var api = (typeof globalThis !== 'undefined' && globalThis.FiezelUX) || null;
      if (api && typeof api.on === 'function') return api.on(flag) === true;
    } catch (_) {}
    if (typeof require === 'function' && typeof module === 'object') {
      try { return require('../../fiezel-ux-flags.js').on(flag) === true; } catch (_) {}
    }
    return UX_OB_FALLBACK[flag] === true;
  }
  /* m025-367: langkah kursus berdiri tepat sesudah nama — kursus yang dipilih menentukan
     bank soal tes penempatan, jadi ia harus sudah pasti sebelum tujuan dan tes. */
  var LEAN_SEQUENCE = Object.freeze([NAME_STEP, COURSE_STEP, 3, PLACEMENT_STEP]);
  var FULL_SEQUENCE = Object.freeze([1, COURSE_STEP, 2, 3, 4, 5, 6]);
  /** Urutan langkah yang berlaku. Dibaca saat show() dipanggil, bukan saat modul
   *  dievaluasi: bendera bisa mendarat setelah berkas ini diurai. */
  function stepSequence() { return uxOn('leanIntro') ? LEAN_SEQUENCE : FULL_SEQUENCE; }
  // Cukup panjang untuk nama panggilan apa pun, cukup pendek untuk muat di sapaan Home
  // tanpa memotong barisnya. Nama yang lebih panjang dipotong, bukan ditolak - menolak
  // masukan yang wajar hanya membuat langkah wajib terasa seperti dinding.
  var NAME_MAX = 24;

  /**
   * Nama yang bisa dipakai aplikasi, atau string kosong bila belum ada yang bisa dipakai.
   *
   * Yang dibuang di sini bukan "karakter yang tidak disukai" melainkan hal-hal yang membuat
   * sapaan rusak: karakter kendali, kurung sudut (nama masuk ke markup lewat escapeHtml,
   * tetapi juga ke title dokumen dan notifikasi), dan spasi berlebih. Huruf beraksen, tanda
   * kutip pada nama seperti O'Neil, dan tanda hubung sengaja DIBIARKAN - itu nama orang.
   */
  function normalizeName(value) {
    var raw = String(value == null ? '' : value);
    var clean = '';
    for (var i = 0; i < raw.length; i++) {
      var code = raw.charCodeAt(i);
      var ch = raw.charAt(i);
      if (code < 32 || code === 127) { clean += ' '; continue; }
      if (ch === '<' || ch === '>') continue;
      clean += ch;
    }
    return clean.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
  }

  // Dua slide, dan JUMLAHNYA yang menentukan pose maskot per slide (lihat MASCOT_SLIDES).
  // `paw` adalah state maskot yang dimaksudkan untuk slide itu - bukan nama ikon lagi.
  var CAROUSEL_SLIDES = Object.freeze([
    Object.freeze({
      paw: 'lesson-start',
      titleKey: 'onboarding.carousel-title',
      bodyKey: 'onboarding.carousel-1-body',
      items: Object.freeze([
        { icon: 'vocab', labelKey: 'onboarding.carousel-vocab' },
        { icon: 'grammar', labelKey: 'onboarding.carousel-grammar' }
      ])
    }),
    Object.freeze({
      paw: 'listening',
      titleKey: 'onboarding.carousel-title',
      bodyKey: 'onboarding.carousel-2-body',
      items: Object.freeze([
        { icon: 'reading', labelKey: 'onboarding.carousel-reading' },
        { icon: 'listening', labelKey: 'onboarding.carousel-listening' }
      ])
    })
  ]);

  function prefersReducedMotion(env) {
    try {
      return !!(env && env.matchMedia && env.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (_) { return false; }
  }

  // Peran pengguna: 'murid' (bawaan) atau 'guru'. Sejak m025-367 perannya dipilih di layar
  // masuk (features/auth/fiezel-auth-screen.js), bukan di sini; catatan lama tetap dibaca.
  var ROLES = ['murid', 'guru'];
  function normalizeRole(v) { v = String(v || '').toLowerCase(); return ROLES.indexOf(v) === -1 ? 'murid' : v; }
  function storedRole(env) { var r = readRecord(env); return normalizeRole(r && r.role); }
  function readRecord(env) {
    try {
      var store = env && env.localStorage;
      if (!store || typeof store.getItem !== 'function') return null;
      var raw = JSON.parse(String(store.getItem(STORAGE_KEY) || 'null'));
      return raw && typeof raw === 'object' ? raw : null;
    } catch (_) { return null; }
  }

  /** Nama yang tercatat pada perkenalan sebelumnya, atau '' bila belum pernah ada. */
  function storedName(env) {
    var record = readRecord(env);
    return normalizeName(record && record.name);
  }

  function normalizeLocale(value) {
    var locale = String(value || '');
    var supported = I18N && Array.isArray(I18N.SUPPORTED) ? I18N.SUPPORTED : ['id', 'th', 'en', 'vi', 'ms', 'fil', 'ja', 'km', 'ru'];
    return supported.indexOf(locale) >= 0 ? locale : '';
  }

  /** Locale yang sudah dipilih pada popup pertama, atau '' bila popup belum pernah dijawab. */
  function storedLocale(env) {
    var record = readRecord(env);
    return normalizeLocale(record && record.locale);
  }

  /** Kursus yang dipilih di langkah kursus (m025-367), atau '' bila belum pernah dipilih. */
  function storedCourse(env) {
    var record = readRecord(env);
    return normalizeCourse(record && record.course);
  }

  function sanitizeSchProfile(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var g = Number(raw.grade);
    var by = Number(raw.birthYear);
    var bm = Number(raw.birthMonth);
    return {
      grade: (g === 11 || g === 12) ? g : 10,
      birthYear: (isFinite(by) && by >= 2003 && by <= 2015) ? Math.floor(by) : null,
      birthMonth: (isFinite(bm) && bm >= 1 && bm <= 12) ? Math.floor(bm) : null
    };
  }

  function storedScholarshipProfile(env) {
    var record = readRecord(env);
    return sanitizeSchProfile(record && record.scholarshipProfile);
  }

  /** Kode kelas yang dimasukkan murid, atau '' bila tidak ada. */
  function storedClassCode(env) {
    var record = readRecord(env);
    return String((record && record.classCode) || '');
  }

  /**
   * Simpan segera setelah pilihan diketuk. `done` tidak diubah: memuat ulang sesudah memilih
   * bahasa harus melanjutkan ke nama, bukan mengulang popup dan bukan menandai onboarding selesai.
   */
  function markLocaleSelected(env, locale) {
    try {
      var store = env && env.localStorage;
      if (!store || typeof store.setItem !== 'function') return '';
      var selected = normalizeLocale(locale);
      if (!selected) return '';
      var previous = readRecord(env) || {};
      previous.locale = selected;
      store.setItem(STORAGE_KEY, JSON.stringify(previous));
      return selected;
    } catch (_) { return ''; }
  }

  /** Sudah pernah selesai ATAU pernah dilewati. Keduanya berarti jangan menghadang lagi. */
  function completed(env) {
    var record = readRecord(env);
    return !!(record && record.done === true);
  }

  /**
   * m025-117: murid yang menyelesaikan perkenalan SEBELUM rilis ini tidak pernah ditanya
   * namanya. Mereka tidak boleh dipaksa mengulang seluruh perkenalan hanya untuk satu
   * pertanyaan - dan juga tidak boleh dibiarkan disapa dengan nama orang lain. Jawabannya
   * ada di show(env,{nameOnly:true}): satu langkah saja, lalu selesai.
   */
  function needsName(env) {
    return !storedName(env);
  }

  function markCompleted(env, detail) {
    try {
      var store = env && env.localStorage;
      if (!store || typeof store.setItem !== 'function') return;
      var previous = readRecord(env) || {};
      var name = normalizeName((detail && detail.name) || previous.name);
      var course = normalizeCourse((detail && detail.course) || previous.course);
      var kanaPref = String((detail && detail.kanaPreference) || previous.kanaPreference || 'learning');
      var furi = detail && typeof detail.furigana === 'boolean' ? detail.furigana : (previous.furigana !== false);
      var pinyin = detail && typeof detail.pinyin === 'boolean' ? detail.pinyin : (previous.pinyin !== false);
      var placementTier = normalizePlacementTier((detail && detail.placementTier) || previous.placementTier);
      var goalVal = String((detail && detail.goal) || previous.goal || '');
      var schProf = sanitizeSchProfile((detail && detail.scholarshipProfile) || previous.scholarshipProfile);
      store.setItem(STORAGE_KEY, JSON.stringify({
        done: true,
        at: Number(detail && detail.at) || 0,
        via: String((detail && detail.via) || 'finish'),
        locale: normalizeLocale((detail && detail.locale) || previous.locale),
        name: name,
        goal: goalVal,
        level: String((detail && detail.level) || ''),
        role: normalizeRole((detail && detail.role) || previous.role),
        classCode: String((detail && detail.classCode) || previous.classCode || ''),
        course: course,
        kanaPreference: kanaPref,
        furigana: furi,
        pinyin: pinyin,
        placementTier: placementTier,
        scholarshipProfile: schProf
      }));
      if ((goalVal === 'scholarship' || schProf) && env && env.FiezelScholarshipRadar && typeof env.FiezelScholarshipRadar.syncFromOnboarding === 'function') {
        try {
          env.FiezelScholarshipRadar.syncFromOnboarding({
            goal: goalVal,
            course: course,
            scholarshipProfile: schProf
          }, store);
        } catch (_) {}
      }
      if (course === 'ja') {
        try {
          var jaDisp = {};
          try { jaDisp = JSON.parse(store.getItem('fiezel-ja-display-v1') || '{}') || {}; } catch(_) {}
          jaDisp.furigana = furi;
          store.setItem('fiezel-ja-display-v1', JSON.stringify(jaDisp));
          if (env && env.FiezelJaUi && typeof env.FiezelJaUi.applyPrefs === 'function') {
            env.FiezelJaUi.applyPrefs();
          }
        } catch(_) {}
      }
      if (course === 'zh') {
        try {
          store.setItem('fz_zh_pinyin', pinyin ? '1' : '0');
        } catch(_) {}
      }
    } catch (_) { /* penyimpanan penuh tidak boleh mengurung murid di onboarding */ }
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  /** Daftar tujuan belajar ASLI aplikasi, dibaca dari FiezelPersonalJourney bila tersedia. */
  function goalOptions(env) {
    var journey = env && env.FiezelPersonalJourney;
    if (!journey || typeof journey.buildGoalProfile !== 'function' || !Array.isArray(journey.GOAL_IDS)) return [];
    return journey.GOAL_IDS.map(function (id) {
      var profile = journey.buildGoalProfile(id);
      return { id: profile.id, label: profile.label, description: (profile.prerequisites || []).join(' · ') };
    });
  }

  function dots(count, active) {
    var out = '';
    for (var i = 0; i < count; i++) out += '<span class="fiezel-dot' + (i === active ? ' is-active' : '') + '"></span>';
    return '<div class="fiezel-dots" aria-hidden="true">' + out + '</div>';
  }

  // -------------------------------------------------------------------------------------
  // m028 (rebrand "Warm Paper, Bright Mind"): tiga hiasan kepala yang BUKAN kontrol.
  //
  // Tidak ada langkah baru, tidak ada data baru, tidak ada cabang logika baru. Yang
  // ditambahkan hanya jawaban atas tiga pertanyaan yang selalu ditanyakan murid di layar
  // perkenalan mana pun: aplikasi apa ini, saya di langkah berapa dari berapa, dan siapa
  // yang sedang bicara. Sebelum ini ketiganya tidak dijawab sama sekali.
  // -------------------------------------------------------------------------------------

  // Nama langkah untuk breadcrumb stepper. Urutannya WAJIB mengikuti step 1..LAST_STEP di
  // render() - kalau suatu hari langkah ditambah, daftar ini yang pertama harus ikut.
  var STEP_LABEL_KEYS = [
    'onboarding.step-name', 'onboarding.step-intro', 'onboarding.step-goal',
    'onboarding.step-level', 'onboarding.step-reminder', 'onboarding.step-done',
    'onboarding.step-course'
  ];

  function stepLabels() {
    return STEP_LABEL_KEYS.map(function (key) { return T(key); });
  }

  /* Kontur topografi identik dengan auth login live (fiezel-auth-screen.js). */
  var TOPO = 'M121 120C122 123 118 128 115 131C112 133 106 134 102 134C98 135 94 136 90 135C85 135 76 135 74 132C72 130 77 124 77 120C78 116 77 113 79 110C81 107 84 103 88 102C92 101 100 101 103 103C107 104 107 109 110 112C113 115 121 117 121 120Z|M146 120C147 126 140 137 134 141C127 146 116 144 107 147C98 149 90 155 82 155C73 154 59 149 55 143C52 137 57 127 58 120C59 113 59 107 63 101C66 95 72 83 80 81C88 79 101 86 109 89C117 93 120 98 127 103C133 108 145 114 146 120Z|M171 120C172 131 164 146 154 153C144 159 126 154 112 159C98 163 83 180 71 179C59 178 45 162 39 152C33 142 35 130 35 120C36 110 38 101 44 91C50 80 59 60 70 58C82 56 100 73 113 78C126 84 139 83 149 90C159 97 171 109 171 120Z|M197 120C197 135 188 156 175 165C161 173 137 166 118 173C99 180 75 210 60 208C44 205 33 175 25 161C16 146 10 134 9 120C9 106 14 93 22 78C31 64 44 35 60 34C76 32 98 61 118 68C137 75 163 66 177 74C190 83 198 105 197 120Z|M225 120C223 140 209 163 193 175C177 187 151 183 126 193C102 203 67 240 48 236C28 232 21 188 10 169C-1 150 -16 138 -19 120C-21 102 -16 81 -4 63C7 45 30 13 51 12C72 11 97 47 123 55C149 62 190 46 207 57C224 68 228 100 225 120Z|M257 120C252 144 228 167 208 183C188 200 167 209 138 221C110 234 62 268 37 261C13 254 6 203 -8 179C-22 156 -42 142 -47 120C-52 98 -53 65 -38 44C-23 23 16 -3 44 -4C73 -6 99 28 131 35C163 43 217 26 238 40C259 54 262 96 257 120Z|M292 120C284 148 243 167 220 190C197 214 186 244 154 259C122 274 60 291 29 280C-1 269 -14 219 -31 192C-49 166 -69 148 -76 120C-84 92 -97 44 -77 22C-58 -1 4 -11 40 -14C77 -16 105 1 143 7C181 13 242 5 266 23C291 42 299 92 292 120Z|M328 120C318 152 259 167 233 197C207 228 208 289 173 305C138 320 63 309 24 293C-15 277 -38 237 -60 208C-82 180 -98 155 -108 120C-118 85 -144 21 -120 -2C-96 -26 -8 -14 38 -19C85 -24 116 -35 159 -30C201 -26 265 -17 293 8C321 34 338 88 328 120Z|M349 70C349 73 346 76 344 78C341 80 338 79 334 81C331 82 325 88 323 88C320 87 319 80 318 77C316 74 314 73 313 70C313 67 313 64 315 61C316 59 320 54 323 54C326 54 330 60 334 61C338 62 344 59 347 60C350 62 350 67 349 70Z|M371 70C369 76 361 80 356 85C351 89 348 93 341 96C334 100 321 108 315 106C309 104 308 90 305 84C302 78 296 76 295 70C293 64 291 55 295 50C298 45 310 40 318 40C325 40 330 48 339 49C347 51 361 46 366 49C372 53 372 64 371 70Z|M395 70C392 79 374 82 367 91C359 99 360 114 351 119C341 124 319 125 309 121C299 116 295 102 289 93C283 85 278 80 275 70C272 60 263 42 269 36C276 29 301 31 314 30C326 30 334 30 346 32C358 33 378 32 386 38C394 45 398 61 395 70Z|M422 70C417 82 389 84 379 98C369 111 376 144 363 150C351 156 319 141 304 134C288 126 277 116 268 105C259 94 255 84 250 70C245 56 230 27 240 19C250 11 291 25 310 23C330 21 340 5 357 6C373 7 397 15 408 26C418 37 427 58 422 70Z|M446 70C440 86 408 89 397 108C386 127 393 177 377 183C361 189 321 156 299 145C277 134 259 130 245 118C232 106 223 89 218 70C212 51 198 13 213 3C227 -6 280 18 307 14C333 9 349 -24 369 -24C390 -24 417 -2 430 13C442 29 451 54 446 70Z|M315 300C315 302 312 303 311 306C309 309 309 315 306 315C304 316 299 312 296 310C293 309 290 309 288 307C286 305 284 303 283 300C283 297 282 293 285 291C287 290 293 293 297 292C300 291 303 286 306 286C309 286 312 290 314 292C315 294 316 298 315 300Z|M328 300C328 305 330 310 327 316C325 321 319 329 313 330C307 331 297 324 291 321C285 319 280 318 275 314C269 311 261 305 260 300C260 295 267 288 272 284C278 281 285 282 292 280C298 278 306 270 312 271C318 271 327 278 330 283C332 288 329 295 328 300Z|M341 300C342 310 358 323 354 330C350 338 330 343 318 344C307 345 295 340 285 337C275 333 267 330 258 324C249 318 228 307 229 300C230 293 254 286 263 279C272 273 274 265 284 261C293 256 308 252 319 254C330 256 345 265 349 272C352 280 340 290 341 300Z'.split('|');

  function topo() {
    return '<svg class="fz-auth-topo" viewBox="-20 -40 430 385" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">'
      + '<defs>'
      + '<clipPath id="fzObHeroClipV" clipPathUnits="objectBoundingBox">'
      + '<path d="M0,0 L0.707,0 C0.793,0.20 0.883,0.40 0.783,0.60 C0.683,0.80 0.797,0.933 0.711,1 L0,1 Z"/>'
      + '</clipPath>'
      + '</defs>'
      + TOPO.map(function (d) { return '<path d="' + d + '"/>'; }).join('')
      + '</svg>';
  }

  // Band gelap pembawa merek. Warnanya sama dengan panggung splash yang baru saja tutup,
  // jadi peralihan splash -> onboarding terbaca sebagai satu gerakan, bukan dua layar yang
  // tidak saling kenal. Wordmark diambil dari sumber tunggalnya (FiezelSplash) dengan
  // awalan id sendiri: id gradien bersifat global di dokumen, dan splash boleh masih ada di
  // DOM saat onboarding menggambar.
  function reveal(env, stepNumber, visualOverride, opts) {
    opts = opts || {};
    var S = env && env.FiezelSplash;
    var wm = S && typeof S.wordmarkMarkup === 'function'
      ? S.wordmarkMarkup('fzob')
      : '<svg class="fiezel-wordmark" viewBox="0 0 1000 260" role="img" aria-label="FIEZEL"><defs><linearGradient id="fzobIv" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FFFBF3"/><stop offset="100%" stop-color="#EBDBC0"/></linearGradient><linearGradient id="fzobGo" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FFD94F"/><stop offset="45%" stop-color="#F5CE45"/><stop offset="100%" stop-color="#F0C241"/></linearGradient></defs><g fill="url(#fzobIv)"><rect x="30" y="30" width="42" height="200" rx="21"/><rect x="30" y="30" width="144" height="42" rx="21"/><rect x="30" y="109" width="116" height="42" rx="21"/><rect x="300" y="30" width="42" height="200" rx="21"/><rect x="300" y="30" width="144" height="42" rx="21"/><rect x="300" y="109" width="100" height="42" rx="21"/><rect x="300" y="188" width="130" height="42" rx="21"/><rect x="478" y="30" width="150" height="42" rx="21"/><rect x="478" y="188" width="150" height="42" rx="21"/><rect x="607" y="30" width="191.38" height="42" rx="21" transform="rotate(124.354 607 51)"/><rect x="662" y="30" width="42" height="200" rx="21"/><rect x="662" y="30" width="144" height="42" rx="21"/><rect x="662" y="109" width="100" height="42" rx="21"/><rect x="662" y="188" width="130" height="42" rx="21"/><rect x="840" y="30" width="42" height="200" rx="21"/><rect x="840" y="188" width="130" height="42" rx="21"/></g><g fill="url(#fzobGo)"><rect x="192" y="30" width="26" height="200" rx="13"/><rect x="240" y="106" width="26" height="124" rx="13"/></g></svg>';

    var sloganCopy = (typeof stepNumber === 'undefined')
      ? 'Learn Beyond Languages.'
      : T('onboarding.slogan', 'Learn Beyond Languages.');
    var brand = '<div class="fz-ob-brand-col">'
      + wm
      + '<div class="fz-auth-tagline-wrap">'
      + '<p class="fz-auth-tagline">' + escapeHtml(sloganCopy) + '</p>'
      + '</div>'
      + '</div>';

    var wave = '<svg class="fz-auth-wave fz-ob-wave-h" viewBox="0 0 390 90" preserveAspectRatio="none" aria-hidden="true" focusable="false">'
      + '<path class="fz-wave-mist" d="M0 24 C85 -4 175 4 255 36 C315 60 356 46 390 16 L390 90 L0 90 Z" fill="#D8C7B2" opacity="0.28"/>'
      + '<path class="fz-wave-back" d="M0 38 C95 6 182 12 258 46 C316 72 356 58 390 28 L390 90 L0 90 Z" fill="#EBDDC8" opacity="0.52"/>'
      + '<path class="fz-wave-front" d="M0 52 C88 20 174 24 250 58 C310 82 355 70 390 42 L390 90 L0 90 Z" fill="#F8F3E9"/>'
      + '</svg>'
      + '<svg class="fz-ob-wave-v" viewBox="0 0 700 900" preserveAspectRatio="none" aria-hidden="true" focusable="false">'
      + '<path class="fz-wave-cushion-outer" d="M0 0 L595 0 C655 180 715 360 645 540 C575 720 655 840 595 900 L0 900 Z" fill="#D8C7B2" opacity="0.46"/>'
      + '<path class="fz-wave-back-v" d="M0 0 L545 0 C605 180 668 360 598 540 C528 720 608 840 548 900 L0 900 Z" fill="#6E6055" opacity="0.88"/>'
      + '<path class="fz-wave-front-v" d="M0 0 L495 0 C555 180 618 360 548 540 C478 720 558 840 498 900 L0 900 Z" fill="#1B1515"/>'
      + '</svg>';

    var stepIndicator = (typeof stepNumber !== 'undefined') ? stepper(stepNumber, visualOverride) : '';

    if (opts.pawState) {
      var showBack = opts.showBack === true;
      var showSkip = opts.showSkip;
      var topNav = (showBack || showSkip !== false) ? topbar(showBack, showSkip) : '';
      var mascotStage = greet(env, opts.pawState, opts.greetText);
      return '<div class="fiezel-ob-reveal">'
        + topo()
        + (showBack ? topNav : '<div class="fz-ob-header-row">' + brand + '</div>')
        + mascotStage
        + wave
        + '<div class="sr-only" style="display:none;" aria-hidden="false">' + stepIndicator + '</div>'
        + '</div>';
    }

    return '<div class="fiezel-ob-reveal">'
      + topo()
      + '<div class="fz-ob-header-row">'
      + brand
      + stepIndicator
      + '</div>'
      + wave
      + '</div>';
  }

  // Stepper enam segmen. Murni turunan dari nomor langkah yang sudah ada - ia tidak
  // menyimpan keadaan apa pun, jadi tidak bisa melenceng dari langkah yang sebenarnya.
  /* m025-246: stepper membaca URUTAN yang berlaku, bukan seluruh STEP_LABEL_KEYS.
     Kalau tidak, perkenalan ringkas akan mengumumkan "Langkah 1 dari 6" lalu selesai
     di langkah ketiga - janji yang dilanggar di layar pertama, dan itu persis kesan
     "aplikasi ini panjang" yang sedang dicoba dihilangkan. */
  function sequenceLabels() {
    var seq = stepSequence(), all = stepLabels(), out = [], i;
    for (i = 0; i < seq.length; i++) out.push(all[seq[i] - 1] || all[all.length - 1]);
    return out;
  }
  function stepper(step, visualOverride) {
    var labels = sequenceLabels();
    var seq = stepSequence();
    var pos = seq.indexOf(Number(step) || 1);
    /* Urutan tidak lagi naik (langkah kursus bernomor 7 duduk di posisi kedua), jadi posisi
       dicari persis; nomor di luar urutan jatuh ke langkah terdekat yang lebih kecil. */
    if (pos < 0) { pos = 0; for (var s = 0; s < seq.length; s++) if (seq[s] <= (Number(step) || 1) && seq[s] !== COURSE_STEP) pos = s; }
    var current = Math.min(labels.length, Math.max(1, pos + 1));
    var isLean = uxOn('leanIntro');
    var vTotal = isLean ? 5 : labels.length;
    var vCurrent = current;
    if (isLean) {
      if (visualOverride) vCurrent = visualOverride;
      else if (Number(step) === NAME_STEP) vCurrent = 1;
      else if (Number(step) === COURSE_STEP) vCurrent = 2;
      else if (Number(step) === 3) vCurrent = 4;
      else if (Number(step) === PLACEMENT_STEP) vCurrent = 5;
    }
    var bars = '';
    for (var i = 1; i <= vTotal; i++) {
      var cls = i <= vCurrent ? (i === vCurrent ? ' class="is-done is-current"' : ' class="is-done"') : '';
      bars += '<i' + cls + '></i>';
    }
    return '<div class="fiezel-stepper">'
      + '<div class="fiezel-segments" data-ob-top-dots role="progressbar" aria-valuemin="1" aria-valuemax="'
      + labels.length + '" aria-valuenow="' + current + '" aria-label="' + T('onboarding.stepper-aria') + '">'
      + bars + '</div>'
      + '<span class="fiezel-stepper-eyebrow" data-ob-top-counter>' + vCurrent + ' / ' + vTotal + '</span>'
      + '<span class="fiezel-stepper-names" style="display:none;"><b>' + escapeHtml(labels[current - 1]) + '</b>'
      + (current < labels.length ? T('onboarding.upcoming') + escapeHtml(labels[current]) : T('onboarding.last-step')) + '</span>'
      + '</div>';
  }

  // Sapaan: maskot + gelembung. Teksnya berbeda tiap langkah supaya perkenalan terasa
  // ada yang menemani, bukan formulir enam halaman. Disembunyikan dari pembaca layar
  // HANYA maskotnya (di mascot()); kalimatnya tetap dibacakan karena ia informasi.
  function greet(env, pawState, text) {
    return '<div class="fiezel-stage">'
      + '<div class="fiezel-stage-art">'
      + mascot(env, pawState)
      + '</div>'
      + (text ? '<p class="fiezel-greet-bubble" style="display:none;">' + escapeHtml(text) + '</p>' : '')
      + '</div>';
  }

  function topbar(showBack, showSkip) {
    // m028: kalau tidak ada satu pun kontrol yang tampak (langkah 1: tanpa Kembali, tanpa
    // Lewati), baris ini menyusut. Sebelumnya ia tetap memakan 44px kosong tepat di bawah
    // band merek, dan celah itu terbaca sebagai kesalahan tata letak, bukan sebagai ruang.
    var bare = !showBack && showSkip === false;
    return '<div class="fiezel-topbar' + (bare ? ' is-bare' : '') + '">'
      + '<button type="button" class="fiezel-back"' + (showBack ? '' : ' hidden') + ' data-ob-back>'
      + glyph('chevron-left') + T('onboarding.btn-back') + '</button>'
      + (showSkip === false ? '<span class="fiezel-skip-spacer" aria-hidden="true"></span>'
        : '<button type="button" class="fiezel-skip" data-ob-skip>' + T('onboarding.btn-skip-all') + '</button>')
      + '</div>';
  }

  // ---------------------------------------------------------------------------------------
  // m028-maskot: MASKOT BERGERAK di tiap langkah, menggantikan lambang statis.
  //
  // Lambang Lucide di dalam piringan (m025-80) dilepas dari perkenalan sepenuhnya, dan
  // bersama itu percobaan-ulang createIcons() yang dulu dipasang khusus untuk layar ini:
  // begitu tidak ada satu pun <i data-lucide> di dalam perkenalan, tidak ada lagi ikon yang
  // bisa lahir kosong karena pustakanya belum sampai - jadi mekanisme penantinya menjadi
  // mubazir, bukan sekadar tidak terpakai. Lucide TIDAK disentuh di layar lain: aplikasi
  // masih memuatnya dan masih memakainya di luar berkas ini.
  //
  // Gantinya adalah <fiezel-mascot> dari features/mascot - komponen yang SUDAH ada, dengan
  // API setState() dan state yang sudah dipakai gelembung pembimbing. Perkenalan tidak
  // menggambar maskot sendiri dan tidak menambah state baru; ia hanya MEMILIH state yang
  // cocok dengan pekerjaan tiap langkah.
  // ---------------------------------------------------------------------------------------

  // Ukuran bawaan (px). CSS yang menjepitnya (clamp) supaya 390px tetap rapi; angka ini
  // hanya nilai awal --fz-ob-paw, bukan ukuran final.
  var MASCOT_SIZE = 188;

  /**
   * Pose yang DIMAKSUDKAN per langkah, dan rantai penggantinya.
   *
   * Rantai ini ada karena satu alasan yang jujur: state yang diminta desain tidak selalu
   * ada di komponen. 'observing' adalah contohnya - komponen punya 'thinking' (mata
   * mengarah ke atas-samping, kening naik) yang membawa arti sama "sedang mengamati
   * pilihanmu", dan menambah state baru ke sistem gerak adalah pekerjaan komponen, bukan
   * pekerjaan perkenalan. Jadi yang diminta ditulis apa adanya, dan penggantinya dipilih
   * dari daftar state yang komponen benar-benar punya - bukan dipaksa lalu gagal diam-diam
   * (setState() menolak state tak dikenal dan maskot akan tertinggal di 'idle').
   */
  var MASCOT_CHAIN = Object.freeze({
    idle: Object.freeze(['idle']),
    greeting: Object.freeze(['greeting']),
    curious: Object.freeze(['curious']),
    listening: Object.freeze(['listening']),
    thinking: Object.freeze(['thinking']),
    observing: Object.freeze(['observing', 'thinking']),
    encouraging: Object.freeze(['encouraging']),
    sleepy: Object.freeze(['sleepy']),
    celebrating: Object.freeze(['celebrating']),
    proud: Object.freeze(['proud']),
    // Fase 6 (spesifikasi 11 §2.2 + §4.1 A6): niat dari pustaka state master ditulis apa
    // adanya, penggantinya state yang sudah dikapalkan. Rantai inilah jembatan menuju rig
    // Direction C yang sedang dikerjakan paralel - bukan menunggu rignya selesai.
    'lesson-start': Object.freeze(['lesson-start', 'curious']),   // pembuka sesi (09 §1.2 #17)
    calm: Object.freeze(['calm', 'sleepy']),                      // langkah pengingat + respons "Lewati"
    excited: Object.freeze(['excited', 'encouraging']),           // letupan saat CTA tes ditekan (§2.2 langkah 4)
    pointing: Object.freeze(['pointing', 'encouraging']),         // varian encouraging yang menunjuk (§4.1 A7)
    welcoming: Object.freeze(['welcoming', 'greeting']),          // A6 - dipakai rig baru untuk sapaan langkah 1
    'welcome-back': Object.freeze(['welcome-back', 'greeting'])   // A6 - jalur wake/pengguna kembali (§3)
  });

  // Pose per slide carousel. Panjangnya MENGIKUTI jumlah slide yang benar-benar ada (dua):
  // slide isi latihan = curious, slide suara neural = listening. Slide "adaptif" yang
  // disebut brief tidak ada di produk ini, jadi tidak ada pose yang dipaksa untuknya.
  var MASCOT_SLIDES = Object.freeze(['lesson-start', 'listening']);

  /** State yang komponen maskot benar-benar punya, atau [] bila komponennya tidak ada. */
  function mascotStates(env) {
    try {
      var reg = env && env.customElements;
      var ctor = reg && typeof reg.get === 'function' ? reg.get('fiezel-mascot') : null;
      var list = ctor && ctor.states;
      return Array.isArray(list) ? list : [];
    } catch (_) { return []; }
  }

  /**
   * Pose yang dipakai untuk `wanted`. Tanpa komponen (mis. saat diuji di Node) yang
   * dikembalikan adalah pose yang DIMAKSUDKAN - markupnya tetap jujur menyebut niatnya.
   */
  function resolveMascotState(env, wanted) {
    var chain = MASCOT_CHAIN[wanted] || [wanted];
    var known = mascotStates(env);
    if (!known.length) return chain[0];
    for (var i = 0; i < chain.length; i++) {
      if (known.indexOf(chain[i]) >= 0) return chain[i];
    }
    return 'idle';
  }

  function mascotReady(env) {
    try {
      var api = (env && env.FiezelPaw) || (typeof window !== 'undefined' && window.FiezelPaw) || (typeof self !== 'undefined' && self.FiezelPaw);
      if (api && typeof api.ready === 'function' && api.ready()) return true;
      var ce = (env && env.customElements) || (typeof window !== 'undefined' && window.customElements) || (typeof customElements !== 'undefined' && customElements);
      return !!(ce && typeof ce.get === 'function' && ce.get('fiezel-mascot'));
    } catch (_) { return false; }
  }

  /**
   * Cadangan bila motion system-nya tidak terdaftar (cache lama, berkas belum sampai,
   * peramban tanpa custom element): ikon paw dari SATU sumber bentuk yang sama
   * (features/ui/fiezel-icons.js). Yang tidak boleh terjadi adalah kotak kosong - itu
   * persis kegagalan yang sedang diperbaiki, hanya dengan penyebab lain.
   */
  function mascotFallback(env) {
    var svg = '';
    try {
      var lib = env && env.FiezelIcons;
      if (lib && typeof lib.markup === 'function') svg = String(lib.markup('paw') || '');
    } catch (_) { svg = ''; }
    return '<span class="fiezel-ob-paw-fallback fz-i" aria-hidden="true">' + svg + '</span>';
  }

  /**
   * Maskot satu langkah. Wadahnya membawa niat DAN pose terpilih sebagai atribut data,
   * jadi keduanya bisa diperiksa dari DOM (gate QA) tanpa membaca keadaan internal
   * komponen. Kelas st-<pose> juga sudah dipasang di markup supaya pose benar sejak cat
   * pertama - termasuk saat setState() tidak pernah jalan (kurangi-gerak, tanpa JS lanjutan).
   *
   * aria-hidden: judul dan gelembung sapaan sudah membawa seluruh maknanya. Maskot yang
   * ikut dibacakan hanya menggandakan kalimat yang sama.
   */
  function mascot(env, wanted, size) {
    var intent = String(wanted || 'idle');
    var state = resolveMascotState(env, intent);
    var px = Number(size) || MASCOT_SIZE;
    var body = mascotReady(env)
      ? '<fiezel-mascot class="fiezel-ob-paw st-' + state + '" data-ob-mascot-el aria-hidden="true"></fiezel-mascot>'
      : mascotFallback(env);
    return '<div class="fiezel-ob-mascot" data-ob-mascot'
      + ' data-ob-mascot-intent="' + escapeHtml(intent) + '"'
      + ' data-ob-mascot-state="' + escapeHtml(state) + '"'
      + ' style="--fz-ob-paw:' + px + 'px" aria-hidden="true">' + body + '</div>';
  }

  /**
   * Lambang kecil di dalam kartu perkenalan, digambar INLINE.
   *
   * Sebelumnya empat lambang ini adalah <i data-lucide> dan bergantung pada pustaka yang
   * dimuat `defer`, sementara perkenalan dicat dari jalur boot yang lebih dulu jalan -
   * itulah sebabnya mereka bisa lahir kosong. SVG inline tidak punya perlombaan itu sama
   * sekali. Bentuknya tetap satu keluarga: kanvas 24x24, garis currentColor, ujung membulat.
   */
  var GLYPHS = Object.freeze({
    'chevron-left': '<path d="M15 5 8 12l7 7"/>',
    'chevron-right': '<path d="M9 5l7 7-7 7"/>',
    vocab: '<path d="M5 5.6A2.6 2.6 0 0 1 7.6 3H19v18H7.6A2.6 2.6 0 0 1 5 18.4z"/>'
      + '<path d="m9.2 14.6 2.8-6.4 2.8 6.4"/><path d="M10.2 12.6h3.6"/>',
    grammar: '<path d="m6 15.4 3 3 6.6-9.4"/><path d="M14.6 18.4h4.6"/>'
      + '<path d="M4.6 6.4h8"/>',
    reading: '<path d="M12 7.4C10.4 5.9 8.2 5.3 5 5.5v12c3.2-.2 5.4.4 7 1.9 1.6-1.5 3.8-2.1 7-1.9v-12c-3.2-.2-5.4.4-7 1.9z"/>'
      + '<path d="M12 7.4v12"/>',
    listening: '<path d="M5 14.2v-1.4a7 7 0 0 1 14 0v1.4"/>'
      + '<rect x="3.4" y="13.6" width="4.2" height="6.4" rx="2.1"/>'
      + '<rect x="16.4" y="13.6" width="4.2" height="6.4" rx="2.1"/>'
  });

  function glyph(name, className) {
    var body = GLYPHS[name];
    if (!body) return '';
    return '<svg class="fiezel-glyph' + (className ? ' ' + className : '') + '" viewBox="0 0 24 24"'
      + ' fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"'
      + ' stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>';
  }

  function btn(label, attr, variant) {
    return '<button type="button" class="fiezel-btn fz-plain fiezel-btn-' + (variant || 'primary') + '" ' + attr + '>'
      + escapeHtml(label) + '</button>';
  }

  // ---------------------------------------------------------------------------------------
  // Pra-langkah: pilihan bahasa. Sengaja bilingual dan TIDAK memakai T(): pada cat pertama
  // belum ada locale pilihan, dan copy Thai memang belum dimuat untuk menjaga bundle id tetap
  // ringan. Nama kedua bahasa selalu ditulis sebagai autonym supaya tetap dapat dikenali.
  // ---------------------------------------------------------------------------------------
  function languageMarkup(env, selected, busy) {
    function choice(locale, flag, title, subtitle) {
      var active = selected === locale;
      var waiting = busy === locale;
      return '<button type="button" class="fiezel-goal-card fiezel-language-choice fz-plain'
        + (active ? ' is-selected' : '') + '" data-ob-locale="' + locale + '"'
        + (waiting ? ' aria-busy="true" disabled' : '') + '>'
        + '<span class="fiezel-language-flag" aria-hidden="true">' + flag + '</span>'
        + '<span class="fiezel-language-copy"><b>' + title + '</b><small>' + subtitle + '</small></span>'
        + '</button>';
    }
    var busyNotes = {
      th: 'Menyiapkan Bahasa Thai · <span lang="th">กำลังเตรียมภาษาไทย…</span>',
      en: '<span lang="en">Preparing English…</span>',
      ja: '<span lang="ja">日本語データを準備中…</span>',
      ms: '<span lang="ms">Menyediakan Bahasa Melayu…</span>',
      vi: '<span lang="vi">Đang chuẩn bị Tiếng Việt…</span>',
      fil: '<span lang="fil">Inihahanda ang Filipino…</span>',
      km: '<span lang="km">កំពុងរៀបចំភាសាខ្មែរ…</span>',
      ru: '<span lang="ru">Подготовка русского языка…</span>'
    };
    return reveal(env)
      + topbar(false, false)
      + '<div class="fiezel-sheet fiezel-language-sheet" data-ob-step="language">'
      + '<span class="fiezel-language-kicker">LANGUAGE · BAHASA · ภาษา · 言語</span>'
      + '<h2 class="fiezel-title">Choose your language</h2>'
      + '<p class="fiezel-body">Pilih bahasa untuk melanjutkan<br><span lang="th">เลือกภาษาเพื่อดำเนินการต่อ</span> · <span lang="ja">言語を選択してください</span></p>'
      + '<div class="fiezel-goal-grid fiezel-language-grid" role="group" aria-label="Language / Bahasa / ภาษา / 言語">'
      + choice('id', FLAG_ID, 'Bahasa Indonesia', 'Indonesia')
      + choice('th', FLAG_TH, 'ภาษาไทย', 'ไทย')
      + choice('en', FLAG_EN, 'English', 'Global')
      + choice('ja', FLAG_JA, '日本語', '日本')
      + choice('ms', FLAG_MS, 'Bahasa Melayu', 'Malaysia')
      + choice('vi', FLAG_VI, 'Tiếng Việt', 'Việt Nam')
      + choice('fil', FLAG_FIL, 'Filipino', 'Pilipinas')
      + choice('km', FLAG_KM, 'ភាសាខ្មែរ', 'កម្ពុជា')
      + choice('ru', FLAG_RU, 'Русский', 'Русский')
      + '</div>'
      + (busy && busyNotes[busy] ? '<p class="fiezel-note" role="status">' + busyNotes[busy] + '</p>' : '')
      + '</div>';
  }

  // m025-367: pra-langkah bagian kedua ("sudah punya akun?") DICABUT. Alasannya dulu benar —
  // tombol masuk yang ditemukan sesudah perkenalan datang terlambat — dan jawabannya kini
  // lebih kuat: masuk adalah layar WAJIB sebelum perkenalan (features/auth/fiezel-auth-screen.js).


  // ---------------------------------------------------------------------------------------
  // Step 1 (m025-117): nama murid. WAJIB.
  //
  // Satu pertanyaan, satu kolom, satu tombol. Tidak ada "Lewati" di sini - lihat catatan di
  // kepala berkas. Tombol Lanjut dinonaktifkan sampai ada nama yang benar-benar bisa dipakai
  // (normalizeName mengembalikan sesuatu), sehingga spasi saja tidak lolos.
  // ---------------------------------------------------------------------------------------
  var ICON_USER_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6"/></svg>';
  var ICON_SPEAKER_SVG = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" fill-opacity="0.16"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.8 5.8a9 9 0 0 1 0 12.4"/></svg>';
  var ICON_INFO_SVG = '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="8"/><line x1="10" y1="9" x2="10" y2="14"/><circle cx="10" cy="6.2" r="0.6" fill="currentColor"/></svg>';
  var ICON_BOOK_SVG = '<svg viewBox="0 0 36 36" width="32" height="32" fill="none" aria-hidden="true"><path d="M6 9.5C6 8.1 7.1 7 8.5 7H16c1.1 0 2 .9 2 2v19c0-.8-.9-1.5-2-1.5H8.5C7.1 26.5 6 25.4 6 24V9.5Z" fill="#8A1C2E"/><path d="M30 9.5C30 8.1 28.9 7 27.5 7H20c-1.1 0-2 .9-2 2v19c0-.8.9-1.5 2-1.5h7.5c1.4 0 2.5-1.1 2.5-2.5V9.5Z" fill="#A62639"/><path d="M18 9v17.5" stroke="#FDFAF3" stroke-width="1.4"/></svg>';
  var ICON_CLIPBOARD_SVG = '<svg viewBox="0 0 36 36" width="32" height="32" fill="none" aria-hidden="true"><rect x="8" y="7" width="20" height="24" rx="4" fill="#8A1C2E"/><rect x="13" y="4.5" width="10" height="5" rx="2.2" fill="#5D111D"/><circle cx="18" cy="7" r="1.2" fill="#FDFAF3"/><path d="M13.5 19.5l3 3 6-6.5" stroke="#FDFAF3" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function nameMarkup(env, typed) {
    topbar(false, false);
    var clean = normalizeName(typed);
    return reveal(env, 1, 1, {
      showBack: false,
      pawState: 'greeting',
      greetText: T('onboarding.senang-ketemu-you-kita-start')
    })
      + '<div class="fiezel-sheet" data-ob-step="name">'
      + '<h2 class="fiezel-title">' + escapeHtml(T('onboarding.name-title-v2')) + '</h2>'
      + '<p class="fiezel-body">' + escapeHtml(T('onboarding.name-subtitle-v2')) + '</p>'
      + '<label class="fiezel-field fiezel-name-box"><span class="fz-name-icon-wrap"><span class="sr-only" style="display:none;">' + T('onboarding.name-field-label') + '</span><span class="fiezel-field-icon" aria-hidden="true">' + ICON_USER_SVG + '</span></span>'
      + '<input type="text" class="fiezel-input" data-ob-name value="' + escapeHtml(typed || '') + '" maxlength="' + NAME_MAX + '"'
      + ' placeholder="' + T('onboarding.name-placeholder') + '" autocomplete="given-name" autocapitalize="words"'
      + ' spellcheck="false" enterkeyhint="go" aria-label="' + T('onboarding.name-aria') + '"></label>'
      + '<div class="fiezel-name-status fz-uname-status" data-ob-name-status style="display:none;"></div>'
      + '<div class="fiezel-name-error fz-uname-error" data-ob-name-error style="display:none;color:#b91c1c;font-size:0.85rem;margin-top:6px;font-weight:700;line-height:1.45;"></div>'
      + '<div class="fiezel-name-suggestions fz-uname-suggest-row" data-ob-name-suggestions style="display:none;"></div>'
      + btn(T('onboarding.next'), 'data-ob-advance' + (clean ? '' : ' disabled'))
      + dots(5, 0)
      + '</div>';
  }

  // ---------------------------------------------------------------------------------------
  // Langkah kursus (m025-367): Bahasa Inggris atau Bahasa Jepang. Tidak ada pilihan
  // bawaan — murid Jepang yang menekan Lanjut tanpa membaca dulu diam-diam berakhir di
  // kursus Inggris, persis keluhan yang membuat langkah ini ada.
  // ---------------------------------------------------------------------------------------
  function enCourseTryoutMarkup(isEn) {
    return '<div class="fiezel-en-onboarding-panel" data-ob-en-panel style="' + (isEn ? 'display:flex;' : 'display:none;') + '">'
      + '<div class="fz-active-lang-pill" data-ob-change-course role="button" tabindex="0">'
      + '<div class="fz-active-lang-left"><span class="fiezel-course-flag" aria-hidden="true">' + FLAG_EN + '</span><b>' + escapeHtml(T('onboarding.course-en')) + '</b></div>'
      + '<span class="fz-badge-active">' + escapeHtml(T('onboarding.badge-active')) + '</span>'
      + '</div>'
      + '<div class="fz-toggle-row">'
      + '<span class="fz-toggle-label"><span class="fz-toggle-icon">' + ICON_SPEAKER_SVG + '</span> ' + escapeHtml(T('onboarding.ipa-label')) + '</span>'
      + '<label class="fz-switch"><input type="checkbox" data-ob-toggle-ipa checked aria-label="IPA"><span class="fz-slider"></span></label>'
      + '</div>'
      + '<div class="fz-pronounce-preview-box" data-ob-en-preview>'
      + '<div class="fz-preview-word">Hello</div>'
      + '<div class="fz-preview-phonetic"><span data-ob-ipa-phonetic>/h\u0259\u02C8lo\u028A/ \u2014 </span>Halo</div>'
      + '</div>'
      + '<p class="fz-helper-note"><span class="fz-info-icon">' + ICON_INFO_SVG + '</span> ' + escapeHtml(T('onboarding.helper-toggle-note')) + '</p>'
      + '</div>';
  }

  function jaCourseTryoutMarkup(kanaPref, furiOn, isJa) {
    kanaPref = kanaPref || 'learning';
    var isLearning = kanaPref !== 'fluent';
    var furiActive = furiOn !== undefined ? (furiOn === true) : isLearning;

    return '<div class="fiezel-ja-onboarding-panel" data-ob-ja-panel style="' + (isJa ? 'display:flex;' : 'display:none;') + '">'
      + '<div class="fz-active-lang-pill" data-ob-change-course role="button" tabindex="0">'
      + '<div class="fz-active-lang-left"><span class="fiezel-course-flag" aria-hidden="true">' + FLAG_JA + '</span><b>' + escapeHtml(T('onboarding.course-ja')) + '</b></div>'
      + '<span class="fz-badge-active">' + escapeHtml(T('onboarding.badge-active')) + '</span>'
      + '</div>'
      + '<div class="fz-ja-compact-header fz-toggle-row">'
      + '<span class="fz-ja-compact-title fz-toggle-label"><span class="fz-toggle-icon">' + ICON_SPEAKER_SVG + '</span> ' + escapeHtml(T('onboarding.furi-label')) + '</span>'
      + '<button type="button" class="fiezel-ob-furigana-pill fz-plain' + (furiActive ? ' is-active' : '') + '" data-ob-toggle-furigana aria-pressed="' + (furiActive ? 'true' : 'false') + '" aria-label="Furigana">'
      + '<span class="fz-switch-track" aria-hidden="true"><span class="fz-switch-thumb"></span></span>'
      + '<span class="fz-sr-furi"><span class="fz-pill-text">Furigana:</span> <strong data-ob-furi-status>' + (furiActive ? 'ON' : 'OFF') + '</strong></span>'
      + '</button>'
      + '</div>'
      + '<div class="fiezel-ja-kana-options" role="radiogroup" aria-label="Kana">'
      + '<button type="button" role="radio" aria-checked="' + (isLearning ? 'true' : 'false') + '" class="fiezel-kana-btn fz-plain' + (isLearning ? ' is-selected' : '') + '" data-ob-kana="learning">'
      + '<span class="fz-kana-btn-badge">' + escapeHtml(T('onboarding.ja-opt-learn-title', 'Butuh Furigana')) + '</span>'
      + '</button>'
      + '<button type="button" role="radio" aria-checked="' + (!isLearning ? 'true' : 'false') + '" class="fiezel-kana-btn fz-plain' + (!isLearning ? ' is-selected' : '') + '" data-ob-kana="fluent">'
      + '<span class="fz-kana-btn-badge">' + escapeHtml(T('onboarding.ja-opt-fluent-title', 'Sudah Hafal Kana')) + '</span>'
      + '</button>'
      + '</div>'
      + '<div class="fiezel-ob-sentence-card' + (furiActive ? '' : ' hide-furigana') + '" data-ob-sentence-card>'
      + '<div class="fz-ob-jp-row">'
      + '<div class="fz-ob-jp-line" aria-label="Tokyo e ikimasu">'
      + '<button type="button" class="fz-ob-ruby fz-plain is-active" data-ob-ruby data-word="\u6771\u4EAC" data-reading="\u3068\u3046\u304D\u3087\u3046" data-meaning="Tokyo"><ruby>\u6771\u4EAC<rt>\u3068\u3046\u304D\u3087\u3046</rt></ruby></button>'
      + '<span class="fz-ob-plain">\u3078</span>'
      + '<button type="button" class="fz-ob-ruby fz-plain" data-ob-ruby data-word="\u884C\u304D" data-reading="\u3044\u304D" data-meaning="' + escapeHtml(T('onboarding.ja-meaning-go', 'pergi')) + '"><ruby>\u884C<rt>\u3044</rt></ruby>\u304D</button>'
      + '<span class="fz-ob-plain">\u307E\u3059\u3002</span>'
      + '</div>'
      + '<span class="fz-ob-id-line">"Tokyo"</span>'
      + '</div>'
      + '<div class="fz-ob-inspection-chip" data-ob-inspection-chip style="display:flex;">'
      + '<span class="fz-chip-head"><b data-ob-chip-word>\u6771\u4EAC</b> <small data-ob-chip-reading>[\u3068\u3046\u304D\u3087\u3046]</small></span>'
      + '<span class="fz-chip-sep">\u00B7</span>'
      + '<span class="fz-chip-mean" data-ob-chip-meaning>Tokyo</span>'
      + '</div>'
      + '</div>'
      + '<p class="fz-helper-note"><span class="fz-info-icon">' + ICON_INFO_SVG + '</span> ' + escapeHtml(T('onboarding.helper-toggle-note')) + '</p>'
      + '</div>';
  }

  function zhCourseTryoutMarkup(pinyinOn, isZh) {
    var pyActive = pinyinOn !== false;
    return '<div class="fiezel-ja-onboarding-panel fiezel-zh-onboarding-panel" data-ob-zh-panel style="' + (isZh ? 'display:flex;' : 'display:none;') + '">'
      + '<div class="fz-active-lang-pill" data-ob-change-course role="button" tabindex="0">'
      + '<div class="fz-active-lang-left"><span class="fiezel-course-flag" aria-hidden="true">' + FLAG_ZH + '</span><b>' + escapeHtml(T('onboarding.course-zh')) + '</b></div>'
      + '<span class="fz-badge-active">' + escapeHtml(T('onboarding.badge-active')) + '</span>'
      + '</div>'
      + '<div class="fz-ja-compact-header fz-toggle-row">'
      + '<span class="fz-ja-compact-title fz-toggle-label"><span class="fz-toggle-icon">' + ICON_SPEAKER_SVG + '</span> ' + escapeHtml(T('onboarding.pinyin-label')) + '</span>'
      + '<button type="button" class="fiezel-ob-furigana-pill fz-plain' + (pyActive ? ' is-active' : '') + '" data-ob-toggle-pinyin aria-pressed="' + (pyActive ? 'true' : 'false') + '" aria-label="Pinyin">'
      + '<span class="fz-switch-track" aria-hidden="true"><span class="fz-switch-thumb"></span></span>'
      + '<span class="fz-sr-furi"><span class="fz-pill-text">Pinyin:</span> <strong data-ob-pinyin-status>' + (pyActive ? 'ON' : 'OFF') + '</strong></span>'
      + '</button>'
      + '</div>'
      + '<div class="fiezel-ja-kana-options" role="radiogroup" aria-label="Pinyin">'
      + '<button type="button" role="radio" aria-checked="' + (pyActive ? 'true' : 'false') + '" class="fiezel-kana-btn fz-plain' + (pyActive ? ' is-selected' : '') + '" data-ob-pinyin="learning">'
      + '<span class="fz-kana-btn-badge">' + escapeHtml(T('onboarding.zh-opt-learn-title')) + '</span>'
      + '</button>'
      + '<button type="button" role="radio" aria-checked="' + (!pyActive ? 'true' : 'false') + '" class="fiezel-kana-btn fz-plain' + (!pyActive ? ' is-selected' : '') + '" data-ob-pinyin="fluent">'
      + '<span class="fz-kana-btn-badge">' + escapeHtml(T('onboarding.zh-opt-fluent-title')) + '</span>'
      + '</button>'
      + '</div>'
      + '<div class="fiezel-ob-sentence-card' + (pyActive ? '' : ' hide-furigana') + '" data-ob-zh-sentence-card>'
      + '<div class="fz-ob-jp-row">'
      + '<div class="fz-ob-jp-line" aria-label="Ni hao hen gaoxing renshi ni">'
      + '<ruby>\u4F60\u597D<rt>n\u01D0 h\u01CEo</rt></ruby>\uFF0C<ruby>\u5F88\u9AD8\u5174<rt>h\u011Bn g\u0101ox\u00ECng</rt></ruby><ruby>\u8BA4\u8BC6<rt>r\u00E8nshi</rt></ruby><ruby>\u4F60<rt>n\u01D0</rt></ruby>\u3002'
      + '</div>'
      + '<span class="fz-ob-id-line">"' + escapeHtml(T('onboarding.zh-meaning-hello')) + '"</span>'
      + '</div>'
      + '</div>'
      + '<p class="fz-helper-note"><span class="fz-info-icon">' + ICON_INFO_SVG + '</span> ' + escapeHtml(T('onboarding.helper-toggle-note')) + '</p>'
      + '</div>';
  }

  function courseMarkup(env, selected, kanaPref, furiOn, stage, pinyinOn) {
    var pick = normalizeCourse(selected);
    var showSettings = stage ? (stage === 'settings' && !!pick) : !!pick;
    var cards = COURSES.map(function (c) {
      var on = c.id === pick;
      return '<button type="button" role="radio" aria-checked="' + (on ? 'true' : 'false') + '" class="fiezel-course-card fz-plain' + (on ? ' is-selected' : '') + '" data-ob-course="' + c.id + '" data-testid="ob-course-' + c.id + '">'
        + '<div class="fz-course-card-left">'
        + '<span class="fiezel-course-flag" aria-hidden="true">' + c.flag + '</span>'
        + '<span class="fiezel-course-text"><b>' + escapeHtml(T(c.titleKey)) + '</b><small>' + escapeHtml(T(c.descKey)) + '</small></span>'
        + '</div>'
        + '<div class="fz-card-check' + (on ? ' is-checked' : '') + '" aria-hidden="true">' + (on ? '\u2713' : '') + '</div>'
        + '</button>';
    }).join('');

    return reveal(env, COURSE_STEP, showSettings ? 3 : 2, {
      showBack: true,
      showSkip: uxOn('leanIntro') ? false : undefined,
      pawState: showSettings ? 'observing' : 'curious',
      greetText: T('onboarding.course-greet')
    })
      + '<div class="fiezel-sheet" data-ob-step="course">'
      + '<h2 class="fiezel-title" data-ob-course-heading>' + escapeHtml(T(showSettings ? 'onboarding.lang-settings-title' : 'onboarding.course-title-v2')) + '</h2>'
      + '<p class="fiezel-body" data-ob-course-sub>' + escapeHtml(T(showSettings ? 'onboarding.lang-settings-desc' : 'onboarding.course-desc-v2')) + '</p>'
      + '<div class="fiezel-course-grid' + (showSettings ? ' is-hidden' : '') + '" data-ob-course-grid role="radiogroup" aria-label="' + escapeHtml(T('onboarding.course-aria')) + '" style="display:' + (showSettings ? 'none' : 'grid') + ';">'
      + cards
      + '</div>'
      + jaCourseTryoutMarkup(kanaPref, furiOn, showSettings && pick === 'ja')
      + enCourseTryoutMarkup(showSettings && pick === 'en')
      + zhCourseTryoutMarkup(pinyinOn, showSettings && pick === 'zh')
      + '<p class="fiezel-note" style="display:none;">' + escapeHtml(T('onboarding.course-note')) + '</p>'
      + btn(T('onboarding.next-arrow'), 'data-ob-advance' + (pick ? '' : ' disabled'))
      + dots(5, showSettings ? 2 : 1)
      + '</div>';
  }

  // ---------------------------------------------------------------------------------------
  // Step 2: Feature Carousel
  // ---------------------------------------------------------------------------------------
  function carouselMarkup(env, slideIndex) {
    var slide = CAROUSEL_SLIDES[slideIndex];
    var items = slide.items.map(function (it) {
      return '<div class="fiezel-carousel-item">' + glyph(it.icon)
        + '<span>' + escapeHtml(T(it.labelKey)) + '</span></div>';
    }).join('');
    var isLast = slideIndex === CAROUSEL_SLIDES.length - 1;
    return reveal(env)
      + topbar(false)
      + stepper(2)
      // Pose mengikuti ISI slide: slide latihan = curious, slide suara neural = listening.
      // Sumbernya slide itu sendiri, jadi tidak bisa menyimpang dari apa yang tertulis.
      + greet(env, MASCOT_SLIDES[slideIndex] || slide.paw || 'curious',
        T('onboarding.carousel-greet'))
      + '<div class="fiezel-sheet" data-ob-step="2">'
      + '<h2 class="fiezel-title">' + escapeHtml(T(slide.titleKey)) + '</h2>'
      + '<p class="fiezel-body">' + escapeHtml(T(slide.bodyKey)) + '</p>'
      + '<div class="fiezel-carousel-track">' + items + '</div>'
      + '<div class="fiezel-carousel-arrows">'
      + '<button type="button" class="fiezel-carousel-arrow fz-plain" data-ob-carousel-prev' + (slideIndex === 0 ? ' disabled' : '') + '>'
      + glyph('chevron-left') + '</button>'
      + dots(CAROUSEL_SLIDES.length, slideIndex)
      + '<button type="button" class="fiezel-carousel-arrow fz-plain" data-ob-carousel-next' + (isLast ? ' disabled' : '') + '>'
      + glyph('chevron-right') + '</button>'
      + '</div>'
      + btn(T('onboarding.next-l523'), 'data-ob-advance')
      + '</div>';
  }

  // ---------------------------------------------------------------------------------------
  // Step 3: Goal Selection + CEFR self-report
  // ---------------------------------------------------------------------------------------
  function shortMonthName(m1) {
    try {
      var loc = (I18N && typeof I18N.getBcp47 === 'function' && I18N.getBcp47()) || 'id-ID';
      return new Intl.DateTimeFormat(loc, { month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, m1 - 1, 15)));
    } catch (_) {
      return String(m1);
    }
  }

  function goalMarkup(env, selectedGoal, selectedLevel, selectedCourse, schProfile) {
    var activeCourse = selectedCourse ? normalizeCourse(selectedCourse) : storedCourse(env);
    var sch = sanitizeSchProfile(schProfile) || { grade: 10, birthYear: null, birthMonth: null };
    var GOAL_ICONS = {
      school: '<svg viewBox="0 0 36 36" width="30" height="30" fill="none" aria-hidden="true"><path d="M18 7L4 13.5L18 20L32 13.5L18 7Z" fill="#8A1C2E"/><path d="M9.5 16.5V23.5C9.5 26 13.3 28 18 28C22.7 28 26.5 26 26.5 23.5V16.5L18 20.5L9.5 16.5Z" fill="#6E1423"/><path d="M30 14.5V23" stroke="#E5A93C" stroke-width="2" stroke-linecap="round"/><circle cx="30" cy="24" r="1.8" fill="#E5A93C"/></svg>',
      campus: '<svg viewBox="0 0 36 36" width="30" height="30" fill="none" aria-hidden="true"><path d="M18 6L6 12.5H30L18 6Z" fill="#6B6059"/><rect x="6" y="12.5" width="24" height="2.5" rx="0.8" fill="#8C7E74"/><rect x="9" y="15" width="3" height="11" fill="#7D716A"/><rect x="16.5" y="15" width="3" height="11" fill="#7D716A"/><rect x="24" y="15" width="3" height="11" fill="#7D716A"/><rect x="5" y="26" width="26" height="3" rx="1" fill="#5A504A"/></svg>',
      exam_foundation: '<svg viewBox="0 0 36 36" width="30" height="30" fill="none" aria-hidden="true"><path d="M14 21L11 30L15.5 27.5L18 31L18 21" fill="#8A1C2E"/><path d="M22 21L25 30L20.5 27.5L18 31L18 21" fill="#A62639"/><circle cx="18" cy="14.5" r="8" fill="#B8B0A8"/><circle cx="18" cy="14.5" r="5.5" fill="#7D736B"/><circle cx="18" cy="14.5" r="2.2" fill="#EAE4DC"/></svg>',
      everyday: '<svg viewBox="0 0 36 36" width="30" height="30" fill="none" aria-hidden="true"><path d="M15 8C9.5 8 5 11.6 5 16C5 18.1 6 20 7.7 21.4L6.5 25.5L10.8 23.4C12.1 23.8 13.5 24 15 24C20.5 24 25 20.4 25 16C25 11.6 20.5 8 15 8Z" fill="#8A1C2E"/><path d="M23 14C27.4 14 31 16.9 31 20.5C31 22.2 30.2 23.7 28.8 24.9L29.8 28.2L26.3 26.5C25.3 26.8 24.2 27 23 27C18.6 27 15 24.1 15 20.5C15 16.9 18.6 14 23 14Z" fill="#4A3F3A"/></svg>',
      it: '<svg viewBox="0 0 36 36" width="30" height="30" fill="none" aria-hidden="true"><rect x="5" y="7" width="26" height="17" rx="2.5" fill="#4A3F3A"/><rect x="7.5" y="9.5" width="21" height="12" rx="1" fill="#CBD5E1"/><path d="M15 24H21L22.5 28.5H13.5L15 24Z" fill="#7D736B"/><rect x="11" y="28.5" width="14" height="2" rx="1" fill="#5A504A"/></svg>',
      scholarship: '<svg viewBox="0 0 36 36" width="30" height="30" fill="none" aria-hidden="true"><path d="M11 8H25V15C25 18.9 21.9 22 18 22C14.1 22 11 18.9 11 15V8Z" fill="#E5A93C"/><path d="M11 10H7.5C6.7 10 6 10.7 6 11.5V13C6 15.5 8 17.5 10.5 17.5H11.5" stroke="#D4952A" stroke-width="2.2"/><path d="M25 10H28.5C29.3 10 30 10.7 30 11.5V13C30 15.5 28 17.5 25.5 17.5H24.5" stroke="#D4952A" stroke-width="2.2"/><rect x="16.2" y="22" width="3.6" height="4.5" fill="#C48720"/><rect x="12" y="26.5" width="12" height="3.2" rx="1.2" fill="#8A1C2E"/><path d="M18 11.5L19 13.7L21.3 14L19.6 15.6L20 17.9L18 16.8L16 17.9L16.4 15.6L14.7 14L17 13.7L18 11.5Z" fill="#FFF8E7"/></svg>'
    };

    var curLoc = (I18N && typeof I18N.getLocale === 'function' && I18N.getLocale()) || 'id';
    var zhExamFallback = curLoc === 'id' ? 'Persiapan HSK / TOCFL' : (curLoc === 'th' ? 'พื้นฐานสอบ HSK / TOCFL' : 'HSK / TOCFL Foundation');
    var zhDailyFallback = curLoc === 'id' ? 'Bahasa Mandarin harian' : (curLoc === 'th' ? 'ภาษาจีนในชีวิตประจำวัน' : 'Everyday Mandarin');
    var goals = goalOptions(env).map(function (g) {
      if (activeCourse === 'zh') {
        if (g.id === 'exam_foundation') {
          return { id: g.id, label: T('onboarding.zh-goal-exam', zhExamFallback), description: g.description };
        }
        if (g.id === 'everyday') {
          return { id: g.id, label: T('onboarding.zh-goal-everyday', zhDailyFallback), description: g.description };
        }
        return g;
      }
      if (activeCourse !== 'ja') return g;
      if (g.id === 'exam_foundation') {
        var jaExam = T('kursus-ja.journey.goal-exam-label');
        return {
          id: g.id,
          label: (jaExam && jaExam !== 'kursus-ja.journey.goal-exam-label') ? jaExam : g.label,
          description: g.description
        };
      }
      if (g.id === 'everyday') {
        var jaDaily = T('kursus-ja.journey.goal-everyday-label');
        return {
          id: g.id,
          label: (jaDaily && jaDaily !== 'kursus-ja.journey.goal-everyday-label') ? jaDaily : g.label,
          description: g.description
        };
      }
      return g;
    });
    var GOAL_ORDER = ['school', 'campus', 'exam_foundation', 'everyday', 'it', 'scholarship'];
    goals.sort(function (a, b) {
      var ia = GOAL_ORDER.indexOf(a.id);
      var ib = GOAL_ORDER.indexOf(b.id);
      if (ia === -1) ia = 99;
      if (ib === -1) ib = 99;
      return ia - ib;
    });
    var cards = goals.map(function (g) {
      var selected = g.id === selectedGoal;
      var icon = GOAL_ICONS[g.id] || GOAL_ICONS.school;
      return '<button type="button" role="radio" aria-checked="' + (selected ? 'true' : 'false') + '" class="fiezel-goal-card fz-plain' + (selected ? ' is-selected' : '') + '" data-ob-goal="' + escapeHtml(g.id) + '">'
        + '<div class="fz-goal-card-icon" aria-hidden="true">' + icon + '</div>'
        + '<b class="fz-goal-card-title">' + escapeHtml(g.label) + '</b>'
        + (selected ? '<span class="fz-goal-check" aria-hidden="true">\u2713</span>' : '')
        + '</button>';
    }).join('');
    var levelList = (activeCourse === 'ja') ? JLPT_LEVELS : (activeCourse === 'zh') ? HSK_LEVELS : CEFR_LEVELS;
    var levelRow = selectedGoal ? '<div class="fiezel-level-row" role="radiogroup" aria-label="' + escapeHtml(T('onboarding.step-level-aria')) + '">' + levelList.map(function (lv) {
      var selected = lv === selectedLevel;
      return '<button type="button" role="radio" aria-checked="' + (selected ? 'true' : 'false') + '" class="fiezel-level-chip fz-plain' + (selected ? ' is-selected' : '') + '" data-ob-level="' + lv + '">' + lv + '</button>';
    }).join('') + '</div>' : '';
    var schBlock = '';
    if (selectedGoal === 'scholarship') {
      var schYears = [2008, 2009, 2010, 2011, 2012].map(function (yr) {
        var isYr = sch.birthYear === yr;
        return '<button type="button" role="radio" aria-checked="' + (isYr ? 'true' : 'false') + '" class="fz-ob-sch-chip fz-plain' + (isYr ? ' is-selected' : '') + '" data-ob-sch-year="' + yr + '">' + yr + '</button>';
      }).join('');
      var schMonths = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (mo) {
        var isMo = sch.birthMonth === mo;
        return '<button type="button" role="radio" aria-checked="' + (isMo ? 'true' : 'false') + '" class="fz-ob-sch-chip is-month fz-plain' + (isMo ? ' is-selected' : '') + '" data-ob-sch-month="' + mo + '">' + escapeHtml(shortMonthName(mo)) + '</button>';
      }).join('');
      schBlock = '<div class="fz-ob-sch-panel" data-testid="ob-scholarship-panel">'
        + '<div class="fz-ob-sch-head">'
        + '  <b>' + escapeHtml(T('onboarding.sch-panel-title')) + '</b>'
        + '  <span>' + escapeHtml(T('onboarding.sch-panel-desc')) + '</span>'
        + '</div>'
        + '<div class="fz-ob-sch-group">'
        + '  <span class="fz-ob-sch-label">' + escapeHtml(T('onboarding.sch-grade-label')) + '</span>'
        + '  <div class="fz-ob-sch-seg is-three" role="radiogroup" aria-label="' + escapeHtml(T('onboarding.sch-grade-label')) + '">'
        + '    <button type="button" role="radio" aria-checked="' + (sch.grade === 10 ? 'true' : 'false') + '" class="fz-ob-sch-seg-btn fz-plain' + (sch.grade === 10 ? ' is-selected' : '') + '" data-ob-sch-grade="10">' + escapeHtml(T('onboarding.sch-grade-10')) + '</button>'
        + '    <button type="button" role="radio" aria-checked="' + (sch.grade === 11 ? 'true' : 'false') + '" class="fz-ob-sch-seg-btn fz-plain' + (sch.grade === 11 ? ' is-selected' : '') + '" data-ob-sch-grade="11">' + escapeHtml(T('onboarding.sch-grade-11')) + '</button>'
        + '    <button type="button" role="radio" aria-checked="' + (sch.grade === 12 ? 'true' : 'false') + '" class="fz-ob-sch-seg-btn fz-plain' + (sch.grade === 12 ? ' is-selected' : '') + '" data-ob-sch-grade="12">' + escapeHtml(T('onboarding.sch-grade-12')) + '</button>'
        + '  </div>'
        + '</div>'
        + '<div class="fz-ob-sch-group">'
        + '  <span class="fz-ob-sch-label">' + escapeHtml(T('onboarding.sch-year-label')) + '</span>'
        + '  <div class="fz-ob-sch-chips" role="radiogroup" aria-label="' + escapeHtml(T('onboarding.sch-year-label')) + '">' + schYears + '</div>'
        + '</div>'
        + '<div class="fz-ob-sch-group">'
        + '  <span class="fz-ob-sch-label">' + escapeHtml(T('onboarding.sch-month-label')) + '</span>'
        + '  <div class="fz-ob-sch-chips is-months" role="radiogroup" aria-label="' + escapeHtml(T('onboarding.sch-month-label')) + '">' + schMonths + '</div>'
        + '</div>'
        + '</div>';
    }
    return reveal(env, 3, 4, {
      showBack: true,
      showSkip: uxOn('leanIntro') ? false : undefined,
      pawState: selectedGoal ? 'observing' : 'curious',
      greetText: T('onboarding.tujuanmu-yang-menentukan-materi-mana')
    })
      + '<div class="fiezel-sheet" data-ob-step="3">'
      + T('onboarding.apa-tujuan-you-study')
      + '<p class="fiezel-body">' + escapeHtml(T('onboarding.goal-subtitle-v2')) + '</p>'
      + '<div class="fiezel-goal-grid" role="radiogroup" aria-label="' + escapeHtml(T('onboarding.step-goal')) + '">' + cards + '</div>'
      + (selectedGoal ? '<div class="fiezel-level-block"><p class="fiezel-note" style="margin-top:6px;font-weight:700;">' + escapeHtml(T('onboarding.step-level-aria')) + '</p>' + levelRow
        + T('onboarding.level-perkiraan-singkat') + '</div>' : '')
      + schBlock
      + btn(T('onboarding.next-arrow'), 'data-ob-advance' + (selectedGoal ? '' : ' disabled'))
      + btn(T('onboarding.btn-skip-step'), 'data-ob-step-skip', 'ghost')
      + dots(5, 3)
      + '</div>';
  }

  // ---------------------------------------------------------------------------------------
  // Step 4: Placement (mengarah ke tes 25 soal yang sungguhan, bukan versi 4-5 soal palsu)
  // ---------------------------------------------------------------------------------------
  function placementFacts(env) {
    var lite = uxOn('placementLite'), targets = null;
    try { targets = (env && env.FiezelDiagnosticTargets) || null; } catch (_) {}
    if (!targets && typeof require === 'function' && typeof module === 'object') {
      try { targets = require('../diagnostics/fiezel-diagnostic-targets.js'); } catch (_) {}
    }
    var lt = (targets && targets.leveltest) || {};
    var soal = lite ? Number(lt.liteQuestions) || 12 : Number(lt.totalQuestions) || 25;
    return { lite: lite, soal: soal, menit: lite ? 5 : 10 };
  }

  function placementMarkup(env, selectedTier) {
    var facts = placementFacts(env);
    var hasExplicitTier = selectedTier === 'easy' || selectedTier === 'normal' || selectedTier === 'hard';
    var tier = hasExplicitTier ? selectedTier : 'normal';
    var tierObj = PLACEMENT_TIERS.filter(function (t) { return t.id === tier; })[0] || PLACEMENT_TIERS[1];
    var soalCount = hasExplicitTier ? tierObj.soal : facts.soal;
    var seq = stepSequence(), last = seq[seq.length - 1] === PLACEMENT_STEP;
    var tierPills = PLACEMENT_TIERS.map(function (t) {
      var active = t.id === tier;
      return '<button type="button" role="radio" aria-checked="' + (active ? 'true' : 'false') + '" class="fz-ob-tier-pill fz-plain' + (active ? ' is-selected' : '') + '" data-ob-tier="' + t.id + '" data-tier-soal="' + t.soal + '" data-tier-desc="' + escapeHtml(T(t.descKey)) + '">'
        + '<b class="fz-tier-title">' + escapeHtml(T(t.labelKey)) + '</b>'
        + '</button>';
    }).join('');
    return reveal(env, 4, 5, {
      showBack: true,
      showSkip: last ? false : undefined,
      pawState: 'encouraging',
      greetText: T('onboarding.santai-this-bukan-ujian-can')
    })
      + '<div class="fiezel-sheet" data-ob-step="4">'
      + '<h2 class="fiezel-title">' + escapeHtml(T('onboarding.path-title-v2')) + '</h2>'
      + '<p class="fiezel-body">' + escapeHtml(T('onboarding.path-desc-v2')) + '</p>'
      + '<div class="fiezel-placement-path-grid">'
      + '<div class="fiezel-path-card is-beginner is-selected" data-ob-path="beginner" role="button" tabindex="0">'
      + '<div class="fz-path-card-content">'
      + '<span class="fz-path-icon" aria-hidden="true">' + ICON_BOOK_SVG + '</span>'
      + '<div class="fz-path-texts">'
      + '<div class="fz-path-header-row">'
      + '<b class="fiezel-path-badge">' + escapeHtml(T('onboarding.path-beginner-title')) + '</b>'
      + '</div>'
      + '<p class="fiezel-path-desc">' + escapeHtml(T('onboarding.path-beginner-desc-v2')) + '</p>'
      + '</div>'
      + '</div>'
      + '<div class="fz-path-radio" aria-hidden="true"><span class="fz-radio-dot"></span></div>'
      + '<button type="button" class="fiezel-btn fz-plain fiezel-btn-primary" data-ob-beginner style="position:absolute;opacity:0;pointer-events:none;width:1px;height:1px;">' + escapeHtml(T('onboarding.path-beginner-btn')) + '</button>'
      + '</div>'
      + '<div class="fiezel-path-card is-test" data-ob-path="test" role="button" tabindex="0">'
      + '<div class="fz-path-card-content">'
      + '<span class="fz-path-icon" aria-hidden="true">' + ICON_CLIPBOARD_SVG + '</span>'
      + '<div class="fz-path-texts">'
      + '<div class="fz-path-header-row">'
      + '<b class="fiezel-path-badge">' + escapeHtml(T('onboarding.path-test-title')) + '</b>'
      + '<span class="fz-path-soal-pill" data-ob-soal-pill>' + soalCount + ' ' + escapeHtml(T('guru.soal-count', 'soal')) + '</span>'
      + '</div>'
      + '<p class="fiezel-path-desc"><span class="fiezel-path-count" style="display:none;">' + facts.soal + ' ' + escapeHtml(T('guru.soal-count', 'soal')) + '</span> <span data-ob-tier-desc-text>' + escapeHtml(T('onboarding.path-test-desc-v2')) + '</span></p>'
      + '<div class="fz-ob-skills-strip">' + escapeHtml(T('onboarding.skills-5-pill')) + '</div>'
      + '<div class="fz-ob-tier-row" role="radiogroup" aria-label="' + escapeHtml(T('onboarding.tier-aria')) + '">' + tierPills + '</div>'
      + '</div>'
      + '</div>'
      + '<div class="fz-path-radio" aria-hidden="true"><span class="fz-radio-dot"></span></div>'
      + '<button type="button" class="fiezel-btn fz-plain fiezel-btn-primary" data-ob-primary style="position:absolute;opacity:0;pointer-events:none;width:1px;height:1px;">' + escapeHtml(T('onboarding.path-test-btn')) + '</button>'
      + '</div>'
      + '</div>'
      + '<div class="fz-placement-actions">'
      + (last ? '<button type="button" class="fiezel-btn-ghost fz-plain fz-skip-link" data-ob-skip>' + escapeHtml(T('onboarding.skip-later-v2')) + '</button>'
        : '<button type="button" class="fiezel-btn-ghost fz-plain fz-skip-link" data-ob-step-skip>' + escapeHtml(T('onboarding.btn-skip-step')) + '</button>')
      + '<button type="button" class="fiezel-btn fz-plain fiezel-btn-primary fz-btn-main-start" data-ob-main-start>' + escapeHtml(T('onboarding.start-learn-arrow')) + '</button>'
      + '</div>'
      + dots(5, 4)
      + '</div>';
  }

  // ---------------------------------------------------------------------------------------
  // Step 5: Schedule & Reminders (jujur soal cara ALRS bekerja, bukan pemilih jam palsu)
  // ---------------------------------------------------------------------------------------
  function scheduleMarkup(env) {
    return reveal(env)
      + topbar(true)
      + stepper(5)
      // Langkah pengingat bicara soal waktu istirahat dan kembali lagi; posenya calm - "at
      // ease", bukan bosan (spesifikasi 11 §2.2 langkah 5). Sebelum rig Direction C mendarat,
      // rantainya jatuh ke sleepy: state paling tenang yang komponen punya hari ini.
      + greet(env, 'calm', T('onboarding.greet-schedule'))
      + '<div class="fiezel-sheet" data-ob-step="5">'
      + '<h2 class="fiezel-title">' + T('onboarding.schedule-title') + '</h2>'
      + '<p class="fiezel-note">' + T('onboarding.schedule-note') + '</p>'
      + btn(T('onboarding.next-l591'), 'data-ob-advance')
      + '</div>';
  }

  // ---------------------------------------------------------------------------------------
  // Step 6: Summary & Ready
  // ---------------------------------------------------------------------------------------
  function summaryMarkup(env, learnerName, selectedGoal, selectedLevel, reduceMotion, schProfile) {
    var name = normalizeName(learnerName);
    var goals = goalOptions(env);
    var goalLabel = (goals.filter(function (g) { return g.id === selectedGoal; })[0] || {}).label || T('onboarding.not-set');
    var sch = selectedGoal === 'scholarship' ? sanitizeSchProfile(schProfile) : null;
    var confetti = '';
    if (!reduceMotion) {
      var pieces = '';
      for (var i = 0; i < 10; i++) {
        pieces += '<i style="left:' + (8 + i * 9) + '%;animation-delay:' + (i * 0.08).toFixed(2) + 's"></i>';
      }
      confetti = '<div class="fiezel-confetti" aria-hidden="true">' + pieces + '</div>';
    }
    return reveal(env)
      + topbar(true)
      + stepper(6)
      // Ringkasan: satu lompatan celebrating, lalu maskot MENETAP di pose proud (dipindah
      // oleh applyMascot() setelah lompatannya selesai). Dengan kurangi-gerak ia langsung
      // duduk di proud - pose yang sama, tanpa lompatan dan tanpa confetti.
      + '<div class="fiezel-stage"><div class="fiezel-stage-art">' + confetti
      + mascot(env, reduceMotion ? 'proud' : 'celebrating')
      + '<p class="fiezel-greet-bubble">' + T('onboarding.summary-bubble') + '</p>'
      + '</div></div>'
      + '<div class="fiezel-sheet" data-ob-step="6">'
      + '<h2 class="fiezel-title">' + (name ? T('onboarding.summary-ready-named', { name: escapeHtml(name) }) : T('onboarding.summary-ready')) + '</h2>'
      + '<div class="fiezel-summary-card">'
      + (name ? '<div class="fiezel-summary-row"><b>' + T('onboarding.summary-name-label') + '</b><span>' + escapeHtml(name) + '</span></div>' : '')
      + '<div class="fiezel-summary-row"><b>' + T('onboarding.summary-goal-label') + '</b><span>' + escapeHtml(goalLabel) + '</span></div>'
      + (sch ? '<div class="fiezel-summary-row"><b>' + escapeHtml(T('onboarding.sch-summary-label')) + '</b><span>' + escapeHtml(T('onboarding.sch-summary-val', { grade: sch.grade })) + '</span></div>' : '')
      + '<div class="fiezel-summary-row"><b>' + T('onboarding.summary-level-label') + '</b><span>' + escapeHtml(selectedLevel || T('onboarding.not-set')) + '</span></div>'
      + '<div class="fiezel-summary-row"><b>' + T('onboarding.summary-reminder-label') + '</b><span>' + T('onboarding.reminder-on') + '</span></div>'
      + '<div class="fiezel-summary-row"><b>' + T('onboarding.summary-streak-label') + '</b><span>' + T('onboarding.summary-streak-zero') + '</span></div>'
      + '</div>'
      + btn(T('onboarding.btn-start'), 'data-ob-primary')
      + btn(T('onboarding.btn-skip'), 'data-ob-step-skip', 'ghost')
      + '</div>';
  }

  /**
   * Menampilkan onboarding. Mengembalikan `{shown, reason}` supaya pemanggil dan gate tahu
   * apa yang terjadi, bukan menebaknya dari efek samping.
   *
   * @param {object} env global tempat DOM, modul maskot, dan modul perjalanan belajar berada
   * @param {{now?:number, force?:boolean, nameOnly?:boolean, onLocale?:Function, onName?:Function, onGoal?:Function, onPlacement?:Function, onFinish?:Function}} options
   */
  function show(env, options) {
    var target = env || (typeof globalThis !== 'undefined' ? globalThis : {});
    var opts = options || {};
    var now = Number(opts.now) || 0;
    var doc = target.document;
    if (!doc || typeof doc.createElement !== 'function') return { shown: false, reason: 'no_document' };
    // m025-80: syarat FiezelMascot dilepas bersama maskotnya sendiri.
    // nameOnly: satu langkah saja, untuk murid yang sudah menyelesaikan perkenalan sebelum
    // pertanyaan nama ada. Ia tidak pernah ditahan oleh completed().
    var nameOnly = opts.nameOnly === true;
    if (!nameOnly && opts.force !== true && completed(target)) return { shown: false, reason: 'completed' };
    if (nameOnly && !needsName(target)) return { shown: false, reason: 'named' };
    if (doc.querySelector && doc.querySelector('.fiezel-ob')) return { shown: false, reason: 'already_visible' };

    var host = doc.createElement('div');
    host.className = 'fiezel-ob' + (uxOn('leanIntro') ? ' is-lean' : '');
    var reduceMotion = prefersReducedMotion(target);
    if (reduceMotion) host.className += ' fiezel-ob-still';
    host.setAttribute('role', 'dialog');
    host.setAttribute('aria-modal', 'true');
    host.setAttribute('aria-label', 'FIEZEL · Language / Bahasa / ภาษา');

    // Pemilih hanya boleh lahir bila pemanggil menyediakan pintu persistensi locale.
    // Harness/pemanggil lama tanpa onLocale tetap kompatibel dan langsung masuk Step 1.
    var savedLocale = storedLocale(target);
    var askLocale = !nameOnly && typeof opts.onLocale === 'function' && !savedLocale;
    var step = askLocale ? LANGUAGE_STEP : NAME_STEP;
    var slide = 0;
    var selectedLocale = savedLocale;
    var localeBusy = '';
    var localeToken = 0;
    var localeWaitT = null;
    var typedName = storedName(target);
    var selectedRole = storedRole(target);
    var typedClassCode = '';
    var selectedCourse = normalizeCourse(storedCourse(target));
    var courseStage = selectedCourse ? 'settings' : 'pick';
    var returnedToPick = false;
    var selectedKanaPref = 'learning';
    var selectedFurigana = true;
    var selectedPinyin = true;
    var selectedIpa = true;
    var selectedPlacementTier = storedPlacementTier(target);
    var selectedGoal = '';
    var selectedLevel = '';
    var savedSch = storedScholarshipProfile(target);
    var selectedSchGrade = savedSch ? savedSch.grade : 10;
    var selectedSchYear = savedSch ? savedSch.birthYear : null;
    var selectedSchMonth = savedSch ? savedSch.birthMonth : null;
    var closed = false;

    // Bila sesi sebelumnya ditutup setelah bahasa dipilih tetapi sebelum nama selesai,
    // pulihkan locale aplikasi dulu lalu lanjut langsung ke Step 1 tanpa menanyakan ulang.
    if (savedLocale && typeof opts.onLocale === 'function') {
      try { opts.onLocale({ locale: savedLocale, restored: true }); } catch (_) {}
    }

    /* ---------------------------------------------------------------------------------
     * MASKOT: satu wajah per langkah, state-nya ditentukan langkahnya sendiri.
     *
     * Percobaan-ulang createIcons() yang dulu ada di sini DIHAPUS bersama seluruh
     * <i data-lucide> di perkenalan: tidak ada lagi lambang yang menunggu pustaka, jadi
     * tidak ada lagi yang bisa lahir kosong. Lucide tetap dimuat aplikasi dan tetap
     * dipakai layar lain - yang dilepas hanya ketergantungan berkas ini padanya.
     *
     * Yang dijaga di sini: (1) niat state tinggal di DOM sebagai atribut, jadi bisa
     * diperiksa dari luar; (2) pergantian langkah = SATU morph state + satu entrance
     * 240ms, bukan rentetan reaksi; (3) kurangi-gerak berarti pose yang sama tanpa gerak
     * sama sekali - termasuk tanpa entrance dan tanpa lompatan celebrating.
     * --------------------------------------------------------------------------------- */
    var settleT = null;
    var entranceT = null;
    /* [ADAPTASI] OA-7 §4: dua bunyi karakter perkenalan, masing-masing SEKALI se-mount —
       applyMascot berjalan tiap paint() langkah, dan langkah bukanlah entrance. */
    var pawAppearSoundDone = false;
    var pawCelebrateSoundDone = false;
    function pawSound(name) {
      try {
        if (target.FiezelUiSfx && typeof target.FiezelUiSfx.play === 'function') {
          target.FiezelUiSfx.play(name, target);
        }
      } catch (_) { }
    }
    // Fase 6 - perkakas pendamping (spesifikasi 11 §2.1-§2.2):
    var microT = null;        // pengembali reaksi-mikro ke pose dasar langkah
    var pointT = null;        // pelepas kelas is-pointing (tunjukan lengan langkah 4)
    var slideGazeT = null;    // tatapan "memimpin lalu mengikuti" saat slide carousel berganti
    var lastMicroAt = 0;      // jeda antar reaksi-mikro; tugasnya menaikkan ambang spesifikasi 600ms -> 1200ms
    var MICRO_GAP_MS = 1200;
    var nameReacted = false;  // reaksi ketikan nama: sekali per sesi fokus, bukan per huruf
    var ackGoal = '';         // tujuan yang sudah diangguki, supaya cat ulang tidak mengangguk lagi
    var pendingChip = '';     // 'select' | 'deselect' - dicatat handler chip, dikonsumsi companion()
    var pendingSlideDir = 0;  // -1 mundur / +1 maju - arah tatapan pemimpin saat slide berganti

    function clearMascotTimers() {
      try {
        if (typeof target.clearTimeout === 'function') {
          if (settleT != null) target.clearTimeout(settleT);
          if (entranceT != null) target.clearTimeout(entranceT);
          if (microT != null) target.clearTimeout(microT);
          if (pointT != null) target.clearTimeout(pointT);
          if (slideGazeT != null) target.clearTimeout(slideGazeT);
          if (localeWaitT != null) target.clearTimeout(localeWaitT);
        }
      } catch (_) {}
      settleT = null; entranceT = null; microT = null; pointT = null; slideGazeT = null;
      localeWaitT = null;
    }

    function mascotBox() {
      try { return host.querySelector('[data-ob-mascot]'); } catch (_) { return null; }
    }

    /**
     * Memasang satu pose. Elemen maskot dipanggil LANGSUNG (bukan lewat corong global
     * FiezelPaw) dengan sengaja: corong itu mengenai SEMUA maskot yang hidup di halaman,
     * termasuk wajah di gelembung pembimbing yang sedang berada di belakang lapisan ini.
     * Pose langkah perkenalan tidak boleh menyeret wajah lain ikut berubah.
     */
    function pose(wanted) {
      var box = mascotBox();
      var resolved = resolveMascotState(target, wanted);
      if (box) {
        try {
          box.setAttribute('data-ob-mascot-state', resolved);
          var el = box.querySelector('[data-ob-mascot-el]');
          // hold 0 = tahan sampai langkah berikutnya menggantinya. Tanpa itu state
          // transien (greeting/encouraging/celebrating/proud) balik sendiri ke idle di
          // tengah langkah, dan maskotnya berhenti menjelaskan langkah yang sedang dibuka.
          if (el && typeof el.setState === 'function') el.setState(resolved, { hold: 0 });
        } catch (_) {}
      }
      return resolved;
    }

    function mascotEl() {
      var box = mascotBox();
      if (!box) return null;
      try { return box.querySelector('[data-ob-mascot-el]'); } catch (_) { return null; }
    }

    /**
     * Menatap elemen kunci langkah yang sedang dibuka. Pendamping memperhatikan apa yang
     * murid perhatikan - kolom nama, kartu tujuan, tombol tes - bukan menatap kamera terus.
     * Komponen maskot sendiri yang membatasi geser pupilnya (±7px) dan mengembalikannya ke
     * tengah 2,2 dtk kemudian, jadi tatapan ini melirik lalu rileks, bukan melotot.
     */
    function gazeAt(selector) {
      if (reduceMotion || closed) return;
      var el = mascotEl();
      if (!el || typeof el.lookAt !== 'function') return;
      var focusEl = null;
      try { focusEl = host.querySelector(selector); } catch (_) {}
      if (!focusEl) return;
      try { el.lookAt(focusEl); } catch (_) {}
    }

    /** Tatapan ke arah datangnya slide berikutnya - memimpin gerak halaman, bukan mengekor. */
    function gazeToward(dx) {
      if (reduceMotion || closed) return;
      var el = mascotEl();
      if (!el || typeof el.lookAt !== 'function') return;
      try {
        var rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
        if (!rect || !rect.width) return;
        el.lookAt({ x: rect.left + rect.width / 2 + dx, y: rect.top + rect.height * 0.6 });
      } catch (_) {}
    }

    /**
     * Reaksi-mikro: satu pose singkat sebagai pengakuan atas apa yang murid lakukan, lalu
     * kembali ke pose dasar langkahnya. Aturannya dari spesifikasi 11 §2.1: dijeda (di sini
     * ≥1,2 dtk antar-reaksi, satu ambang bersama untuk semua sumber), dibatasi timer (tidak
     * ada reaksi yang menetap), langsung ke elemen (pose() memang tidak memakai corong
     * global), dan NOL reaksi saat kurangi-gerak - pose statis per langkah saja.
     */
    function microReact(wanted, holdMs, backTo) {
      if (reduceMotion || closed) return false;
      var box = mascotBox();
      if (!box) return false;
      var t = 0;
      try { t = Date.now(); } catch (_) {}
      if (t && lastMicroAt && t - lastMicroAt < MICRO_GAP_MS) return false;
      lastMicroAt = t;
      pose(wanted);
      try { if (microT != null && typeof target.clearTimeout === 'function') target.clearTimeout(microT); } catch (_) {}
      if (typeof target.setTimeout !== 'function') return true;
      microT = target.setTimeout(function () {
        microT = null;
        if (closed) return;
        var live = mascotBox();
        if (!live) return;
        // Kembali ke pose dasar langkah - niat yang tertulis di DOM, bukan tebakan.
        pose(backTo || live.getAttribute('data-ob-mascot-intent') || 'idle');
      }, holdMs || 700);
      return true;
    }

    /**
     * Perilaku pendamping per langkah: tatapan ke elemen kunci + reaksi yang tertunda dari
     * handler input. Dipanggil dari applyMascot() SETELAH pose dasar terpasang, hanya pada
     * jalur gerak penuh - saat kurangi-gerak seluruh fungsi ini tidak pernah dipanggil.
     */
    function companion() {
      if (reduceMotion || closed) return;
      if (step === 1) {
        // Menatap kolom nama - memperhatikan yang murid isi, bukan kamera (storyboard P9).
        gazeAt('[data-ob-name]');
      } else if (step === 2) {
        if (pendingSlideDir) {
          // Tatapan memimpin ke arah datangnya slide, lalu turun ke daftar isinya.
          gazeToward(pendingSlideDir * 72);
          pendingSlideDir = 0;
          if (typeof target.setTimeout === 'function') {
            slideGazeT = target.setTimeout(function () {
              slideGazeT = null;
              if (!closed && step === 2) gazeAt('.fiezel-carousel-item');
            }, 280);
          }
        } else {
          gazeAt('.fiezel-carousel-item');
        }
      } else if (step === 3) {
        if (selectedGoal) {
          gazeAt('.fiezel-goal-card.is-selected');
          if (selectedGoal !== ackGoal) {
            // Anggukan pengakuan sekali per tujuan - BUKAN perayaan; celebrating disimpan
            // untuk penyelesaian (spesifikasi 11 §2.2 langkah 3).
            ackGoal = selectedGoal;
            microReact('encouraging', 620);
          } else if (pendingChip) {
            microReact(pendingChip === 'select' ? 'encouraging' : 'curious', 560);
          }
        } else {
          gazeAt('.fiezel-goal-grid');
          if (pendingChip) microReact(pendingChip === 'select' ? 'encouraging' : 'curious', 560);
        }
        pendingChip = '';
      } else if (step === 4) {
        // Dorongan yang menunjuk: mata ke CTA tes, niat pose 'pointing' (hari ini luruh ke
        // encouraging - varian menunjuknya milik rig Direction C), dan kelas is-pointing
        // sebagai kail CSS/rig. Ditahan 900ms lalu kembali rehat, tatapan tetap di tombol.
        gazeAt('[data-ob-primary]');
        var box = mascotBox();
        if (box) {
          pose('pointing');
          try { box.classList.add('is-pointing'); } catch (_) {}
          if (typeof target.setTimeout === 'function') {
            pointT = target.setTimeout(function () {
              pointT = null;
              if (closed) return;
              var live = mascotBox();
              if (!live) return;
              try { live.classList.remove('is-pointing'); } catch (_) {}
              if (step === PLACEMENT_STEP) {
                pose(live.getAttribute('data-ob-mascot-intent') || 'encouraging');
                gazeAt('[data-ob-primary]');
              }
            }, 900);
          }
        }
      } else if (step === 5) {
        // Calm menatap lembut ke lembar pengaturan - hadir menemani, tidak menuntut apa-apa.
        gazeAt('[data-ob-step="5"]');
      } else {
        // Langkah 6: perayaan menatap kartu ringkasan; tatapan ke "Mulai Belajar" menyusul
        // saat proud menetap (lihat timer settle di applyMascot).
        gazeAt('.fiezel-summary-card');
      }
    }

    function applyMascot() {
      clearMascotTimers();
      var box = mascotBox();
      if (!box) return;
      var intent = box.getAttribute('data-ob-mascot-intent') || 'idle';
      pose(intent);
      if (reduceMotion) return;
      // Micro-entrance: scale settle 240ms dengan --ease-spring (dipasang di style.css).
      // [ADAPTASI] OA-7 §4 baris ENTRANCE: paw_appear menemani kelahiran PERTAMA maskot
      // perkenalan saja. Jalur kurangi-gerak sudah keluar di atas — pop tanpa animasi
      // kelahiran adalah bunyi yatim (14 §3.1 aturan 3).
      if (!pawAppearSoundDone) {
        pawAppearSoundDone = true;
        pawSound('paw_appear');
      }
      try {
        box.classList.add('is-entering');
        entranceT = target.setTimeout(function () {
          entranceT = null;
          try { box.classList.remove('is-entering'); } catch (_) {}
        }, 260);
      } catch (_) {}
      // Ringkasan: lompat sekali, lalu MENETAP bangga. Dipindah di sini, bukan lewat
      // opts.then komponen - `then` memakai hold bawaannya sendiri dan proud akan luruh
      // ke idle 2,2 detik kemudian, jadi langkah terakhir berakhir dengan wajah kosong.
      if (intent === 'celebrating') {
        // [ADAPTASI] Perintah wiring + 20 §4: penyelesaian perkenalan (lompatan langkah 6)
        // dirayakan paw_celebrate SEKALI. Catatan 14 §4: yang default-DIKECUALIKAN dari
        // perkenalan adalah slot signature Spark/paw_greet — bukan vokalisasi perayaan
        // ini. Kurangi-gerak merender proud statis dan sudah keluar lebih awal, jadi di
        // jalur itu momen ini memang tanpa bunyi.
        if (!pawCelebrateSoundDone) {
          pawCelebrateSoundDone = true;
          pawSound('paw_celebrate');
        }
        try {
          settleT = target.setTimeout(function () {
            settleT = null;
            if (closed) return;
            var live = mascotBox();
            if (!live || live.getAttribute('data-ob-mascot-intent') !== 'celebrating') return;
            live.setAttribute('data-ob-mascot-intent', 'proud');
            pose('proud');
            // Proud yang menetap mengarahkan mata ke pintu berikutnya: tombol "Mulai Belajar".
            gazeAt('[data-ob-primary]');
          }, 1900);
        } catch (_) {}
      }
      companion();
    }

    var lastPaintedStepKey = null;

    function paint() {
      var html;
      var currentStepKey = String(step) + ':' + String(courseStage) + ':' + String(slide);
      var prevHostScroll = 0;
      var prevCardScroll = 0;
      try {
        prevHostScroll = host.scrollTop || 0;
        var prevCard = host.querySelector('.fiezel-ob-card');
        if (prevCard) prevCardScroll = prevCard.scrollTop || 0;
      } catch (_) {}
      if (step === LANGUAGE_STEP) html = languageMarkup(target, selectedLocale, localeBusy);
      else if (step === 1) html = nameMarkup(target, typedName);
      else if (step === COURSE_STEP) html = courseMarkup(target, selectedCourse, selectedKanaPref, selectedFurigana, courseStage, selectedPinyin);
      else if (step === 2) html = carouselMarkup(target, slide);
      else if (step === 3) html = goalMarkup(target, selectedGoal, selectedLevel, selectedCourse, { grade: selectedSchGrade, birthYear: selectedSchYear, birthMonth: selectedSchMonth });
      else if (step === 4) html = placementMarkup(target, selectedPlacementTier);
      else if (step === 5) html = scheduleMarkup(target);
      else html = summaryMarkup(target, typedName, selectedGoal, selectedLevel, reduceMotion, { grade: selectedSchGrade, birthYear: selectedSchYear, birthMonth: selectedSchMonth });
      var bottomDune = '<div class="fz-ob-bottom-ornament" aria-hidden="true">'
        + '<svg class="fz-cream-contours" viewBox="0 0 1440 220" preserveAspectRatio="none" aria-hidden="true" focusable="false">'
        + '<path d="M0,135 C220,75 460,165 720,115 C980,65 1210,145 1440,95 L1440,220 L0,220 Z" fill="#EBDDC8" opacity="0.45"></path>'
        + '<path d="M0,168 C260,118 520,192 800,142 C1040,98 1260,168 1440,132 L1440,220 L0,220 Z" fill="#E2D0B8" opacity="0.32"></path>'
        + '</svg>'
        + '</div>';
      host.innerHTML = '<div class="fiezel-ob-card">' + html + bottomDune + '</div>';
      host.setAttribute('aria-label', step === LANGUAGE_STEP
        ? 'FIEZEL · Language / Bahasa / ภาษา'
        : T('onboarding.dialog-aria'));
      try {
        var card = host.querySelector('.fiezel-ob-card');
        if (currentStepKey !== lastPaintedStepKey) {
          host.scrollTop = 0;
          if (card) card.scrollTop = 0;
          lastPaintedStepKey = currentStepKey;
        } else {
          host.scrollTop = prevHostScroll;
          if (card) card.scrollTop = prevCardScroll;
        }
      } catch (_) {}
      applyMascot();
      bind();
      /* v31-2 2026-08-29: transisi langkah menjatuhkan fokus ke <body> - pengguna keyboard/SR
         kehilangan posisi. Fokus diserahkan ke heading langkah (tabindex -1 = programatik saja). */
      try {
        var h = host.querySelector('h1,h2,[data-step-heading]');
        if (h) { h.setAttribute('tabindex', '-1'); h.style.outline = 'none'; h.focus({ preventScroll: true }); }
      } catch (_) {}
    }

    /**
     * Mengakhiri perkenalan DAN menyerahkan kendali kembali - keduanya, lewat satu jalan.
     *
     * Penyerahan kendali dulu ditulis terpisah di setiap pemanggil, dan satu pemanggil
     * melewatkannya: tombol "Lewati" di kanan atas hanya memanggil finish('skip'), tanpa
     * callback. Akibatnya bukan sekadar satu callback yang hilang - afterOnboardingExit()
     * tidak pernah berjalan, dan satu-satunya render() pada jalur boot ada di dalamnya, jadi
     * murid yang menekan "Lewati" ditinggal di cangkang aplikasi dengan #app KOSONG sampai ia
     * memuat ulang halaman sendiri.
     *
     * Karena itu pemberitahuan sekarang menjadi tanggung jawab finish() sendiri: selama setiap
     * jalan keluar lewat sini, tidak ada lagi jalan keluar yang bisa lupa memanggilnya.
     * (finish() sendiri ada di bawah, setelah dua pembantu serah terimanya.)
     */
    /**
     * Serah terima ke gelembung pembimbing (spesifikasi 11 §2.3): PAW menyusut ke sudut dok
     * gelembung - transform + opacity saja, 320ms - supaya karakternya terbaca PINDAH ke
     * pojok, bukan mati lalu lahir kembar di tempat lain. Sasarannya pusat dok gelembung:
     * right 16px + jari-jari 29, bottom 104px + jari-jari 29 (style.css .fiezel-coach-bubble;
     * safe-area-inset diabaikan sadar - gerakannya kiasan arah, bukan penjajaran piksel).
     * Mengembalikan true hanya bila animasinya benar-benar terpasang; saat kurangi-gerak
     * atau ukuran layar tidak terbaca, jalan keluarnya tetap fade is-leaving yang lama.
     */
    function beginHandoff() {
      if (reduceMotion) return false;
      var box = mascotBox();
      if (!box) return false;
      try {
        var vw = Number(target.innerWidth);
        var vh = Number(target.innerHeight);
        var rect = typeof box.getBoundingClientRect === 'function' ? box.getBoundingClientRect() : null;
        if (!vw || !vh || !rect || !rect.width) return false;
        var dx = Math.round(vw - 45 - (rect.left + rect.width / 2));
        var dy = Math.round(vh - 133 - (rect.top + rect.height / 2));
        box.style.setProperty('--fz-ob-hx', dx + 'px');
        box.style.setProperty('--fz-ob-hy', dy + 'px');
        box.classList.add('is-handoff');
        return true;
      } catch (_) { return false; }
    }

    /**
     * KONTRAK EVENT SERAH TERIMA - satu-satunya jalur koordinasi dengan pemilik gelembung
     * pembimbing (berkas gelembung TIDAK disentuh dari sini):
     *   nama    : 'fiezel-onboarding-paw-handoff'
     *   dipancar: pada document, bubbles:true, tepat saat perkenalan mulai menutup lewat
     *             "Mulai Belajar" (via 'finish' SAJA - bukan skip/placement/close/name).
     *   detail  : { via:'finish',
     *               animated  : boolean  - true bila PAW benar-benar menyusut ke sudut,
     *               reduceMotion: boolean - preferensi murid saat itu,
     *               durationMs: 320|0    - lama animasi penyusutan (0 = fade saja),
     *               bubbleDelayMs: 120 } - saran jeda kelahiran gelembung (pop) setelah
     *                                      penyusutan dimulai, sesuai §2.3.
     * Pendengarnya (kelak: fiezel-coach-bubble) memutuskan sendiri bagaimana lahir; saat
     * belum ada pendengar, event ini tidak mengubah apa pun - alurnya tetap utuh.
     */
    function emitHandoff(animated) {
      try {
        var detail = {
          via: 'finish',
          animated: animated === true,
          reduceMotion: reduceMotion,
          durationMs: animated === true ? 320 : 0,
          bubbleDelayMs: 120
        };
        var evt = null;
        if (typeof target.CustomEvent === 'function') {
          evt = new target.CustomEvent('fiezel-onboarding-paw-handoff', { bubbles: true, detail: detail });
        } else if (typeof doc.createEvent === 'function') {
          evt = doc.createEvent('CustomEvent');
          evt.initCustomEvent('fiezel-onboarding-paw-handoff', true, false, detail);
        }
        if (evt && typeof doc.dispatchEvent === 'function') doc.dispatchEvent(evt);
      } catch (_) { /* tanpa pendengar atau tanpa CustomEvent, serah terima visual tetap jalan */ }
    }

    function finish(via) {
      if (closed) return;
      closed = true;
      clearMascotTimers();
      var currentSchProf = selectedGoal === 'scholarship'
        ? { grade: selectedSchGrade, birthYear: selectedSchYear, birthMonth: selectedSchMonth }
        : null;
      markCompleted(target, { at: now, via: via, locale: selectedLocale, name: typedName, goal: selectedGoal, level: selectedLevel, role: selectedRole, classCode: typedClassCode, course: selectedCourse, kanaPreference: selectedKanaPref, furigana: selectedFurigana, pinyin: selectedPinyin, placementTier: selectedPlacementTier, scholarshipProfile: currentSchProf });
      // Serah terima hanya pada penyelesaian sungguhan; skip/placement keluar lewat fade
      // lama (§2.3: dilewati pada kurangi-gerak dan pada jalur tes penempatan).
      var handedOff = via === 'finish' ? beginHandoff() : false;
      try { host.classList.add('is-leaving'); } catch (_) {}
      if (via === 'finish') emitHandoff(handedOff);
      // Penyusutan 320ms sedikit lebih panjang dari fade 260ms - pencabutan host menunggu
      // yang paling lambat selesai, supaya PAW tidak lenyap di tengah jalan ke sudut.
      if (typeof target.setTimeout === 'function') target.setTimeout(remove, handedOff ? 360 : 260);
      else remove();
      // Tes penempatan mengambil alih seluruh layar, jadi ia punya jalur lanjutannya sendiri;
      // semua jalan keluar lain berarti "lanjutkan alur pembukaan seperti biasa".
      var handler = via === 'placement' ? opts.onPlacement : opts.onFinish;
      if (typeof handler === 'function') {
        try { handler({ name: typedName, goal: selectedGoal, level: selectedLevel, via: via, role: selectedRole, classCode: typedClassCode, course: selectedCourse, tier: selectedPlacementTier }); } catch (_) {}
      }
    }
    function remove() {
      try { if (doc.documentElement && doc.documentElement.classList) doc.documentElement.classList.remove('fz-ob-open'); } catch (_) {}
      try { if (doc.body && doc.body.classList) doc.body.classList.remove('fz-ob-open'); } catch (_) {}
      try { if (host.parentNode) host.parentNode.removeChild(host); } catch (_) {}
    }

    /* m025-246: penjepit langkah sekarang mengikuti URUTAN, bukan rentang angka.
       Aritmetika lama (step+1, dijepit 1..LAST_STEP) hanya benar selama urutannya
       1,2,3,4,5,6 tanpa lubang. Dengan urutan ringkas [1,3,4], `step+1` dari 1
       mendarat di 2 - layar karosel yang justru dipotong. Semua perpindahan karena
       itu lewat sequenceStep(); nilai di luar urutan dibulatkan ke anggota terdekat,
       supaya state lama yang tersimpan di tengah perkenalan tidak pernah mengurung
       murid di layar yang tidak punya tombol lanjut. */
    function sequenceIndex(value) {
      var seq = stepSequence(), i;
      for (i = 0; i < seq.length; i++) if (seq[i] === value) return i;
      for (i = 0; i < seq.length; i++) if (seq[i] >= value) return i;
      return seq.length - 1;
    }
    function sequenceStep(delta) {
      var seq = stepSequence();
      var next = Math.min(seq.length - 1, Math.max(0, sequenceIndex(step) + delta));
      return seq[next];
    }
    function isLastStep() {
      var seq = stepSequence();
      return step === seq[seq.length - 1];
    }
    function goStep(next) {
      var seq = stepSequence();
      step = seq[Math.min(seq.length - 1, Math.max(0, sequenceIndex(next)))];
      paint();
    }

    function localeReady(locale, token) {
      if (closed || step !== LANGUAGE_STEP || token !== localeToken) return;
      if (localeWaitT != null && typeof target.clearTimeout === 'function') {
        try { target.clearTimeout(localeWaitT); } catch (_) {}
      }
      localeWaitT = null;
      localeBusy = '';
      goStep(NAME_STEP);
    }

    function selectLocale(value) {
      var locale = normalizeLocale(value);
      if (!locale || closed) return;
      selectedLocale = locale;
      var token = ++localeToken;
      if (localeWaitT != null && typeof target.clearTimeout === 'function') {
        try { target.clearTimeout(localeWaitT); } catch (_) {}
        localeWaitT = null;
      }
      try { opts.onLocale({ locale: locale, restored: false }); } catch (_) {}
      markLocaleSelected(target, locale);

      // Bundle Indonesia sudah ada sejak boot. Seluruh locale non-Indonesia dimuat dinamis;
      // jangan munculkan Step 1 dengan fallback Indonesia/Inggris sambil unduhannya berjalan.
      if (locale !== 'id' && I18N && typeof I18N.hasCopy === 'function'
          && typeof I18N.whenAvailable === 'function'
          && !I18N.hasCopy(locale, 'onboarding.dialog-aria')) {
        localeBusy = locale;
        paint();
        try {
          I18N.whenAvailable(locale, 'onboarding.dialog-aria').then(function () {
            localeReady(locale, token);
          }, function () { localeReady(locale, token); });
        } catch (_) { localeReady(locale, token); return; }
        if (typeof target.setTimeout === 'function') {
          localeWaitT = target.setTimeout(function () { localeReady(locale, token); }, 5000);
        }
        return;
      }
      localeReady(locale, token);
    }

    /** Menyerahkan nama ke aplikasi. Dipanggil sekali, saat langkah nama ditinggalkan. */
    function commitName() {
      typedName = normalizeName(typedName);
      if (!typedName || typeof opts.onName !== 'function') return;
      try { opts.onName({ name: typedName }); } catch (_) {}
    }

    function renderNameSuggestions(list) {
      var sugEl = host.querySelector('[data-ob-name-suggestions]');
      if (!sugEl) return;
      var items = Array.isArray(list) ? list.filter(Boolean).slice(0, 4) : [];
      if (!items.length) {
        if (sugEl.style) sugEl.style.display = 'none';
        sugEl.innerHTML = '';
        return;
      }
      var label = escapeHtml(T('uname.try-suggestions', 'Available for you:'));
      sugEl.innerHTML = '<span class="fz-uname-suggest-label">' + label + '</span>'
        + items.map(function (cand) {
          var safe = escapeHtml(String(cand));
          return '<button type="button" class="fz-plain fz-uname-chip" data-ob-suggest="' + safe + '">@' + safe + '</button>';
        }).join('');
      if (sugEl.style) sugEl.style.display = 'flex';
      sugEl.querySelectorAll('[data-ob-suggest]').forEach(function (chipBtn) {
        var applyChip = function (ev) {
          if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
          var chosen = String(chipBtn.getAttribute('data-ob-suggest') || '').trim();
          if (!chosen) return;
          var inp = host.querySelector('[data-ob-name]');
          if (inp) inp.value = chosen;
          typedName = chosen;
          var errEl = host.querySelector('[data-ob-name-error]');
          if (errEl) { if (errEl.style) errEl.style.display = 'none'; errEl.setAttribute('hidden', 'hidden'); }
          if (sugEl.style) sugEl.style.display = 'none';
          var stEl = host.querySelector('[data-ob-name-status]');
          if (stEl) {
            stEl.className = 'fiezel-name-status fz-uname-status is-ok';
            stEl.textContent = '\u2713 ' + T('uname.available', { handle: chosen }, '@' + chosen + ' is available!');
            if (stEl.style) stEl.style.display = 'flex';
          }
          var nextBtn = host.querySelector('[data-ob-advance]');
          if (nextBtn) nextBtn.removeAttribute('disabled');
        };
        chipBtn.addEventListener('mousedown', applyChip);
        chipBtn.addEventListener('click', applyChip);
      });
    }

    function advance() {
      if (step === NAME_STEP) {
        typedName = normalizeName(typedName);
        // Tombolnya memang sudah nonaktif tanpa nama; penjagaan kedua di sini menutup jalur
        // Enter pada papan ketik, yang tidak melewati tombol sama sekali.
        if (!typedName) return;
        if (typeof opts.validateName === 'function') {
          var nextBtn = host.querySelector('[data-ob-advance]');
          var prevBtnText = nextBtn ? nextBtn.textContent : '';
          if (nextBtn) {
            nextBtn.setAttribute('disabled', 'disabled');
            nextBtn.textContent = T('onboarding.checking', 'Checking...');
          }
          var valResult = opts.validateName(typedName);
          var onResult = function (res) {
            if (res && res.ok === false) {
              if (nextBtn) {
                nextBtn.setAttribute('disabled', 'disabled');
                nextBtn.textContent = prevBtnText || T('onboarding.next');
              }
              var stEl = host.querySelector('[data-ob-name-status]');
              if (stEl && stEl.style) stEl.style.display = 'none';
              var errEl = host.querySelector('[data-ob-name-error]');
              if (errEl) {
                if (errEl.style) errEl.style.display = 'block';
                errEl.removeAttribute('hidden');
                errEl.textContent = res.message || T('social.error-handle-taken', 'That username is already taken — try a different variation.');
              }
              renderNameSuggestions(res.suggestions);
              var inp = host.querySelector('[data-ob-name]');
              if (inp && typeof inp.focus === 'function') inp.focus();
              return;
            }
            if (nextBtn) {
              nextBtn.removeAttribute('disabled');
              nextBtn.textContent = prevBtnText || T('onboarding.next');
            }
            commitName();
            if (nameOnly) { finish('name'); return; }
            if (selectedRole === 'guru') { finish('finish'); return; }
            goStep(sequenceStep(1));
          };
          if (valResult && typeof valResult.then === 'function') {
            valResult.then(onResult, function () { onResult({ ok: true }); });
          } else {
            onResult(valResult);
          }
          return;
        }
        commitName();
        if (nameOnly) { finish('name'); return; }
        if (selectedRole === 'guru') { finish('finish'); return; }
        goStep(sequenceStep(1));
        return;
      }
      if (step === COURSE_STEP) {
        if (!selectedCourse) return;
        if (returnedToPick && courseStage === 'pick') {
          courseStage = 'settings';
          returnedToPick = false;
          paint();
          return;
        }
        if (typeof opts.onCourse === 'function') { try { opts.onCourse({ course: selectedCourse }); } catch (_) {} }
        /* Murid yang masuk dengan kode KelasKu (layar masuk) langsung ke kelasnya — perilaku
           yang sama dengan kode yang dulu diketik di langkah nama. */
        if (typedClassCode || storedClassCode(target)) { finish('finish'); return; }
        goStep(sequenceStep(1));
        return;
      }
      if (step === 2 && slide < CAROUSEL_SLIDES.length - 1) { slide += 1; paint(); return; }
      if (isLastStep()) { finish('finish'); return; }
      if (step === 3 && selectedGoal && typeof opts.onGoal === 'function') {
        try {
          if (selectedGoal === 'scholarship') {
            var schPayload = { grade: selectedSchGrade, birthYear: selectedSchYear, birthMonth: selectedSchMonth };
            if (target && target.FiezelScholarshipRadar && typeof target.FiezelScholarshipRadar.syncFromOnboarding === 'function') {
              try {
                target.FiezelScholarshipRadar.syncFromOnboarding({
                  goal: 'scholarship',
                  course: selectedCourse,
                  scholarshipProfile: schPayload
                }, target.localStorage);
              } catch (_) {}
            }
            opts.onGoal({ goal: selectedGoal, level: selectedLevel, scholarshipProfile: schPayload });
          } else {
            opts.onGoal({ goal: selectedGoal, level: selectedLevel });
          }
        } catch (_) {}
      }
      goStep(sequenceStep(1));
    }

    function back() {
      if (step === 2 && slide > 0) { slide -= 1; paint(); return; }
      if (step === COURSE_STEP && courseStage === 'settings' && selectedCourse) {
        courseStage = 'pick';
        returnedToPick = true;
        paint();
        return;
      }
      // Langkah nama tidak punya langkah sebelumnya, dan mundur ke sana dari langkah
      // berikutnya tidak menghapus nama yang sudah diberikan - kolomnya terisi kembali
      // apa adanya.
      goStep(sequenceStep(-1));
    }

    function startPlacementNow() {
      // Tes penempatan mengambil alih seluruh layar. Onboarding harus SELESAI dulu, bukan
      // menunggu di belakangnya - lapisan yang tertinggal di atas kuis adalah jebakan.
      finish('placement');
    }

    /* m025-367: tombol Google di pemilih bahasa DICABUT. Masuk kini layar tersendiri yang
       WAJIB dan berdiri sebelum perkenalan (features/auth/fiezel-auth-screen.js); blok
       sekunder "Sudah punya akun?" di sini hanya akan menjadi pintu kedua ke hal yang sama. */
    function bind() {
      try {
        var localeButtons = host.querySelectorAll('[data-ob-locale]');
        for (var l = 0; l < localeButtons.length; l++) {
          (function (button) {
            if (button.hasAttribute('disabled')) return;
            button.addEventListener('click', function () {
              selectLocale(button.getAttribute('data-ob-locale') || '');
            });
          })(localeButtons[l]);
        }
        var jaPanel = host.querySelector('[data-ob-ja-panel]');
        var enPanel = host.querySelector('[data-ob-en-panel]');
        var zhPanel = host.querySelector('[data-ob-zh-panel]');
        var courseGrid = host.querySelector('[data-ob-course-grid]');
        var ipaToggle = host.querySelector('[data-ob-toggle-ipa]');
        if (ipaToggle) {
          ipaToggle.checked = selectedIpa;
          var initIpaSpan = host.querySelector('[data-ob-ipa-phonetic]');
          if (initIpaSpan && initIpaSpan.style) initIpaSpan.style.display = selectedIpa ? 'inline' : 'none';
          ipaToggle.addEventListener('change', function () {
            selectedIpa = !!ipaToggle.checked;
            var ipaSpan = host.querySelector('[data-ob-ipa-phonetic]');
            if (ipaSpan && ipaSpan.style) ipaSpan.style.display = selectedIpa ? 'inline' : 'none';
          });
        }
        function syncCourseStageUI() {
          var showSettings = courseStage === 'settings' && !!selectedCourse;
          if (courseGrid) {
            if (courseGrid.classList && typeof courseGrid.classList.toggle === 'function') {
              courseGrid.classList.toggle('is-hidden', showSettings);
            }
            if (courseGrid.style) {
              if (typeof courseGrid.style.setProperty === 'function') {
                courseGrid.style.setProperty('display', showSettings ? 'none' : 'flex', 'important');
              } else {
                courseGrid.style.display = showSettings ? 'none' : 'grid';
              }
            }
          }
          if (enPanel && enPanel.style) enPanel.style.display = (showSettings && selectedCourse === 'en') ? 'flex' : 'none';
          if (jaPanel && jaPanel.style) jaPanel.style.display = (showSettings && selectedCourse === 'ja') ? 'flex' : 'none';
          if (zhPanel && zhPanel.style) zhPanel.style.display = (showSettings && selectedCourse === 'zh') ? 'flex' : 'none';
          var cHead = host.querySelector('[data-ob-course-heading]');
          var cSub = host.querySelector('[data-ob-course-sub]');
          if (cHead) cHead.textContent = T(showSettings ? 'onboarding.lang-settings-title' : 'onboarding.course-title-v2');
          if (cSub) cSub.textContent = T(showSettings ? 'onboarding.lang-settings-desc' : 'onboarding.course-desc-v2');
          var nextBtn = host.querySelector('[data-ob-advance]');
          if (nextBtn) {
            if (selectedCourse) nextBtn.removeAttribute('disabled');
            else nextBtn.setAttribute('disabled', 'disabled');
          }
          if (uxOn('leanIntro')) {
            var vNum = showSettings ? 3 : 2;
            var topCounter = host.querySelector('[data-ob-top-counter]');
            if (topCounter) topCounter.textContent = vNum + ' / 5';
            var topDotsWrap = host.querySelector('[data-ob-top-dots]');
            var topDots = topDotsWrap && topDotsWrap.querySelectorAll ? topDotsWrap.querySelectorAll('i') : [];
            for (var ti = 0; ti < topDots.length; ti++) {
              if (topDots[ti].classList && typeof topDots[ti].classList.toggle === 'function') {
                topDots[ti].classList.toggle('is-done', ti < vNum);
                topDots[ti].classList.toggle('is-current', ti === vNum - 1);
              }
            }
          }
          var dotEls = host.querySelectorAll('.fiezel-dots .fiezel-dot');
          if (dotEls && dotEls.length === 5) {
            var activeIdx = showSettings ? 2 : 1;
            for (var di = 0; di < dotEls.length; di++) {
              if (dotEls[di].classList && typeof dotEls[di].classList.toggle === 'function') {
                dotEls[di].classList.toggle('is-active', di === activeIdx);
              }
            }
          }
        }
        host.querySelectorAll('[data-ob-change-course]').forEach(function (chg) {
          chg.addEventListener('click', function () {
            courseStage = 'pick';
            returnedToPick = true;
            syncCourseStageUI();
          });
        });
        host.querySelectorAll('[data-ob-course]').forEach(function (b) {
          b.addEventListener('click', function () {
            selectedCourse = normalizeCourse(b.getAttribute('data-ob-course'));
            courseStage = 'settings';
            returnedToPick = false;
            host.querySelectorAll('[data-ob-course]').forEach(function (x) {
              var on = x === b;
              if (x.classList && typeof x.classList.toggle === 'function') x.classList.toggle('is-selected', on);
              x.setAttribute('aria-checked', on ? 'true' : 'false');
              var chk = x.querySelector ? x.querySelector('.fz-card-check') : null;
              if (chk) {
                if (chk.classList && typeof chk.classList.toggle === 'function') chk.classList.toggle('is-checked', on);
                chk.textContent = on ? '\u2713' : '';
              }
            });
            syncCourseStageUI();
            if (selectedCourse && typeof microReact === 'function') {
              microReact('observing', 600, 'curious');
            }
          });
        });
        host.querySelectorAll('[data-ob-kana]').forEach(function (kb) {
          kb.addEventListener('click', function () {
            selectedKanaPref = kb.getAttribute('data-ob-kana') || 'learning';
            selectedFurigana = selectedKanaPref !== 'fluent';
            host.querySelectorAll('[data-ob-kana]').forEach(function (x) {
              var on = x === kb;
              if (x.classList && typeof x.classList.toggle === 'function') x.classList.toggle('is-selected', on);
              x.setAttribute('aria-checked', on ? 'true' : 'false');
            });
            updateFuriganaUI();
          });
        });
        var furiToggle = host.querySelector('[data-ob-toggle-furigana]');
        if (furiToggle) {
          furiToggle.addEventListener('click', function () {
            selectedFurigana = !selectedFurigana;
            updateFuriganaUI();
          });
        }
        function updateFuriganaUI() {
          var pill = host.querySelector('[data-ob-toggle-furigana]');
          var card = host.querySelector('[data-ob-sentence-card]');
          var status = host.querySelector('[data-ob-furi-status]');
          if (pill) {
            if (pill.classList && typeof pill.classList.toggle === 'function') {
              pill.classList.toggle('is-active', selectedFurigana);
            }
            pill.setAttribute('aria-pressed', selectedFurigana ? 'true' : 'false');
          }
          if (card && card.classList && typeof card.classList.toggle === 'function') {
            card.classList.toggle('hide-furigana', !selectedFurigana);
          }
          if (status) status.textContent = selectedFurigana ? 'ON' : 'OFF';
        }
        function updatePinyinUI() {
          var pill = host.querySelector('[data-ob-toggle-pinyin]');
          var card = host.querySelector('[data-ob-zh-sentence-card]');
          var status = host.querySelector('[data-ob-pinyin-status]');
          if (pill) {
            if (pill.classList && typeof pill.classList.toggle === 'function') pill.classList.toggle('is-active', selectedPinyin);
            pill.setAttribute('aria-pressed', selectedPinyin ? 'true' : 'false');
          }
          if (card && card.classList && typeof card.classList.toggle === 'function') card.classList.toggle('hide-furigana', !selectedPinyin);
          if (status) status.textContent = selectedPinyin ? 'ON' : 'OFF';
        }
        host.querySelectorAll('[data-ob-pinyin]').forEach(function (pb) {
          pb.addEventListener('click', function () {
            selectedPinyin = (pb.getAttribute('data-ob-pinyin') || 'learning') !== 'fluent';
            host.querySelectorAll('[data-ob-pinyin]').forEach(function (x) {
              var on = x === pb;
              if (x.classList && typeof x.classList.toggle === 'function') x.classList.toggle('is-selected', on);
              x.setAttribute('aria-checked', on ? 'true' : 'false');
            });
            updatePinyinUI();
          });
        });
        var pyToggle = host.querySelector('[data-ob-toggle-pinyin]');
        if (pyToggle) {
          pyToggle.addEventListener('click', function () {
            selectedPinyin = !selectedPinyin;
            updatePinyinUI();
          });
        }
        host.querySelectorAll('[data-ob-ruby]').forEach(function (rubyEl) {
          rubyEl.addEventListener('click', function () {
            var word = rubyEl.getAttribute('data-word') || '';
            var reading = rubyEl.getAttribute('data-reading') || '';
            var meaning = rubyEl.getAttribute('data-meaning') || '';
            var chip = host.querySelector('[data-ob-inspection-chip]');
            if (chip) {
              if (chip.style) chip.style.display = 'flex';
              var wEl = chip.querySelector('[data-ob-chip-word]');
              var rEl = chip.querySelector('[data-ob-chip-reading]');
              var mEl = chip.querySelector('[data-ob-chip-meaning]');
              if (wEl) wEl.textContent = word;
              if (rEl) rEl.textContent = '[' + reading + ']';
              if (mEl) mEl.textContent = meaning;
            }
            host.querySelectorAll('[data-ob-ruby]').forEach(function (r) {
              if (r.classList && typeof r.classList.remove === 'function') r.classList.remove('is-active');
            });
            if (rubyEl.classList && typeof rubyEl.classList.add === 'function') rubyEl.classList.add('is-active');
            if (typeof microReact === 'function') microReact('observing', 600, 'curious');
          });
        });
        var nameInput = host.querySelector('[data-ob-name]');
        if (nameInput) {
          var liveTimer = null;
          var liveSeq = 0;
          // Mengecat ulang seluruh langkah pada setiap ketikan akan mencabut fokus papan
          // ketik di tengah kata. Jadi hanya keadaan TOMBOL & umpan balik live yang disegarkan di sini.
          var sync = function () {
            typedName = String(nameInput.value == null ? '' : nameInput.value);
            var errEl = host.querySelector('[data-ob-name-error]');
            if (errEl) { if (errEl.style) errEl.style.display = 'none'; errEl.setAttribute('hidden', 'hidden'); }
            var sugEl = host.querySelector('[data-ob-name-suggestions]');
            if (sugEl && sugEl.style) sugEl.style.display = 'none';
            var stEl = host.querySelector('[data-ob-name-status]');
            if (stEl && stEl.style) stEl.style.display = 'none';
            var next = host.querySelector('[data-ob-advance]');
            if (!next) return;
            var cleaned = normalizeName(typedName);
            if (cleaned) next.removeAttribute('disabled');
            else next.setAttribute('disabled', 'disabled');

            if (typeof opts.checkNameLive === 'function') {
              var seqNow = ++liveSeq;
              if (liveTimer && typeof (target.clearTimeout || clearTimeout) === 'function') {
                (target.clearTimeout || clearTimeout)(liveTimer);
              }
              if (!cleaned) return;
              if (stEl) {
                stEl.className = 'fiezel-name-status fz-uname-status is-checking';
                stEl.textContent = T('uname.checking', 'Checking username availability...');
                if (stEl.style) stEl.style.display = 'flex';
              }
              var setT = target.setTimeout || setTimeout;
              liveTimer = setT(function () {
                Promise.resolve(opts.checkNameLive(cleaned)).then(function (chk) {
                  if (seqNow !== liveSeq || step !== NAME_STEP) return;
                  if (!chk) return;
                  if (chk.available === false || chk.ok === false) {
                    if (stEl && stEl.style) stEl.style.display = 'none';
                    if (errEl) {
                      if (errEl.style) errEl.style.display = 'block';
                      errEl.removeAttribute('hidden');
                      errEl.textContent = chk.message || T('social.error-handle-taken', 'That username is already taken — try a different variation.');
                    }
                    renderNameSuggestions(chk.suggestions);
                    if (next) next.setAttribute('disabled', 'disabled');
                  } else {
                    if (errEl) { if (errEl.style) errEl.style.display = 'none'; errEl.setAttribute('hidden', 'hidden'); }
                    renderNameSuggestions([]);
                    if (stEl) {
                      var h = chk.handle || cleaned.toLowerCase();
                      stEl.className = 'fiezel-name-status fz-uname-status is-ok';
                      stEl.textContent = '\u2713 ' + T('uname.available', { handle: h }, '@' + h + ' is available!');
                      if (stEl.style) stEl.style.display = 'flex';
                    }
                    if (next && normalizeName(typedName)) next.removeAttribute('disabled');
                  }
                }).catch(function () {});
              }, 260);
            }
          };
          nameInput.addEventListener('input', function () {
            sync();
            if (!nameReacted && normalizeName(typedName)) {
              nameReacted = true;
              microReact('curious', 820, 'idle');
            }
          });
          nameInput.addEventListener('focus', function () { nameReacted = false; });
          nameInput.addEventListener('keydown', function (event) {
            if (event && (event.key === 'Enter' || event.keyCode === 13)) {
              if (typeof event.preventDefault === 'function') event.preventDefault();
              sync();
              advance();
            }
          });
          try { if (typeof nameInput.focus === 'function') nameInput.focus(); } catch (_) {}
        }
        var backBtn = host.querySelector('[data-ob-back]');
        if (backBtn) backBtn.addEventListener('click', back);
        var skipAll = host.querySelector('[data-ob-skip]');
        if (skipAll) skipAll.addEventListener('click', function () {
          // Calm, BUKAN sedih: melewati perkenalan adalah jalan yang sah, dan wajah terakhir
          // yang murid lihat tidak boleh menghukumnya (spesifikasi 11 §2.2, audit 02 §2).
          // Wajah tenangnya menumpang fade 260ms milik is-leaving.
          pose('calm');
          finish('skip');
        });
        var stepSkip = host.querySelector('[data-ob-step-skip]');
        if (stepSkip) stepSkip.addEventListener('click', function () {
          // Di langkah terakhir tidak ada langkah berikutnya untuk dilewati: goStep(6) dijepit
          // kembali ke 5 dan hanya mengecat ulang layar yang sama, jadi tombolnya mati persis
          // di tempat ia paling terbaca sebagai jalan keluar - di sebelah "Mulai Belajar".
          if (isLastStep()) { finish('skip'); return; }
          goStep(sequenceStep(1));
        });
        // m025-117: pada langkah nama tombol ini LAHIR nonaktif lalu menyala saat murid
        // mengetik. Memasang listener hanya ketika ia sudah aktif berarti tombol yang
        // menyala kemudian tidak pernah punya listener - tombol hidup yang tidak melakukan
        // apa-apa. Listener selalu dipasang; advance() sendiri yang menolak nama kosong,
        // dan atribut disabled tetap menahan klik di peramban.
        var adv = host.querySelector('[data-ob-advance]');
        if (adv) adv.addEventListener('click', function () {
          if (adv.hasAttribute('disabled')) return;
          advance();
        });
        // PLACEMENT_STEP, bukan angka lepas: penomoran langkah bergeser saat Step 1 (nama)
        // ditambahkan, dan angka yang tertinggal di sini akan membuat tombol "Mulai tes
        // penempatan" diam-diam berubah menjadi tombol "Lanjut" biasa.
        var primary = host.querySelector('[data-ob-primary]');
        if (primary) primary.addEventListener('click', step === PLACEMENT_STEP
          ? function () {
            // Letupan semangat mengantar murid masuk ke tes (§2.2 langkah 4): excited
            // menumpang fade keluar; hari ini ia luruh ke encouraging lewat MASCOT_CHAIN.
            pose('excited');
            startPlacementNow();
          }
          : advance);
        var beginnerBtn = host.querySelector('[data-ob-beginner]');
        if (beginnerBtn) {
          beginnerBtn.addEventListener('click', function () {
            pose('excited');
            finish('beginner');
          });
        }
        var selectedPath = 'beginner';
        var pathCards = host.querySelectorAll('[data-ob-path]');
        for (var pIdx = 0; pIdx < pathCards.length; pIdx++) {
          (function (card) {
            var activatePath = function (e) {
              if (e && e.target && e.target.tagName === 'BUTTON') return;
              var pathVal = card.getAttribute('data-ob-path') || 'beginner';
              selectedPath = pathVal;
              pathCards.forEach(function (c) {
                if (c.classList && typeof c.classList.toggle === 'function') {
                  c.classList.toggle('is-selected', c === card);
                }
              });
            };
            card.addEventListener('click', activatePath);
            card.addEventListener('keydown', function (e) {
              if (e && (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar')) {
                if (e.target && e.target.tagName === 'BUTTON') return;
                if (typeof e.preventDefault === 'function') e.preventDefault();
                activatePath(e);
              }
            });
          })(pathCards[pIdx]);
        }
        var tierBtns = host.querySelectorAll('[data-ob-tier]');
        for (var tIdx = 0; tIdx < tierBtns.length; tIdx++) {
          (function (tBtn) {
            tBtn.addEventListener('click', function (e) {
              if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
              selectedPlacementTier = normalizePlacementTier(tBtn.getAttribute('data-ob-tier'));
              selectedPath = 'test';
              pathCards.forEach(function (c) {
                if (c.classList && typeof c.classList.toggle === 'function') {
                  c.classList.toggle('is-selected', c.getAttribute('data-ob-path') === 'test');
                }
              });
              tierBtns.forEach(function (x) {
                var on = x === tBtn;
                if (x.classList && typeof x.classList.toggle === 'function') x.classList.toggle('is-selected', on);
                x.setAttribute('aria-checked', on ? 'true' : 'false');
              });
              var soalPill = host.querySelector('[data-ob-soal-pill]');
              var soalNum = tBtn.getAttribute('data-tier-soal') || '15';
              if (soalPill) soalPill.textContent = soalNum + ' ' + T('guru.soal-count', 'soal');
              var descSpan = host.querySelector('[data-ob-tier-desc-text]');
              var tierDesc = tBtn.getAttribute('data-tier-desc') || '';
              if (descSpan && tierDesc) descSpan.textContent = tierDesc;
            });
          })(tierBtns[tIdx]);
        }
        var mainStartBtn = host.querySelector('[data-ob-main-start]');
        if (mainStartBtn) {
          mainStartBtn.addEventListener('click', function () {
            if (selectedPath === 'test') {
              var pBtn = host.querySelector('[data-ob-primary]');
              if (pBtn) pBtn.click();
              else startPlacementNow();
            } else {
              var bBtn = host.querySelector('[data-ob-beginner]');
              if (bBtn) bBtn.click();
              else finish('beginner');
            }
          });
        }
        var prev = host.querySelector('[data-ob-carousel-prev]');
        if (prev && !prev.hasAttribute('disabled')) prev.addEventListener('click', function () {
          pendingSlideDir = -1; // tatapan memimpin ke kiri sebelum turun ke isi slide
          back();
        });
        var nxt = host.querySelector('[data-ob-carousel-next]');
        if (nxt && !nxt.hasAttribute('disabled')) nxt.addEventListener('click', function () {
          pendingSlideDir = 1; // tatapan memimpin ke kanan sebelum turun ke isi slide
          advance();
        });
        var goalButtons = host.querySelectorAll('[data-ob-goal]');
        for (var i = 0; i < goalButtons.length; i++) {
          (function (button) {
            button.addEventListener('click', function () {
              selectedGoal = button.getAttribute('data-ob-goal') || '';
              paint();
              try {
                var advBtn = host.querySelector('[data-ob-advance]');
                var cardEl = host.querySelector('.fiezel-ob-card');
                var scroller = (cardEl && cardEl.scrollHeight > cardEl.clientHeight + 4) ? cardEl : host;
                if (advBtn && scroller && typeof advBtn.getBoundingClientRect === 'function') {
                  var advRect = advBtn.getBoundingClientRect();
                  var scrollerRect = scroller.getBoundingClientRect();
                  if (advRect.bottom > scrollerRect.bottom - 8) {
                    scroller.scrollTop += (advRect.bottom - scrollerRect.bottom + 20);
                  }
                }
              } catch (_) {}
            });
          })(goalButtons[i]);
        }
        var levelButtons = host.querySelectorAll('[data-ob-level]');
        for (var j = 0; j < levelButtons.length; j++) {
          (function (button) {
            button.addEventListener('click', function () {
              var value = button.getAttribute('data-ob-level') || '';
              selectedLevel = selectedLevel === value ? '' : value;
              // Reaksinya dicatat di sini, dimainkan companion() SETELAH cat ulang - anggukan
              // untuk memilih, penasaran untuk membatalkan; keduanya kecil dan dijeda.
              pendingChip = selectedLevel === value ? 'select' : 'deselect';
              paint();
            });
          })(levelButtons[j]);
        }
        var schGradeButtons = host.querySelectorAll('[data-ob-sch-grade]');
        for (var sg = 0; sg < schGradeButtons.length; sg++) {
          (function (button) {
            button.addEventListener('click', function () {
              var gv = Number(button.getAttribute('data-ob-sch-grade'));
              selectedSchGrade = (gv === 11 || gv === 12) ? gv : 10;
              paint();
            });
          })(schGradeButtons[sg]);
        }
        var schYearButtons = host.querySelectorAll('[data-ob-sch-year]');
        for (var sy = 0; sy < schYearButtons.length; sy++) {
          (function (button) {
            button.addEventListener('click', function () {
              var yr = Number(button.getAttribute('data-ob-sch-year'));
              selectedSchYear = selectedSchYear === yr ? null : yr;
              paint();
            });
          })(schYearButtons[sy]);
        }
        var schMonthButtons = host.querySelectorAll('[data-ob-sch-month]');
        for (var sm = 0; sm < schMonthButtons.length; sm++) {
          (function (button) {
            button.addEventListener('click', function () {
              var mo = Number(button.getAttribute('data-ob-sch-month'));
              selectedSchMonth = selectedSchMonth === mo ? null : mo;
              paint();
            });
          })(schMonthButtons[sm]);
        }
      } catch (_) { /* tanpa listener, tombol lewati global tetap ada lewat markup */ }
    }

    paint();
    try { doc.body.appendChild(host); } catch (_) { return { shown: false, reason: 'append_failed' }; }
    try { if (doc.documentElement && doc.documentElement.classList) doc.documentElement.classList.add('fz-ob-open'); } catch (_) {}
    try { if (doc.body && doc.body.classList) doc.body.classList.add('fz-ob-open'); } catch (_) {}
    // Cat pertama terjadi SEBELUM host masuk dokumen, jadi custom element-nya belum
    // ter-upgrade dan setState() waktu itu masih ditolak (komponen menolak sebelum
    // connect). Pose dipasang lagi di sini - sekali, bukan lewat penantian berulang.
    applyMascot();
    try {
      var initObLoc = I18N && typeof I18N.getLocale === 'function' ? I18N.getLocale() : 'id';
      if (initObLoc && initObLoc !== 'id' && I18N && typeof I18N.hasCopy === 'function' && !I18N.hasCopy(initObLoc, 'onboarding.dialog-aria')) {
        if (typeof I18N.loadLocale === 'function') I18N.loadLocale(initObLoc);
        if (typeof I18N.whenAvailable === 'function') {
          I18N.whenAvailable(initObLoc, 'onboarding.dialog-aria').then(function () {
            if (!closed) paint();
          });
        }
      }
    } catch (_) {}

    return {
      shown: true,
      element: host,
      close: function () { finish('close'); },
      stepIndex: function () { return step; },
      slideIndex: function () { return slide; }
    };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    CEFR_LEVELS: CEFR_LEVELS,
    JLPT_LEVELS: JLPT_LEVELS,
    CAROUSEL_SLIDES: CAROUSEL_SLIDES,
    MASCOT_SLIDES: MASCOT_SLIDES,
    MASCOT_CHAIN: MASCOT_CHAIN,
    MASCOT_SIZE: MASCOT_SIZE,
    resolveMascotState: resolveMascotState,
    LANGUAGE_STEP: LANGUAGE_STEP,
    LAST_STEP: LAST_STEP,
    NAME_STEP: NAME_STEP,
    PLACEMENT_STEP: PLACEMENT_STEP,
    NAME_MAX: NAME_MAX,
    normalizeName: normalizeName,
    normalizeLocale: normalizeLocale,
    goalOptions: goalOptions,
    languageMarkup: languageMarkup,
    nameMarkup: nameMarkup,
    carouselMarkup: carouselMarkup,
    goalMarkup: goalMarkup,
    placementMarkup: placementMarkup,
    scheduleMarkup: scheduleMarkup,
    summaryMarkup: summaryMarkup,
    completed: completed,
    markCompleted: markCompleted,
    storedName: storedName,
    storedRole: storedRole,
    normalizeRole: normalizeRole,
    storedLocale: storedLocale,
    storedClassCode: storedClassCode,
    storedCourse: storedCourse,
    storedScholarshipProfile: storedScholarshipProfile,
    markLocaleSelected: markLocaleSelected,
    COURSE_STEP: COURSE_STEP,
    COURSES: COURSES,
    HSK_LEVELS: HSK_LEVELS,
    PLACEMENT_TIERS: PLACEMENT_TIERS,
    normalizeCourse: normalizeCourse,
    normalizePlacementTier: normalizePlacementTier,
    storedPlacementTier: storedPlacementTier,
    courseMarkup: courseMarkup,
    needsName: needsName,
    show: show
  };
});
