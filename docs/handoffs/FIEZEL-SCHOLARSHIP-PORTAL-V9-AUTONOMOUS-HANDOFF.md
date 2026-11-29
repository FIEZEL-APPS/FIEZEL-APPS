# FIEZEL HANDOFF DOSSIER — Portal Beasiswa Luar Negeri Minimalis (V9), Jembatan Belajar 3 Bahasa, & Autonomous Radar + Email Alert Bot

- **Sumber Sesi Asal:** `fd3730fe-c575-4e9b-a178-6695fb36ea60`
- **Sesi Penerus (Mandat Owner):** `e4f1f26d-01d9-4742-8912-8af60430af6a`
- **Worktree & Branch Sumber:** `C:\Users\hp\fiezel-scholarship-radar-fd37` → `origin/feat/scholarship-radar-fd37` (berbasis `0573066e` / `m025-817`)
- **Izin Protected Surface Wajib saat PR ke `main`:** `[ALLOW-PROTECTED: onboarding, ci]` (karena menyentuh `features/onboarding/fiezel-onboarding.js` untuk sinkronisasi Kelas 10/11/12 Step 3 serta `.github/workflows/quality.yml` & `.github/workflows/deploy-api-worker.yml`)

---

## 1. Ringkasan Fitur & Temuan Audit yang Telah Diselesaikan

1. **Tab Navigasi Utama `Beasiswa` (`index.html`, `app.js`, `features/ui/fiezel-icons.js`) & Full-Bleed Desktop:**
   - Memasang tab utama **Beasiswa** (`data-view="scholarships"`) di `<nav class="bottomnav">` dengan ikon duotone khusus, melepas kartu beasiswa dari Beranda (`todayHomeMarkup()` bersih 100%), serta merapikan tata letak *full-bleed* desktop tanpa celah krem kiri-kanan.
2. **Katalog Resmi 24 Program (SMA Kelas 10–11 & Sarjana S1 Kelas 12) + 22 Portal Resmi Legal:**
   - Mencakup **3 jalur bahasa penuh FIEZEL**: Bahasa Inggris (`en`), Bahasa Jepang (`ja`), dan Bahasa Mandarin (`zh` — termasuk Chinese Bridge SMA, CSC/CGS Type A S1, MOE Taiwan & Huayu S1, serta Confucius CIS S1).
   - Tanpa kotak tempel URL mentah bagi murid: murid memilih langsung dari **22 website resmi kedutaan/kementerian/universitas** yang tervalidasi HTTPS + Anti-SSRF.
3. **Jembatan Belajar 3 Bahasa (*Closed-Loop Study Bridge*) & Audit Kelayakan 6 Parameter:**
   - Membaca progres lintas bahasa secara *read-only* bebas kontaminasi (`fiezel-v4-state`, `fiezel-v4-state@ja`, `fiezel-v4-state@zh`, dan `fiezel-bkt-v1@zh`) dengan jaminan mutlak **`scorePrediction: false`** (tanpa pernah mengklaim estimasi skor IELTS/TOEFL/JLPT/HSK).
   - Klik tombol latihan pada kartu/detail beasiswa otomatis memindahkan bahasa aktif (`setTargetLangPreference(lang)` dibungkus `try/catch` tangguh), membuka modul aman (`reading`, `writing`, `kana`, `zh_pinyin`, `chat`, dll.), menyimpan `targetScholarshipId`, dan memunculkan **Kapsul 1-Baris Target Aktif (`50px`)** di **Tab Latihan**.
4. **Desain V9 Ultra-Minimalis & Eksklusif (`Zero Wall-of-Text`):**
   - Galeri Bento 3 kolom berjarak lega (`~213px–235px` tinggi kartu, maksimal 4 elemen inti per kartu).
   - Rincian mendalam (Resep Latihan `01–03`, Audit 6 Parameter `100/100`, Ringkasan, & 22 Situs Resmi) dibuka melalui **Apple-Style Slide-Over Drawer** berlatar tajam (`rgba(24, 22, 19, 0.1)`, nol `backdrop-filter: blur`, bebas *void* abu-abu, dan *z-index* aman di atas `.bottomnav` Mobile).
5. **Mesin Otonom Harian (`00:05 WIB`) + Notifikasi Email Langsung ke Owner (`Resend`):**
   - **Deduplikasi Subrequest Plan Gratis:** Menggabungkan URL kembar lintas katalog & portal menjadi **26 fetch unik** (`<= 30` subrequest per putaran, aman di bawah plafon 50 subrequest Cloudflare Gratis).
   - **Ekstraktor Tanggal 4 Bahasa & Anti-Arsip:** Mendukung tanggal Indonesia, Inggris, JSON-LD, ISO, serta Jepang & Mandarin (`YYYY年M月D日`), otomatis menolak tanggal arsip masa lampau, dan mencoba `OFFICIAL_MIRROR_FALLBACKS` sebelum menyerah.
   - **Zero Anti-Bot Bypass + Email Alert Pintar (`scholarship-alert-mailer.js`):** Mendeteksi Turnstile, reCAPTCHA, hCaptcha, Imperva, DataDome, dan WAF pada HTTP `200/401/403/429/503`, berhenti sopan tanpa *bypass*, mempertahankan jadwal kanon bagi murid, lalu mengirim **1 email laporan eksekutif** dari `FIEZEL Radar Beasiswa <radar@fiezel.my.id>` ke `OWNER_ALERT_EMAIL` (`Fiezelofficial@gmail.com`) dengan *anti-spam cooldown* 7 hari untuk kendala identik.
   - **GitHub Secrets Sudah Terpasang Terenkripsi:** `OWNER_ALERT_EMAIL` (`Fiezelofficial@gmail.com`) dan `RESEND_API_KEY` (dengan domain `fiezel.my.id` berstatus **Verified** di Resend) sudah tersimpan di GitHub Secrets `FIEZEL-APPS/FIEZEL-APPS` dan telah terbukti `delivered` pada uji langsung.

---

## 2. Daftar Seluruh Berkas yang Disentuh pada `feat/scholarship-radar-fd37`

- **Worker Cloudflare (`workers/api/`):**
  - `workers/api/scholarships/scholarship-catalog.js` *(baru)*
  - `workers/api/scholarships/scholarship-discovery.js` *(baru)*
  - `workers/api/scholarships/scholarship-alert-mailer.js` *(baru)*
  - `workers/api/scholarships/route-scholarships.js` *(baru)*
  - `workers/api/route-slots.js` (`SLOT 17`)
  - `workers/api/route-wiring.js` (`runScholarshipRadarSync` pada cron `5 17 * * *` / `00:05 WIB`)
  - `workers/api/schema.js` (`BYTE_LIMITS` untuk `/api/scholarships/*` & `/api/owner/scholarships/*`)
  - `workers/api/wrangler.toml` (`FEATURE_SCHOLARSHIPS = "on"`, `SCHOLARSHIP_RADAR_SYNC = "on"`)
- **PWA Frontend & Lokalisasi:**
  - `content/scholarships-sma-v1.json` *(baru — wajib terdaftar di `sw.js` `ASSETS`)*
  - `features/scholarship-radar/fiezel-scholarship-radar.js` *(baru — wajib terdaftar di `index.html` & `sw.js` `ASSETS`)*
  - `index.html`, `app.js`, `sw.js`
  - `features/onboarding/fiezel-onboarding.js`
  - `features/ui/fiezel-icons.js`, `features/ui/fiezel-tactile-clay.css`
  - `features/i18n/copy-id-feat-a.js`, `copy-th-feat-a.js`, `copy-id-feat-b.js`, `copy-th-feat-b.js`, `copy-id-bahasa.js`, `copy-th-bahasa.js`, `copy-id-redesign.js`, `copy-th-redesign.js`
  - `id-golden-baseline.json`, `reports/th-ui-leak-report.json`
- **CI, Deploy, & Pengujian:**
  - `tests/scholarship-radar-test.js` *(baru — didaftarkan di `.github/workflows/quality.yml`)*
  - `tests/classroom-test.js`, `tests/ui-structure-test.js`, `tests/ux-redesign-test.js`
  - `.github/workflows/quality.yml`
  - `.github/workflows/deploy-api-worker.yml` (penerusan rahasia `OWNER_ALERT_EMAIL` & `RESEND_API_KEY` ke Worker `fiezel-api`)

---

## 3. Bukti Kelulusan Gerbang Mutu Lokal (14/14 Hijau sebelum Serah Terima)

- `node tests/scholarship-radar-test.js` — **LULUS**
- `node tests/cf-api-contract-test.js` — **PASS (293/293)**
- `node tests/cf-wiring-test.js` — **PASS**
- `node tests/cron-contract-test.js` — **PASS**
- `node tests/config-consistency-test.js` — **LULUS (23/23)**
- `node tests/edge-guard-test.js` — **PASS**
- `node tests/deploy-api-binding-guard-test.js` — **PASS**
- `node tests/workflow-timeout-gate-test.js` — **PASS**
- `node tests/secret-scan-test.js` — **PASS (46/46, 0 temuan bocor)**
- `node tests/id-golden-snapshot-test.js` — **HIJAU**
- `node tests/th-ui-leak-test.js` — **PASS (5.310 kunci 1:1 ID:TH)**
- `node tests/target-lang-surface-guard-test.js` — **PASS (13/13)**
- `node tests/home-honesty-test.js` — **PASS (9/9)**
- `node tests/multi-device-comfort-test.js` — **HIJAU (8/8)**

---

## 4. Instruksi Eksekusi Wajib untuk Sesi Penerus (`e4f1f26d-01d9-4742-8912-8af60430af6a`)

1. **Gabungkan (*Merge*) Cabang Ini dengan Pekerjaanmu & `origin/main` Terbaru (`c9b5d373`+):**
   - `git fetch origin feat/scholarship-radar-fd37 main`
   - Gabungkan `origin/feat/scholarship-radar-fd37` bersama perubahan cabang sesi `e4f1f26d-01d9-4742-8912-8af60430af6a` di atas `origin/main` terbaru.
   - **Perhatian khusus rekonsiliasi konflik:**
     - `features/onboarding/fiezel-onboarding.js` & `copy-*-feat-b.js`: pertahankan baik integrasi *placement* terbaru dari `m025-818` maupun panel `scholarshipProfile` Kelas 10/11/12 dari `feat/scholarship-radar-fd37`.
     - Setelah penggabungan selesai, regenerasi `id-golden-baseline.json` bila jumlah literal Indonesia berubah (pastikan `node tests/id-golden-snapshot-test.js` dan `node tests/th-ui-leak-test.js` 100% hijau).
2. **Naikkan Nomor Build Satu Pintu & Uji Penuh:**
   - Periksa PR terbuka (`gh pr list`) & `origin/main` agar tidak bertabrakan nomor build, lalu jalankan:
     ```bash
     node tools/bump-build.mjs "feat(scholarships,onboarding,ci): [ALLOW-PROTECTED: onboarding, ci] portal beasiswa luar negeri V9, jembatan 3 bahasa, radar otonom & email alert"
     node tools/bump-build.mjs --check
     ```
   - Jalankan ulang seluruh gerbang uji (`scholarship-radar-test.js`, `id-golden-snapshot-test.js`, `th-ui-leak-test.js`, `curriculum-cache-version-test.js`, `gate-registry-test.js`, `cf-api-contract-test.js`, `secret-scan-test.js`, dan tes fitur cabangmu sendiri).
3. **Buka PR ke `main`, Pantau 10 Gerbang CI sampai 100% Hijau, Merge, & Deploy Worker API:**
   - Sertakan token `[ALLOW-PROTECTED: onboarding, ci]` (tambah `pwa` atau `auth` hanya bila cabang `e4f1f26d` membutuhkannya) pada judul & deskripsi PR agar `A10 Regression Watcher` hijau.
   - Pantau `gh run watch` hingga seluruh gerbang PR 100% hijau, pastikan tidak ada run deploy yang sedang aktif di `main`, lalu *merge* PR.
   - Setelah *merge* selesai dan `FIEZEL Deploy Site` terverifikasi di `https://fiezel.my.id/app/`, **WAJIB jalankan 1 perintah ini** untuk mengaktifkan robot Radar Beasiswa + rahasia email Resend di Cloudflare Worker `api.fiezel.my.id`:
     ```bash
     gh workflow run deploy-api-worker.yml --repo FIEZEL-APPS/FIEZEL-APPS
     ```
   - Pantau run `FIEZEL API Worker Deploy` sampai `completed / success` dan verifikasi `https://api.fiezel.my.id/api/scholarships/feed` mengembalikan `200 OK` (`protocol: "1.7"`).
