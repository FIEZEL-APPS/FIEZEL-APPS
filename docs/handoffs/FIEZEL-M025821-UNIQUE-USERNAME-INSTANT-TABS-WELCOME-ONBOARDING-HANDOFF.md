# FIEZEL Release Handoff Dossier — `m025-821`

**Cakupan Rilis**: Registri Global Nama Pengguna Unik ala Gmail (`SLOT 20`), Deduplikasi Papan Peringkat Universal, Perpindahan Tab Sosial/Papan Instan (`< 2 ms` SWR), & Penyelarasan Grafis Onboarding Step 1 1:1 dengan Layar Welcome (9 Bahasa).

## 1. Temuan Audit & Akar Masalah
1. **Duplikasi Nama & Latensi Papan Peringkat Universal (`~15 detik`)**:
   - Tabel produksi `universal_leaderboard` menyimpan entri ganda/sintetis (`Budi Pratama`, `Pengguna Uji`, `budi_fiezel`, `Pelajar Fiezel`, serta sesi ganda `sakata` & `Daus`).
   - Penanda `BACKFILL_ENSURED = new WeakSet()` di `workers/api/route-leaderboard.js` tidak bertahan lintas *request* di Cloudflare Workers karena objek `env.CORE_DB` diinstansiasi ulang setiap permintaan, memicu ratusan kueri D1 berurutan setiap kali tab dibuka.
2. **Validasi Nama Pengguna Lama Gagal Terbuka (`1200ms` Fail-Open)**:
   - `validateLearnerNameAvailability()` di `app.js` sebelumnya membungkus tiga panggilan berantai (`ensureAnon` + `profileMe` + `profileCheck`) dalam `Promise.race` `1200ms` yang meloloskan `{ ok: true }` saat jaringan lambat.
3. **Tata Letak & Grafis Onboarding Step 1**:
   - Selektor desktop `.fiezel-ob-card > .fiezel-sheet` (`align-items: stretch; text-align: left`) membuat input, kotak galat, chip saran, dan tombol `Lanjut` tidak berada pada satu sumbu tengah.
   - Terdapat sorot cahaya kuning (`#fzMochiHaloSpot`, `.fz-mochi-halo`, `.fz-mochi-cloud-shadow`) di sekitar Mochi, ukuran wordmark/slogan terlalu kecil di desktop/tablet, pemisah kolom masih lurus (belum memakai gelombang kurva-S 3 lapis seperti layar Welcome), serta judul `onboarding.name-title-v2` masih berbunyi *"Siapa kamu?"*.

## 2. Solusi Arsitektural yang Diterapkan
1. **Registri Global Nama Pengguna & Handle Unik (`workers/api/migrations/0023_unique_username_registry.sql`, `workers/api/route-username.js` — `SLOT 20`)**:
   - Tabel kanonik `username_registry` (`norm_handle PRIMARY KEY`, `norm_display UNIQUE`, `sub UNIQUE`) mengunci kepemilikan nama tampilan dan `@handle` secara atomik lintas Onboarding, Pengaturan, Edit Profil, Registrasi Akun, Sosial, dan Papan Peringkat.
   - Endpoint `POST /api/username/check` dan `POST /api/username/claim` menolak nama duplikat (`409 handle_taken`) maupun nama sintetis/tercadang serta mengembalikan 4 rekomendasi `@handle` tersedia ala Gmail.
2. **Deduplikasi Persisten D1 & Perpindahan Tab Instan SWR (`workers/api/route-leaderboard.js`, `app.js`)**:
   - Penanda persisten `universal_leaderboard_meta` (`v2_dedup_clean_done = '1'`) memastikan pembersihan entri bot/duplikat berjalan sekali saja, memangkas kueri pembacaan berikutnya menjadi sub-50ms.
   - Pemanasan paralel di latar belakang (`warmOnlineTabsInBackground()`) + lukis sinkron SWR (`getCachedSocialPapanSyncMarkup()`) memangkas perpindahan tab `Universal` ↔ `Teman` ↔ `Liga Mingguan` menjadi `0.7–1.4 ms`.
3. **Penyelarasan Grafis Onboarding 1:1 dengan Welcome & 9 Bahasa i18n (`features/onboarding/fiezel-onboarding.js`, `features/ui/fiezel-tactile-clay.css`, `features/i18n/**`)**:
   - Menghapus seluruh halo/cahaya di sekitar Mochi, menyamakan kontur topografi `#D7B66D`, gelombang kurva-S `.fz-ob-wave-v` / `.fz-ob-wave-h`, permukaan krem `#F8F3E9`, dan siluet pasir bawah `.fz-cream-contours` 1:1 dengan `fiezel-auth-screen.js`.
   - Memperbesar dan menaikkan posisi wordmark FIEZEL + slogan terlokalisasi pada Desktop & Tablet, mengunci seluruh elemen Step 1 tepat di sumbu tengah (`0.0px` deviasi), serta memperbarui `onboarding.name-title-v2` menjadi *"Kenalan dulu, yuk!"* beserta padanan alami di 9 bahasa.

## 3. Bukti Pengujian Empiris (Playwright Headless Multi-Device & Unit Gate)
- **Desktop (`1440×900`)**: `sheetCx = 1080.0`, seluruh 7 elemen Step 1 tepat `cx = 1080.0` (`0.0px` deviasi); `wmBox` (`w = 274px, top = 99px, cx = 259.2px`) satu sumbu dengan Mochi (`cx = 259.2px`), `hasHalo = false`, `hasWaveV = true`, `hasBottomContours = true`.
- **Tablet (`820×1180`)**: `sheetCx = 615.0`, seluruh 7 elemen Step 1 tepat `cx = 615.0` (`0.0px` deviasi); `wmBox` (`w = 216px, top = 118px, cx = 147.6px`) satu sumbu dengan Mochi (`cx = 147.6px`).
- **Mobile (`390×844`)**: `sheetCx = 195.0`, seluruh 7 elemen Step 1 tepat `cx = 195.0` (`0.0px` deviasi); `hasWaveH = true`, `hasHalo = false`.
- **Perpindahan Tab Papan Peringkat**: `Universal -> Teman = 1.4 ms`, `Teman -> Liga Mingguan = 0.9 ms`, `Liga Mingguan -> Universal = 0.9 ms`.

## 4. Daftar Berkas yang Disentuh
- Backend & D1: `workers/api/migrations/0023_unique_username_registry.sql`, `workers/api/migrations/MIGRATIONS.md`, `workers/api/route-username.js`, `workers/api/route-leaderboard.js`, `workers/api/route-social.js`, `workers/api/route-account.js`, `workers/api/route-slots.js`, `workers/api/schema.js`
- Frontend & Desain: `app.js`, `features/social/fiezel-social.js`, `features/onboarding/fiezel-onboarding.js`, `features/ui/fiezel-tactile-clay.css`
- Lokalisasi 9 Bahasa: `features/i18n/copy-id-feat-b.js`, `features/i18n/copy-id-feat-c.js`, `features/i18n/copy-th-feat-b.js`, `features/i18n/copy-th-feat-c.js`, `features/i18n/locales/{id,en,th,ja,ms,vi,fil,km,ru}/ui.json`, `id-golden-baseline.json`, `reports/th-ui-leak-report.json`
- Pengujian & CI: `tests/unique-username-and-instant-tabs-test.js`, `.github/workflows/quality.yml`

## 5. Status Kelulusan Gerbang Mutu Lokal
- `d1-schema-contract-test.js`, `universal-leaderboard-test.js`, `social-api-contract-test.js`, `auth-account-test.js`, `unique-username-and-instant-tabs-test.js`, `onboarding-test.js`, `i18n-global-purity-test.js`, `th-ui-leak-test.js`, `id-golden-snapshot-test.js`, `curriculum-cache-version-test.js`, `gate-registry-test.js`, `critical-surface-protection-test.js`, `secret-scan-test.js`, `reset-side-state-test.js`: **100% PASS**.
