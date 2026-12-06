# Handoff Dossier — `m025-830`: Mochi Two-Way Duplex Voice Restoration, Instant Tab Switch, Hold-Scrub Tab Bar & Instant Scroll-Wave Topbar

## 1. Ringkasan Audit & Alasan Perubahan
1. **Pemulihan Visualizer Dua Arah Mochi (`MOCHI` ↔ `KAMU`) yang Terpusat Matematis**:
   - Memulihkan arsitektur visualizer dupleks dua kanal terpisah (`#fzMochiVoiceUnder.fz-duplex-visualizer`): kanal kiri `MOCHI` (`.fz-sw-chan-mochi`, gradien keemasan `#FBBF24 -> #EA580C` saat AI bicara), pembatas tengah simetris (`grid-template-columns: 1fr 1px 1fr`), dan kanal kanan `KAMU` (`.fz-sw-chan-user`, gradien Coral-Rose `#FF4D6D -> #E11D48` saat suara murid masuk). Teks subjudul status Silero VAD di bawah kapsul dihilangkan sepenuhnya dan kapsul diposisikan tepat di titik tengah matematis (`50,0%` / `195,0 px` pada layar `390 px`) di bawah Mochi.
2. **Perbaikan Kualitas Suara Mochi (Bebas Putus-Putus & Bebas Delay) serta Akurasi Penangkap Suara (Mikrofon/VAD)**:
   - Memulihkan `OPENING_AUDIO_WATCHDOG_MS` ke `7000 ms` dan guard `_fallbackSpeechTurn` (`_ws.readyState <= 1`) agar TTS cadangan tidak pernah menabrak sesi WebSocket Gemini Live yang sedang jabat tangan.
   - Menghapus pemotongan paksa `stopAllActiveAudioSources()` pada potongan transkrip inkremental pendek (`inputTranscription`) yang sebelumnya memutus suara Mochi di tengah kalimat, serta mengembalikan `detailsBlock` penuh pada `openingInstruction`.
   - Menghapus `openHotSocket` otomatis di latar saat toggle kuis masih OFF agar tidak membakar kuota/koneksi WebSocket Gemini Live.
   - Menghapus pembajakan `createMediaElementSource` pada `<audio>` Listening di `FiezelMochiCompanion` sehingga `attachAudioAnalyser` Mochi Voice SOS tetap murni, dan menambah jitter buffer adaptif (`55 ms` / `90 ms`) + `warmAudioContext()` sinkron saat ketukan pengguna.
   - Memulihkan ambang batas sensitif manusiawi pada `classifyAcousticFrame`, Silero VAD (`0.52`, streak `2`), dan `SpeechRecognition` agar suara murid (termasuk frekuensi suara perempuan/remaja dan mikrofon HP) tertangkap mulus tanpa salah ditolak.
3. **Perpindahan Instan Tab `Latihan` ↔ `Beasiswa` (`9,3 ms`, Bebas Jeda Reflow)**:
   - Memasukkan `'scholarships'` ke `isBottomTab` di `go()` sehingga tidak lagi tertahan snapshot GPU `document.startViewTransition()`.
   - Meng-cache geometri `.bottomnav` (`getBottomNavGeom`) tanpa membaca `window.innerWidth`/`innerHeight` saat DOM kotor (memangkas `syncNavActivePill` dari `466 ms` menjadi `< 1 ms`), mendelegasikan `window.scrollTo(0,0)` ke `requestAnimationFrame`, menonaktifkan delay animasi kartu `.fz-sch-card`, dan melakukan pra-pemanasan cache markup Portal Beasiswa (`_hubMarkupCache`) saat idle.
4. **Fitur Hold & Geser (Scrubbing) pada Tab Bar (`bindBottomNavHoldScrub`)**:
   - Menahan (`>= 130 ms`) atau menggeser horizontal (`>= 6 px`) pada `.bottomnav` mengaktifkan mode `.is-scrubbing` dengan `setPointerCapture`, menggerakkan gelembung cair Obsidian (`syncCobaltLiquidBulge`) dan `#navActivePill` mengikuti jari secara real-time `1:1`, berpindah tab secara mulus saat jari melintasi tiap tab, serta melewati tombol tengah `Kawan Bicara` tanpa membajak layar kecuali dilepas tepat di atasnya.
5. **Sembunyi/Muncul Instan (`0 ms`) Isi Topbar Saat Scroll dengan Ombak 3D Tetap Utuh**:
   - Saat pengguna menggulir ke bawah (`header.topbar.is-scroll-down`), seluruh wordmark FIEZEL/KelasKu, judul konteks, dan seluruh tombol aksi di topbar langsung menghilang secara instan (`transition: none !important; opacity: 0; visibility: hidden; pointer-events: none`), sementara permukaan ombak 3D porselen (`.fz-topbar-wave-apron`) tetap utuh 100%. Saat digulir ke atas, seluruh elemen langsung muncul kembali secara instan (`0 ms`).

## 2. Bukti Pengujian Empiris (Playwright Chromium Headless & Gerbang Unit)
- **Playwright Chromium Mobile Touch Probe (`390×844`, `DPR=2`)**:
  - `Latihan -> Beasiswa` warm switch: **`9,3 ms`** (`portalMountedImmediately: true`, `cardAnim: 'none'`, `navActive: true`).
  - Hold-and-Scrub `.bottomnav` (`Hari ini -> KelasKu -> Kawan Bicara -> Latihan -> Beasiswa`): `holdActivated: true`, `passChatDidNotHijack: true`, `landedView: 'scholarships'`, `pillMovedAcrossBar: true`.
  - Topbar Scroll-Down / Scroll-Up: `brandHidden: true` (`0s`), `actionsHidden: true` (`0s`), `waveKept: true`, dan muncul kembali seketika (`0s`) saat digulir ke atas.
  - Visualizer Dua Arah Mochi: `mochiTagText: 'MOCHI'`, `userTagText: 'KAMU'`, `statusHidden: true`, `pillCx: 195.0`, `divCx: 195.0`, `mochiCx: 194.99` (`0,0 px` deviasi center), dan kanal pengguna menyala Coral-Rose terpisah dari kanal Mochi.
- **Gerbang Unit & Guardian**:
  - `node tests/mochi-duplex-and-tab-scrub-test.js` → `PASS`
  - `node tests/mochi-voice-sos-test.js` → `30/30 PASS`
  - `node tests/multi-device-comfort-test.js` → `8/8 PASS`
  - `node tests/scholarship-radar-test.js` → `PASS`

## 3. Daftar Berkas yang Disentuh
- `app.js`
- `features/mascot/fiezel-mochi-voice-sos.js`
- `features/mascot/mochi-voice-sos.css`
- `features/mascot/fiezel-mochi-companion.js`
- `mochi-mascot/fiezel-mochi.js`
- `features/scholarship-radar/fiezel-scholarship-radar.js`
- `features/ui/fiezel-tactile-clay.css`
- `.github/workflows/quality.yml`
- `tests/mochi-duplex-and-tab-scrub-test.js`
- Berkas penanda build resmi (`bump-build.mjs`)

## 4. Utang Teknis Tersisa
- Nihil blocker; seluruh permukaan terproteksi (Auth, Onboarding, PWA manifest/SW core) tidak disentuh.
