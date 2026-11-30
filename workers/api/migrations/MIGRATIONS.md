# Migrasi D1 `fiezel-api` — urutan, database tujuan, cara pakai

Direktori ini adalah **katalog tunggal** semua migrasi Worker `fiezel-api`.
Sebelumnya migrasi tersebar di tiga tempat (`migrations/`, `quota/migrations/`,
`analytics/migrations/`) karena tiga paket kerja berjalan paralel; salinan di
sini yang menjadi urutan resmi.

## Urutan dan database tujuan

| Berkas | Database | Tabel yang dibuat |
|---|---|---|
| `0001_identity.sql` | `fiezel-core` (binding `CORE_DB`) | `identity`, `session`, `anon_issue` |
| `0001_quota.sql` | `fiezel-core` (binding `CORE_DB`) | `quota_daily`, `quota_reservation` |
| `0002_analytics.sql` | `fiezel-stats` (binding `STATS_DB`, dibaca kode sebagai `ANALYTICS_DB`) | `metrics_daily`, `usage_daily`, `retention_daily`, `dau_dedup`, `pepper_state` |
| `0003_cron.sql` | `fiezel-core` (binding `CORE_DB`) | `cron_run` |
| `0004_indexes.sql` | `fiezel-core` (binding `CORE_DB`) | *(nol tabel baru — hanya indeks)* |
| `0005_ai_account_budget.sql` | `fiezel-core` (binding `CORE_DB`) | `ai_account_day` |
| `0006_analytics_batch_dedup.sql` | `fiezel-stats` (binding `STATS_DB`, dibaca kode sebagai `ANALYTICS_DB`) | `batch_dedup` |
| `0007_learning.sql` | `fiezel-learning` (binding `LEARNING_DB`) | `learning_daily`, `learning_dedup` |
| `0008_evidence.sql` | `fiezel-evidence` (binding `EVIDENCE_DB`) | `evidence_daily`, `evidence_dedup`, `evidence_learner_day` |
| `0006_social.sql` | `fiezel-core` (binding `CORE_DB`) | `social_profile`, `social_handle`, `social_invite`, `social_friend`, `social_counter`, `rank_week`, `social_cohort`, `milestone_feed`, `cheer_feed`, `rank_jti` |
| `0011_auth_roles.sql` | `fiezel-core` (binding `CORE_DB`) | `auth_account`, `auth_login_handle`, `auth_credential`, `teacher_invite`, `teacher_profile`, `friend_request`, `notification`, `push_subscription` |
| `0012_teacher_content.sql` | `fiezel-core` (binding `CORE_DB`) | `tc_node`, `tc_question`, `tc_assignment`, `tc_assignment_target`, `tc_lesson_evidence`, `tc_class`, `tc_class_report` |
| `0013_oauth_email.sql` | `fiezel-core` (binding `CORE_DB`) | `auth_oauth_identity`, `auth_email`, `ux_auth_oauth_sub_provider` |
| `0014_legacy_puter.sql` | `fiezel-core` (binding `CORE_DB`) | `push_subscriptions`, `brain_attempts`, `policy_outcomes`, `feedback`, `evolution_ledger` |
| `0015_item_pool.sql` | `fiezel-evidence` (binding `EVIDENCE_DB`) | `item_pool_daily`, `item_pool_dedup`, `item_pool_table` |
| `0016_item_pool_probe.sql` | `fiezel-evidence` (binding `EVIDENCE_DB`) | `item_pool_probe_daily` |
| `0017_social_friend_idx.sql` | `fiezel-core` (binding `CORE_DB`) | *(nol tabel baru — hanya indeks)* |
| `0018_quota_ai_chat.sql` | `fiezel-core` (binding `CORE_DB`) | *(nol tabel baru — kolom `ai_chat_used`/`ai_chat_held` di `quota_daily`)* |
| `0019_gem_grant.sql` | `fiezel-core` (binding `CORE_DB`) | `gem_grant` |
| `0020_owner_learner_messages.sql` | `fiezel-core` (binding `CORE_DB`) | `owner_learner_message` |
| `0021_universal_leaderboard.sql` | `fiezel-core` (binding `CORE_DB`) | `universal_leaderboard` |
| `0022_owner_command_center.sql` | `fiezel-core` (binding `CORE_DB`) | `account_moderation`, `system_incident_log` |
| `0023_unique_username_registry.sql` | `fiezel-core` (binding `CORE_DB`) | `username_registry`, `universal_leaderboard_meta` |

Tabel di atas adalah **satu-satunya** daftar berkas→database yang ditulis manusia.
`tools/d1-schema-check.mjs` dan `tests/d1-schema-contract-test.js` **menurunkan** peta itu
dari perintah `wrangler d1 execute … --file=migrations/<berkas>` di dokumen ini,
lalu MEMERAH kalau ada satu berkas `.sql` di direktori yang tidak punya perintah
penerapan di sini. Jadi migrasi baru tanpa dokumentasi = gerbang merah, bukan
migrasi yang tidak pernah diperiksa (lihat "Cacat yang pernah terjadi" di bawah).

`0003_cron.sql` masuk `fiezel-core` dan bukan `fiezel-stats` karena dua alasan
yang keduanya keras: (1) `tests/analytics-privacy-test.js` menuntut database analytics
memuat **tepat lima tabel** yang terdaftar di `analytics-tables.js`; (2) rollup
yang gagal karena database analytics tidak bisa ditulis **tidak akan bisa
mencatat kegagalannya sendiri di database yang sama**. Catatan kegagalan harus
hidup di tempat lain daripada yang bisa gagal bersamanya. `cron_run` tidak punya
satu pun kolom penghubung ke dunia analytics selain `day` (tanggal), jadi ia
tidak membuka jalur JOIN yang dilarang.

Dua berkas bernomor `0001` bukan kelalaian: keduanya lahir di fase yang sama dan
tidak saling bergantung (`quota_daily` tidak punya foreign key ke `identity` —
lihat catatan di dalam `0001_quota.sql`). Tidak ada satu pun nama tabel yang
bertabrakan antar berkas, jadi urutan penerapan di dalam satu database bebas.

## KENAPA TIDAK `wrangler d1 migrations apply`

`migrations_dir` di `wrangler.toml` sudah **dihapus dengan sengaja**. Satu
direktori migrasi hanya bisa diterapkan ke satu database, sedangkan katalog ini
memuat dua database. Kalau `migrations_dir = "migrations"` dibiarkan menempel di
`CORE_DB`, maka `wrangler d1 migrations apply fiezel-core` akan menjalankan
`0002_analytics.sql` **di database kuota** — tabel agregat analytics berakhir
bersebelahan dengan `quota_daily(user_id, …)`, dan JOIN yang dilarang kontrak
privasi (`EXEC-BRIEF-CF.md`) mendadak menjadi mungkin dengan satu query.

Pemisahan database itu bukan pengerasan opsional; itu satu-satunya bagian dari
kontrak privasi yang ditegakkan oleh struktur, bukan oleh disiplin orang.

## Cara menerapkan (eksplisit, per berkas, per database)

```bash
cd workers/api

# sekali saja, kalau database belum ada
wrangler d1 create fiezel-core
wrangler d1 create fiezel-stats
wrangler d1 create fiezel-learning
# lalu tempelkan database_id yang keluar ke wrangler.toml

# --- fiezel-core: identitas + kuota ---
wrangler d1 execute fiezel-core --remote --file=migrations/0001_identity.sql
wrangler d1 execute fiezel-core --remote --file=migrations/0001_quota.sql

# --- fiezel-stats: analytics agregat ---
wrangler d1 execute fiezel-stats --remote --file=migrations/0002_analytics.sql

# --- fiezel-core: catatan hasil cron (A3) ---
wrangler d1 execute fiezel-core --remote --file=migrations/0003_cron.sql

# --- fiezel-core: pagar neuron tingkat AKUN (P3) ---
wrangler d1 execute fiezel-core --remote --file=migrations/0005_ai_account_budget.sql

# --- fiezel-stats: dedup idempoten batch telemetry (wave brain-learning-infra) ---
wrangler d1 execute fiezel-stats --remote --file=migrations/0006_analytics_batch_dedup.sql

# --- fiezel-learning: lane telemetri belajar agregat (wave brain-learning-infra, server lane) ---
wrangler d1 execute fiezel-learning --remote --file=migrations/0007_learning.sql
# --- fiezel-evidence: lane bukti belajar Braincore (SLOT 8) ---
wrangler d1 execute fiezel-evidence --remote --file=migrations/0008_evidence.sql
# --- fiezel-core: lapisan sosial (SLOT 7) ---
wrangler d1 execute fiezel-core --remote --file=migrations/0006_social.sql
# --- fiezel-core: lane bukti belajar PER-MURID (SLOT 9) ---
wrangler d1 execute fiezel-core --remote --file=migrations/0009_learner_evidence.sql
# --- fiezel-core: nama learner dari perkenalan (SLOT 9) ---
wrangler d1 execute fiezel-core --remote --file=migrations/0010_learner_name.sql
# --- fiezel-core: akun berperan + undangan guru + notifikasi (SLOT 10) ---
wrangler d1 execute fiezel-core --remote --file=migrations/0011_auth_roles.sql
# --- fiezel-core: hierarki konten guru + bank soal + penugasan (SLOT 10) ---
wrangler d1 execute fiezel-core --remote --file=migrations/0012_teacher_content.sql
# --- fiezel-core: identitas Google + email (keputusan OWNER 6 Sep 2026) ---
wrangler d1 execute fiezel-core --remote --file=migrations/0013_oauth_email.sql
# --- fiezel-core: tabel warisan Puter KV (SLOT 5) ---
wrangler d1 execute fiezel-core --remote --file=migrations/0014_legacy_puter.sql
# --- fiezel-evidence: kesulitan soal gabungan (Braincore langkah 2) ---
wrangler d1 execute fiezel-evidence --remote --file=migrations/0015_item_pool.sql
# --- fiezel-evidence: probe retensi untuk penyetelan paruh-waktu (Braincore langkah 3) ---
wrangler d1 execute fiezel-evidence --remote --file=migrations/0016_item_pool_probe.sql
# --- fiezel-core: indeks reverse lookup teman (SLOT 7) ---
wrangler d1 execute fiezel-core --remote --file=migrations/0017_social_friend_idx.sql
# --- fiezel-core: bucket kuota Ngobrol AI (WAJIB sebelum deploy Worker yang memuat aiChat;
#     .github/workflows/deploy-api-worker.yml menerapkannya otomatis bila kolomnya belum ada) ---
wrangler d1 execute fiezel-core --remote --file=migrations/0018_quota_ai_chat.sql
# --- fiezel-core: tabel injeksi dan klaim reward GEM per-murid dari server ---
wrangler d1 execute fiezel-core --remote --file=migrations/0019_gem_grant.sql
# --- fiezel-core: sistem pesan 2-arah antara Owner dan Murid + lampiran GEM ---
wrangler d1 execute fiezel-core --remote --file=migrations/0020_owner_learner_messages.sql
# --- fiezel-core: papan peringkat universal FIEZEL Top 100 harian (SLOT 18) ---
wrangler d1 execute fiezel-core --remote --file=migrations/0021_universal_leaderboard.sql
# --- fiezel-core: moderasi akun user + radar insiden crash Owner Command Cockpit (SLOT 19) ---
wrangler d1 execute fiezel-core --remote --file=migrations/0022_owner_command_center.sql
# --- fiezel-core: registri global nama pengguna & handle unik anti-duplikat (SLOT 20) ---
wrangler d1 execute fiezel-core --remote --file=migrations/0023_unique_username_registry.sql
```

`0009_learner_evidence.sql` masuk `fiezel-core` dan **bukan** `fiezel-evidence`,
dan itu keputusan privasi, bukan kenyamanan. `fiezel-evidence` memegang lane
AGREGAT yang seluruh kontraknya (0008_evidence.sql, blok "KONTRAK PRIVASI")
menjanjikan bahwa satu-satunya pengenal di sana adalah `cohort` acak berotasi 14
hari. Menaruh tabel ber-`sub` di database itu akan mendudukkan identitas akun di
sebelah cohort, dan sejak detik itu lane agregat berhenti anonim — satu migrasi
membatalkan seluruh jaminannya. `fiezel-core` sebaliknya sudah memegang
`identity` dan `social_profile`, jadi lane beridentitas memang tempatnya di sana,
dan LEFT JOIN ke `social_profile` untuk nama tampilan menjadi mungkin tanpa
menyalin nama ke tabel kedua.

`0010_learner_name.sql` menyimpan nama panggilan yang WAJIB diisi murid di
langkah pertama perkenalan, dalam tabel SENDIRI dan bukan sebagai kolom di
`identity`. Alasannya ada di kepala berkasnya: `0001_identity.sql` memuat daftar
keras yang melarang nama masuk ke tabel itu, dan larangan itu punya alasan
operasional yang masih berlaku (tabel jalur-panas, jarang berubah). Nama boleh
berubah kapan saja; `sub` tidak. Memisahkan keduanya juga yang membuat penggantian
nama TIDAK memutus bukti belajar yang sudah terkumpul.

Retensi lane ini **180 hari** (`LEARNER_EVIDENCE_LIMITS.RETENTION_DAYS`), bukan
14 hari seperti lane agregat, dan bukan pula tak terbatas. Alasan dan perintah
purge-nya ada di `docs/D1-RETENTION.md`.

`0007_learning.sql` masuk database KETIGA (`fiezel-learning`), bukan
`fiezel-stats`, karena dua alasan yang sama kerasnya dengan penempatan
`0003_cron.sql`: (1) `tests/analytics-privacy-test.js` menuntut database analytics
memuat **tepat lima tabel** — menaruh `learning_daily` di sana membuat gerbang
analytics merah selamanya atau, lebih buruk, tergoda dilonggarkan; (2) kontrak
`BRAIN-TELEMETRY-SCHEMA.md` memisahkan lane kehadiran perangkat (analytics)
dari lane hasil kebijakan Brain (learning) — pemisahan fisik membuat JOIN
lintas lane tidak bisa ditulis, bukan sekadar dilarang. Rutenya juga fail-soft:
sebelum migrasi ini diterapkan (atau bila `LEARNING_ENABLED != "on"`), `POST
/api/learning/events` menjawab `202 {disabled:true}` dan tidak menulis apa pun.

`0005_ai_account_budget.sql` WAJIB diterapkan SEBELUM `cfAiEnabled` dinyalakan.
Pagar neuron tingkat akun di `ai/ai-account-budget.js` FAIL-CLOSED: kalau tabel
`ai_account_day` belum ada, setiap permintaan AI ditolak dengan `degraded:true`
dan murid tetap mendapat jawaban dari materi. Itu disengaja — pipa biaya yang
tidak bisa diukur tidak boleh dibuka. Bandingkan dengan `0003_cron.sql` yang
fail-SOFT: yang di sana adalah observabilitas, yang di sini adalah dompet.

Sampai `0003_cron.sql` diterapkan, sweep dan rollup **tetap berjalan** tetapi
tidak meninggalkan bukti: `recordCronRun()` menelan `D1_UNKNOWN_TABLE` dengan
sengaja (observabilitas tidak boleh menjatuhkan job yang diobservasinya) dan
`GET /api/owner/cron-status` menjawab `200` dengan `migrated:false`. Jadi
`migrated:false` berarti "migrasi belum dijalankan", bukan "cron sehat".

Ganti `--remote` dengan `--local` untuk `wrangler dev`. Semua berkas memakai
`CREATE TABLE IF NOT EXISTS`, jadi menjalankannya ulang aman (idempoten).

## 0006_social.sql — fiezel-core, DAN diterapkan runtime (kejujuran operasional)

`0006_social.sql` masuk `fiezel-core` dan BUKAN database D1 baru karena **token
CI yang men-deploy Worker tidak punya izin `wrangler d1 create`** — membuat
database ketiga adalah keputusan + kredensial owner. Data sosial per-user halal
di `fiezel-core` (seperti kuota); tetap HARAM di `fiezel-stats` (analytics wall).

Token CI juga **tidak bisa menjalankan `wrangler d1 execute --remote`**, jadi
migrasi ini punya pasangan runtime: `ensureSocialSchema()` di
`workers/api/social-schema.js` menerapkan **DDL yang sama** secara idempoten
lewat binding `CORE_DB` pada permintaan sosial pertama per isolate. Dua pagar
supaya ini tidak menjadi migrasi bayangan:

1. Berkas `.sql` ini tetap **sumber resmi** skema; gerbang
   `tests/social-schema-contract-test.js` MEMERAH kalau `SOCIAL_DDL` runtime tidak
   setara pernyataan-per-pernyataan (ternormalisasi) dengan berkas ini.
2. Perintah `wrangler d1 execute` di atas tetap dianjurkan dijalankan owner —
   `CREATE TABLE IF NOT EXISTS` membuat urutan mana pun aman.

Retensi (SQL ber-`WHERE` + `LIMIT`, pola `docs/D1-RETENTION.md`; belum ada cron
khusus — kandidat perluasan `runScheduled` milik paket kerja cron):

```sql
DELETE FROM milestone_feed WHERE day < :day_minus_14 LIMIT 500;
DELETE FROM social_invite  WHERE expires_day < :day_minus_7 LIMIT 500;
DELETE FROM rank_jti       WHERE day < :day_minus_7 LIMIT 500;
DELETE FROM social_counter WHERE period < :day_minus_14 LIMIT 500;
DELETE FROM rank_week      WHERE week < :week_minus_8 LIMIT 500;
DELETE FROM cheer_feed     WHERE day < :day_minus_7 LIMIT 500;
```

## Verifikasi kontrak privasi setelah menerapkan

```bash
# HARUS kosong: tidak boleh ada tabel analytics di database kuota
wrangler d1 execute fiezel-core --remote \
  --command "SELECT name FROM sqlite_master WHERE name IN ('metrics_daily','usage_daily','retention_daily','dau_dedup','pepper_state','batch_dedup')"

# HARUS kosong: tidak boleh ada tabel kuota/identitas di database analytics
wrangler d1 execute fiezel-stats --remote \
  --command "SELECT name FROM sqlite_master WHERE name IN ('quota_daily','quota_reservation','identity','session')"

# HARUS kosong: database learning tidak boleh memuat tabel identitas/kuota/analytics
wrangler d1 execute fiezel-learning --remote \
  --command "SELECT name FROM sqlite_master WHERE name IN ('identity','session','quota_daily','quota_reservation','metrics_daily','usage_daily','retention_daily','dau_dedup','batch_dedup')"

# HARUS kosong: tabel learning tidak boleh muncul di database lain
wrangler d1 execute fiezel-core --remote \
  --command "SELECT name FROM sqlite_master WHERE name IN ('learning_daily','learning_dedup')"
wrangler d1 execute fiezel-stats --remote \
  --command "SELECT name FROM sqlite_master WHERE name IN ('learning_daily','learning_dedup')"
```

Gerbang `tests/cf-wiring-test.js` memeriksa hal yang sama di tingkat berkas: tidak ada
tabrakan nama tabel antar berkas, dan tidak ada satu pun kolom penghubung
(`user_id`, `sub`, `install_id`) di `0002_analytics.sql`.

## Salinan, bukan pindahan

`quota/migrations/0001_quota.sql` dan `analytics/migrations/0002_analytics.sql`
**tetap ada di tempat asalnya** karena gerbang paket kerja masing-masing membaca
path itu (mis. `tests/analytics-privacy-test.js` membaca
`analytics/migrations/0002_analytics.sql`). Salinan di direktori ini wajib
**byte-identik** dengan aslinya, dan `tests/cf-wiring-test.js` yang membuktikannya —
jadi tidak ada kemungkinan dua versi skema yang berbeda hidup berdampingan tanpa
ada yang tahu.

`analytics/migrations/0006_analytics_batch_dedup.sql` mengikuti pola yang sama:
aslinya hidup di `analytics/migrations/` (dibaca gerbang `tests/analytics-dedup-test.js`),
salinan di direktori ini wajib **byte-identik**. Catatan jujur: pasangan `0006`
belum terdaftar di cek byte-identik `tests/cf-wiring-test.js` — penambahan pasangan itu
milik pemilik gerbang wiring.

`evidence/migrations/0008_evidence.sql` mengikuti pola yang sama: aslinya hidup
di `evidence/migrations/` (dibaca gerbang `tests/braincore-evidence-test.js`), salinan
di direktori ini wajib **byte-identik**. `0008` masuk database KEEMPAT
(`fiezel-evidence`), bukan `fiezel-learning`, karena inilah satu-satunya database
yang menyimpan pengenal per-perangkat (`evidence_learner_day.cohort`, TTL 14
hari); selama ia berdiri sendiri, "cohort tidak bisa disambungkan ke identitas,
kuota, kehadiran, atau jawaban" adalah sifat yang tidak bisa ditulis dalam SQL.

`learning/migrations/0007_learning.sql` mengikuti pola yang sama lagi: aslinya
hidup di `learning/migrations/` (dibaca gerbang `tests/learning-lane-test.js` untuk
membangun D1 palsu dari DDL nyata), salinan di direktori ini wajib
**byte-identik**. Catatan jujur yang sama: pasangan `0007` juga belum terdaftar
di cek byte-identik `tests/cf-wiring-test.js`; `tests/learning-lane-test.js` yang saat ini
membandingkan kedua salinan byte demi byte.

## 0004_indexes.sql — hanya `fiezel-core` (A6/D1)

`0004_indexes.sql` adalah migrasi **indeks saja**: nol tabel baru, nol kolom
baru, nol `DELETE`, nol `DROP TABLE`, nol `ALTER TABLE`. Ia menggabungkan indeks
yang tumpang tindih di `quota_daily` dan `quota_reservation`, dan **tidak**
menambah indeks untuk kueri yang sudah tertutup PRIMARY KEY (alasan lengkap +
hasil `EXPLAIN QUERY PLAN` ada di kepala berkasnya dan di
`analysis/a6-d1-index-plans.json`).

```bash
cd workers/api
wrangler d1 execute fiezel-core --remote --file=migrations/0004_indexes.sql
```

**JANGAN dijalankan di `fiezel-stats`.** Tidak ada pasangan `0004` untuk
database analytics: seluruh kueri panasnya sudah dilayani PRIMARY KEY tabel
masing-masing, dan setiap indeks tambahan di sana hanya menambah baris tertulis
(plan gratis = 100.000 baris tertulis/hari untuk seluruh akun,
https://developers.cloudflare.com/d1/platform/pricing/).

Nomor `0003` dipakai oleh `0003_cron.sql` (paket A3). Catatan lama di sini
berbunyi "tidak ada berkas `0003_*`" — itu benar saat A6/D1 ditulis dan **sudah
tidak benar** sejak A3 mendarat; keduanya lahir paralel. Nomor `0004` tetap milik
A6/D1, dan tidak ada tabrakan: `0003` hanya membuat `cron_run`, `0004` hanya
menyentuh indeks `quota_daily`/`quota_reservation`.

## Cacat yang pernah terjadi: `cron_run` "hilang" dari skema harapan

`0003_cron.sql` dan gerbang skema A6/D1 lahir di dua paket kerja paralel. Gerbang
(`tests/d1-schema-contract-test.js`) dan pembanding (`tools/d1-schema-check.mjs`)
masing-masing memuat daftar berkas migrasi **yang ditulis tangan**, dan daftar itu
tidak ikut berubah saat `0003_cron.sql` mendarat. Akibatnya "skema harapan"
dibangun tanpa `cron_run`, lalu gerbang menuduh `cron-status.js` memakai tabel
tanpa migrasi — padahal migrasinya ada di direktori yang sama. Sisi sebaliknya
lebih berbahaya: berkas migrasi yang tidak terdaftar **tidak diperiksa sama
sekali** dan gerbang tetap hijau.

Sekarang kedua pihak menurunkan daftarnya dari dokumen ini dan **menghitung**
berkas: `jumlah berkas terpetakan == jumlah berkas .sql di direktori`, kalau tidak
sama → merah (gerbang) / keluar 2 (pembanding).

## `0003_cron.sql` hanya punya SATU indeks

Versi pertama `0003_cron.sql` membuat dua indeks: `idx_cron_run_day(day)` dan
`idx_cron_run_job_day(job, day)`. Yang kedua **dihapus dari berkas sebelum 0003
pernah dijalankan di database mana pun** (produksi baru menjalankan `0001*` dan
`0002`), karena tidak ada satu pun kueri di `cron-status.js` yang menyaring atau
mengurutkan dengan `job` — `CRON_SQL` cuma memuat satu `INSERT`, satu
`DELETE … WHERE day < ?1`, dan satu `SELECT … WHERE day >= ?1 AND day <= ?2 ORDER BY
started_at`; pemisahan per-job dilakukan di JS oleh `summarizeCronRuns()`. Indeks
tanpa kueri hanya menambah satu baris tertulis per INSERT
(https://developers.cloudflare.com/d1/platform/pricing/) di database yang
single-threaded (https://developers.cloudflare.com/d1/platform/limits/) dan juga
memikul jalur panas kuota. Alasan lengkap ada di kepala berkasnya.

Berkas ini **tidak** punya salinan di `quota/migrations/`. Salinan hanya wajib
untuk berkas yang dibaca gerbang paket kerja lain (lihat "Salinan, bukan
pindahan"); tidak ada gerbang yang membaca `0004`, jadi satu salinan saja —
dua salinan tanpa gerbang yang membandingkannya justru mengundang divergensi.

### Sesudah menerapkan: BUKTIKAN produksi cocok dengan repo

```bash
cd workers/api
wrangler d1 execute fiezel-core --remote --json \
  --command "SELECT type, name, tbl_name, sql FROM sqlite_master" \
  | node ../../tools/d1-schema-check.mjs --db core

wrangler d1 execute fiezel-stats --remote --json \
  --command "SELECT type, name, tbl_name, sql FROM sqlite_master" \
  | node ../../tools/d1-schema-check.mjs --db stats
```

Keluar 0 = skema nyata identik dengan berkas migrasi di repo (nama tabel, kolom,
nama indeks, kolom indeks, UNIQUE, dan klausa WHERE indeks partial). Keluar 1 =
ada beda, dan laporannya menyebut tabel/kolom/indeks mana. Skrip itu **nol
jaringan**: ia hanya membaca STDIN dan berkas migrasi, jadi CI bisa mengujinya
tanpa kredensial Cloudflare (`tests/d1-schema-contract-test.js`).

Dokumen terkait: `docs/D1-CAPACITY.md` (batas plan gratis + ambang kapan owner
harus khawatir), `docs/D1-RETENTION.md` (kebijakan retensi per tabel),
`docs/D1-BACKUP-RESTORE.md` (ekspor + urutan pemulihan).
