# FIEZEL Handoff Dossier — `m025-829`

## 1. Ringkasan Temuan Audit & Alasan Perubahan

1. **Sesi Listening Semua Kursus (`EN`, `JA`, `ZH`, & Kuis Reguler `app.js`)**:
   - **Akar Masalah**: Batas tunggu `AudioService.play` (`9000ms`) memutus siklus animasi sebelum dialog panjang selesai; tombol pilihan jawaban pada sesi ulang (*replay*) dan Mandarin belum dikunci selama audio berputar; serta `slPawReady()` & `isSplashActive()` mencegah 3D Mochi tampil pada layar Listening Inggris.
   - **Solusi**: Memperpanjang batas tunggu `contentType: 'listening'` ke `120000ms` (menjaga kontrak `9000ms` reguler), mengunci seluruh opsi jawaban selama audio pertama maupun *replay*, menghentikan audio seketika saat jawaban dipilih, menyambungkan sinkronisasi vokal mulut 3D Mochi (`A/I/U/E/O/MBP` + Furigana + Pinyin + penutupan bibir `open = 0` saat jeda), serta merampingkan UI/UX menjadi satu layar bersih tanpa *scroll*.

2. **Sistem Mochi Voice SOS & Flowing Audio Visualizer**:
   - **Akar Masalah**: Tampilan dipenuhi teks/popup pengantar, lambat mengeluarkan suara awal, dan menerima derau latar (suara kucing frekuensi tinggi / deru mesin frekuensi rendah) sebagai ucapan murid.
   - **Solusi**: Menambahkan validator pita fundamental dada manusia (`85–365 Hz` + `pitchCorr >= 0.34`) di `classifyAcousticFrame()`, memangkas popup/banner berlebih, menurunkan *watchdog* pembuka ke `2200ms`, serta memasang visualizer 28 batang melintang di bawah bayangan Mochi (`#3E4352` abu-abu gelap saat OFF, `#FEF3C7 -> #FACC15` *butter yellow* saat ON).

3. **FIEZEL Signature Organic Language Pattern, Gelombang 3D Topbar, Kaca Riak Air, & Liquid Bulge Dock**:
   - **Komponen Background Organik (`fiezel-organic-pattern.js`)**: Mengimplementasikan palet Warm Ivory (`#FFF9ED`), Secondary Cream (`#F8F0DF`), Pale Vanilla (`#FFFDF7`), dan garis Soft Champagne Beige (`#EBD8B3`) dengan peta kontur topografi organik (`720×720`) + *thin-line hand-drawn language doodles* (`520×520`) secara proporsional dan *seamless*.
   - **Topbar Gelombang Porselen 3D Menyatu & 4 Tombol Aksi Ringkas**: Menghilangkan garis pembatas lurus di bawah `header.topbar`, menyatukan badan topbar langsung ke gelombang porselen 3D di atas kartu panggung Mochi, dan mengecilkan 4 tombol aksi kanan ke skala `29px`.
   - **Tombol Kaca Cair & Sentuhan Air (`Yuk Latihan →`)**: Menambahkan meniskus kaca zamrud refraktif dan cincin gelombang air kaustik dari titik sentuh jari (`pointerdown`/`pointermove`) disertai pantulan apung (*water buoyancy*).
   - **Tab Bar Hitam Obsidian (`#18161A`)**: Menambahkan lekukan meniskus tangen dinamis di kedua bahu `Kawan Bicara` serta efek *liquid bulge* pada tab aktif.

4. **Studio & Area Promosi Beranda (Owner Dashboard -> API -> Beranda Murid)**:
   - Menambahkan `workers/api/route-promos.js` (penyimpanan Cloudflare KV `CFG` `cfg:home_promos_v1`, otorisasi waktu-konstan `ctEq(OWNER_TOKEN_HASH)`, validasi *magic-bytes* biner `.jpg` `FFD8FF` & `.png` `89504E47`, aturan 1 kartu promo aktif tunggal, serta tersembunyi bersih saat `OFF`).
   - Menambahkan tab **Studio Promosi Beranda** di `workers/owner/index.js` dengan 6 template grafis ceria, unggah foto `.jpg`/`.png` transparan, 4 bingkai foto, 3 mode aksi (`internal`, `external`, `modal`), dan pratinjau 1:1 langsung.

## 2. Bukti Pengujian Empiris & Otomatis

- **Probe Headless Playwright**:
  - Sesi Listening `EN`, `JA`, `ZH` (`390×844` & `1280×800`): 3D Mochi aktif & tersinkron vokal, pilihan terkunci selama audio/replay, berhenti seketika saat dijawab, muat satu layar.
  - Mochi SOS (`390×844`): menolak simulasi suara kucing (`animal_high_pitch`) dan deru kendaraan (`vehicle_rumble`), meloloskan vokal manusia jernih, menampilkan visualizer abu-abu gelap (OFF) & *butter yellow* (ON).
  - Beranda & Studio Promosi Owner: terverifikasi bebas tabrakan dengan `nav.bottomnav`, gelombang 3D menyatu tanpa garis pembatas (`waveApron: 0..49px`, `welcome: 58..200px`), dan pratinjau 1:1 di Dashboard Owner berjalan tanpa pelanggaran CSP.
- **Unit & CI Gate Tests**:
  - `node tests/home-promo-and-owner-studio-test.js` — PASS
  - `node tests/owner-dashboard-test.js`, `tests/owner-edge-guard-test.js`, `tests/owner-command-center-test.js` — PASS
  - `node tests/mochi-voice-sos-test.js`, `tests/speaking-listening-test.js`, `tests/voice-fallback-chain-test.js`, `tests/voice-callsite-prefetch-test.js` — PASS
  - `node tests/multi-device-comfort-test.js`, `tests/anti-flicker-uiux-invariant-test.js`, `tests/ui-structure-test.js`, `tests/ux-redesign-test.js`, `tests/boot-order-test.js` — PASS
  - `node tests/id-golden-snapshot-test.js`, `tests/th-ui-leak-test.js`, `tests/curriculum-cache-version-test.js`, `tests/gate-registry-test.js` — PASS

## 3. Daftar Berkas yang Disentuh

- Core & PWA Shell: `index.html`, `app.js`, `sw.js`, `core-config.js`, `asset-hashes.js`, `id-golden-baseline.json`, `coordination/BUILD-VERSION.json`, `kurikulum.html`, `misi.html`, `call.html`, `features/voice-studio/call.html`, `features/neural-voice/fiezel-diag-panel.js`
- UI, Pattern Organik & Area Promosi: `features/ui/fiezel-organic-pattern.js` (baru), `features/promo/fiezel-home-promo.js` (baru), `features/ui/fiezel-tactile-clay.css`
- Maskot 3D, Voice Sync & Mochi SOS: `mochi-mascot/fiezel-mochi.js`, `features/mascot/fiezel-mochi-companion.js`, `features/mascot/fiezel-mochi-voice-sos.js`, `features/mascot/mochi-voice-sos.css`, `features/neural-voice/fiezel-voice-say.js`, `features/neural-voice/fiezel-puter-voice.js`, `features/audio-assets/fiezel-audio-resolver.js`
- Sesi Listening (`EN`, `JA`, `ZH`): `features/speaking-listening/fiezel-speaking-listening-addon.js`, `features/speaking-listening/speaking-listening-addon.css`, `features/speaking-listening/fiezel-jlpt-listening.js`, `features/speaking-listening/jlpt-listening.css`, `features/mandarin/mandarin-ui.js`, `features/mandarin/mandarin.css`
- Backend API & Owner Dashboard: `workers/api/route-promos.js` (baru), `workers/api/route-slots.js`, `workers/api/schema.js`, `workers/owner/index.js`
- Pengujian & CI: `tests/home-promo-and-owner-studio-test.js` (baru), `.github/workflows/quality.yml`

## 4. Status Gerbang Mutu & Utang Teknis

- Seluruh gerbang mutu lokal dan Hexa-Sync `bump-build.mjs --check` berstatus **100% HIJAU (`Selaras`)**.
- Utang teknis tersisa: **Nol**.
