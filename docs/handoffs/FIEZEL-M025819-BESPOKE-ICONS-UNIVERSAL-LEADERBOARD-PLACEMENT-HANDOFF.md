# FIEZEL Handoff Dossier — `m025-819`

- **Otoritas**: OWNER / MASTER
- **Status**: READY — Seluruh gerbang mutu & audit empiris multi-perangkat 100% HIJAU (`m025-819`)

## Ringkasan Rilis
Rilis menyeluruh pengalaman pengguna baru & pengguna terinstal di seluruh permukaan PWA FIEZEL (Mobile, Tablet, dan Desktop) serta infrastruktur Cloudflare D1:

1. **Eliminasi Permanen Maskot Statis Pensiun (`mochi-mascot-idle.png`) & Mochi 3D Mata Berbinar**:
   - Menghapus total seluruh berkas `mochi-mascot-idle.png` dari repositori, aset bundel, dan `dist/voice-studio.js`, serta mengunci larangannya di `tests/kawan-bicara-lock-in-gate-test.js`.
   - Menyempurnakan ekspresi idle 3D Daifuku Mochi (`mochi-mascot/fiezel-mochi.js` & `features/mascot/fiezel-mochi-companion.js`) di Beranda agar tenang tanpa garis komik (`fxType: 'none'`) dengan pantulan bintang 4-titik berbinar (`drawEyeStar4`).

2. **Sistem Ikon Vektor Duotone Eksklusif FIEZEL (Nol Emoji OS / AI Slop)**:
   - Memperluas `features/ui/fiezel-icons.js` menjadi 46 ikon vektor SVG duotone eksklusif (`24×24`) dan mengganti seluruh ikon emoji bawaan OS di `index.html`, `undercover.html`, `app.js`, modul `features/**`, katalog `features/i18n/**` (9 bahasa), dan `features/voice-studio/**`.

3. **Kontras Teks Terang AAA & Tata Letak Layar Penuh (Mobile, Tablet, Desktop)**:
   - Memperbaiki kontras teks di seluruh modal (`#modalPanel`), lembar Pre-Flight Tes Level, kartu umpan balik mikro (`.fzc-placement-fb`), dan kartu hasil gelap (`.result-level`).
   - Memperbaiki tata letak **Kawan Bicara (`call.html` / `App.tsx`)** agar memenuhi lebar dan tinggi layar secara simetris pada Tablet & Desktop (`max-w-[1520px]`, `md:grid-cols-12 md:items-stretch`, `flex-1 min-h-0`).
   - Memperbaiki tata letak **Kuis Bacaan Desktop** menjadi 2 kolom setara tanpa kotak maskot terpotong di tepi kanan, menempatkan menu **Sidebar kiri tepat di tengah vertikal (`justify-content: safe center`)** lengkap dengan **Motif Porselen Orbital Konsentris Murni** (`nav.bottomnav::before` & `::after`, bebas elemen sudut/bagan semu & bebas AI-slop), menghapus kebocoran `mask-image` / `padding-right: 28px` pada tepi kanan seluruh tab (`.progress-tabs`, `.grammar-hub-tools`, `.ch-chip-strip`, `.fz-sch-filter-bar`) di Mobile, Tablet, dan Desktop, serta merapikan halaman **Progres Desktop** menjadi pita 5-KPI penuh + Bento 2 kolom bebas ruang hampa.
   - Menyinkronkan penuh **467 kunci lokalisasi baru (`467 × 9 = 4.203` entri)** untuk `beasiswa.*`, `univ.*`, `nav.scholarships*`, `kursus-ja.nav.scholarships*`, `ggate.*`, `onboarding.sch-*`, `masukan.*`, dan `placement.guided-start-toast` ke seluruh 9 bahasa (`id`, `en`, `th`, `ms`, `vi`, `fil`, `ja`, `km`, `ru`) beserta pemulihan judul otomatis pada notifikasi `scholarship_alert` di `localStorage`.

4. **Unggah Foto Profil & Sinkronisasi Lintas Perangkat**:
   - Mendukung pemotongan gambar otomatis (`192×192` WebP/JPEG) melalui medali avatar atas (`#fzTopAvatarBtn`) dan kartu Profil (`#viewProfile`), tersinkronisasi penuh ke `account_cloud_state` D1.

5. **Papan Peringkat Universal Top 100 Harian & Lencana Notifikasi Berangka**:
   - Menambahkan SLOT 18 (`workers/api/route-leaderboard.js`: `GET /api/leaderboard/universal` & `POST /api/leaderboard/sync`) dengan *auto-backfill* seluruh akun terdaftar (`account_cloud_state`, `social_profile`, `auth_account`) ke tabel D1 `universal_leaderboard` yang diperbarui setiap hari (WIB).
   - Mengirimkan notifikasi harian otomatis pada PWA masing-masing pengguna **Juara 1–100**.
   - Memperbaiki lencana lonceng notifikasi (`#fzNotifBadge`) agar menampilkan angka jumlah notifikasi belum dibaca (`1`, `2`, `5`, `9+`) secara tegas dan otomatis hilang (`hidden`) begitu dibuka/dibaca.

6. **Tes Penempatan Adaptif Ramah Pengguna Baru & Apresiasi Gem (`+1.000` / `+3.000` Gem)**:
   - Pre-Flight Modal dengan 3 titik mulai (*Baru Mulai A1 / Pernah Belajar A2 / Sudah Lancar B1+*) dan 2 gaya tes (*Tes Mandiri Cepat* vs *Ditemani Mochi · Gratis Welcome Pass*), tombol jujur *Belum tahu · Lewati dulu*, kalibrasi IRT 3PL berbobot, serta hibah idempoten **+1.000 Gem Diamond** untuk pengguna baru dan **+3.000 Gem** untuk pengguna lama yang sudah menginstal FIEZEL.
   - Isolasi vokal manusia (`90–3950 Hz` bandpass + VAD) pada Mochi Voice SOS dan Kawan Bicara.

7. **Stabilitas Sesi Universal Lintas Kursus (`EN`/`JA`/`ZH`), Panggung Mochi 3D Terpisah di Tablet & Desktop, Pemilih Kursus Minimalis, & Peningkatan Mochi SOS + Kawan Bicara**:
   - **Zero-Force-Close Universal**: Menambahkan penjaga sesi interaktif `isInteractivePracticeActive()` (`FiezelStage.isInteractiveActive`), melindungi `LESSON_STAGE_KINDS` (`grammar-lesson`), mempertahankan `state.view`/`state.quizActive` di `activateAccountState` & `applyAccountCloudSnapshot`, mencegah pembajakan kursus `ja`/`zh` kembali ke `en`, menahan auto-reload split-brain di `fiezel-boot-tail.js`, dan menghilangkan reentransi `renderInner()` (`_inRenderInner`).
   - **Panggung Mochi 3D Terpisah di Tablet & Desktop**: Pada Tablet (`768px–1023px`) dan Desktop (`>=1024px`), maskot Mochi 3D + toggle `Bantuan Mochi` + visualizer dua arah tampil di panggung porselen tersendiri (`.fz-paw-side`) berdampingan dengan kartu kuis.
   - **Mochi SOS & Kawan Bicara Generasi Baru**: Aktivasi pertama langsung merespons seketika tanpa modal penghalang, menampilkan visualizer dua arah penuh (`MOCHI` ↔ `KAMU` + label status live), serta mengaktifkan Silero VAD v5 + klasifikasi akustik 512-FFT (`vehicle_rumble`, `horn_siren`, `wind_broadband` vs vokal harmonik manusia) dan *barge-in* sub-160ms tanpa kehilangan suku kata awal.
   - **Beranda Mochi 3D Tunggal, Pemilih Bahasa Kursus Minimalis Eksklusif, & Splash Koreografi OG Skala Penuh**: Menghapus tumpang tindih gambar maskot 2D lama di Beranda, merombak pemilih bahasa kursus topbar menjadi bendera SVG kustom + nama bahasa bersih bebas AI-slop, mempertahankan koreografi penuh *sparkle/equalizer/stamp* splash dengan skala besar di Tablet (`456px`) & Desktop (`520px`), serta mengunci gulir & navigasi selama Tur 7-Langkah aktif.

8. **Tipografi Jepang Universal Presisi (Zero-Split Flow), Panggung Maskot Reading Diperbesar, & Full-Viewport Two-Stage Listening + Speaking Studio Lintas Kursus (`EN`/`JA`/`ZH`)**:
   - **Tipografi Jepang & Furigana Presisi**: Menghapus spasi pemisah kata buatan (*wakachigaki*) ke `<wbr>` pada kuis, pilihan jawaban, pembahasan, bacaan Dokkai, dan Chōkai (`fiezel-ja-ui.js`, `fiezel-jlpt-listening.js`), mengecualikan teks CJK dari `FiezelWatermark.guard` agar tag `<ruby>` tidak terpecah oleh ZWSP, serta menonaktifkan `"palt" 1` di permukaan kuis/Chōkai dengan kontras tinta `#0F172A` dan furigana `#9F1239`.
   - **Panggung Maskot Reading / Dokkai**: Menurunkan kotak pertanyaan `.quiz-bubble` tepat di atas `.options` sehingga panggung porselen `.fz-paw-above` dan maskot 3D Mochi tampil jauh lebih lega dan proporsional (`224px–276px`).
   - **Studio Listening & Speaking Lintas Kursus (`EN`/`JA`/`ZH`)**:
     * **Inggris**: Topbar penuh `64px` (`[✕]`, progres, `[💎 Gem]`, `[Level]`, `[?]`), penghapusan pil teknis `.fsl-kicker` & kunci hantu `.fsl-side-caption`, perbaikan kontras heading `#0F172A` di `panggung-suara.css` & `speaking-listening-addon.css`, serta tata letak Two-Stage lebar (`min(1260px, 94vw)`) dengan panggung 3D Mochi terpisah di Tablet & Desktop.
     * **Jepang (Chōkai)**: Studio Two-Stage layar penuh di Desktop & Mobile dengan panggung 3D Mochi + kontrol audio di kiri, pertanyaan + 4 opsi berfurigana di kanan, serta lembar Naskah & Pembahasan kontras tinggi.
     * **Mandarin (Tīnglì 听力 & Kǒuyǔ 口语)**: Studio Two-Stage layar penuh terhubung penuh ke Braincore (`updateMastery`, `bktRecord`, `recordZhVisualTelemetry`), filter HSK 1–6 + sakelar Pinyin, sintesis suara Mandarin, dan pengenalan ucapan `zh-CN`.

## Bukti Pengujian Empiris (Playwright Headless & Unit Gates)
- **Roleplay E2E Multi-Perangkat (`Mobile 390×844`, `Tablet 820×1180`, `Desktop 1440×900`)**: 53/53 pemeriksaan lulus 100% dengan 0 `pageerror`, 0 kebocoran emoji OS, 0 isu kontras WCAG, 0 `undefined`/`NaN`, dan keselarasan penuh layar.
- **Gerbang Otomatis**:
  - `node tests/universal-leaderboard-test.js` — PASS
  - `node tests/kawan-bicara-lock-in-gate-test.js` (36/36) — PASS
  - `node tests/voice-studio-ui-architecture-test.js` (8/8) — PASS
  - `node tests/multi-device-comfort-test.js` (8/8) — PASS
  - `node tests/pwa-cold-boot-seamless-test.js` — PASS
  - `node tests/id-golden-snapshot-test.js` & `node tests/th-ui-leak-test.js` (5.365 kunci 1:1) — PASS
  - `node tests/placement-accuracy-test.js` & `node tests/mochi-voice-sos-test.js` (30/30) — PASS
  - `node tests/universal-session-stability-test.js` (8/8) — PASS
  - `node tests/speaking-listening-test.js` (45/45), `node tests/gems-test.js` (34/34), `node tests/listening-exam-test.js` (38/38), `node tests/speaking-exam-test.js` — PASS
  - `node tests/chokai-multi-voice-protocol-test.js`, `node tests/mandarin-blueprint-integrity-test.js`, `node tests/mandarin-pinyin-ruby-test.js`, `node tests/mandarin-tutor-braincore-feedback-test.js` — PASS
  - `node tests/remote-gem-grant-test.js` (7/7) & `node tests/account-cloud-sync-test.js` (8/8) — PASS
  - `node tests/social-frontend-test.js` (71/71) & `node tests/social-schema-contract-test.js` (79/79) — PASS
  - `node tests/gate-registry-test.js` — PASS

## Daftar Berkas Utama yang Disentuh
- `index.html`, `undercover.html`, `app.js`, `style.css`, `fiezel-2.css`
- `features/ui/fiezel-icons.js`, `features/ui/fiezel-tactile-clay.css`, `features/ui/mobile-edge-fit.css`, `features/ui/fiezel-vivid.css`
- `mochi-mascot/fiezel-mochi.js`, `features/mascot/fiezel-mochi-companion.js`, `features/mascot/fiezel-mochi-voice-sos.js`
- `features/voice-studio/src/**` & `features/voice-studio/dist/**`
- `features/i18n/copy-id-*.js`, `features/i18n/copy-th-*.js`, `features/i18n/locales/**`
- `workers/api/route-leaderboard.js`, `workers/api/route-gem-grant.js`, `workers/api/route-legacy.js`, `workers/api/route-slots.js`, `workers/api/schema.js`
- `tests/universal-leaderboard-test.js`, `tests/kawan-bicara-lock-in-gate-test.js`, `tests/remote-gem-grant-test.js`, `.github/workflows/quality.yml`
- Penghapusan permanen: `assets/brand/mochi-mascot-idle.png`

## Catatan Utang Teknis & Langkah Berikutnya (Roadmap)
- Tidak ada utang teknis pemblokir; seluruh 6 titik sinkronisasi versi (`BUILD-VERSION.json`, `sw.js`, `core-config.js`, `fiezel-diag-panel.js`, `kurikulum.html`, `misi.html`, `call.html`) diselaraskan melalui `tools/bump-build.mjs`.
- **Langkah berikutnya**: Memantau telemetri harian `universal_leaderboard` di Cloudflare D1 pada pergantian hari WIB serta konversi penyelesaian Tes Level pengguna baru pasca-rilis `m025-819`.
