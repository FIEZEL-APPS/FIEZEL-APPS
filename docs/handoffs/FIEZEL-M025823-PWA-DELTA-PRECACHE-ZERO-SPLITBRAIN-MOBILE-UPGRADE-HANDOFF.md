# FIEZEL M025-823 — Handoff Dossier: PWA Delta-Hash Precache, Zero Split-Brain & Cross-Device Mobile Upgrade

- **Build Version**: `m025-823`
- **Branch**: `fix/pwa-resilient-delta-update-m025-823`
- **Scope**: `pwa`, `ci`, `android` (`[ALLOW-PROTECTED: pwa, ci]`)
- **Date**: 2026-12-03

---

## 1. Ringkasan Temuan Audit & Alasan Perubahan

Berdasarkan keluhan pemilik bahwa sistem PWA tidak berjalan sempurna pada pengguna mobile (`iPhone`, `Android`, `Tablet`) sesudah pembaruan berkala sementara pengujian di `localhost` selalu tampak lancar, audit empiris penuh atas produksi (`https://fiezel.my.id/app/`) dan simulasi transisi rilis membuktikan 6 akar masalah:

1. **Mengapa `localhost` Menyembunyikan Seluruh Bug**:
   - `features/ui/fiezel-boot-tail.js` otomatis memanggil `unregister()` Service Worker dan menghapus seluruh `caches` saat berjalan di `localhost`/`127.0.0.1`, serta `isLocalTestServer()` melewati layar autentikasi dan onboarding.
2. **Frankenstein Split-Brain (`HTML` N+1 di atas `JS/CSS` N)**:
   - Saat rilis baru terbit, `#updateBanner` tampil dari sinyal `BUILD-VERSION.json` sebelum Service Worker baru selesai mengunduh 370 berkas cangkang. Jika tombol diklik saat worker lama masih memegang halaman (atau batas waktu tercapai), navigasi `?fz_upd=` memuat `index.html` baru dari jaringan sementara subresource `.js`/`.css` tetap dilayani *cache-first* dari `SHELL_CACHE` generasi lama.
3. **Unduh Ulang 48,18 MB Penuh Setiap Rilis `m025-XXX` & Badai Unduh Ganda 96,6 MB**:
   - `installShell()` sebelumnya hanya menggunakan ulang 49 berkas media/font (`1,46 MB`) dan mengunduh ulang 321 berkas (`46,71 MB` mentah / `~48,3 MB` terenkripsi) dari nol setiap kali nomor build naik. Selain itu, penghapusan dini cangkang lama sebelum aktivasi memicu `ensureShellCoherence()` milik worker lama mengunduh ulang 48,3 MB secara paralel.
4. **Kartu `#updateBanner` Tertutup Lapisan `.fz-auth`, `.fiezel-ob`, dan `.fz-tour`**:
   - `.update-banner` memiliki `z-index: 10050`, jauh di bawah `.fz-auth` dan `.fiezel-ob` (`z-index: 2147482000`), sehingga tombol `#updateBannerApply` terhalang ketukan pada layar masuk/perkenalan mobile.
5. **Perebutan Pita Jaringan & CPU saat Cold Boot Mobile**:
   - Pendaftaran `./sw.js` dieksekusi seketika pada kunjungan dingin pertama sehingga 370 permintaan precache berebut koneksi 4G dengan unduhan CSS dan bank soal utama, ditambah enkripsi IndexedDB `saveBank()` sinkron di tengah `load()`, serta dua `<link rel="preload" as="style">` duplikat di `index.html`.
6. **Kerentanan Android Native WebView & Fallback Domain Audio**:
   - `ServiceWorkerClientCompat` di `MainActivity.java` dapat menyuntikkan berkas APK bundel lama ke `SHELL_CACHE` `fiezel.my.id` saat sinyal seluler terputus sesaat, dan `SwipeRefreshLayout` dapat memicu `webView.reload()` di tengah sesi belajar/panggilan suara. Domain `audio.fiezel.my.id` juga membutuhkan fallback otomatis ke worker R2 aktif `fiezel-audio.fitrajft.workers.dev`.

---

## 2. Solusi Arsitektur Permanen yang Diterapkan

1. **Content-Hash Delta Precache (`tools/generate-asset-hashes.mjs` + `asset-hashes.js` + `tools/bump-build.mjs` + `sw.js`)**:
   - Membangkitkan peta sidik jari SHA-256 deterministik (`self.FIEZEL_ASSET_HASHES`) untuk seluruh 370 berkas `ASSETS` secara otomatis setiap kali `node tools/bump-build.mjs` dijalankan, lengkap dengan *rolling baseline* 3 rilis sebelumnya (termasuk `m025-822`) serta penyimpanan riwayat lokal di `fiezel-delta-meta-v1` untuk lompatan lintas banyak versi.
   - `installShell()` kini menyalin 100% berkas yang byte-identik langsung dari `oldCache` perangkat dalam `< 50 ms` dengan **NOL transfer jaringan**, dan hanya mengunduh berkas yang benar-benar berubah (`cache: 'reload'`) beserta retry otomatis per berkas (`fetchBatchWithMobileRetry`) bila terjadi putus paket 4G sesaat.
   - `tools/security/pre-encrypt-banks.mjs` kini memakai Synthetic IV (HMAC-SHA256 deterministik atas konten) pada mode `--encrypt` agar bank soal yang tidak berubah menghasilkan ciphertext identik di server produksi.
2. **Eliminasi Split-Brain & Badai Unduh Ganda (`sw.js`, `fiezel-update-prompt.js`, `fiezel-boot-tail.js`)**:
   - `ensureShellCoherence()` dilarang keras mengisi ulang cangkang milik worker lama apabila worker `waiting`/`installing` atau cache `fiezel-shell-*` generasi lebih baru sudah ada.
   - Bila navigasi pembaruan eksplisit (`?fz_upd=` / `?fz_healed=`) dilayani oleh worker lama dengan `htmlBuild !== curBuild`, jendela `generationalNetworkBypassUntil` memastikan seluruh subresource `.js`/`.css`/`.json` ikut diambil segar dari jaringan — membuat kondisi Split-Brain mustahil terjadi.
   - `fiezel-update-prompt.js` menjaga `oldCache` tetap utuh selama `reg.installing` masih menyalin delta, dan baru membersihkan cangkang lama saat worker baru siap.
3. **Supremasi Z-Index `#updateBanner` & Optimasi Cold Boot Mobile (`style.css`, `index.html`, `fiezel-boot-tail.js`, `fiezel-offline-vault.js`)**:
   - Menaikkan `.update-banner` ke `z-index: 2147483000` (di atas `.fz-auth`, `.fiezel-ob`, dan `.fz-tour`) dengan `pointer-events: none` pada pembungkus dan `pointer-events: auto` pada `.update-banner-card`.
   - Menunda pendaftaran SW kunjungan dingin pertama sampai permukaan awal (`fz-app-open` / `.fz-auth` / `.fiezel-ob` atau batas aman `2,6 dtk`) terbuka, menghapus 2 preload CSS duplikat di `index.html`, serta menunda enkripsi `saveBank()` selama tirai `fz-booting` aktif dan mempercepat dekode Base64 via `Uint8Array.fromBase64`.
4. **Isolasi Android Native WebView & Fallback Audio R2 (`MainActivity.java`, `FiezelAssetLoaderFactory.java`, `fiezel-cf-tts-transport.js`, `fiezel-audio-resolver.js`)**:
   - Memisahkan `shouldInterceptServiceWorkerRequest()` agar worker `fiezel.my.id` tidak pernah diracuni aset bundel APK lama, mengunci `SwipeRefreshLayout` hanya pada layar luring native, dan menambahkan fallback R2 `fiezel-audio.fitrajft.workers.dev` bila `audio.fiezel.my.id` gagal DNS.

---

## 3. Bukti Pengujian Empiris (Playwright Headless Multi-Device Probe)

Pengujian dua arah menggunakan Chromium Playwright (`iPhone 14 Pro`, `Android Pixel 7`, `iPad Mini`, `Desktop 1440x900`) atas siklus instalasi penuh dan transisi rilis `m025-900 -> m025-901`:

| Metrik Empiris | Sebelum Perbaikan | Sesudah Perbaikan (`m025-823`) |
| --- | --- | --- |
| Cold First-Visit Interactive (`iPhone 14 Pro`) | `14.326 ms` | **`6.709 ms`** (`-53,2%`) |
| Unduhan Jaringan Saat Update Berkala | `48,18 MB` (`96,6 MB` saat storm) | **`3,58 MB` (10 berkas, hemat `92,6%`)** |
| Hit-Test Klik `#updateBannerApply` di atas `.fz-auth` + `.fz-tour` | Terhalang (`intercepted`) | **`hitInsideApply: true` (`z-index: 2147483000`)** |
| Koherensi Pasca-Update (`htmlBuild` vs `pageBuild` vs `SW_REV`) | `splitBrain: true` | **`splitBrain: false` (100% selaras)** |
| Jumlah Cache `fiezel-shell-*` Tersisa Pasca-Update | `2` (bentrok) | **`1` (`fiezel-shell-m025-901-...`)** |
| Horizontal Overflow (`iPhone`, `Pixel 7`, `iPad Mini`, `Desktop`) | `0 px` | **`0 px`** |

---

## 4. Daftar Seluruh Berkas yang Disentuh

- `sw.js` — Delta-hash precache reuse, per-batch mobile retry, `ensureShellCoherence` anti-storm guard, dan `generationalNetworkBypassUntil` anti-split-brain.
- `asset-hashes.js` — Manifest SHA-256 otomatis untuk 370 berkas `ASSETS` beserta baseline `m025-822`.
- `tools/generate-asset-hashes.mjs` — Generator & pemeriksa deterministik `asset-hashes.js` lintas OS.
- `tools/bump-build.mjs` — Integrasi pembaruan `asset-hashes.js` otomatis di satu pintu arbiter build.
- `tools/security/pre-encrypt-banks.mjs` — Synthetic IV deterministik pada mode `--encrypt` untuk stabilitas hash bank soal.
- `tools/sync-android-assets.mjs` — Menyertakan `asset-hashes.js` ke bundel offline Android.
- `features/ui/fiezel-update-prompt.js` — Proteksi `oldCache` selama delta-install berlangsung dan orkestrasi aktivasi aman.
- `features/ui/fiezel-boot-tail.js` — Penjadwalan SW kunjungan dingin pasca-interaktif dan pemulihan split-brain aman tanpa merusak cangkang aktif.
- `features/security/fiezel-offline-vault.js` — Yield `saveBank()` di luar jalur kritis `fz-booting` dan akselerasi `Uint8Array.fromBase64`.
- `features/neural-voice/fiezel-cf-tts-transport.js` & `features/audio-assets/fiezel-audio-resolver.js` — Kompatibilitas dan fallback domain R2 audio.
- `style.css` — Menaikkan `.update-banner` ke `z-index: 2147483000`.
- `index.html` — Menghapus 2 `<link rel="preload" as="style">` duplikat tanpa `onload` dan menyelaraskan `fz-build`.
- `android/app/src/main/java/id/my/fiezel/app/MainActivity.java` & `FiezelAssetLoaderFactory.java` — Isolasi Service Worker dari aset APK bundel dan pembatasan `SwipeRefreshLayout`.
- `tests/pwa-delta-update-and-splitbrain-gate-test.js` & `.github/workflows/quality.yml` — Gerbang regresi permanen 7 invarian di CI.
- `coordination/BUILD-VERSION.json`, `core-config.js`, `features/neural-voice/fiezel-diag-panel.js`, `kurikulum.html`, `misi.html`, `call.html`, `features/voice-studio/call.html` — Penyelarasan build `m025-823`.

---

## 5. Status Kelulusan Gerbang Mutu Lokal & Utang Teknis

- **34/34 Suite Gerbang Mutu Lokal LULUS 100%**: termasuk `pwa-delta-update-and-splitbrain-gate-test`, `pwa-cache-test`, `sw-nav-shell-first-test`, `pwa-release-coherence-test`, `update-prompt-test`, `update-prompt-signal-test`, `id-golden-snapshot-test`, `th-ui-leak-test`, `no-network-test`, `deploy-site-gate-test`, `curriculum-cache-version-test`, `gate-registry-test`, `coordination-guard-test`, dan `fiezel-guardians.mjs`.
- **Catatan Infrastruktur Opsional**: Custom domain DNS `audio.fiezel.my.id` belum memiliki record CNAME di Cloudflare DNS; aplikasi kini otomatis jatuh dengan mulus ke endpoint R2 aktif `https://fiezel-audio.fitrajft.workers.dev` tanpa kegagalan audio.
