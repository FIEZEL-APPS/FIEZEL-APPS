# FIEZEL Handoff Dossier — `m025-820`
## Redesign & Rebuild Total Owner Command Center & EICAS 8-Engine Cockpit (`owner.fiezel.my.id`)

- **Versi Build**: `m025-820`
- **Branch**: `feat/owner-command-cockpit-m025-820`
- **Tanggal**: 2026-11-30
- **Cakupan Utama**: `workers/owner/`, `workers/api/`, `deploy/edge/owner-index.php`, `features/telemetry/fiezel-crash-sensor.js`, `tests/owner-command-center-test.js`

---

## 1. Ringkasan Temuan Audit & Alasan Perubahan

Audit empiris atas `workers/owner/index.js` dan endpoint pendukung di `workers/api/` menemukan enam masalah struktural utama pada dasbor owner sebelumnya:
1. **Kerusakan Visual & UX Mega-Scroll (`12.109px`)**: Selector CSS global `svg { width:100%; background:#fff }` memecahkan ikon vektor menjadi blok putih besar, serta menumpuk 17 kartu dalam satu halaman vertikal panjang yang memicu muat ulang penuh (`GET /?action=...`) setiap kali tombol ditekan.
2. **Kebutaan Identitas Pengguna**: Panel pengguna lama hanya menarik `learner_evidence_state` 7 hari terakhir tanpa menggabungkan `auth_email`, `auth_account`, `account_cloud_state`, `universal_leaderboard`, dan `teacher_profile`, sehingga nama asli, alamat Gmail terverifikasi, `@handle`, dan saldo Gem tidak terlihat oleh Owner.
3. **Ketiadaan Moderasi & Eksekusi Massal Multi-Pilih**: Owner tidak dapat memblokir, membuka blokir, mereset kata sandi, mencabut sesi, maupun menyeleksi banyak pengguna sekaligus untuk dihapus permanen dalam satu klik.
4. **Friksi Pengiriman Gem**: Pengiriman Gem sebelumnya tertanam di dalam formulir pesan panjang dan tidak menyediakan buku besar klaim (`SUDAH DIKLAIM` vs `MENUNGGU KLAIM`) maupun tombol pembatalan (`Tarik Kembali`).
5. **Ketiadaan Kokpit Kesehatan Mesin & Tombol Darurat**: Tidak tersedia pantauan terpusat layaknya ruang mesin kapal/pesawat (EICAS) untuk melihat status D1, kuota neuron Workers AI, circuit breaker AI/TTS, kolam kunci suara Gemini Live, cron job, maupun radar crash `500` server dan runtime klien PWA beserta sakelar pemutus darurat tanpa redeploy.

---

## 2. Bukti Pengujian Empiris

1. **Integrasi End-to-End di Atas Mesin SQLite Sungguhan (`tests/owner-command-center-test.js`)**:
   - Menjalankan seluruh 22 migrasi D1 di atas `node:sqlite` (`DatabaseSync`) dan menguji jembatan penuh `workers/owner/index.js` ↔ `workers/api/index.js`.
   - Membuktikan penyatuan 14 tabel pengguna, filter `empty_guest` & pencarian Gmail, laci profil 360°, blokir massal multi-pilih (termasuk proteksi anti-bunuh-diri akun `role = 'owner'` & penolakan login `403`), reset sandi sementara, hapus permanen massal 1-klik, kirim Gem massal + `Tarik Kembali` (`409` sesudah diklaim), deteksi `MASTER WARNING` EICAS saat circuit breaker terbuka / crash PWA masuk, serta pemulihan ke `NOMINAL` lewat sakelar darurat (`11/11` pemeriksaan lulus).
2. **Audit Visual & Interaksi Peramban Headless Chromium Playwright**:
   - Diuji pada viewport Desktop (`1440×900` @2x) dan Mobile (`390×844` @2x) terhadap server lokal yang menjalankan `workers/owner/index.js` + `workers/api/index.js` dengan `0` `pageerror` dan `0` pelanggaran CSP (`script-src 'nonce-<128-bit>'`).

---

## 3. Daftar Seluruh Berkas yang Disentuh

| Berkas | Perubahan |
|---|---|
| `workers/api/migrations/0022_owner_command_center.sql` | Tabel baru `account_moderation` & `system_incident_log` beserta indeks berbukti kueri nyata. |
| `workers/api/migrations/MIGRATIONS.md` | Pendaftaran resmi migrasi `0022_owner_command_center.sql` pada `fiezel-core`. |
| `workers/api/route-owner-users.js` | Endpoint CRM terpadu `GET /api/owner/users`, `GET /api/owner/user-detail`, & moderasi tunggal/multi-pilih `POST /api/owner/user/moderate`. |
| `workers/api/route-owner-cockpit.js` | Sensor 8 mesin EICAS `GET /api/owner/system-cockpit`, aktuator darurat `POST /api/owner/emergency`, & penerima radar crash bebas-PII `POST /api/telemetry/client-crash`. |
| `workers/api/route-gem-grant.js` | Penambahan buku besar `GET /api/owner/gem-grants`, kirim Gem massal `POST /api/owner/grant-gems/bulk`, & pembatalan `POST /api/owner/grant-gems/revoke` (tetap menjaga utuh resolusi `SELECT sub FROM auth_email`). |
| `workers/api/voice/route-voice-live.js` | Ekspor sensor kesehatan kolam kunci suara `inspectVoicePoolHealth()` (tanpa mengekspos kunci mentah) & `flushVoicePoolCooldowns()`. |
| `workers/api/route-auth-google.js` | Penegakan blokir akun pada login Google (`403 account_blocked`) & penyemaian otomatis nama Google terverifikasi ke `learner_name` (`ON CONFLICT DO NOTHING`). |
| `workers/api/feature-gate.js` & `workers/api/route-config.js` | Dukungan spanduk pengumuman/pemeliharaan global (`maintenanceBanner`) pada KV `cfg:flags`. |
| `workers/api/index.js`, `workers/api/route-slots.js`, `workers/api/schema.js` | Pencatatan otomatis unhandled `500` ke `system_incident_log` via `waitUntil`, pendaftaran rute baru, & `BYTE_LIMITS`. |
| `workers/owner/index.js` | Redesign visual & arsitektur 7-workspace Owner Command Center, EICAS Master Bar, Multi-Select Floating Bulk Action Dock, 360° Slide-Over User Drawer, CSP Nonce kriptografis per-request, paralelisasi `readModel()`, serta rute JSON BFF `/api/cockpit` & `/api/action`. |
| `deploy/edge/owner-index.php` | Penambahan `/api/cockpit` (`GET`) & `/api/action` (`POST`) pada daftar putih jembatan edge serta kenaikan `MAX_BODY` ke `65536`. |
| `features/telemetry/fiezel-crash-sensor.js`, `index.html`, `sw.js`, `android/...` | Sensor ringan penangkap unhandled runtime error klien PWA (maks 3/sesi, bebas PII) beserta sinkronisasi precache SW & bundel aset Android. |
| `tests/owner-command-center-test.js`, `tests/owner-dashboard-test.js`, `tests/owner-edge-guard-test.js`, `.github/workflows/quality.yml` | Pengujian integrasi komprehensif & penyesuaian kontrak CSP Nonce / daftar putih proxy edge. |

---

## 4. Status Kelulusan Gerbang Mutu Lokal & Catatan Teknis

- **Hexa-Sync Build Arbiter (`tools/bump-build.mjs --check`)**: 6 titik selaras (`m025-820`).
- **Gerbang Owner & Keamanan**: `owner-command-center-test.js`, `owner-dashboard-test.js`, `owner-edge-guard-test.js`, `owner-teacher-panel-test.js`, `owner-export-csv-test.js`, `owner-gem-wire-e2e-test.js`, `owner-learner-messaging-test.js` — **100% HIJAU**.
- **Gerbang Kontrak API, Skema D1, Auth, PWA, Android, & i18n**: `d1-schema-contract-test.js`, `cf-api-contract-test.js`, `auth-schema-contract-test.js`, `google-auth-core-test.js`, `google-auth-route-test.js`, `tri-core-invariants-gate-test.js`, `precache-covers-shell-test.js`, `pwa-cache-test.js`, `android-asset-bundle-test.js`, `id-golden-snapshot-test.js`, `th-ui-leak-test.js`, `curriculum-cache-version-test.js`, `gate-registry-test.js` — **100% HIJAU**.
- **Catatan Operasional**: Selain pembuatan tabel otomatis idempoten melalui `ensureOwnerCommandSchema(db)` di runtime `fiezel-api`, migrasi `0022_owner_command_center.sql` terdaftar penuh di `MIGRATIONS.md`, dan kedua Cloudflare Worker (`fiezel-api` serta `fiezel-owner`) di-deploy langsung sesudah PR tergabung ke `main`.

---

## 5. Otoritas OWNER / MASTER & Langkah Berikutnya (Roadmap)

- **Otoritas**: Disetujui oleh **OWNER / MASTER** (`FIEZEL-APPS`) sesudah peninjauan visual tangkapan layar Playwright.
- **Langkah Berikutnya**:
  1. Gabungkan PR ke `main` setelah seluruh 10 gerbang wajib 100% hijau.
  2. Jalankan workflow `FIEZEL API Worker Deploy` dan `FIEZEL Owner Worker Deploy` serta terapkan migrasi `0022_owner_command_center.sql` di `fiezel-core`.
  3. Verifikasi endpoint live `https://owner.fiezel.my.id/`, `https://api.fiezel.my.id/api/healthz`, dan `https://fiezel.my.id/app/`.
