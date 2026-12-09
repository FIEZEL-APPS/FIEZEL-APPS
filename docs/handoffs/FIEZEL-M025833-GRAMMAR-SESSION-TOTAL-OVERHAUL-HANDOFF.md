# FIEZEL M025-833 — Total Grammar Session Overhaul, 192 Authentic Mandarin HSK Items, & Interactive Grammar Deck Handoff Dossier

- **Build Version**: `m025-833`
- **Branch**: `feat/grammar-overhaul-3aa1` (Worktree terisolasi, steril dari permukaan terproteksi Auth / Onboarding / Manifest / Landing / SW Runtime)
- **Tanggal Rilis**: 9 Desember 2026
- **Cakupan**: Mesin Soal & Penjelasan Grammar (`en`, `ja`, `zh`), Bank 192 Tata Bahasa Mandarin HSK 1–6 Trilingual (`id`, `en`, `th`), Lokalisasi 9 Bahasa (`id, th, en, vi, ms, fil, ja, km, ru`), Braincore Scaffolding & Anti-Leak Hint, serta UI/UX **Interactive Grammar Deck** & **Feedback Bottom Sheet** Mobile/Desktop.

---

## 1. Ringkasan Temuan Audit & Alasan Perubahan

Audit empiris berbasis probe Playwright headless (`390x844` Mobile & `1280x800` Desktop) serta umpan balik desain langsung dari pengguna mengidentifikasi **16 isu inti (`Q1–Q5`, `E1–E4`, `U1–U6`)** ditambah perombakan pengalaman bacaan aturan tata bahasa:

1. **Perombakan Total 192 Pola Tata Bahasa Mandarin HSK 1–6 (`Q1`)**:
   - Menggantikan seluruh 192 templat sintetis rusak (`"我们在学校____好。"` dengan opsi kata ganti `"你 / 你在 / 在你了 / 你着过"`) menjadi 192 soal HSK 1–6 autentik lengkap dengan 3 distraktor bermiskonsepsi spesifik, rantai penalaran 3 langkah (`->`), dan penjelasan trilingual (`id`, `en`, `th`) tersinkronisasi di 4 berkas (`content/zh/grammar-templates-zh.json`, `features/mandarin/mandarin-grammar-bank.js`, `features/i18n/mandarin-en.json`, `features/i18n/sides/th/mandarin.json`).
   - Memperbaiki pembangun kurikulum Mandarin `zhLessons` di `app.js` agar mengindeks seluruh 192 keterampilan (`gram-zh-001..192`) dengan judul terlokalisasi serta penguncian prasyarat bertahap (3 materi fondasi terbuka di awal tiap level, materi 4+ terkunci progresif).
   - Memperbaiki `applyContentLocale()` di `app.js` agar mode bahasa Thai (`loc === 'th'`) pada kursus Mandarin (`tl === 'zh'`) menerapkan overlay `zhCourseGrammar` berbahasa Thai secara utuh.
2. **Interactive Grammar Deck — Anti-Artikel & Ramah Mata (`Q5`, Umpan Balik Desain Pengguna)**:
   - Mengubah blok penjelasan aturan yang semula berupa dinding teks panjang menyerupai artikel menjadi komponen interaktif `.fz-gdeck` (`renderStructuredGrammarDeck`):
     - **Tab Segmented `Rumus Kilat`**: Menampilkan pemetaan kondisi `→` bentuk kata secara instan (terbaca dalam 3 detik).
     - **Tab `Slide Contoh (1/N)` (*Horizontal Snap-Carousel*)**: Memecah penjelasan panjang menjadi kartu satu-konsep yang bisa di-*swipe* atau dinavigasi satu per satu lengkap dengan kotak `CONTOH` terpisah, tombol `‹ ›`, dan indikator titik aktif.
     - **Keping Rumus Sintaksis Visual (`.fz-gdeck-eq`)**: Mengubah rumus pola Mandarin/Jepang (`Subjek + [Waktu] + 在 + [Tempat] + Kata Kerja + Objek`) menjadi susunan keping token visual yang rapi.
     - **Varian Gelap (`.fz-gdeck.is-dark`)**: Diterapkan pada `#grammarHintPopover` Tingkat 2 (`Aturan Pola`).
3. **Hierarki Baru Feedback Bottom Sheet & Eliminasi Gaya Bahasa *AI-Slop* (`U1`, `E2`, `E4`)**:
   - Menghapus tanda baca *em-dash* (`—`) bergaya *AI-slop* dari lencana vonis di seluruh 9 bahasa (`"Belum tepat, yuk cek polanya"` / `"Not quite right, let's check why"`), serta membersihkan sisa *em-dash* pada stempel ingatan dan alasan opsi.
   - Mengganti baris jawaban sebaris yang berantakan dengan **Grid Perbandingan 2 Kolom Berdampingan (`.fz-ans-compare`)**: kotak `PILIHANMU` (merah muda lembut) `→` kotak `YANG TEPAT` (hijau zamrud lembut), otomatis bertumpuk rapi bila kalimat panjang (`> 26` karakter).
   - Menyatukan diagnosis kesalahan dan kesimpulan inti ke dalam kartu `.fz-insight-card` berhierarki bersih tanpa tumpukan *border-left* tebal.
   - Menghapus duplikasi penomoran `"Langkah 1:"` di samping lencana lingkaran `(1)` pada `stepTutorGuidanceMarkup()` dan `stepTutorLocalSteps()`.
   - Memperbaiki `.feedback-drawer-details` (`flex-shrink: 0; overflow: visible`) agar tombol `Buka Pembahasan` ↔ `Tutup Pembahasan` menggulir mulus ke seluruh isi pembahasan, serta memulihkan warna semantik solid pada tombol utama `#quizSheetNext` (`#10B981` saat benar, `#E11D48` saat salah).
4. **Anti-Leak Hint `token-order`, Morfologi Gloss, Retry Non-Blokir, Mistake Vault, & AI Tutor 9 Bahasa (`Q2`, `Q3`, `Q4`, `E1`, `E3`, `U2–U6`)**:
   - `fiezel-grammar-upgrade.js`: Menyambungkan `getAppState()` ke `self.__getFiezelState()` agar **Mistake Vault** dan **Mastery Tier** membaca state hidup (`E1`); menyensor `q.blankAnswer` pada petunjuk `token-order` Tingkat 3 & 4 (`Q2`); mengganti emoji OS `💡` dengan ikon vektor Lucide (`U6`).
   - `app.js`: Menambahkan `learningIntensityChosen` ke preferensi tersanitasi (`Q4`), memperluas `tokenGlossMap()` dengan 58 verba tak beraturan & stemming morfologis Inggris (`Q3`), menjaga huruf kapital romaji/akronim di `grammarCausalKey()` (`E2`), menghapus modal gelap pemblokir otomatis pada salah percobaan pertama (`U4`), menahan `#fzRitual` selama `.quiz-shell` aktif (`U5`), serta memperluas `explainWithAI()` ke seluruh 9 bahasa antarmuka (`E3`).
   - `fiezel-tactile-clay.css` & `style.css`: Memperbaiki kontras cincin `.path-ring` terbuka menjadi `#FFFDF9` (`U2`), membuat `.grammar-hub-tools` *flex-wrap* tanpa terpotong di layar ponsel `390px` (`U3`), dan memperbaiki padding `.lesson-skip-link` serta tombol tutup `.hint-close-btn` (`U3`, `U6`).

---

## 2. Bukti Pengujian Empiris (Playwright Headless Chromium)

Seluruh alur diuji menggunakan peramban Chromium Playwright headless (`Cache-Control: no-store`) pada viewport Mobile (`390x844`, DPR 2) dan Desktop (`1280x800`, DPR 2):
- **Grammar Hub Inggris & Mandarin**: Kartu *Koleksi Kesalahan* (*Mistake Vault*) terdeteksi aktif (`vaultCount: 1`), seluruh 5 tombol bilah alat muat penuh di dalam `390px` tanpa terpotong (`right <= 378px`), cincin simpul terbuka kontras tinggi (`rgb(255, 253, 249)`), dan Mandarin menampilkan 24 pelajaran HSK 1 berjudul manusiawi (`"1. Perkenalan Diri · Susunan Kalimat Dasar"`, `3` terbuka + `21` terkunci prasyarat).
- **Interactive Grammar Deck**: Terverifikasi merender 2 tab (`Rumus Kilat` & `Slide Contoh (3)`), berpindah mulus antar-slide saat tombol navigasi diklik (`activeSlideCheck: 1`), merender varian gelap `.fz-gdeck.is-dark` pada `#grammarHintPopover` Level 2/4, serta merender 6 keping rumus sintaksis visual pada Mandarin Lesson 1.
- **Anti-Leak Hint & Mode Ukur**: Petunjuk Level 3 & 4 pada `token-order` terbukti menyamarkan `blankAnswer` menjadi `…` (`leakedInLvl3: false`, `leakedInLvl4: false`), dan tes penempatan CAT (`C1` pada `tests/grammar-feedback-regression-test.js`) terbukti `0` kebocoran tombol petunjuk maupun intip arti di seluruh jenis soal.
- **Feedback Bottom Sheet**: Pil status terbukti bebas *em-dash* (`hasEmDashInPill: false`, `hasEmDashInHero: false`), `.fz-ans-compare` dan `.fz-insight-card` tampil proporsional, langkah penuntun bebas duplikasi `"Langkah N:"`, tombol `Buka Pembahasan` ↔ `Tutup Pembahasan` membuka penuh laci `.feedback-drawer-details`, dan CTA `#quizSheetNext` merender warna `#E11D48` / `#10B981` dengan teks `#FFFFFF`.

---

## 3. Daftar Seluruh Berkas yang Disentuh

- **Core Runtime & Fitur Grammar**:
  - `app.js`
  - `features/grammar/fiezel-grammar-upgrade.js`
- **Stylesheets Sumber Asli (Zero Patch-CSS Sprawl)**:
  - `style.css`
  - `features/ui/fiezel-tactile-clay.css`
  - `features/grammar/grammar-upgrade.css`
- **Bank Konten & Lokalisasi Mandarin Trilingual**:
  - `content/zh/grammar-templates-zh.json`
  - `features/mandarin/mandarin-grammar-bank.js`
  - `features/i18n/mandarin-en.json`
  - `features/i18n/sides/th/mandarin.json`
- **Katalog i18n 9 Bahasa**:
  - `features/i18n/copy-id-app-d.js`, `features/i18n/copy-th-app-d.js`
  - `features/i18n/copy-id-app-e.js`, `features/i18n/copy-th-app-e.js`
  - `features/i18n/locales/{en,id,th,vi,ms,fil,ja,km,ru}/{grammar,quiz}.json`
- **Pengujian, Baseline, & Sinkronisasi Build (`m025-833`)**:
  - `tests/grammar-feedback-regression-test.js`
  - `id-golden-baseline.json`
  - `reports/th-ui-leak-report.json`
  - `coordination/BUILD-VERSION.json`, `sw.js`, `core-config.js`, `features/neural-voice/fiezel-diag-panel.js`, `kurikulum.html`, `misi.html`
  - `docs/handoffs/FIEZEL-M025833-GRAMMAR-SESSION-TOTAL-OVERHAUL-HANDOFF.md`

---

## 4. Status Kelulusan Gerbang Mutu Lokal & Catatan Utang Teknis

- **22/22 Gerbang Mutu Lokal LULUS 100%**:
  - `tests/id-golden-snapshot-test.js`: HIJAU (13/13 berkas terkunci identik, 5/5 jangkar sesuai)
  - `tests/th-ui-leak-test.js`: PASS (5.382 kunci `id` memiliki padanan `th` lengkap, 0 kebocoran baru)
  - `tests/curriculum-cache-version-test.js`: PASS (selaras `m025-833`)
  - `tests/gate-registry-test.js`: PASS (10/10)
  - `tests/grammar-8-upgrades-full-test.js`: PASS (9/9)
  - `tests/grammar-vocab-leveling-test.js`: PASS (10/10)
  - `tests/grammar-ux-p1-2026-10-04-test.js` & `tests/grammar-ux-p3-2026-10-04-test.js`: PASS (11/11 & 23/23)
  - `tests/grammar-feedback-regression-test.js`: PASS (24/24)
  - `tests/e2e-level-grammar-test.js`, `tests/grammar-unlock-test.js`, `tests/level-grammar-contract-test.js`: PASS
  - `tests/mandarin-tutor-braincore-feedback-test.js` (192/192) & `tests/mandarin-blueprint-integrity-test.js` (8/8 Pilar): PASS
  - `tests/i18n-english-first-and-purity-test.js` (14/14) & `tests/i18n-leak-guard-test.js`: PASS
  - `tests/learning-integrity-2026-10-04-test.js` (36/36), `tests/alasan-soal-test.js`, `tests/paw-mascot-test.js`, `tests/r2-ux-overhaul-smoke-test.js`, `tests/voice-studio-reformulation-translation-test.js`: PASS
- **Catatan Utang Teknis**:
  - Berkas kanon `grammar-explanations-id.json` sengaja tidak dimodifikasi byte-nya (dikunci SHA256 oleh `id-golden-snapshot-test.js`); dekomposisi struktur ke dalam `Rumus Kilat` dan `Slide Contoh` dilakukan secara deterministik saat render melalui `parseGrammarRuleDeck()`, sehingga 100% kompatibel mundur tanpa risiko merusak korpus kanon Indonesia.
