# FIEZEL Handoff Dossier — `m025-824`
- **Topik**: Eliminasi Permanen Blank Putih pada PWA Terinstal (`quizActive` Stale Trap), Timeout Anti-Macet `FiezelOfflineVault` IndexedDB, & Isolasi Pita Unduh Bank Soal Boot
- **Tanggal**: 3 Desember 2026
- **Versi Rilis**: `m025-824`

---

## 1. Ringkasan Temuan Audit Empiris & Akar Masalah

Laporan pengguna menunjukkan fenomena spesifik: **perangkat yang sudah pernah menginstal PWA menampilkan layar krem/putih kosong bertuliskan `"Latihan"` di topbar kiri (tanpa ikon sidebar dan tanpa tab aktif) meskipun sudah di-update maupun di-refresh berkali-kali, sedangkan pengguna/perangkat baru berjalan normal.**

Reproduksi piksel-per-piksel dengan Playwright membuktikan tiga akar masalah yang saling mengunci pada perangkat lama:

1. **Perangkap `quizActive: true` Tersimpan Permanen di `localStorage` (`app.js`)**:
   - Saat murid mengerjakan sesi latihan apa pun (`quizLoop` / `startQuickWinLesson`), `state.quizActive` disetel `true`. Setiap jawaban memicu `save()` -> `saveFlushWrite()`, yang ikut menyerialisasi `quizActive: true` ke `localStorage['fiezel-v4-state']` (maupun kunci akun `fiezel-v4-state:<uuid>` dan `fiezel-safety-snapshot-v1`).
   - Ketika murid memperbarui PWA, menutup tab, atau me-refresh di tengah sesi, pada boot berikutnya `sanitizeState(raw)` menyalin `...raw` setelah `...defaultState` tanpa mereset `quizActive: false`.
   - Saat `openApp()` dieksekusi, baris `if (!state.quizActive && !stageStack.length) render();` **melewatkan `render()` sepenuhnya**, lalu memasang `html.fz-app-open` dan mengangkat `#fiezelBootSplash`.
   - Karena `render()` tidak berjalan:
     * `<body>` tidak memiliki `.fz-stage-home`, sehingga aturan CSS `body:not(.fz-stage-home)` menyembunyikan logo `FIEZEL` dan memaksa `#topContextWrap` tampil dengan judul statis `"Latihan"`.
     * `FiezelIcons.hydrate()` dan `syncNavActivePill()` tidak berjalan sehingga sidebar muncul tanpa ikon duotone dan tanpa tab aktif, sementara `#app` kosong 100%.
     * Bahkan klik manual pada tab navigasi (`go(v)`) ikut tertahan karena `swap()` memeriksa `!state.quizActive`, dan menekan `F5` berulang kali terus memuat ulang `quizActive: true` dari `localStorage`.

2. **Potensi Lock/Contention Tanpa Timeout pada `FiezelOfflineVault` IndexedDB (`features/security/fiezel-offline-vault.js`)**:
   - `openDatabase()` tidak memiliki handler `req.onblocked` maupun batas waktu, dan `getBank()` memicu 6 transaksi `readwrite` penghapusan serentak saat versi build berganti bersamaan dengan `purgeStaleBuilds()` di `fiezel-boot-tail.js`. Jika koneksi IDB tertahan oleh tab/worker lama, `load()` menggantung tanpa batas.

3. **Perebutan Pita Jaringan Boot Dingin / Pasca-Update (`fiezel-boot-tail.js`, `fiezel-lazy-loader.js`, `index.html`)**:
   - `swCeiling` (`2600ms`) mendaftarkan Service Worker precache saat `load()` masih mengunduh ~9,7 MB bank soal JSON di jaringan lambat/cPanel, sementara `bootFetchTimeoutMs` (`12000ms`) memutus unduhan JSON tanpa percobaan ulang pada gangguan sementara (`5xx`/timeout).

---

## 2. Solusi Permanen yang Diterapkan

1. **Imunitas Mutlak terhadap `quizActive` Basi & Kanvas `#app` Kosong (`app.js`, `features/ui/fiezel-boot-tail.js`)**:
   - `sanitizeState()` kini mereset paksa `quizActive: false, quizType: null` di setiap boot.
   - `saveFlushWrite()` dan `scheduleSafetySnapshot()` tidak pernah lagi menyimpan `quizActive: true` ke `localStorage` di semua bahasa kursus (`en`, `ja`, `zh`).
   - `activateAccountState()` dan `applyAccountCloudSnapshot()` memverifikasi keberadaan DOM kuis nyata (`hasLiveQuizDom()`) sebelum mempertahankan status sesi aktif.
   - `openApp()`, `renderInner()`, `go()`, dan jaring pengaman pasca-boot `checkBlankAppShell` (`window.__fiezelEnsureRendered`) menjamin `#app` wajib merender `home()` bila kosong atau bila `state.view` berisi rute tak dikenal / `fz_teacher_mode` basi pada akun murid.

2. **Timeout Anti-Macet & Bebas Badai Transaksi di `FiezelOfflineVault` (`features/security/fiezel-offline-vault.js`)**:
   - Menambahkan `req.onblocked` + timeout keras `1500ms` pada `openDatabase()` dan pembacaan `getBank()`, serta timeout `2500ms` + `tx.onabort` pada `saveBank()`, `purgeStaleBuilds()`, dan `clearVault()`.
   - Menghapus 6 transaksi `readwrite` penghapusan serentak di dalam `getBank()` dan menunda `purgeStaleBuilds()` `3500ms` di latar agar jalur baca boot bebas antrean.

3. **Isolasi Pita Unduh Bank Soal & Retry Otomatis (`fiezel-boot-tail.js`, `fiezel-lazy-loader.js`, `index.html`)**:
   - Menaikkan `swCeiling` boot dingin ke `22000ms` (tetap langsung aktif `250ms` begitu `fz-app-open` / `.fz-auth` / `.fiezel-ob` tampil lewat `MutationObserver`).
   - Menahan `fiezel-lazy-loader.js` selama `html.fz-booting` aktif (`FALLBACK_DELAY_MS = 18000`).
   - Menaikkan `bootFetchTimeoutMs` di `index.html` ke `25000ms` dengan 1x *automatic retry* untuk kegagalan jaringan maupun respons `5xx` sementara, serta menyambungkan tombol pemulihan `"Muat ulang"` ke `FiezelUpdatePrompt.apply()` / `?fz_upd=`.

---

## 3. Bukti Pengujian Empiris & Gerbang Mutu

- **Playwright Multi-Device & Chaos Probe**:
  - Diuji pada 4 profil viewport (`1366x768` Desktop Edge, `390x844` Android, `393x852` iPhone Safari, `820x1180` iPad) dengan injeksi `quizActive: true` di `fiezel-v4-state` -> 100% langsung merender Beranda penuh (`appHtmlLen = 29477`, 8 ikon navigasi terhidrasi, tab `Hari ini` aktif).
  - Skenario mulai kuis kosakata nyata -> `saveFlushWrite()` -> *reload* paksa di tengah kuis -> `quizActive` di disk terbukti `false` dan halaman pulih mulus ke Beranda.
  - Skenario gabungan `indexedDB.open()` menggantung permanen + `view: 'legacy_nonexistent_view'` + HTTP `502` pada permintaan pertama `vocabulary-master.json` -> pulih otomatis dalam `8,17 dtk` dengan `2.440` kosakata termuat utuh.
- **Tes Regresi Permanen**:
  - Ditambahkan pemeriksaan #8, #9, dan #10 pada `tests/pwa-delta-update-and-splitbrain-gate-test.js` (`10/10 PASS`).

---

## 4. Daftar Berkas yang Disentuh

- `app.js`
- `index.html`
- `features/security/fiezel-offline-vault.js`
- `features/ui/fiezel-boot-tail.js`
- `fiezel-lazy-loader.js`
- `tests/pwa-delta-update-and-splitbrain-gate-test.js`
- `asset-hashes.js`, `sw.js`, `core-config.js`, `features/neural-voice/fiezel-diag-panel.js`, `kurikulum.html`, `misi.html`, `coordination/BUILD-VERSION.json` (via `tools/bump-build.mjs`)
- `docs/handoffs/FIEZEL-M025824-INSTALLED-PWA-BLANK-SCREEN-SELFHEAL-HANDOFF.md`
