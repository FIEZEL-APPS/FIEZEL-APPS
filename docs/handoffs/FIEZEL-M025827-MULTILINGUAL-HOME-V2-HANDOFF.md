# FIEZEL m025-827 — Multilingual Home Polish v2 & Emerald Braincore Adaptive CTA Handoff

## 1. Ringkasan Perubahan
Penyempurnaan lanjutan tampilan Home Multibahasa (`ja`, `en`, `zh`) dan `header.topbar` berdasarkan evaluasi visual langsung pada preview mobile & desktop:

1. **Greeting Card & Topbar Topographic Wave**:
   - Latar kartu sapaan `.fz-welcome-header` menggunakan 3-lapis S-wave + garis kontur topografi organik (`fz-welcome-topo`) yang selaras dengan gaya layar Welcome/Auth Login, disertai aksen gelombang lembut pada `header.topbar::before`.
2. **Kartu Aksi Utama (`#heroCard`) — Centered Wide CTA & Braincore Adaptive Emerald State**:
   - Menghilangkan elemen kiri (`.fz-arah2-cmd-left`: ikon kompas/ring progres & judul teks) dari tampilan visual (selector uji `h2.fz-vissol-hero-title` tetap dijaga tersembunyi).
   - Tombol utama (`#btnStartSession`) diperlebar penuh dan diposisikan di tengah (`48px` mobile, `50px` desktop).
   - **Pra-Tes Level**: charcoal gelap (`#1B1618`) bertuliskan `Mulai Tes Level →` (`openPlacementPreflightModal()`).
   - **Pasca-Tes Level**: otomatis berubah menjadi **Hijau Emerald** (`is-adaptive-ready`) bertuliskan **`Yuk Latihan →`** sesuai bahasa native murid (`home.arah2.yuk-latihan` di 9 locale: `id`, `en`, `th`, `ja`, `ms`, `fil`, `vi`, `km`, `ru`), langsung memicu pipeline **Braincore Adaptive (`startAdaptive()` / `startLevelPractice()`)**.
3. **5 Siluet Pastel Pudar & Pembersihan Kartu Atas**:
   - Menghilangkan siluet dari kartu `#heroCard`, `.fz-kawan-card`, dan `.fz-arah2-srs-wide` (`Kotoba`/`Vocabulary`).
   - Membedakan 5 siluet corner-bleeding kartu bawah (`Bunpō`/`Grammar`, `Dokkai`/`Reading`, `Dengar`/`Listening`, `Progres`, `KelasKu`) dalam 5 warna pastel lembut yang pudar (`opacity: 0.36`).
4. **Topbar Polish (Bendera Watermark, Lonceng Maroon Pastel, Berlian Faceted)**:
   - Ikon bendera kursus (`ja`, `en`, `zh`) di tombol Topbar & Modal pemilih kursus berbentuk flat-vector waving-banner watermark miring (`-12deg`, `opacity: 0.095–0.11`, tanpa border/stroke).
   - Ikon lonceng `#fzNotifBtn` berwarna maroon pastel (`#ECC4CE` / `#9E475B`).
   - Ikon diamond `#homeGemChip` diganti permata faceted 6-bidang emas bersih tanpa stroke kasar.

## 2. Pengujian Empiris & Gerbang Mutu
- **Visual Probe Playwright (4 Retina PNG)**: Diverifikasi lokal di `ja` mobile, `en` mobile, `zh` mobile, dan `ja` desktop sebelum rilis.
- **Gerbang Mutu Lokal (100% HIJAU)**:
  - `node tools/bump-build.mjs --check` → `Selaras (m025-827)`
  - `node tests/id-golden-snapshot-test.js` → `HIJAU`
  - `node tests/th-ui-leak-test.js` → `PASS (5379/5379 kunci id punya padanan th)`
  - `node tests/curriculum-cache-version-test.js` → `OK (33 penegasan, m025-827)`
  - `node tests/gate-registry-test.js` → `PASS (10/10)`
  - `node tests/home-kawan-bicara-card-test.js` → `PASS (5/5)`
  - `node tests/multi-device-comfort-test.js` → `HIJAU (8/8)`
  - `node tests/anti-flicker-uiux-invariant-test.js` → `HIJAU (14/14)`
  - `node tests/today-home-test.js` → `hijau`
  - `node tests/ui-structure-test.js` → `PASS`
  - `node tests/mandarin-blueprint-integrity-test.js` → `PASS 100%`

## 3. Daftar Berkas yang Disentuh
- `app.js`, `index.html`, `features/mandarin/mandarin-ui.js`, `features/ui/fiezel-tactile-clay.css`
- `features/i18n/copy-id-student.js`, `features/i18n/copy-th-student.js`, `features/i18n/locales/{en,fil,id,ja,km,ms,ru,th,vi}/ui.json`
- `id-golden-baseline.json`, `tests/home-kawan-bicara-card-test.js`
- Build sync `m025-827`: `sw.js`, `core-config.js`, `features/neural-voice/fiezel-diag-panel.js`, `kurikulum.html`, `misi.html`, `call.html`, `features/voice-studio/call.html`, `coordination/BUILD-VERSION.json`, `asset-hashes.js`
- `docs/handoffs/FIEZEL-M025827-MULTILINGUAL-HOME-V2-HANDOFF.md`
