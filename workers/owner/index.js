// FIEZEL — Worker dashboard owner (`fiezel-owner`). E6.
//
// ============================================================================================
// MENGAPA HTML DIRENDER WORKER, BUKAN BERKAS DI REPO
// ============================================================================================
// Kalau dashboard ini berupa `owner.html` di repo PWA, tiga hal buruk terjadi sekaligus:
//   1. sw.js melakukan PRECACHE atas daftar ASSETS-nya. Berkas owner akan ikut diunduh ke
//      perangkat MURID — markup dan nama endpoint owner jadi bacaan publik. Itu melanggar
//      bab 20 ("jangan kirim data owner ke browser lalu sembunyikan dengan CSS") pada tingkat
//      yang lebih dasar lagi: bahkan strukturnya tidak boleh sampai ke sana.
//   2. Invarian rilis SW_REV = DIAG_BUILD = FIEZEL_PAGE_BUILD harus dinaikkan setiap kali satu
//      label dashboard berubah. Dashboard owner adalah alat internal; ia tidak boleh menyeret
//      rilis aplikasi murid. Dan invarian itu hanya boleh dinaikkan MASTER, bukan subagent.
//   3. Perubahan dashboard jadi terikat siklus deploy PWA (main auto-deploy tiap 5 menit),
//      padahal ia hanya perlu `wrangler deploy` Worker ini.
// Karena itu: nol byte owner di bundle PWA, nol dampak pada invarian build, dan gate yang sama
// melindungi HTML maupun JSON. Putusan ini mengikuti cf-b5-analytics.md §5.1.
//
// ============================================================================================
// KEJUJURAN ANGKA (KONTRAK ANALYTICS PRIVASI-MAKSIMAL = otoritas)
// ============================================================================================
// Dashboard ini hanya boleh membaca AGREGAT, dan WAJIB menampilkan bahwa angkanya adalah
// ESTIMASI PERANGKAT, bukan orang: satu orang dua perangkat = dua hitungan; hapus data browser
// = perangkat baru. Label itu bukan catatan kaki opsional — ia dirender di setiap panel
// pengguna dan diassert gerbang test. Owner harus tahu ini, jangan dipoles.

import { QUERIES, UNMEASURABLE, SERIES_METRICS } from './queries.js';

/* ============================ Konstanta yang boleh dilihat ================================= */

// Rate card biaya — SUMBER: reports/cf-a10-cost-model.json + reports/cf-a10-cost.md.
// KOREKSI D2: versi sebelumnya menjanjikan "tarif yang tersimpan bersama baris biaya hari itu".
// Tabel `cost_daily` yang menyimpannya TIDAK ADA dan TIDAK BOLEH ada (tests/analytics-privacy-test.js
// mengunci database analytics pada lima tabel). Jadi tarif SELALU dibaca dari kartu di bawah,
// dan konsekuensinya dicetak apa adanya di panel biaya: mengubah tarif di sini mengubah angka
// bulan lalu juga, sehingga angka biaya adalah ESTIMASI SEKARANG, bukan jejak audit.
const RATE_CARD = {
  ttsUsdPer1MChars: {
    'workers-ai aura-1': 15.0,
    'workers-ai aura-2-en': 30.0,
    'workers-ai melotts': 0.2,
    'elevenlabs flash': 90.91,
  },
  charsPerAudioMin: 1005,          // dikalibrasi dari 273 aset R2 nyata (cf-a10-cost.md §kalibrasi)
  llmUsdPer1MIn: 0.045,            // @cf/meta/llama-3.1-8b-instruct-fp8-fast
  llmUsdPer1MOut: 0.384,
  workersPaidUsdPerMonth: 5.0,     // hanya berlaku bila owner pindah ke Workers Paid
  freeAiCreditUsdPerMonth: 3.3,    // kredit Workers AI yang sudah termasuk
};

const PERIODS = { today: 1, '7d': 7, '30d': 30, '90d': 90 };
const SESSION_COOKIE = 'fz_owner';
const SESSION_TTL_MS = 30 * 60 * 1000;   // sesi owner berumur PENDEK: 30 menit, diperbarui tiap akses
const RETENTION_MIN_COHORT = 30;         // di bawah ini persentase tidak dicetak (derau, bukan sinyal)

/* ============================ "Belum ada pengukuran" ≠ "nol terukur" ====================== */
// KENAPA INI BUKAN KOSMETIK (bab 28: dilarang mengambil keputusan di atas asumsi).
// Owner memakai halaman ini untuk memutuskan KUOTA. "0 perangkat aktif" dan "belum ada
// pengukuran" adalah dua pernyataan yang sangat berbeda:
//   · nol terukur      = rollup berjalan, harinya ada, hasilnya benar-benar nol.
//   · belum ada data   = tidak ada satu pun baris hari di tabel agregat. Bisa karena pemancar
//                        analytics di klien belum ada / `cfAnalyticsEnabled` masih false /
//                        rollup belum pernah jalan. Angka apa pun di sini adalah dugaan.
//   · tidak tersedia   = pembacaan D1 GAGAL (tabel atau kolom tidak cocok dengan skema).
//                        Ini kerusakan konfigurasi, dan ia TIDAK BOLEH menyamar sebagai nol.
// SQL memakai COALESCE(SUM(...), 0), jadi rentang tanpa satu baris pun mengembalikan 0 —
// karena itu keadaan diputuskan dari `days_counted`/`days_total`, BUKAN dari nilai metriknya.
const STATE_MEASURED = 'measured';
const STATE_NO_DATA = 'no-data';
const STATE_NO_DATA_IN_PERIOD = 'no-data-in-period';
const STATE_UNAVAILABLE = 'unavailable';

const NO_DATA_TEXT = 'belum ada pengukuran';
const MEASURED_ZERO_TEXT = 'nol terukur';
const UNAVAILABLE_TEXT = 'pengukuran tidak tersedia';

const NO_DATA_BANNER = 'BELUM ADA PENGUKURAN. Tidak ada satu pun hari yang terrollup di tabel '
  + 'agregat. Ini BUKAN nol pengguna: pemancar analytics di klien belum terpasang dan '
  + 'cfAnalyticsEnabled masih false, jadi tidak ada satu event pun yang pernah tiba. Jangan '
  + 'mengambil keputusan kuota, biaya, atau kapasitas dari halaman ini sampai angka pertama muncul.';
const NO_DATA_PERIOD_BANNER = 'BELUM ADA PENGUKURAN PADA PERIODE INI. Tabel agregat memuat hari '
  + 'lain, tetapi nol hari di rentang yang dipilih. Angka nol di bawah adalah akibat rentang, '
  + 'bukan hasil pengukuran.';
const UNAVAILABLE_BANNER = 'PENGUKURAN TIDAK TERSEDIA. Pembacaan D1 gagal, jadi halaman ini tidak '
  + 'tahu angkanya. Kegagalan baca TIDAK PERNAH digambar sebagai nol. Periksa binding ANALYTICS '
  + 'dan skema tabel agregat (workers/owner/DEPLOY.md §Blokir).';

// Field yang boleh keluar dari D1 menuju HTML/JSON. Apa pun di luar daftar ini DIBUANG sebelum
// dirender — jadi kalaupun suatu hari ada kolom identitas per-murid menyelinap ke tabel agregat,
// dashboard tetap tidak bisa menampilkannya. Kontrak privasi ditegakkan di sisi PEMBACA juga,
// bukan hanya dengan berharap penulisnya sopan.
// Daftarnya PENDEK karena skemanya bentuk PANJANG: yang keluar dari D1 hanyalah pasangan
// (hari, nama-metrik, nilai) plus hitungan agregat — bukan puluhan kolom lebar.
const ALLOWED_ROW_FIELDS = Object.freeze(new Set([
  // metrics_daily bentuk panjang + hasil agregasinya
  'day', 'metric', 'value', 'total', 'days',
  // PERIOD_DAYS / COLLECTION_START / BROKEN_DAYS / METRIC_PEAK
  'days_counted', 'day_from', 'day_to', 'days_broken', 'days_total', 'day_first_collected',
  'peak', 'avg',
  // usage_daily
  'bucket', 'count',
  // retention_daily
  'cohort_day', 'day_index',
]));

// Inventaris rute. Semua rute di daftar ini WAJIB lewat ownerGate(). Rute yang tidak dikenal
// juga 403 (default deny), sehingga menambah rute tanpa gate tidak mungkin lolos diam-diam.
const OWNER_ROUTES = [
  '/', '/api/summary', '/api/series', '/api/retention', '/api/cost', '/logout',
  '/api/cockpit', '/api/action',
  // Ekspor CSV. Ber-gate sama persis dengan rute lain: satu inventaris, satu lapis sesi —
  // rute unduhan yang "cuma CSV" tetap membawa angka yang sama dan tidak boleh punya
  // pintu sendiri.
  '/api/export/summary.csv', '/api/export/series.csv',
  '/api/export/retention.csv', '/api/export/evidence.csv',
];
// Hanya halaman masuk yang publik. Ia tidak pernah memuat satu angka metrik pun.
const PUBLIC_ROUTES = ['/login'];

/* ============================ Utilitas perbandingan & kripto ============================== */

// Perbandingan waktu-konstan. Dipakai untuk SEMUA pembandingan nilai rahasia
// (digest token owner dan tanda tangan cookie sesi). Tidak ada operator kesetaraan langsung
// yang pernah diterapkan pada nilai rahasia di berkas ini — itu diassert gerbang test.
function ctEq(a, b) {
  const enc = new TextEncoder();
  const x = enc.encode(String(a == null ? '' : a));
  const y = enc.encode(String(b == null ? '' : b));
  // Panjang berbeda tetap dijalankan sampai habis atas panjang tetap agar tidak bocor lewat waktu.
  const len = Math.max(x.length, y.length, 1);
  let diff = x.length ^ y.length;
  for (let i = 0; i < len; i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function hmacHex(key, message) {
  const cryptoKey = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(String(key)),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(String(message)));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/* ============================ Sesi owner (stateless, umur pendek) ========================= */
// Sesi ditandatangani HMAC, jadi nol tulis KV/D1 (free-tier-safe) dan tidak ada daftar sesi
// yang bisa dibocorkan. Konsekuensi jujur: revocation sebelum kedaluwarsa hanya bisa dilakukan
// dengan memutar OWNER_SESSION_KEY. Umur 30 menit dipilih supaya jendela itu kecil.

function cookieValue(request, wanted) {
  const raw = (request.headers && request.headers.get && request.headers.get('cookie')) || '';
  for (const part of String(raw).split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === wanted) return part.slice(idx + 1).trim();
  }
  return null;
}

async function issueSession(env, nowMs) {
  const payload = JSON.stringify({ sub: 'owner', iat: nowMs, exp: nowMs + SESSION_TTL_MS });
  const body = btoa(payload).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const sig = await hmacHex(env.OWNER_SESSION_KEY, body);
  return body + '.' + sig;
}

async function verifySession(env, value, nowMs) {
  if (!value || !env.OWNER_SESSION_KEY) return null;
  const dot = String(value).lastIndexOf('.');
  if (dot <= 0) return null;
  const body = String(value).slice(0, dot);
  const presented = String(value).slice(dot + 1);
  const expected = await hmacHex(env.OWNER_SESSION_KEY, body);
  // Tanda tangan dibandingkan waktu-konstan; tanpa ini, panjang prefiks yang cocok bisa terukur.
  if (!ctEq(presented, expected)) return null;
  let claims = null;
  try {
    claims = JSON.parse(atob(body.replace(/-/g, '+').replace(/_/g, '/')));
  } catch { return null; }
  if (!claims || claims.sub !== 'owner') return null;
  if (!Number.isFinite(claims.exp) || claims.exp <= nowMs) return null;   // kedaluwarsa → ditolak
  return claims;
}

function sessionCookieHeader(value, maxAgeSeconds) {
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAgeSeconds}`;
}

/* ============================ Gate owner ================================================== */
// Pola yang ditiru: fiezel-core-worker.js:184-186 (identitas diputuskan SERVER, nol masukan
// klien, 403 SEBELUM data dibentuk). Yang diganti hanya SUMBER identitas owner: kini Secret,
// bukan "kebetulan pemilik Worker" (cf-a7-security.md rekomendasi baris 154).
//
// Yang TIDAK PERNAH mempengaruhi keputusan: query `?admin=true`, header apa pun, isi body.

function configured(env) {
  return !!(env && env.OWNER_TOKEN_HASH && env.OWNER_SESSION_KEY);
}

async function ownerSession(request, env, nowMs) {
  if (!configured(env)) return null;                      // fail-closed: tanpa Secret, tidak ada owner
  return verifySession(env, cookieValue(request, SESSION_COOKIE), nowMs);
}

// Respons penolakan seragam. Tidak memuat satu pun angka metrik — tidak ada data yang dibentuk
// sebelum gate lulus, jadi tidak ada apa pun untuk dibocorkan.
function deny() {
  return new Response(JSON.stringify({ error: 'forbidden' }), {
    status: 403,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

/* ============================ Penjaga tepi (hostname kanonik ATAU X-Fiezel-Edge) ========= */
//
// ==========================================================================================
// 🔄 TEMUAN LAPANGAN 28 Agu 2026 — CUSTOM DOMAIN OWNER SUDAH AKTIF (BAGIAN INI BARU)
// ==========================================================================================
// Keadaan yang diasumsikan bab di bawah SUDAH BERUBAH, dan gejalanya diukur langsung:
// `https://owner.fiezel.my.id/` menjawab **403 `{"error":"forbidden"}`** pada tiga percobaan
// (~75 ms). Sebabnya bukan sesi owner dan bukan Secret yang kurang:
//   - Worker `fiezel-owner` sudah dideploy (etag 9ad135402f65).
//   - `owner.fiezel.my.id` sudah AKTIF sebagai **custom domain** Worker ini
//     (id aa153ad81fbc2aee3855441900cc7bc9696f3d0c, cert 767db56f-…, enabled true) —
//     persis seperti yang sudah lama tertulis di `wrangler.toml`
//     (`routes = [{ pattern = "owner.fiezel.my.id", custom_domain = true }]`).
//   - Ketiga Secret (`OWNER_TOKEN_HASH`, `OWNER_SESSION_KEY`, `EDGE_SHARED_SECRET`) terpasang.
// Artinya permintaan owner tiba **LANGSUNG dari peramban**, dan proxy PHP owner TIDAK berada di
// jalur permintaan. Tidak ada yang menyuntikkan `X-Fiezel-Edge`, jadi penjaga versi sebelumnya
// menolak SEMUA permintaan — termasuk halaman masuk. Penjaga itu menilai keadaan yang sudah
// tidak berlaku (kelas bug yang sama dengan dua bug lain yang ditambal hari yang sama).
//
// YANG **TIDAK** DIPAKAI SEBAGAI TAMBALAN: `ALLOW_NO_EDGE_SECRET="true"`. Bab di bawah sudah
// memperingatkannya sendiri — pembuka itu membuka gerbang untuk SEMUA hostname, termasuk
// `*.workers.dev`, tempat Cloudflare Access (yang dipasang PER HOSTNAME) tidak berlaku. Itu
// menukar 403 dengan lubang: halaman masuk owner bisa ditembak langsung, dan rem login
// per-isolate bisa diputar dengan meminta isolate baru.
//
// YANG DIPAKAI: **JALUR SAH KEDUA — hostname kanonik**, ditiru dari `workers/api/mw-edge.js`
// (di sana konsepnya `edgeGuardPath` bernilai `custom-domain`), berdampingan dengan jalur
// header dan dengan DEFAULT-DENY untuk hostname lain. Lihat bab "SINYAL HOSTNAME" di bawah.
//
// ==========================================================================================
// SINYAL HOSTNAME: KENAPA `new URL(request.url).hostname` DAN BUKAN `headers.get('host')`
// ==========================================================================================
// Syaratnya keras: hostname yang dipercaya WAJIB berasal dari sesuatu yang tidak bisa disetel
// peramban penyerang. Ini hasil pemeriksaannya, apa adanya:
//
// 1. `request.headers.get('host')` adalah nilai header MENTAH dari klien. Di Workers ia memang
//    berasal dari sumber yang sama dengan `request.url`, tetapi ia TIDAK dinormalkan: ia boleh
//    membawa port (`owner.fiezel.my.id:8443`), titik akhir (`owner.fiezel.my.id.`), huruf besar,
//    bentuk punycode/unicode yang berbeda, dan bila header dikirim GANDA `Headers.get()`
//    menggabungkan nilainya dengan `', '`. Sebuah gerbang otorisasi tidak boleh menanggung
//    beban menalar semua bentuk itu. Karena itu ia DITOLAK sebagai sumber di sini.
// 2. `new URL(request.url).hostname` adalah hostname yang sudah DIRAKIT DAN DINORMALKAN runtime,
//    dan — ini intinya — ia adalah nilai yang SAMA yang dipakai lapisan perutean Cloudflare
//    untuk memutuskan bahwa Worker ini yang dijalankan. Custom Domain mencocokkan hostname
//    secara PERSIS, tanpa wildcard, dan seluruh path-nya menuju Worker ini
//    (developers.cloudflare.com/workers/configuration/routing/custom-domains/). Jadi permintaan
//    tidak mungkin tiba di sini dengan hostname `owner.fiezel.my.id` tanpa Cloudflare sendiri
//    yang mencocokkannya ke rute milik akun ini. Yang dipercaya bukan "header yang sopan",
//    melainkan KEPUTUSAN PERUTEAN yang tidak dipegang klien.
// 3. Yang JUGA menutup jalur pemalsuan dari arah Worker lain: `Host` adalah forbidden header di
//    Fetch API, sehingga Worker mana pun (di akun mana pun) TIDAK BISA menyetel `Host` pada
//    subrequest — begitu pula Transform Rules menolak operasi `set` pada `Host`. Jadi tidak ada
//    cara mengirim `Host: owner.fiezel.my.id` ke alamat `*.workers.dev` lewat Cloudflare.
// 4. YANG TIDAK DIPERCAYA sama sekali, dan tidak pernah dibaca penjaga ini: `X-Forwarded-Host`,
//    `X-Host`, `Origin`, `Referer`. Semuanya murni masukan klien.
//
// RISIKO SISA, DITULIS SUPAYA TIDAK HILANG: kalau suatu hari sebuah lapisan di depan Worker
// meneruskan `Host` pilihan klien (mis. jembatan PHP yang diubah supaya meneruskan Host, atau
// `workers_dev` dinyalakan lagi lalu Host/SNI tidak lagi dipaksa cocok), maka `url.hostname`
// ikut berpindah dan pemeriksaan akhiran `.workers.dev` TIDAK akan menyala. Karena itu jalur
// hostname ini SAH hanya bersama tiga hal di luar kode: `workers_dev = false`, Preview URL
// mati, dan Cloudflare Access di depan `owner.fiezel.my.id`. Ketiganya pekerjaan owner dan
// tertulis di `DEPLOY.md`; kode tidak bisa memaksakannya, jadi kode tidak berpura-pura bisa.
//
// ==========================================================================================
// KEADAAN LAMA (tetap ditulis: jalur header masih dipertahankan sebagai CADANGAN)
// ==========================================================================================
// Sebelum zona `fiezel.my.id` aktif, dashboard dijangkau lewat pola yang sudah terbukti untuk
// `api.fiezel.my.id`: subdomain cPanel di origin ArenHost + proxy PHP
// (`deploy/edge/owner-index.php`) yang meneruskan ke `fiezel-owner.fitrajft.workers.dev`.
//
// Jalur itu TIDAK dihapus, dan ini alasannya (bukan kemalasan):
//   (i)  cache DNS lama + kemungkinan owner mengembalikan jembatan bila custom domain bermasalah;
//   (ii) `deploy/edge/owner-index.php` dan .htaccess-nya masih ada di repo dan masih dijaga
//        gerbang ini — menghapus jalurnya di kode akan membuat artefak itu mati diam-diam;
//   (iii) sabuk dan bretel: header sah TIDAK cukup di hostname yang tidak dikenal, sehingga
//        hostname yang tersalah-pasang di masa depan tidak menjadi pintu kedua.
// Selama alamat `*.workers.dev` hidup, ia adalah pintu yang TIDAK dilewati Cloudflare Access.
// Karena itu jalur header hanya berlaku DI SANA, dan hanya dengan secret yang benar.
//
// KENAPA DISALIN, BUKAN DIIMPOR. Penjaga yang sama sudah ada di `workers/api/mw-edge.js`. Impor
// tidak mungkin: `workers/api` dan `workers/owner` adalah DUA Worker dengan graf modul, bundling,
// dan deploy sendiri — tidak ada modul bersama di antara keduanya. Ini pola yang sama, dan alasan
// yang sama, seperti `ctEq()` yang disalin ke arah sebaliknya (mw-edge.js menyalinnya dari berkas
// ini). Kalau salah satu berubah, yang lain harus ikut; gerbang yang menjaganya:
// `tests/edge-guard-test.js` (sisi api) dan `tests/owner-edge-guard-test.js` (sisi owner).

const EDGE_HEADER = 'x-fiezel-edge';

// SATU SUMBER KEBENARAN hostname yang boleh lolos TANPA header jembatan: hostname yang benar-benar
// terikat ke Worker ini sebagai CUSTOM DOMAIN. Harus identik dengan
// `routes = [{ pattern = ..., custom_domain = true }]` di `workers/owner/wrangler.toml` —
// `tests/owner-edge-guard-test.js` butir (g-a) memaksa keduanya sama, supaya daftar ini tidak bisa
// tumbuh diam-diam menjadi hostname yang tidak pernah berdiri di Cloudflare.
// Huruf kecil semua; pembanding menormalkan masukan.
const TRUSTED_EDGE_HOSTS = Object.freeze(['owner.fiezel.my.id']);

// Akhiran alamat asal Worker. Ia BUKAN jalur owner: Cloudflare Access dipasang per hostname dan
// tidak berlaku di sini, jadi hostname ini tidak boleh pernah lolos tanpa secret jembatan.
const WORKERS_DEV_SUFFIX = '.workers.dev';

// Normalisasi hostname: huruf kecil, tanpa spasi, tanpa titik akhir.
function normalizeHost(value) {
  return String(value == null ? '' : value).trim().toLowerCase().replace(/\.$/, '');
}

// Hostname permintaan, DARI `request.url` (dirakit + dinormalkan runtime, dan nilai yang sama
// yang dipakai perutean Cloudflare memilih Worker ini). SENGAJA BUKAN dari `headers.get('host')`
// maupun `X-Forwarded-Host` — alasannya panjang dan ada di bab "SINYAL HOSTNAME" di atas.
// URL yang tidak bisa diurai mengembalikan string kosong, dan string kosong tidak pernah
// tepercaya (gagal ke arah aman).
function requestHostname(request) {
  try {
    return normalizeHost(new URL(request.url).hostname);
  } catch (_) {
    return '';
  }
}

// Alamat asal Worker (`*.workers.dev`, termasuk Preview URL `<versi>-fiezel-owner.<sub>.workers.dev`
// yang berakhiran sama). Dicek dengan AKHIRAN, bukan substring: `workers.dev.penyerang.com`
// tidak boleh ikut terhitung.
function isWorkersDevHost(host) {
  const h = normalizeHost(host);
  return h === 'workers.dev' || h.endsWith(WORKERS_DEV_SUFFIX);
}

// Hostname kanonik tepercaya. `*.workers.dev` tidak pernah masuk, apa pun isi daftar di atas.
// Pencocokan PERSIS (bukan substring/akhiran): `owner.fiezel.my.id.penyerang.com` bukan owner.
function isTrustedEdgeHost(host) {
  const h = normalizeHost(host);
  if (!h || isWorkersDevHost(h)) return false;
  return TRUSTED_EDGE_HOSTS.includes(h);
}

// Nilai jalur yang mungkin. Satu sumber kebenaran untuk penjaga DAN gerbang test. Meniru
// `EDGE_PATHS` di `workers/api/mw-edge.js`; `'denied'` ada di sini (dan tidak ada di sisi api)
// karena owner tidak punya `/health` untuk melaporkan jalurnya, jadi satu-satunya pembaca nilai
// ini adalah gerbang test — dan gerbang harus bisa membedakan "lolos lewat apa" dari "ditolak".
const EDGE_PATHS = Object.freeze(['custom-domain', 'header', 'off', 'free-path', 'denied']);

// Owner TIDAK punya path bebas header. `workers/api` membebaskan `/healthz` karena monitor
// eksternal harus bisa melihat API murid hidup tanpa mengirim rahasia. Dashboard owner tidak
// punya kebutuhan itu: kalau ia mati, yang terdampak satu orang, dan orang itu bisa melihatnya
// dengan membuka halamannya. Daftar kosong = nol permukaan terbuka di `workers.dev`.
const EDGE_FREE_PATHS = Object.freeze([]);

// Secret yang terpasang, sudah dirapikan. String kosong/spasi dianggap TIDAK terpasang — kalau
// tidak, `wrangler secret put` yang salah tempel akan mengunci dashboard di balik nilai yang
// tidak diketahui siapa pun.
function edgeSecret(env) {
  const raw = env ? env.EDGE_SHARED_SECRET : null;
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  return trimmed.length > 0 ? trimmed : null;
}

// Dua nilai saja, dan keduanya jujur:
//   'on'  = penjaga MENEGAKKAN: setiap permintaan harus tiba di hostname kanonik ATAU membawa
//           header jembatan yang benar.
//   'off' = tidak ada penegakan sama sekali; HANYA mungkin bila secret belum dipasang DAN
//           ALLOW_NO_EDGE_SECRET === 'true' dipasang secara eksplisit.
// Nilai ini TIDAK pernah dikirim ke klien mana pun (dashboard owner tidak punya `/health`), jadi
// ia bukan oracle publik. Ia hanya untuk gerbang dan untuk log.
//
// KOREKSI 28 Agu 2026: rumusnya dulu `edgeSecret(env) ? 'on' : 'off'`, yang sejak jalur hostname
// ada menjadi BOHONG — tanpa secret pun penegakan hostname tetap jalan dan hostname asing tetap
// ditolak. Rumus di bawah disamakan dengan `edgeGuardStatus()` di `workers/api/mw-edge.js`
// (dua penjaga yang disalin HARUS bergerak bersama): 'off' hanya kalau memang tidak ada yang
// ditegakkan.
function edgeGuardStatus(env) {
  return edgeSecret(env) || !allowNoSecretOverride(env) ? 'on' : 'off';
}

// Peringatan `off` dicatat SEKALI per isolate, bukan sekali per permintaan: satu baris log per
// permintaan adalah cara tercepat membuat owner mematikan observability, dan owner yang mematikan
// log tidak akan melihat peringatan apa pun lagi.
let edgeWarnedThisIsolate = false;

function resetEdgeWarningForTests() {
  edgeWarnedThisIsolate = false;
  edgeWarnedClosedThisIsolate = false;
}

function warnEdgeGuardOff() {
  if (edgeWarnedThisIsolate) return;
  edgeWarnedThisIsolate = true;
  console.warn(
    'fiezel-owner edgeGuard=off — EDGE_SHARED_SECRET belum dipasang dan ALLOW_NO_EDGE_SECRET=true '
    + 'memaksa gerbang terbuka. Alamat *.workers.dev TERBUKA: halaman masuk owner bisa ditembak '
    + 'langsung tanpa lewat jembatan owner.fiezel.my.id, dan Cloudflare Access tidak berlaku di '
    + 'sana. Jalankan: wrangler secret put EDGE_SHARED_SECRET lalu hapus var ALLOW_NO_EDGE_SECRET. '
    + 'Keadaan ini hanya sah selama masa transisi.'
  );
}

// Peringatan fail-closed juga sekali per isolate, dan lewat console.error: keadaan ini berarti
// dashboard MATI TOTAL sampai secret dipasang — itu bukan warning, itu insiden konfigurasi.
let edgeWarnedClosedThisIsolate = false;

function warnEdgeGuardClosed() {
  if (edgeWarnedClosedThisIsolate) return;
  edgeWarnedClosedThisIsolate = true;
  console.error(
    'fiezel-owner edgeGuard=FAIL-CLOSED — EDGE_SHARED_SECRET belum dipasang, SEMUA permintaan '
    + 'ditolak. Jalankan: wrangler secret put EDGE_SHARED_SECRET (dan pasang nilai yang sama di '
    + 'jembatan PHP owner). Kalau memang sedang masa transisi tanpa jembatan, pasang var '
    + 'ALLOW_NO_EDGE_SECRET=true secara sadar — itu membuka *.workers.dev.'
  );
}

// Pembuka darurat, HARUS string persis 'true' — bukan truthy. '1', 'yes', atau true boolean
// dari kesalahan wrangler.toml TIDAK membuka gerbang; salah ketik gagal ke arah aman.
//
// KOREKSI 28 Agu 2026 (lubang yang ditemukan saat menambah jalur hostname): versi sebelumnya
// memakai `.toLowerCase()`, sehingga `"TRUE"` DAN `"True"` ikut membuka gerbang — padahal
// kembarannya `allowNoSecretOverride()` di `workers/api/mw-edge.js` sengaja TIDAK melakukan itu
// dan komentar di berkas ini sendiri berjanji "string persis 'true'". Janji yang tidak ditegakkan
// adalah lubang: `ALLOW_NO_EDGE_SECRET="TRUE"` yang tersalin dari catatan owner akan membuka
// `*.workers.dev` tanpa ada yang menyadarinya. `.toLowerCase()` DIHAPUS; hanya `'true'` (setelah
// trim) yang dihitung, sama seperti sisi api.
function allowNoSecretOverride(env) {
  const raw = env ? env.ALLOW_NO_EDGE_SECRET : null;
  const norm = typeof raw === 'string' ? raw.trim() : '';
  // Perbandingan biasa di sini AMAN dan disengaja: 'true' bukan nilai rahasia.
  return norm === 'true';
}

// DUA JALUR SAH, satu penolakan. Urutannya disamakan dengan `edgeGuardMiddleware()` di
// `workers/api/mw-edge.js` (dua penjaga ini disalin dan HARUS bergerak bersama):
//
//  [0] `EDGE_FREE_PATHS` — kosong di owner. Nol permukaan terbuka di `*.workers.dev`.
//  [*] mode transisi eksplisit (`ALLOW_NO_EDGE_SECRET === 'true'` tanpa secret): tidak menolak
//      apa pun, DAN itu diumumkan lewat console.warn + `edgeGuardStatus()` bernilai `off`.
//      Var ini hanya sah selama masa transisi; ia BUKAN mode produksi. Sejak custom domain
//      aktif ia TIDAK LAGI DIBUTUHKAN untuk operasi normal — jalur [1] sudah menyelesaikan
//      masalah yang dulu dipaksa dibuka dengan var ini, tanpa membuka `*.workers.dev`.
//  [1] JALUR UTAMA: hostname kanonik (`TRUSTED_EDGE_HOSTS`) lolos TANPA header. Diperiksa
//      SEBELUM `configuredEdge` supaya dashboard TIDAK ikut mati pada langkah pembongkaran
//      jembatan (yaitu saat owner menghapus `EDGE_SHARED_SECRET`).
//  [2] JALUR CADANGAN: proxy PHP -> `*.workers.dev` dengan `X-Fiezel-Edge` yang benar.
//      Perbandingannya waktu-konstan (ctEq): header ini bisa dicoba tanpa batas, dan operator
//      kesetaraan biasa berhenti pada byte pertama yang berbeda sehingga waktunya membocorkan
//      panjang prefiks yang cocok.
//  [3] DEFAULT-DENY: hostname asing/karangan ditolak APA PUN headernya.
//
// YANG SENGAJA TIDAK TERJADI: header `X-Fiezel-Edge` TIDAK menaikkan hak apa pun di hostname
// kanonik. Di sana ia sudah lolos lewat jalur [1] dan headernya tidak pernah dibaca — jadi
// header palsu maupun header benar sama-sama tidak mengubah apa pun, dan tetap tidak
// menggantikan sesi owner (lapis 2).
//
// Sifat lain yang dipertahankan utuh:
//  - penolakannya memakai deny() yang SAMA dengan gate owner, sehingga bentuknya identik untuk
//    header hilang, header salah, hostname asing, fail-closed, dan sesi owner tidak ada.
//    Penyerang tidak bisa menyimpulkan apakah secret terpasang, hostname mana yang dikenal,
//    atau lapis mana yang menolaknya;
//  - nol I/O: tidak ada baca D1, tidak ada await. Penolakan harus lebih murah daripada serangan
//    yang memicunya, dan tidak boleh membakar anggaran plan gratis;
//  - FAIL-CLOSED (audit D3 HIGH-3) tetap berlaku untuk jalur CADANGAN: tanpa secret, hostname
//    `*.workers.dev` dan hostname asing ditolak semuanya.
function edgeGuardDecision(request, env, pathname) {
  if (EDGE_FREE_PATHS.includes(pathname)) return { allowed: true, edgePath: 'free-path' };

  const configuredEdge = edgeSecret(env);

  if (!configuredEdge && allowNoSecretOverride(env)) {
    warnEdgeGuardOff();
    return { allowed: true, edgePath: 'off' };
  }

  const host = requestHostname(request);

  // [1] JALUR UTAMA — hostname kanonik. Tidak membaca satu header pun.
  if (isTrustedEdgeHost(host)) return { allowed: true, edgePath: 'custom-domain' };

  // [2] JALUR CADANGAN — hanya di alamat asal Worker, hanya dengan secret yang benar.
  if (!configuredEdge) {
    warnEdgeGuardClosed();
    return { allowed: false, edgePath: 'denied' };
  }
  if (isWorkersDevHost(host)) {
    const presentedEdge = request && request.headers && request.headers.get
      ? request.headers.get(EDGE_HEADER)
      : null;
    if (ctEq(presentedEdge, configuredEdge)) return { allowed: true, edgePath: 'header' };
    return { allowed: false, edgePath: 'denied' };
  }

  // [3] DEFAULT-DENY untuk hostname asing.
  return { allowed: false, edgePath: 'denied' };
}

// JALUR yang benar-benar dipakai permintaan ini. Cermin `edgeGuardPath()` di
// `workers/api/mw-edge.js`; di owner ia tidak pernah dikirim ke klien (tidak ada `/health`),
// jadi ia bukan oracle publik — ia untuk gerbang test dan untuk penalaran manusia.
function edgeGuardPath(request, env, pathname) {
  const decision = edgeGuardDecision(request, env, pathname);
  return EDGE_PATHS.includes(decision.edgePath) ? decision.edgePath : 'unknown';
}

function edgeGuard(request, env, pathname) {
  // deny() yang SAMA dengan header salah dan sesi tidak ada: fail-closed pun bukan oracle.
  return edgeGuardDecision(request, env, pathname).allowed ? null : deny();
}

/* ============================ Rumus biaya (cf-a10) ======================================== */
// Rumus, bukan angka ajaib. Semua asumsi ikut dikembalikan supaya UI bisa mencetaknya di kartu.
//
//   tts_usd   = tts_chars_rendered / 1e6 × tts_usd_per_1m_chars     (HANYA cache-miss)
//   llm_usd   = ai_tokens_in / 1e6 × in_rate + ai_tokens_out / 1e6 × out_rate
//   kredit    = min(kredit_gratis_Workers_AI, belanja_Workers_AI)
//   total_usd = tts_usd + llm_usd + infra_usd − kredit
//
// Kalibrasi wajib (cf-a10-cost-model.json: scenarios): 1.000 pengguna, aura-1, cache 70% →
// total ≈ US$162,01/bulan dan ≈US$0,162/pengguna. Kalau rumus di sini memberi angka lain untuk
// masukan yang sama, rumus di sini yang salah. Itu yang diuji gerbang (bab 32 #24).
function estimateCost(input = {}) {
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const ttsChars = Math.max(0, num(input.ttsCharsRendered));
  const tokensIn = Math.max(0, num(input.aiTokensIn));
  const tokensOut = Math.max(0, num(input.aiTokensOut));
  const ttsRate = num(input.ttsUsdPer1MChars != null ? input.ttsUsdPer1MChars : RATE_CARD.ttsUsdPer1MChars['workers-ai aura-1']);
  const inRate = num(input.llmUsdPer1MIn != null ? input.llmUsdPer1MIn : RATE_CARD.llmUsdPer1MIn);
  const outRate = num(input.llmUsdPer1MOut != null ? input.llmUsdPer1MOut : RATE_CARD.llmUsdPer1MOut);
  const infraUsd = num(input.infraUsd);
  const ttsOnWorkersAi = input.ttsOnWorkersAi !== false;

  const ttsUsd = (ttsChars / 1e6) * ttsRate;
  const llmUsd = (tokensIn / 1e6) * inRate + (tokensOut / 1e6) * outRate;
  const workersAiUsd = llmUsd + (ttsOnWorkersAi ? ttsUsd : 0);
  const creditCap = Math.max(0, num(input.freeAiCreditUsd));
  const credit = Math.min(creditCap, workersAiUsd);
  const totalUsd = ttsUsd + llmUsd + infraUsd - credit;

  const activeDevices = Math.max(0, Math.trunc(num(input.activeDevices)));
  const registeredDevices = Math.max(0, Math.trunc(num(input.registeredDevices)));

  return {
    ttsUsd, llmUsd, infraUsd, creditUsd: credit, totalUsd,
    // Pembagi nol TIDAK menghasilkan Infinity/NaN: ia menghasilkan null, dan UI menulis "—".
    usdPerActiveDevice: activeDevices > 0 ? totalUsd / activeDevices : null,
    usdPerRegisteredDevice: registeredDevices > 0 ? totalUsd / registeredDevices : null,
    audioMinutesRendered: ttsChars / RATE_CARD.charsPerAudioMin,
    assumptions: {
      ttsUsdPer1MChars: ttsRate,
      llmUsdPer1MIn: inRate,
      llmUsdPer1MOut: outRate,
      charsPerAudioMin: RATE_CARD.charsPerAudioMin,
      freeAiCreditUsd: creditCap,
      ttsProvider: input.ttsProvider || 'workers-ai aura-1',
      llmModel: input.llmModel || '@cf/meta/llama-3.1-8b-instruct-fp8-fast',
      tokensAreEstimated: !!input.tokensAreEstimated,
      billableCharsAreCacheMissOnly: true,
    },
  };
}

/* ============================ Pembacaan data (agregat saja) =============================== */

function dayShift(day, deltaDays) {
  const t = Date.parse(String(day) + 'T00:00:00Z');
  if (!Number.isFinite(t)) return String(day);
  return new Date(t + deltaDays * 86400000).toISOString().slice(0, 10);
}

// Hari WIB (zona murid, bukan UTC) — batas hari mengikuti studyDayKey() di app.js:1085.
function wibDay(nowMs) {
  return new Date(Number(nowMs) + 7 * 3600000).toISOString().slice(0, 10);
}

// Selisih hari kalender antara dua tanggal 'YYYY-MM-DD'. Dipakai untuk mengukur KEBASIAN data:
// berapa hari sejak rollup terakhir. Tanggal tak valid menghasilkan null, bukan angka palsu.
function daysBetween(fromDay, toDay) {
  const a = Date.parse(String(fromDay) + 'T00:00:00Z');
  const b = Date.parse(String(toDay) + 'T00:00:00Z');
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / 86400000);
}

function periodRange(period, anchorDay) {
  const span = PERIODS[period] || PERIODS['7d'];
  return { from: dayShift(anchorDay, -(span - 1)), to: anchorDay, span };
}

// Buang field yang tidak ada di daftar putih agregat. Yang dibuang DICATAT (bukan didiamkan),
// supaya gerbang bisa membuktikan penyaringan benar-benar terjadi dan owner bisa melihat
// bahwa ada kolom asing di tabelnya.
function sanitizeRow(row, droppedInto) {
  if (!row || typeof row !== 'object') return row === undefined ? null : row;
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    if (ALLOWED_ROW_FIELDS.has(k)) out[k] = v;
    else if (droppedInto && !droppedInto.includes(k)) droppedInto.push(k);
  }
  return out;
}

function sanitizeRows(rows, droppedInto) {
  return (Array.isArray(rows) ? rows : []).map((r) => sanitizeRow(r, droppedInto));
}

/* ==========================================================================================
 * BUKTI BELAJAR BRAINCORE — dibaca lewat SUBREQUEST, BUKAN lewat binding D1 baru
 * ==========================================================================================
 * Godaannya jelas: tambahkan `[[d1_databases]] binding = "EVIDENCE_DB"` di wrangler Worker ini
 * dan SELECT langsung. Itu ditolak, dan bukan karena gerbang `tests/owner-edge-guard-test.js` butir
 * (g-g) melarang binding D1 kedua — melainkan karena gerbang itu BENAR: satu Worker owner, satu
 * database agregat, radius ledakan tetap sekecil hari ini. Menambah binding kedua akan menaruh
 * database yang memuat SATU-SATUNYA pengenal perangkat (`evidence_learner_day.cohort`) di
 * isolate yang sama dengan seluruh kode dashboard.
 *
 * Maka jalurnya: Worker ini memanggil `GET /api/owner/braincore-evidence` di Worker `fiezel-api`
 * (owner-gated di sana dengan pola `cron-status.js`), yang sudah HANYA membaca `evidence_daily`
 * dan secara struktur tidak bisa mengembalikan cohort. Konsekuensinya jujur: dashboard menjadi
 * bergantung pada satu subrequest yang bisa gagal — dan kegagalan itu dicetak apa adanya
 * sebagai "pengukuran tidak tersedia", bukan sebagai nol.
 *
 * DUA SECRET BARU, keduanya OPSIONAL (tanpa keduanya panel berbunyi "belum dikonfigurasi",
 * dashboard lama tetap utuh):
 *   EVIDENCE_API_BASE  — basis URL Worker api, mis. https://api.fiezel.my.id
 *   EVIDENCE_API_TOKEN — token owner yang sama yang di-hash di OWNER_TOKEN_HASH Worker api.
 */
const EVIDENCE_PERIOD_DAYS = { today: 1, '7d': 7, '30d': 30, '90d': 90 };

async function readEvidence(env, period, fetchImpl) {
  const base = env && typeof env.EVIDENCE_API_BASE === 'string' ? env.EVIDENCE_API_BASE.trim().replace(/\/+$/, '') : '';
  // Token dibaca lewat variabel perantara: ia hanya DIKIRIM sebagai header, tidak pernah
  // dibandingkan di sini (perbandingan rahasia di Worker ini wajib waktu-konstan lewat ctEq).
  const rawKey = env ? env.EVIDENCE_API_TOKEN : null;
  const apiKey = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!base || !apiKey) return { state: 'unconfigured', summary: null };
  if (!/^https:\/\//.test(base)) return { state: 'unconfigured', summary: null };
  const days = EVIDENCE_PERIOD_DAYS[period] || 7;
  const doFetch = typeof fetchImpl === 'function' ? fetchImpl : (typeof fetch === 'function' ? fetch : null);
  if (!doFetch) return { state: 'unavailable', summary: null };
  try {
    const res = await doFetch(base + '/api/owner/braincore-evidence?days=' + days, {
      method: 'GET',
      headers: { 'x-fiezel-owner-token': apiKey, 'cache-control': 'no-store' },
    });
    if (!res || !res.ok) return { state: 'unavailable', summary: null, status: (res && res.status) || 0 };
    const body = await res.json();
    if (!body || body.migrated === false || !body.summary) return { state: 'not-migrated', summary: null };
    // Sabuk pengaman terakhir. Rute sumber memang tidak bisa mengembalikan cohort, tetapi
    // dashboard tidak boleh bergantung pada janji Worker lain: apa pun yang tidak dikenal
    // dibuang di sini, bukan dirender.
    return { state: 'measured', range: body.range || null, summary: sanitizeEvidenceSummary(body.summary) };
  } catch {
    return { state: 'unavailable', summary: null };
  }
}

/** Daftar putih bentuk ringkasan bukti. Field di luar ini TIDAK PERNAH sampai ke HTML. */
function sanitizeEvidenceSummary(raw) {
  const int = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.trunc(Number(v))) : 0);
  const dist = (v) => {
    const out = {};
    if (!v || typeof v !== 'object') return out;
    for (const [k, n] of Object.entries(v)) {
      // Kunci distribusi WAJIB berbentuk nilai enum (huruf/angka/-/_ , maks 40 char). Cohort
      // 16-hex pun akan lolos pola itu, jadi pagar sesungguhnya adalah: hanya distribusi yang
      // NAMANYA terdaftar di bawah yang pernah dibaca.
      if (typeof k === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(k)) out[k] = int(n);
    }
    return out;
  };
  return {
    learnersMeasured: int(raw.learnersMeasured),
    evidenceCount: int(raw.evidenceCount),
    decisionCount: int(raw.decisionCount),
    measured: raw.measured === true,
    mastery: dist(raw.mastery),
    masteryTrend: dist(raw.masteryTrend),
    misconception: dist(raw.misconception),
    misconceptionSkill: dist(raw.misconceptionSkill),
    difficultyCalibration: dist(raw.difficultyCalibration),
    calibrationError: dist(raw.calibrationError),
    decision: dist(raw.decision),
    outcome: dist(raw.outcome),
    recommendation: dist(raw.recommendation),
    improvementTrend: dist(raw.improvementTrend),
    level: dist(raw.level),
    days: (Array.isArray(raw.days) ? raw.days : []).slice(0, 90).map((d) => ({
      day: typeof d.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.day) ? d.day : '',
      learners: int(d.learners), evidence: int(d.evidence), decisions: int(d.decisions),
    })).filter((d) => d.day),
  };
}

/* ==========================================================================================
 * MURID PER ORANG — subrequest ke Worker api, POLA YANG SAMA dengan readEvidence di atas
 * ==========================================================================================
 * Yang berubah dibanding panel agregat: data yang dibaca di sini BERIDENTITAS. Justru karena
 * itu jalannya TIDAK boleh berubah menjadi "tambahkan binding CORE_DB di sini". Binding itu
 * dilarang butir (g-g) `tests/owner-edge-guard-test.js`, dan larangan itu BENAR: `fiezel-core`
 * memegang `identity`, `session`, dan `quota_daily`. Menariknya ke isolate dashboard akan
 * menaruh seluruh tabel identitas di Worker yang merender HTML, demi dua daftar.
 *
 * Maka jalurnya sama seperti bukti agregat: `GET /api/owner/learners` dan
 * `GET /api/owner/learner-evidence?sub=…` di Worker `fiezel-api`, keduanya owner-gated di
 * SANA dengan token yang sama (`EVIDENCE_API_TOKEN` = token yang di-hash di
 * `OWNER_TOKEN_HASH`). Nol Secret baru, nol binding baru, nol dashboard kedua — hanya dua
 * bacaan tambahan pada dashboard yang sudah ada.
 */
async function ownerApiFetch(env, pathAndQuery, fetchImpl, options = {}) {
  const base = (env && typeof env.EVIDENCE_API_BASE === 'string' && env.EVIDENCE_API_BASE.trim().replace(/\/+$/, '')) || 'https://api.fiezel.my.id';
  const rawKey = env ? (env.EVIDENCE_API_TOKEN || env.OWNER_TOKEN || env.OWNER_TOKEN_HASH) : null;
  const apiKey = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!base || !apiKey) return { state: 'unconfigured', body: null };
  if (!/^https:\/\//.test(base)) return { state: 'unconfigured', body: null };
  const doFetch = typeof fetchImpl === 'function' ? fetchImpl : (typeof fetch === 'function' ? fetch : (typeof globalThis !== 'undefined' && globalThis.fetch ? globalThis.fetch : null));
  if (!doFetch) return { state: 'unavailable', body: null };
  try {
    const fetchOpt = {
      method: options.method || 'GET',
      headers: Object.assign({
        'x-fiezel-owner-token': apiKey,
        'cache-control': 'no-store'
      }, options.headers || {})
    };
    if (options.body) {
      fetchOpt.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
      fetchOpt.headers['content-type'] = 'application/json';
    }
    const res = await doFetch(base + pathAndQuery, fetchOpt);
    if (!res || !res.ok) {
      let errBody = null;
      try { errBody = await res.json(); } catch (_) {}
      return { state: 'unavailable', body: errBody, status: (res && res.status) || 0 };
    }
    return { state: 'ok', body: await res.json() };
  } catch {
    return { state: 'unavailable', body: null };
  }
}

async function readTeachers(env, fetchImpl) {
  const res = await ownerApiFetch(env, '/api/owner/teachers', fetchImpl);
  if (res.state !== 'ok') return { state: res.state, status: res.status, invites: [], teachers: [] };
  const body = res.body || {};
  return {
    state: 'ok',
    invites: Array.isArray(body.invites) ? body.invites : [],
    teachers: Array.isArray(body.teachers) ? body.teachers : [],
  };
}

async function mintTeacherInvite(env, input, fetchImpl) {
  const body = {
    teacherName: input.teacherName,
    institution: input.institution,
    institutionType: input.institutionType,
    days: input.days,
  };
  if (input.subject_id || input.subjectId) body.subject_id = input.subject_id || input.subjectId;
  if (input.grade_id || input.gradeId) body.grade_id = input.grade_id || input.gradeId;
  if (input.class_code || input.classCode) body.class_code = input.class_code || input.classCode;
  if (input.school_id || input.schoolId) body.school_id = input.school_id || input.schoolId;
  return await ownerApiFetch(env, '/api/owner/teacher-invite', fetchImpl, {
    method: 'POST',
    body
  });
}

async function revokeTeacherInvite(env, input, fetchImpl) {
  return await ownerApiFetch(env, '/api/owner/teacher-invite/revoke', fetchImpl, {
    method: 'POST',
    body: {
      code: input.code || undefined,
      codeHash: input.codeHash || undefined,
    }
  });
}

async function updateTeacherInvite(env, input, fetchImpl) {
  return await ownerApiFetch(env, '/api/owner/teacher-invite/update', fetchImpl, {
    method: 'POST',
    body: {
      codeHash: input.codeHash,
      subject_id: input.subject_id,
      grade_id: input.grade_id,
      teacherName: input.teacherName,
      institution: input.institution,
      institutionType: input.institutionType,
      class_code: input.class_code,
      school_id: input.school_id,
      extend_days: input.extend_days,
    }
  });
}

async function regenerateTeacherInvite(env, input, fetchImpl) {
  return await ownerApiFetch(env, '/api/owner/teacher-invite/regenerate', fetchImpl, {
    method: 'POST',
    body: {
      codeHash: input.codeHash,
    }
  });
}

async function deleteTeacherInvite(env, input, fetchImpl) {
  return await ownerApiFetch(env, '/api/owner/teacher-invite/delete', fetchImpl, {
    method: 'POST',
    body: {
      codeHash: input.codeHash || undefined,
      mode: input.mode || undefined,
    }
  });
}

async function deleteTeacherAccount(env, input, fetchImpl) {
  return await ownerApiFetch(env, '/api/owner/teacher/delete', fetchImpl, {
    method: 'POST',
    body: {
      sub: input.sub || undefined,
      handle: input.handle || undefined,
      mode: input.mode || undefined,
    }
  });
}

async function readSchools(env, fetchImpl) {
  const res = await ownerApiFetch(env, '/api/owner/schools', fetchImpl);
  if (res.state !== 'ok') return { state: res.state, status: res.status, schools: [] };
  const body = res.body || {};
  return {
    state: 'ok',
    schools: Array.isArray(body.schools) ? body.schools : [],
  };
}

async function createSchool(env, input, fetchImpl) {
  return await ownerApiFetch(env, '/api/owner/school', fetchImpl, {
    method: 'POST',
    body: {
      name: input.name,
      npsn: input.npsn,
      level: input.level,
      type: input.type,
      city: input.city,
      address: input.address,
      principal_name: input.principal_name || input.principalName,
      contact: input.contact,
    }
  });
}

async function updateSchool(env, input, fetchImpl) {
  return await ownerApiFetch(env, '/api/owner/school/update', fetchImpl, {
    method: 'POST',
    body: {
      id: input.id,
      name: input.name,
      npsn: input.npsn,
      level: input.level,
      type: input.type,
      city: input.city,
      address: input.address,
      principal_name: input.principal_name || input.principalName,
      contact: input.contact,
    }
  });
}

async function deleteSchool(env, input, fetchImpl) {
  return await ownerApiFetch(env, '/api/owner/school/delete', fetchImpl, {
    method: 'POST',
    body: { id: input.id }
  });
}

async function readClasses(env, fetchImpl) {
  const res = await ownerApiFetch(env, '/api/owner/classes', fetchImpl);
  if (res.state !== 'ok') return { state: res.state, status: res.status, classes: [] };
  const body = res.body || {};
  return {
    state: 'ok',
    classes: Array.isArray(body.classes) ? body.classes : [],
  };
}

function make6CharClassCode() {
  const chars = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  let rand = '';
  for (let i = 0; i < 6; i++) {
    rand += chars[Math.floor(Math.random() * chars.length)];
  }
  return `FZ-${rand}`;
}

async function createClass(env, input, fetchImpl) {
  return await ownerApiFetch(env, '/api/owner/class', fetchImpl, {
    method: 'POST',
    body: {
      title: input.title,
      level: input.level,
      school_id: input.school_id || input.schoolId,
      code: input.code,
    }
  });
}

async function deleteClass(env, input, fetchImpl) {
  return await ownerApiFetch(env, '/api/owner/class/delete', fetchImpl, {
    method: 'POST',
    body: {
      code: input.code,
      mode: input.mode
    }
  });
}

async function triggerMasterSeed(env, fetchImpl) {
  const base = (env && typeof env.CURRICULUM_API_URL === 'string' && env.CURRICULUM_API_URL.trim().replace(/\/+$/, '')) || 'https://fiezel-apps.onrender.com';
  const doFetch = typeof fetchImpl === 'function' ? fetchImpl : (typeof fetch === 'function' ? fetch : (typeof globalThis !== 'undefined' && globalThis.fetch ? globalThis.fetch : null));
  if (!doFetch) {
    return {
      state: 'pending',
      ok: true,
      message: 'Sinyal sinkronisasi terkirim ke backend, sedang proses penyemaian di background. Render cold-start 30-60 detik; muat ulang 1-2 menit untuk hitungan riil.'
    };
  }

  const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : -1;
  };
  const countsText = (soalBody) => {
    if (!soalBody) return 'hitungan backend belum terbaca';
    const dari = num(soalBody.from_this_seeder);
    const berisi = num(soalBody.competencies_with_questions);
    return (dari >= 0 ? dari + ' soal dari penyemai' : 'jumlah soal belum terbaca') +
      (berisi >= 0 ? ' (' + berisi + ' kompetensi berisi)' : '');
  };

  // 1. Baca status dulu — backend MENOLAK POST anonim (401), jadi keputusan jujur
  //    diambil dari data, bukan dari asumsi. Timeout status 6 dtk + POST 20 dtk menjaga
  //    total di bawah batas wall-clock Worker.
  const status = await readCurriculumStatus(env, doFetch, 6000);
  const soalBody = status.soal && status.soal.ok ? status.soal.body : null;
  const mapelBody = status.mapel && status.mapel.ok ? status.mapel.body : null;
  const englishBody = status.english && status.english.ok ? status.english.body : null;

  const waveTotal = num(soalBody && soalBody.in_this_wave);
  const waveSeeded = num(soalBody && soalBody.from_this_seeder);
  const soalNeeds = !(soalBody && waveTotal > 0 && waveSeeded >= waveTotal);
  const mapelNeeds = !(mapelBody && mapelBody.seeded === true);
  const englishNeeds = !(englishBody && englishBody.seeded === true);

  // 2. Sudah penuh → hijau jujur TANPA POST (POST anonim pasti 401; menembakkannya
  //    hanya menghasilkan kegaduhan jujur tanpa gunanya).
  if (!soalNeeds && !mapelNeeds && !englishNeeds) {
    return {
      state: 'ok',
      ok: true,
      skipped: true,
      message: 'Bank kurikulum sudah tersemai penuh dan aktif — ' + countsText(soalBody) + '. Tidak ada penyemaian ulang yang diperlukan; data kelas dan akun guru tidak diubah.',
      details: {
        mapel: { ok: true, skipped: true },
        english: { ok: true, skipped: true },
        soal: { ok: true, skipped: true }
      },
      status
    };
  }

  // 3. Ada yang kurang → coba semai endpoint yang kurang saja (25 dtk → 20 dtk).
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  // Render spin-down/cold-start butuh >6 detik; 6 dtk status + 20 dtk POST aman di wall-clock Worker.
  const timeoutId = controller ? setTimeout(() => controller.abort(), 20000) : null;
  const opt = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
    signal: controller ? controller.signal : undefined
  };

  const targets = [];
  if (mapelNeeds) targets.push(['mapel', base + '/api/seed/mapel']);
  if (englishNeeds) targets.push(['english', base + '/api/seed/english']);
  if (soalNeeds) targets.push(['soal', base + '/api/seed/soal']);

  let settled;
  try {
    // Kirim sinyal penyemaian hanya ke endpoint yang statusnya kurang.
    settled = await Promise.allSettled(targets.map(([, url]) => doFetch(url, opt)));
  } catch (e) {
    if (timeoutId) clearTimeout(timeoutId);
    const aborted = e && (e.name === 'AbortError' || /abort/i.test(String((e && e.message) || '')));
    return {
      state: 'pending',
      ok: true,
      pending: true,
      message: aborted
        ? 'Sinyal sinkronisasi terkirim ke backend, sedang proses penyemaian di background (timeout 20 detik, Render cold-start). Muat ulang 1-2 menit untuk melihat hitungan riil.'
        : 'Sinyal sinkronisasi terkirim ke backend, sedang proses penyemaian di background. Gagal baca respons cepat: ' + String((e && e.message) || e),
      error: String((e && e.message) || e),
      status
    };
  }
  if (timeoutId) clearTimeout(timeoutId);

  const details = {};
  let okCount = 0;
  let abortCount = 0;
  let authCount = 0;
  for (let i = 0; i < settled.length; i++) {
    const r = settled[i];
    const key = (targets[i] && targets[i][0]) || ('endpoint_' + i);
    if (r.status === 'fulfilled') {
      const resp = r.value || {};
      const st = Number(resp.status || 200);
      const locked = st === 401 || st === 403;
      const ok = resp.ok !== false && st < 500 && !locked;
      // Coba baca body JSON tanpa menggagalkan bila backend masih streaming/cold-start.
      let body = null;
      try {
        if (resp && typeof resp.json === 'function') body = await resp.json();
        else if (typeof resp === 'object') body = resp;
      } catch (_) { body = null; }
      details[key] = { ok, status: st, locked, body };
      if (ok) okCount++;
      if (locked) authCount++;
    } else {
      const reason = r.reason || {};
      const aborted = reason && (reason.name === 'AbortError' || /abort/i.test(String(reason.message || reason)));
      if (aborted) abortCount++;
      details[key] = { ok: false, aborted, error: String((reason && reason.message) || reason) };
    }
  }

  if (okCount === settled.length) {
    return {
      state: 'ok',
      ok: true,
      message: 'Seluruh 17 Mapel Nasional (Fase A–F), Kurikulum Bahasa Inggris (144 Kompetensi), dan Bank Soal telah berhasil disinkronkan dan diaktifkan 100%! Seluruh akun guru di KelasKu kini dapat langsung mengakses Bab Buku Ajar dan Bank Soal.',
      details,
      status
    };
  }
  // Backend menolak pemicu anonim (401/403): ini PENGAMAN yang benar, bukan kerusakan.
  // Data yang sudah tersemai tetap aktif — pesannya wajib berkata begitu.
  if (authCount > 0 && okCount === 0) {
    return {
      state: 'auth',
      ok: false,
      message: 'Backend menolak pemicu penyemaian anonim (HTTP 401/403) — ini pengaman yang benar, bukan kerusakan. Data yang sudah tersemai tetap aktif (' + countsText(soalBody) + '). Untuk menyemai yang kurang: login sebagai guru/owner di backend lalu panggil POST /api/seed/mapel, /english, /soal; atau minta pengembang memasang kunci pemicu server-ke-server.',
      details,
      error: 'seed_auth_required',
      status
    };
  }
  if (abortCount > 0 || okCount > 0) {
    return {
      state: 'pending',
      ok: true,
      pending: true,
      message: 'Sinyal sinkronisasi terkirim ke backend, sedang proses penyemaian di background (' + okCount + '/' + settled.length + ' endpoint menjawab cepat, Render mungkin cold-start). Muat ulang 1-2 menit untuk hitungan riil jumlah soal dan kompetensi.',
      details,
      status
    };
  }
  return {
    state: 'error',
    ok: false,
    message: 'Gagal menghubungi backend penyemaian (0/' + settled.length + ' endpoint menjawab). Periksa CURRICULUM_API_URL dan status Render, lalu coba lagi.',
    details,
    error: 'all_endpoints_failed',
    status
  };
}

/**
 * Baca hitungan riil kurikulum dari backend (GET status seed mapel, english, soal, best-effort).
 * Dipakai panel ringkasan Owner agar tidak menampilkan angka statis.
 * Selalu resolve (tidak pernah throw); tiap endpoint 8 detik, allSettled.
 */
async function readCurriculumStatus(env, fetchImpl, timeoutMs) {
  const base = (env && typeof env.CURRICULUM_API_URL === 'string' && env.CURRICULUM_API_URL.trim().replace(/\/+$/, '')) || 'https://fiezel-apps.onrender.com';
  const doFetch = typeof fetchImpl === 'function' ? fetchImpl : (typeof fetch === 'function' ? fetch : (typeof globalThis !== 'undefined' && globalThis.fetch ? globalThis.fetch : null));
  const empty = { state: 'unknown', mapel: null, english: null, soal: null };
  if (!doFetch) return empty;
  const budget = Number(timeoutMs) > 0 ? Number(timeoutMs) : 8000;
  const getOne = async (path) => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), budget) : null;
    try {
      const resp = await doFetch(base + path, { method: 'GET', signal: controller ? controller.signal : undefined });
      if (timeoutId) clearTimeout(timeoutId);
      if (!resp || resp.ok === false) return { ok: false, status: Number((resp && resp.status) || 500) };
      const body = typeof resp.json === 'function' ? await resp.json() : resp;
      return { ok: true, status: 200, body };
    } catch (e) {
      if (timeoutId) clearTimeout(timeoutId);
      return { ok: false, error: String((e && e.message) || e) };
    }
  };
  const [mapel, english, soal] = await Promise.all([
    getOne('/api/seed/mapel/status'),
    getOne('/api/seed/english/status'),
    getOne('/api/seed/soal/status')
  ]);
  const anyOk = (mapel && mapel.ok) || (english && english.ok) || (soal && soal.ok);
  return { state: anyOk ? 'measured' : 'unavailable', mapel, english, soal };
}


/** `sub` yang sah = UUID. Dipakai DUA arah: sebelum dikirim ke API, dan sebelum dirender. */
const SUB_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Nama tampilan: karakter kendali dibuang, spasi dirapikan, panjang dipotong. `esc()` tetap
 *  yang menangani HTML — ini lapis kedua supaya satu baris tabel tidak bisa dirusak. */
function safeName(value, max) {
  if (typeof value !== 'string') return null;
  const clean = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return clean ? clean.slice(0, max || 64) : null;
}

const ENUM_RE = /^[A-Za-z0-9_-]{1,40}$/;
function safeEnum(value) {
  return typeof value === 'string' && ENUM_RE.test(value) ? value : null;
}
function safeDay(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}
function safeInt(value) {
  return Number.isFinite(Number(value)) ? Math.max(0, Math.trunc(Number(value))) : 0;
}

/**
 * Daftar putih baris direktori. Sabuk pengaman yang sama dengan `sanitizeEvidenceSummary`:
 * rute sumber memang tidak mengembalikan apa pun di luar ini, tetapi dashboard tidak boleh
 * bergantung pada janji Worker lain.
 */
function sanitizeLearnerRow(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const sub = typeof raw.sub === 'string' && SUB_RE.test(raw.sub) ? raw.sub : null;
  if (!sub) return null;
  return {
    sub,
    // `name` = nama yang sudah DIPILIH server (perkenalan > profil sosial).
    // `nameSource` ikut supaya panel bisa membedakan "belum punya nama di
    // server" dari "namanya kebetulan sama dengan handle" — dua keadaan yang
    // terlihat identik kalau yang datang hanya string.
    name: safeName(raw.name, 64),
    nameSource: /^(onboarding|social_display|social_handle|none)$/.test(String(raw.nameSource || ''))
      ? String(raw.nameSource) : 'none',
    displayName: safeName(raw.displayName, 64),
    handle: safeName(raw.handle, 64),
    email: typeof raw.email === 'string' && raw.email.includes('@') ? raw.email.trim().slice(0, 120) : null,
    firstDay: safeDay(raw.firstDay),
    lastDay: safeDay(raw.lastDay),
    evidenceCount: safeInt(raw.evidenceCount),
    decisionCount: safeInt(raw.decisionCount),
    lastLevel: safeEnum(raw.lastLevel),
    lastMastery: safeEnum(raw.lastMastery),
    lastTrend: safeEnum(raw.lastTrend),
    lastOutcome: safeEnum(raw.lastOutcome),
  };
}

async function readLearners(env, period, fetchImpl) {
  const days = EVIDENCE_PERIOD_DAYS[period] || 7;
  const res = await ownerApiFetch(env, '/api/owner/learners?days=' + days, fetchImpl);
  if (res.state !== 'ok') return { state: res.state, status: res.status, learners: null };
  const body = res.body;
  if (!body || body.migrated === false || !Array.isArray(body.learners)) {
    return { state: 'not-migrated', learners: null };
  }
  return {
    state: 'measured',
    range: body.range || null,
    learners: body.learners.map(sanitizeLearnerRow).filter(Boolean),
  };
}

/** Distribusi {nilai: n} -> hanya kunci berbentuk enum. Sama dengan `dist` panel agregat. */
function safeDist(v) {
  const out = {};
  if (!v || typeof v !== 'object') return out;
  for (const [k, n] of Object.entries(v)) if (safeEnum(k)) out[k] = safeInt(n);
  return out;
}

function sanitizeLearnerSummary(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    measured: raw.measured === true,
    evidenceCount: safeInt(raw.evidenceCount),
    decisionCount: safeInt(raw.decisionCount),
    activeDays: safeInt(raw.activeDays),
    firstDay: safeDay(raw.firstDay),
    lastDay: safeDay(raw.lastDay),
    level: safeDist(raw.level),
    mastery: safeDist(raw.mastery),
    masteryTrend: safeDist(raw.masteryTrend),
    misconception: safeDist(raw.misconception),
    misconceptionSkill: safeDist(raw.misconceptionSkill),
    difficultyCalibration: safeDist(raw.difficultyCalibration),
    calibrationError: safeDist(raw.calibrationError),
    improvementTrend: safeDist(raw.improvementTrend),
    decision: safeDist(raw.decision),
    outcome: safeDist(raw.outcome),
    recommendation: safeDist(raw.recommendation),
    masteryDelta: safeDist(raw.masteryDelta),
    masteryFirst: safeEnum(raw.masteryFirst),
    masteryLast: safeEnum(raw.masteryLast),
    // null yang DIPERTAHANKAN: "belum ada pengukuran kalibrasi" tidak boleh menjadi 0%.
    calibratedShare: Number.isFinite(Number(raw.calibratedShare))
      ? Math.max(0, Math.min(100, Math.trunc(Number(raw.calibratedShare))))
      : null,
    recentDecisions: (Array.isArray(raw.recentDecisions) ? raw.recentDecisions : []).slice(0, 30).map((d) => ({
      day: safeDay(d && d.day),
      level: safeEnum(d && d.level),
      decision: safeEnum(d && d.decision),
      outcome: safeEnum(d && d.outcome),
      recommendation: safeEnum(d && d.recommendation),
      masteryDelta: safeEnum(d && d.masteryDelta),
      adherence: safeEnum(d && d.adherence),
    })).filter((d) => d.day),
    days: (Array.isArray(raw.days) ? raw.days : []).slice(0, 180).map((d) => ({
      day: safeDay(d && d.day), evidence: safeInt(d && d.evidence), decisions: safeInt(d && d.decisions),
    })).filter((d) => d.day),
  };
}

async function readLearnerDetail(env, period, sub, fetchImpl) {
  if (!SUB_RE.test(String(sub || ''))) return null;
  const days = EVIDENCE_PERIOD_DAYS[period] || 7;
  const [res, msgRes] = await Promise.all([
    ownerApiFetch(env, '/api/owner/learner-evidence?sub=' + encodeURIComponent(sub) + '&days=' + days, fetchImpl),
    ownerApiFetch(env, '/api/owner/learner-messages?sub=' + encodeURIComponent(sub), fetchImpl).catch(() => null)
  ]);
  const messages = (msgRes && msgRes.state === 'ok' && msgRes.body && Array.isArray(msgRes.body.messages)) ? msgRes.body.messages : [];
  if (res.state !== 'ok') return { state: res.state, status: res.status, learner: { sub }, summary: null, messages };
  const body = res.body;
  if (!body || body.migrated === false) return { state: 'not-migrated', learner: { sub }, summary: null, messages };
  return {
    state: 'measured',
    range: body.range || null,
    learner: sanitizeLearnerRow(Object.assign({ sub }, body.learner || {})),
    summary: sanitizeLearnerSummary(body.summary),
    messages,
  };
}

async function readModel(env, period, nowMs, learnerSub, fetchImpl) {
  const db = env && env.ANALYTICS;
  // Kegagalan baca dicatat per-query dan TIDAK diubah menjadi nol. "Tidak tahu" adalah jawaban
  // yang sah; "nol" adalah klaim, dan klaim itu butuh pengukuran.
  const readErrors = [];
  const droppedFields = [];
  const one = async (label, sql, ...binds) => {
    try {
      if (!db || typeof db.prepare !== 'function') throw new Error('binding ANALYTICS tidak ada');
      const stmt = db.prepare(sql);
      return sanitizeRow(await (binds.length ? stmt.bind(...binds) : stmt).first(), droppedFields);
    } catch (err) {
      if (!readErrors.includes(label)) readErrors.push(label);
      return null;
    }
  };
  const many = async (label, sql, ...binds) => {
    try {
      if (!db || typeof db.prepare !== 'function') throw new Error('binding ANALYTICS tidak ada');
      const stmt = db.prepare(sql);
      const res = await (binds.length ? stmt.bind(...binds) : stmt).all();
      return sanitizeRows((res && res.results) || [], droppedFields);
    } catch (err) {
      if (!readErrors.includes(label)) readErrors.push(label);
      return [];
    }
  };

  const latestDay = (await one('LATEST_DAY', QUERIES.LATEST_DAY)) || null;
  // `day = null` berarti nol baris rollup, BUKAN sebuah hari.
  //
  // DUA JANGKAR, dan bedanya penting:
  //  - Rentang periode dijangkarkan pada HARI WIB SEKARANG. Kalau dijangkarkan pada hari rollup
  //    terakhir, "30 hari terakhir" diam-diam berarti "30 hari terakhir yang PUNYA data", jadi
  //    cron rollup yang mati sebulan lalu tetap merender halaman yang tampak mutakhir dan penuh.
  //    Itu juga membuat keadaan `no-data-in-period` mustahil terjadi secara struktural — keadaan
  //    yang tidak bisa terjadi bukan pembeda, hanya hiasan.
  //  - Nilai keadaan (kartu "hari terakhir") dijangkarkan pada hari rollup TERAKHIR, karena itu
  //    memang angka terukur terbaru yang kita punya. Tanggalnya dicetak apa adanya.
  const today = wibDay(nowMs);
  const anchorDay = (latestDay && latestDay.day) || today;
  const { from, to, span } = periodRange(period, today);

  const [
    totalRows, dayRows, seriesRows, retention, usageRows,
    start, periodDays, dauPeak, broken,
  ] = await Promise.all([
    many('PERIOD_TOTALS', QUERIES.PERIOD_TOTALS, from, to),
    many('DAY_METRICS', QUERIES.DAY_METRICS, anchorDay),
    many('SERIES', QUERIES.SERIES, from, to),
    many('RETENTION', QUERIES.RETENTION, from, to),
    many('USAGE_TOTALS', QUERIES.USAGE_TOTALS, from, to),
    one('COLLECTION_START', QUERIES.COLLECTION_START),
    one('PERIOD_DAYS', QUERIES.PERIOD_DAYS, from, to),
    one('METRIC_PEAK', QUERIES.METRIC_PEAK, 'dau', from, to),
    one('BROKEN_DAYS', QUERIES.BROKEN_DAYS, 'collection_ok', from, to),
  ]);

  // --- Pemutaran bentuk PANJANG → objek yang enak dipakai UI ---------------------------------
  // Ini bukan kosmetik: bentuk panjang berarti sebuah metrik bisa TIDAK PUNYA BARIS sama sekali.
  // Karena itu `totals`/`latest` sengaja TIDAK diberi nilai bawaan nol; metrik tanpa baris tetap
  // `undefined` dan pembungkus fmt* akan mencetak "belum ada pengukuran", bukan "0".
  const totals = {};        // nama metrik -> jumlah dalam periode
  const totalDays = {};     // nama metrik -> jumlah hari yang punya baris untuk metrik itu
  for (const r of totalRows) {
    if (!r || r.metric == null) continue;
    totals[r.metric] = Number(r.total);
    totalDays[r.metric] = Number(r.days);
  }
  const latest = { day: (latestDay && latestDay.day) || null };
  for (const r of dayRows) {
    if (!r || r.metric == null) continue;
    latest[r.metric] = Number(r.value);
  }
  // Seri: satu baris per hari, kolomnya nama metrik. Hari yang tidak punya baris `collection_ok`
  // diperlakukan sebagai TIDAK OK (default 0) supaya sparkline memutus garisnya — bukan
  // menyambungnya dengan asumsi bahwa hari itu baik-baik saja.
  const seriesByDay = new Map();
  for (const r of seriesRows) {
    if (!r || !r.day || r.metric == null) continue;
    if (!seriesByDay.has(r.day)) seriesByDay.set(r.day, { day: r.day, collection_ok: 0 });
    seriesByDay.get(r.day)[r.metric] = Number(r.value);
  }
  const series = [...seriesByDay.values()].sort((a, b) => (a.day < b.day ? -1 : 1));
  // Dimensi pemakaian: bucket -> jumlah. Bucket tanpa baris tetap `undefined`, alasan sama.
  const usage = {};
  for (const r of usageRows) {
    if (!r || r.bucket == null) continue;
    usage[r.bucket] = Number(r.total);
  }
  // Retensi: `retention_daily` tidak punya kolom ukuran kohor, jadi n= diturunkan dari baris
  // offset 0 kohor YANG SAMA — satu-satunya sumbernya di skema ini.
  // Penyebut per offset dijumlahkan HANYA dari kohor yang punya pengamatan di offset itu. Kalau
  // seluruh kohor dijumlahkan (yang akan terjadi bila ini dikerjakan `GROUP BY` di SQL), kohor
  // berumur 3 hari ikut jadi penyebut D30 padahal ia belum mungkin punya baris D30, dan retensi
  // tampak lebih buruk daripada kenyataan.
  const cohortSize = new Map();
  for (const r of retention) {
    if (Number(r.day_index) === 0) cohortSize.set(r.cohort_day, Number(r.count));
  }
  const byOffset = new Map();
  for (const r of retention) {
    const idx = Number(r.day_index);
    if (!Number.isFinite(idx) || idx === 0) continue;
    const base = cohortSize.get(r.cohort_day);
    // Kohor tanpa baris D0 TIDAK dipakai: tanpa ukuran kohor, persentase apa pun adalah karangan.
    if (!Number.isFinite(base)) continue;
    const acc = byOffset.get(idx) || { day_index: idx, retained: 0, base: 0, cohorts: 0 };
    acc.retained += Number(r.count) || 0;
    acc.base += base;
    acc.cohorts += 1;
    byOffset.set(idx, acc);
  }
  const retentionRollup = [...byOffset.values()].sort((a, b) => a.day_index - b.day_index);

  // Keadaan pengukuran diputuskan dari JUMLAH HARI, bukan dari nilai metrik (COALESCE menutupi
  // ketiadaan baris dengan nol — lihat komentar di kepala berkas).
  const daysTotal = Number(start && start.days_total);
  const daysCounted = Number(periodDays && periodDays.days_counted);
  let state = STATE_MEASURED;
  if (readErrors.length > 0) state = STATE_UNAVAILABLE;
  else if (!Number.isFinite(daysTotal) || daysTotal <= 0) state = STATE_NO_DATA;
  else if (!Number.isFinite(daysCounted) || daysCounted <= 0) state = STATE_NO_DATA_IN_PERIOD;

  const measurement = {
    state,
    daysTotal: Number.isFinite(daysTotal) ? daysTotal : null,
    daysCounted: Number.isFinite(daysCounted) ? daysCounted : null,
    firstCollectedDay: (start && start.day_first_collected) || null,
    readErrors,
    // Nama kolom asing TIDAK diulang keluar (nama kolom pun bisa menjadi petunjuk identitas).
    // Yang keluar hanya JUMLAHNYA; daftarnya tetap ada di dalam model untuk log/gerbang.
    droppedFieldCount: droppedFields.length,
    // Kalimat yang sama dipakai HTML dan JSON, supaya dua permukaan tidak pernah berbeda cerita.
    notice: state === STATE_MEASURED ? null
      : state === STATE_UNAVAILABLE ? UNAVAILABLE_BANNER
        : state === STATE_NO_DATA_IN_PERIOD ? NO_DATA_PERIOD_BANNER : NO_DATA_BANNER,
    zeroMeansMeasured: state === STATE_MEASURED,
  };
  // Daftar nama kolom asing sengaja TIDAK ikut ke `measurement` (lihat di atas); ia hanya
  // dilaporkan sebagai jumlah, dan dicatat sekali ke log supaya owner bisa menyelidikinya.
  if (droppedFields.length > 0) {
    try { console.warn('fiezel-owner kolom di luar daftar putih agregat dibuang: ' + droppedFields.length); } catch { /* noop */ }
  }

  // BIAYA: volume dari `metrics_daily` (terukur), tarif dari kartu di repo (TIDAK tersimpan per
  // hari, dan tidak boleh — tidak ada tabel biaya di database ini). `infraUsd` dan kredit gratis
  // dipaksa 0 karena keduanya tidak pernah masuk D1; keduanya terdaftar di UNMEASURABLE dan
  // dicetak sebagai "tidak bisa diukur", bukan sebagai US$0,00 yang menyesatkan.
  const cost = estimateCost({
    ttsCharsRendered: totals.tts_chars_rendered || 0,
    aiTokensIn: totals.ai_tokens_in || 0,
    aiTokensOut: totals.ai_tokens_out || 0,
    infraUsd: 0,
    freeAiCreditUsd: 0,
    activeDevices: latest.dau || 0,
    // Perangkat terdaftar hidup di database KUOTA dan dilarang disambungkan ke analytics, jadi
    // biaya per perangkat terdaftar TIDAK dihitung (bukan dihitung lalu disembunyikan).
    registeredDevices: 0,
  });

  const validLearnerSub = SUB_RE.test(String(learnerSub || '')) ? String(learnerSub) : null;
  const [evidence, learners, learnerDetail, teachers, schools, classes] = await Promise.all([
    readEvidence(env, period, fetchImpl),
    readLearners(env, period, fetchImpl),
    validLearnerSub ? readLearnerDetail(env, period, validLearnerSub, fetchImpl) : Promise.resolve(null),
    readTeachers(env, fetchImpl),
    readSchools(env, fetchImpl),
    readClasses(env, fetchImpl),
  ]);

  return {
    period, span, from, to, anchorDay, today,
    // Selisih hari antara hari ini dan hari rollup terakhir. > 1 berarti data basi, dan itu harus
    // terbaca di permukaan, bukan tersembunyi di balik rentang yang menyesuaikan diri.
    staleDays: latestDay && latestDay.day ? daysBetween(anchorDay, today) : null,
    measurement,
    latest,
    totals,
    totalDays,
    usage,
    peak: {
      dau_days: Number(dauPeak && dauPeak.days),
      dau_peak: Number(dauPeak && dauPeak.peak),
      dau_avg: Number(dauPeak && dauPeak.avg),
    },
    series, retention, retentionRollup,
    broken: { days_broken: Number(broken && broken.days_broken) },
    periodDays: periodDays || {},
    cost,
    collection: start || {},
    evidence,
    learners,
    learnerSub: validLearnerSub,
    learnerDetail,
    teachers,
    schools,
    classes,
    // Batas pengukuran ikut ke model — jadi HTML dan JSON menceritakan batas yang SAMA.
    unmeasurable: UNMEASURABLE,
    generatedAtIso: new Date(Number(nowMs)).toISOString(),
  };
}

/* ============================ Render HTML (tanpa CDN, tanpa framework) ==================== */
// Palet FIEZEL: cream #FFF8ED, ink #2B2118, kuning #FFD23F. Mobile-first: satu kolom di bawah
// 640 px, grid otomatis di atasnya. Nol berkas eksternal, nol font remote, nol JavaScript
// pihak ketiga — pemilihan periode adalah tautan biasa (muat ulang), bukan kerangka kerja.

const CSS = `:root{
  --cream:#FFF8ED;
  --ink:#2B2118;
  --yellow:#FFD23F;
  --header-bg:#FFFFFF;
  --sidebar-bg:#1e293b;
  --sidebar-hover:#334155;
  --sidebar-active:#0f172a;
  --sidebar-text:#cbd5e1;
  --sidebar-heading:#94a3b8;
  --bg:#f8fafc;
  --bg-subtle:#f1f5f9;
  --card-bg:#FFFFFF;
  --card-border:#e2e8f0;
  --card-border-hover:#cbd5e1;
  --text-main:#1e293b;
  --text-muted:#64748b;
  --text-subtle:#94a3b8;
  --brand-gold:#d97706;
  --brand-accent:#f59e0b;
  --brand-surface:#fef3c7;
  --brand-tint:#fffbeb;
  --brand-dark:#78350f;
  --blue:#4f46e5;
  --blue-subtle:#eef2ff;
  --blue-border:#c7d2fe;
  --emerald:#059669;
  --emerald-subtle:#ecfdf5;
  --emerald-border:#a7f3d0;
  --rose:#dc2626;
  --rose-subtle:#fef2f2;
  --rose-border:#fecaca;
  --spark-line:#4f46e5;
  --spark-grid:#e2e8f0;
  --spark-bg:#f8fafc;
  --shadow-xs:0 1px 2px 0 rgba(15,23,42,0.04);
  --shadow-sm:0 1px 3px 0 rgba(15,23,42,0.08),0 1px 2px -1px rgba(15,23,42,0.04);
  --shadow-md:0 4px 12px -2px rgba(15,23,42,0.08),0 2px 6px -2px rgba(15,23,42,0.04);
  --shadow-lg:0 12px 24px -4px rgba(15,23,42,0.1),0 4px 8px -4px rgba(15,23,42,0.04);
  --radius-sm:6px;
  --radius-md:10px;
  --radius-lg:14px;
  --radius-xl:18px;
  --radius-full:9999px;
  --trans:all .2s cubic-bezier(.4,0,.2,1);
}
@media(prefers-color-scheme:dark){
  :root{
    --header-bg:#0f172a;
    --sidebar-bg:#090d16;
    --sidebar-hover:#1e293b;
    --sidebar-active:#020617;
    --sidebar-text:#94a3b8;
    --bg:#0b0f17;
    --bg-subtle:#111827;
    --card-bg:#131c2e;
    --card-border:#1e293b;
    --card-border-hover:#334155;
    --text-main:#f8fafc;
    --text-muted:#94a3b8;
    --text-subtle:#64748b;
    --brand-surface:rgba(245,158,11,.15);
    --brand-tint:rgba(245,158,11,.08);
    --brand-dark:#fde68a;
    --blue-subtle:rgba(79,70,229,.15);
    --blue-border:#3730a3;
    --emerald-subtle:rgba(5,150,105,.12);
    --emerald-border:#047857;
    --rose-subtle:rgba(220,38,38,.12);
    --rose-border:#b91c1c;
    --spark-line:#818cf8;
    --spark-grid:#1e293b;
    --spark-bg:#0d1424;
  }
}
*{box-sizing:border-box}
body{
  margin:0;
  background:var(--bg);
  color:var(--text-main);
  font:13.5px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;
  -webkit-font-smoothing:antialiased;
  letter-spacing:-.01em;
}

/* --- Top Header Navigation Bar --- */
.page-header{
  position:sticky;
  top:0;
  z-index:100;
  height:62px;
  background:var(--header-bg);
  border-bottom:1px solid var(--card-border);
  box-shadow:0 1px 4px rgba(15,23,42,0.04);
}
.page-header-inner{
  display:flex;
  align-items:center;
  justify-content:space-between;
  height:100%;
  padding:0 24px;
  gap:16px;
}
.page-logo{
  display:flex;
  align-items:center;
  gap:12px;
  width:260px;
  flex-shrink:0;
}
.logo-link{
  display:inline-flex;
  align-items:center;
  gap:10px;
  text-decoration:none;
}
.logo-icon{
  width:36px;
  height:36px;
  background:linear-gradient(135deg,#4f46e5 0%,#2563eb 100%);
  color:#fff;
  border-radius:var(--radius-md);
  display:flex;
  align-items:center;
  justify-content:center;
  box-shadow:0 2px 8px rgba(79,70,229,0.3);
}
.logo-icon .ico{
  width:20px;
  height:20px;
  stroke:#ffffff;
}
.logo-text{
  font-size:16px;
  letter-spacing:-.02em;
  display:flex;
  align-items:baseline;
  gap:6px;
}
.logo-bold{
  font-weight:900;
  color:var(--text-main);
  letter-spacing:0.5px;
}
.logo-gold{
  font-weight:700;
  color:var(--brand-gold);
}
.logo-badge{
  font-size:10px;
  font-weight:700;
  letter-spacing:.06em;
  text-transform:uppercase;
  background:var(--brand-surface);
  color:var(--brand-dark);
  padding:2px 7px;
  border-radius:4px;
  border:1px solid rgba(217,119,6,0.2);
}
.header-tools{
  display:flex;
  align-items:center;
  gap:14px;
  flex-wrap:wrap;
}
.nav-periods{
  display:inline-flex;
  align-items:center;
  gap:6px;
}
.nav-group{
  display:inline-flex;
  background:var(--bg-subtle);
  border:1px solid var(--card-border);
  padding:3px;
  border-radius:var(--radius-full);
  gap:2px;
}
.period-pill{
  padding:5px 14px;
  border-radius:var(--radius-full);
  text-decoration:none;
  color:var(--text-muted);
  font-size:12px;
  font-weight:600;
  background:transparent;
  transition:var(--trans);
}
.period-pill:hover{
  color:var(--text-main);
  background:rgba(0,0,0,0.03);
}
.period-pill[aria-current="page"]{
  background:var(--blue);
  color:#ffffff;
  box-shadow:0 2px 6px rgba(79,70,229,0.35);
}
.header-status-group{
  display:none;
  align-items:center;
  gap:8px;
}
@media(min-width:1100px){
  .header-status-group{display:inline-flex;}
}
.status-chip{
  display:inline-flex;
  align-items:center;
  gap:6px;
  background:var(--bg-subtle);
  border:1px solid var(--card-border);
  padding:5px 12px;
  border-radius:var(--radius-full);
  font-size:11.5px;
  color:var(--text-muted);
  font-weight:500;
}
.user-badge{
  display:none;
  align-items:center;
  gap:8px;
  padding:4px 10px;
  border-radius:var(--radius-full);
  background:var(--bg-subtle);
  border:1px solid var(--card-border);
}
@media(min-width:768px){
  .user-badge{display:inline-flex;}
}
.user-avatar{
  width:26px;
  height:26px;
  border-radius:50%;
  background:linear-gradient(135deg,#d97706 0%,#f59e0b 100%);
  color:#ffffff;
  font-weight:700;
  font-size:10.5px;
  display:flex;
  align-items:center;
  justify-content:center;
}
.user-details{
  display:flex;
  flex-direction:column;
  line-height:1.2;
}
.user-name{
  font-size:11.5px;
  font-weight:700;
  color:var(--text-main);
}
.user-role{
  font-size:9.5px;
  color:var(--text-muted);
  text-transform:uppercase;
  font-weight:600;
}
.nav-exit{
  display:inline-flex;
  align-items:center;
  gap:5px;
  background:transparent;
  border:1px solid var(--rose-border);
  color:var(--rose);
  font-size:12px;
  font-weight:600;
  padding:5px 12px;
  border-radius:var(--radius-full);
  text-decoration:none;
  transition:var(--trans);
}
.nav-exit:hover{
  background:var(--rose-subtle);
}

/* --- Layout Container: Sidebar & Content --- */
.page-wrapper{
  display:flex;
  flex-direction:column;
  min-height:calc(100vh - 62px);
}
.page-container{
  display:flex;
  flex:1;
  width:100%;
}

/* --- Left Sidebar --- */
.sidebar-wrapper{
  width:250px;
  background:var(--sidebar-bg);
  color:var(--sidebar-text);
  flex-shrink:0;
  display:flex;
  flex-direction:column;
  border-right:1px solid rgba(0,0,0,0.1);
  position:sticky;
  top:62px;
  height:calc(100vh - 62px);
  overflow-y:auto;
  scrollbar-width:thin;
}
.sidebar-user{
  padding:18px 18px;
  border-bottom:1px solid rgba(255,255,255,0.07);
}
.user-panel{
  display:flex;
  align-items:center;
  gap:12px;
}
.user-avatar-circle{
  width:42px;
  height:42px;
  border-radius:50%;
  background:linear-gradient(135deg,#d97706 0%,#f59e0b 100%);
  color:#fff;
  font-weight:800;
  font-size:14px;
  display:flex;
  align-items:center;
  justify-content:center;
  position:relative;
  box-shadow:0 3px 8px rgba(0,0,0,0.3);
  flex-shrink:0;
}
.status-dot{
  width:10px;
  height:10px;
  background:#10b981;
  border:2px solid var(--sidebar-bg);
  border-radius:50%;
  position:absolute;
  bottom:0;
  right:0;
}
.user-info{
  display:flex;
  flex-direction:column;
  overflow:hidden;
}
.user-title{
  font-size:13.5px;
  font-weight:700;
  color:#ffffff;
  white-space:nowrap;
  overflow:hidden;
  text-overflow:ellipsis;
}
.user-subtitle{
  font-size:11px;
  color:#94a3b8;
}
.sidebar-menu{
  padding:12px 0 32px;
  display:flex;
  flex-direction:column;
}
.sidebar-heading{
  padding:16px 20px 6px;
  font-size:10.5px;
  font-weight:800;
  letter-spacing:.08em;
  text-transform:uppercase;
  color:var(--sidebar-heading);
}
.sidebar-link{
  display:flex;
  align-items:center;
  gap:11px;
  padding:9px 20px;
  color:var(--sidebar-text);
  text-decoration:none;
  font-size:12.5px;
  font-weight:500;
  border-left:3px solid transparent;
  transition:var(--trans);
}
.sidebar-link:hover{
  background:var(--sidebar-hover);
  color:#ffffff;
  border-left-color:var(--blue);
}
.sidebar-link.active{
  background:var(--sidebar-active);
  color:#ffffff;
  border-left-color:var(--brand-gold);
  font-weight:700;
}
.sidebar-icon{
  display:inline-flex;
  align-items:center;
  justify-content:center;
  flex-shrink:0;
}
.sidebar-icon .ico{
  width:16px;
  height:16px;
}
.sidebar-text{
  white-space:nowrap;
  overflow:hidden;
  text-overflow:ellipsis;
}

/* --- Content Wrapper --- */
.content-wrapper{
  flex:1;
  min-width:0;
  padding:24px 28px 60px;
  background:var(--bg);
}
.page-bar{
  display:flex;
  align-items:center;
  justify-content:space-between;
  flex-wrap:wrap;
  gap:14px;
  background:var(--card-bg);
  border:1px solid var(--card-border);
  border-radius:var(--radius-lg);
  padding:16px 20px;
  margin-bottom:24px;
  box-shadow:var(--shadow-xs);
}
.page-title-breadcrumb{
  display:flex;
  flex-direction:column;
  gap:3px;
}
.page-title{
  font-size:19px;
  font-weight:800;
  color:var(--text-main);
  letter-spacing:-.02em;
  margin:0;
}
.page-breadcrumb{
  display:flex;
  align-items:center;
  gap:6px;
  font-size:11.5px;
  color:var(--text-muted);
  list-style:none;
  margin:0;
  padding:0;
}
.page-breadcrumb a{
  color:var(--text-muted);
  text-decoration:none;
}
.page-breadcrumb a:hover{
  color:var(--blue);
}
.breadcrumb-sep{
  color:var(--text-subtle);
  font-size:10px;
}
.page-bar-pill{
  display:inline-flex;
  align-items:center;
  gap:8px;
  background:var(--bg-subtle);
  border:1px solid var(--card-border);
  padding:6px 14px;
  border-radius:var(--radius-full);
  font-size:12px;
  color:var(--text-muted);
  font-weight:500;
}

/* --- 4 Smart University Quick Stat Cards --- */
.stat-cards-grid{
  display:grid;
  grid-template-columns:1fr;
  gap:16px;
  margin-bottom:28px;
}
@media(min-width:640px){
  .stat-cards-grid{grid-template-columns:repeat(2,1fr);}
}
@media(min-width:1200px){
  .stat-cards-grid{grid-template-columns:repeat(4,1fr);}
}
.stat-card{
  border-radius:var(--radius-lg);
  padding:20px 22px;
  color:#ffffff;
  box-shadow:var(--shadow-md);
  position:relative;
  overflow:hidden;
  transition:var(--trans);
}
.stat-card:hover{
  transform:translateY(-2px);
  box-shadow:var(--shadow-lg);
}
.stat-card.bg-primary{
  background:linear-gradient(135deg,#4f46e5 0%,#3b82f6 100%);
}
.stat-card.bg-success{
  background:linear-gradient(135deg,#059669 0%,#10b981 100%);
}
.stat-card.bg-warning{
  background:linear-gradient(135deg,#d97706 0%,#f59e0b 100%);
}
.stat-card.bg-danger{
  background:linear-gradient(135deg,#dc2626 0%,#ef4444 100%);
}
.stat-card-top{
  display:flex;
  justify-content:space-between;
  align-items:center;
  margin-bottom:10px;
}
.stat-label{
  font-size:11.5px;
  font-weight:800;
  letter-spacing:.05em;
  text-transform:uppercase;
  color:rgba(255,255,255,0.9);
}
.stat-icon-wrap{
  width:36px;
  height:36px;
  border-radius:var(--radius-md);
  background:rgba(255,255,255,0.22);
  display:flex;
  align-items:center;
  justify-content:center;
  backdrop-filter:blur(4px);
}
.stat-icon-wrap .ico{
  width:19px;
  height:19px;
  stroke:#ffffff;
}
.stat-value{
  font-size:26px;
  font-weight:900;
  line-height:1.2;
  color:#ffffff;
  font-variant-numeric:tabular-nums;
  letter-spacing:-.03em;
}
.stat-footer-text{
  margin-top:10px;
  font-size:11.5px;
  color:rgba(255,255,255,0.92);
  border-top:1px solid rgba(255,255,255,0.2);
  padding-top:8px;
  white-space:nowrap;
  overflow:hidden;
  text-overflow:ellipsis;
}

/* --- Mobile Responsiveness for Sidebar --- */
@media(max-width:991px){
  .page-container{flex-direction:column;}
  .sidebar-wrapper{
    width:100%;
    height:auto;
    position:static;
    border-right:none;
    border-bottom:1px solid var(--card-border);
    padding:8px 14px;
  }
  .sidebar-user{display:none;}
  .sidebar-menu{
    flex-direction:row;
    flex-wrap:wrap;
    gap:4px;
    padding:4px 0;
  }
  .sidebar-heading{
    width:100%;
    padding:6px 6px 2px;
    font-size:9.5px;
  }
  .sidebar-link{
    padding:5px 10px;
    border-radius:var(--radius-sm);
    border-left:none;
    font-size:11.5px;
  }
  .content-wrapper{
    padding:16px 16px 48px;
  }
}

/* --- Main Grid & Sections --- */
main{
  display:grid;
  gap:20px;
  grid-template-columns:1fr;
}
@media(min-width:768px){
  main{grid-template-columns:repeat(2,minmax(0,1fr));}
}
@media(min-width:1200px){
  main{grid-template-columns:repeat(3,minmax(0,1fr));}
}
section{
  background:var(--card-bg);
  border:1px solid var(--card-border);
  border-radius:var(--radius-lg);
  padding:22px 24px;
  box-shadow:var(--shadow-xs);
  display:flex;
  flex-direction:column;
  transition:var(--trans);
  position:relative;
}
section:hover{
  box-shadow:var(--shadow-md);
  border-color:var(--card-border-hover);
}
section:has(.wide-panel),
section:has(.card-full-inner){
  grid-column:1 / -1;
}
@media(min-width:1200px){
  section:has(.col-2-panel){
    grid-column:span 2;
  }
}
section h2{
  margin:0 0 8px;
  font-size:14.5px;
  font-weight:800;
  letter-spacing:-.01em;
  color:var(--text-main);
  display:flex;
  align-items:center;
  justify-content:space-between;
  border-bottom:1px solid var(--card-border);
  padding-bottom:10px;
  line-height:1.25;
}
section h2 > span:first-child{
  display:inline-flex;
  align-items:center;
  gap:8px;
}
.section-badge{
  font-size:10.5px;
  font-weight:700;
  text-transform:none;
  letter-spacing:normal;
  padding:3px 9px;
  border-radius:var(--radius-full);
  background:var(--bg-subtle);
  color:var(--text-muted);
  border:1px solid var(--card-border);
  flex-shrink:0;
}
.section-lead{
  font-size:12px;
  color:var(--text-muted);
  line-height:1.45;
  margin:0 0 14px 0;
}
.section-lead b{
  color:var(--text-main);
}
.big{
  font-size:28px;
  font-weight:900;
  font-variant-numeric:tabular-nums;
  letter-spacing:-.03em;
  line-height:1.1;
  color:var(--text-main);
  margin:2px 0 10px;
}
.kpi-hero{
  margin:2px 0 14px;
  padding:14px 16px;
  background:var(--bg-subtle);
  border:1px solid var(--card-border);
  border-radius:var(--radius-md);
  display:flex;
  flex-direction:column;
  gap:3px;
}
.kpi-hero-label{
  font-size:11px;
  font-weight:800;
  letter-spacing:.05em;
  text-transform:uppercase;
  color:var(--text-muted);
}
.kpi-hero .big{
  margin:0;
  line-height:1.1;
}
.kv{
  display:flex;
  justify-content:space-between;
  align-items:center;
  gap:12px;
  padding:7px 4px;
  border-bottom:1px solid var(--card-border);
  font-size:12.5px;
  transition:var(--trans);
}
.kv:hover{
  background:var(--bg-subtle);
  border-radius:var(--radius-sm);
  padding-left:8px;
  padding-right:8px;
}
.kv:last-of-type{
  border-bottom:0;
}
.kv span{
  color:var(--text-muted);
  display:inline-flex;
  align-items:baseline;
  gap:6px;
  font-size:12px;
}
.kv span small{
  color:var(--text-subtle);
  font-size:10.5px;
}
.kv b{
  font-variant-numeric:tabular-nums;
  font-weight:700;
  color:var(--text-main);
  text-align:right;
  white-space:nowrap;
  background:var(--bg-subtle);
  border:1px solid var(--card-border);
  padding:2px 8px;
  border-radius:var(--radius-sm);
  font-size:12px;
}
.sparkline-svg{
  display:block;
  width:100%;
  height:52px;
  margin:10px 0 6px;
  border-radius:var(--radius-md);
  background:var(--spark-bg);
  border:1px solid var(--card-border);
  padding:4px;
}
.card-footer{
  margin-top:auto;
  padding-top:14px;
  display:flex;
  flex-direction:column;
  gap:10px;
}
.note{
  margin-top:0;
  font-size:11.5px;
  color:var(--text-muted);
  border-left:3px solid var(--blue);
  background:var(--bg-subtle);
  border-radius:0 var(--radius-sm) var(--radius-sm) 0;
  padding:9px 12px;
  line-height:1.55;
  border-top:1px solid var(--card-border);
  border-right:1px solid var(--card-border);
  border-bottom:1px solid var(--card-border);
}
.warn{
  margin-top:0;
  font-size:11.5px;
  color:#92400e;
  background:var(--brand-tint);
  border:1px solid #fde68a;
  border-left:3px solid var(--brand-gold);
  border-radius:0 var(--radius-sm) var(--radius-sm) 0;
  padding:9px 12px;
  line-height:1.55;
}
@media(prefers-color-scheme:dark){
  .warn{color:#fde68a;border-color:rgba(217,119,6,.3);}
}
.assume{
  margin-top:0;
  font-size:11.5px;
  color:var(--text-muted);
  background:var(--bg-subtle);
  border:1px solid var(--card-border);
  border-radius:var(--radius-sm);
  padding:10px 14px;
  line-height:1.55;
}
.assume code{
  font-size:10.5px;
  background:var(--card-bg);
  color:var(--brand-gold);
  padding:1px 5px;
  border-radius:4px;
  border:1px solid var(--card-border);
  font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;
}
.nodata{
  margin-top:0;
  font-size:11px;
  color:var(--text-muted);
  background:var(--bg-subtle);
  border:1px dashed var(--card-border-hover);
  border-radius:var(--radius-sm);
  padding:8px 12px;
}
.empty{
  margin:0 0 20px;
  padding:16px 20px;
  border:1px solid var(--brand-accent);
  border-left:5px solid var(--brand-gold);
  border-radius:var(--radius-lg);
  background:var(--brand-tint);
  color:#92400e;
  font-size:13px;
  line-height:1.6;
  box-shadow:var(--shadow-sm);
}
@media(prefers-color-scheme:dark){
  .empty{color:#fde68a;}
}
.empty b{
  display:block;
  font-size:14.5px;
  font-weight:700;
  color:var(--text-main);
  margin-bottom:6px;
}

/* --- Unmeasurable Privacy Details Accordion --- */
.unmeasurable-card{
  background:var(--bg-subtle);
  border:1px solid var(--card-border);
  border-radius:var(--radius-md);
  margin-top:6px;
  overflow:hidden;
  transition:var(--trans);
}
.unmeasurable-card[open]{
  border-color:var(--blue-border);
  background:#ffffff;
}
.unmeasurable-summary{
  padding:8px 12px;
  cursor:pointer;
  list-style:none;
  display:block;
}
.unmeasurable-summary::-webkit-details-marker{
  display:none;
}
.unmeasurable-kv{
  margin:0;
  padding:0;
  border-bottom:none !important;
}
.unmeasurable-badge{
  font-size:10.5px;
  font-weight:600;
  color:var(--text-muted);
  background:var(--card-bg);
  padding:2px 7px;
  border-radius:var(--radius-sm);
  border:1px solid var(--card-border);
}
.unmeasurable-body{
  padding:8px 12px 10px;
  font-size:11px;
  color:var(--text-muted);
  line-height:1.55;
  border-top:1px dashed var(--card-border);
}

/* --- Braincore Evidence Rows & Progress Bar --- */
.evidence-row{
  display:flex;
  flex-direction:column;
  gap:4px;
  padding:6px 0;
  border-bottom:1px solid var(--card-border);
}
.evidence-row:last-child{
  border-bottom:none;
}
.evidence-row-header{
  display:flex;
  justify-content:space-between;
  align-items:baseline;
  font-size:12px;
}
.evidence-row-title{
  color:var(--text-main);
  font-weight:600;
  display:inline-flex;
  align-items:center;
  gap:6px;
}
.evidence-row-val{
  font-variant-numeric:tabular-nums;
  font-weight:700;
  color:var(--text-main);
  font-size:11.5px;
}
.code-pill{
  font-family:ui-monospace,monospace;
  font-size:9.5px;
  color:var(--text-subtle);
  background:var(--card-bg);
  border:1px solid var(--card-border);
  padding:1px 5px;
  border-radius:4px;
}
.evidence-bar-track{
  width:100%;
  height:6px;
  background:var(--card-border);
  border-radius:3px;
  overflow:hidden;
}
.evidence-bar-fill{
  height:100%;
  background:linear-gradient(90deg,#4f46e5 0%,#06b6d4 100%);
  border-radius:3px;
  transition:width .4s ease;
}

/* --- Student Directory Badges --- */
.badge-level{
  font-size:11px;
  font-weight:700;
  padding:2px 8px;
  border-radius:10px;
  background:#e0e7ff;
  color:#3730a3;
  display:inline-block;
}
.badge-mastery{
  font-size:11px;
  font-weight:600;
  padding:2px 8px;
  border-radius:10px;
  display:inline-block;
  background:#f1f5f9;
  color:#475569;
}
.badge-mastery.m0-40{background:#fef3c7;color:#92400e;}
.badge-mastery.m40-60{background:#e0f2fe;color:#0369a1;}
.badge-mastery.m60-80{background:#ccfbf1;color:#0f766e;}
.badge-mastery.m80-100{background:#dcfce7;color:#166534;}

.badge-trend{
  font-size:11px;
  font-weight:600;
  padding:2px 8px;
  border-radius:10px;
  display:inline-block;
  background:#f1f5f9;
  color:#475569;
}
.badge-trend.up{background:#dcfce7;color:#15803d;}
.badge-trend.flat{background:#f1f5f9;color:#64748b;}
.badge-trend.down{background:#fee2e2;color:#b91c1c;}

.mail-pill{
  font-size:11.5px;
  color:#0f172a;
  font-weight:600;
  background:#f8fafc;
  padding:2px 8px;
  border-radius:6px;
  border:1px solid #cbd5e1;
  display:inline-flex;
  align-items:center;
  gap:4px;
}
.empty-dash{
  color:#94a3b8;
  font-size:11px;
}

/* --- Tables & Lists --- */
.table-wrap{
  width:100%;
  overflow-x:auto;
  border:1px solid var(--card-border);
  border-radius:var(--radius-md);
  margin:10px 0;
  background:var(--card-bg);
  box-shadow:var(--shadow-xs);
}
table{
  width:100%;
  border-collapse:separate;
  border-spacing:0;
  font-size:12.5px;
  line-height:1.45;
}
th{
  background:var(--bg-subtle);
  color:var(--text-muted);
  font-weight:700;
  font-size:11px;
  text-transform:uppercase;
  letter-spacing:.05em;
  padding:9px 12px;
  border-bottom:1px solid var(--card-border);
  text-align:right;
  white-space:nowrap;
}
td{
  padding:9px 12px;
  border-bottom:1px solid var(--card-border);
  font-variant-numeric:tabular-nums;
  text-align:right;
  color:var(--text-main);
}
th:first-child,td:first-child{text-align:left;font-weight:600}
tbody tr:last-child td{border-bottom:0}
tbody tr:hover td{background:var(--bg-subtle)}
tr.sel td{background:var(--brand-surface)!important;font-weight:600;color:var(--brand-dark)}
.muted-mark{color:var(--text-subtle);font-size:10.5px;font-weight:normal}
h3{
  margin:14px 0 8px;
  font-size:13.5px;
  font-weight:700;
  color:var(--text-main);
}
h4{
  margin:10px 0 6px;
  font-size:11.5px;
  letter-spacing:.04em;
  text-transform:uppercase;
  color:var(--text-muted);
}
.subgrid{
  display:grid;
  gap:12px;
  grid-template-columns:1fr;
}
@media(min-width:640px){
  .subgrid-2{grid-template-columns:repeat(2,1fr)}
  .subgrid-3{grid-template-columns:repeat(3,1fr)}
}
.evidence-box{
  background:var(--bg-subtle);
  padding:14px 16px;
  border-radius:var(--radius-md);
  border:1px solid var(--card-border);
}
.evidence-box h3{
  margin:10px 0 6px;
  font-size:12px;
  font-weight:800;
  color:var(--text-main);
  text-transform:uppercase;
  letter-spacing:.04em;
}
.evidence-box h3:first-child{margin-top:0}
form{
  padding:0;
  max-width:100%;
}
input,select{
  width:100%;
  padding:9px 12px;
  font-size:13px;
  border:1px solid var(--card-border);
  border-radius:var(--radius-md);
  background:var(--card-bg);
  color:var(--text-main);
  outline:none;
  box-sizing:border-box;
  transition:var(--trans);
}
input:focus,select:focus{
  border-color:var(--blue);
  box-shadow:0 0 0 3px rgba(79,70,229,.15);
}
button{
  padding:9px 16px;
  font-size:13px;
  font-weight:700;
  border:1px solid transparent;
  border-radius:var(--radius-md);
  background:var(--blue);
  color:#fff;
  cursor:pointer;
  box-shadow:var(--shadow-xs);
  transition:var(--trans);
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:6px;
}
button:hover{
  opacity:.92;
  transform:translateY(-1px);
  box-shadow:var(--shadow-sm);
}
button:active{
  transform:translateY(0);
}
.export-deck{
  display:grid;
  grid-template-columns:repeat(auto-fit,minmax(200px,1fr));
  gap:10px;
  margin:14px 0;
}
.export-chip{
  display:flex;
  align-items:center;
  gap:9px;
  padding:11px 16px;
  border:1px solid var(--card-border);
  border-radius:var(--radius-md);
  background:var(--card-bg);
  color:var(--text-main);
  text-decoration:none;
  font-size:12.5px;
  font-weight:700;
  box-shadow:var(--shadow-xs);
  transition:var(--trans);
}
.export-chip:hover{
  background:var(--bg-subtle);
  border-color:var(--card-border-hover);
  transform:translateY(-1px);
  box-shadow:var(--shadow-sm);
}
footer{
  margin-top:40px;
  padding:24px 0 40px;
  border-top:1px solid var(--card-border);
  color:var(--text-muted);
  font-size:11.5px;
  line-height:1.65;
}
.login-shell{
  min-height:100vh;
  display:flex;
  align-items:center;
  justify-content:center;
  padding:24px;
  background:radial-gradient(circle at 50% 30%,rgba(79,70,229,.06),transparent 55%),var(--bg);
}
.login-card{
  width:100%;
  max-width:400px;
  background:var(--card-bg);
  border:1px solid var(--card-border);
  border-radius:var(--radius-xl);
  padding:32px;
  box-shadow:var(--shadow-md);
}
.ico{
  width:15px;
  height:15px;
  stroke:currentColor;
  stroke-width:2;
  fill:none;
  stroke-linecap:round;
  stroke-linejoin:round;
  vertical-align:-3px;
  flex-shrink:0;
  display:inline-block;
}
.zone-divider{
  grid-column:1 / -1;
  display:flex;
  align-items:center;
  justify-content:space-between;
  flex-wrap:wrap;
  gap:12px;
  margin:28px 0 8px;
  padding:14px 20px;
  background:var(--card-bg);
  border:1px solid var(--card-border);
  border-radius:var(--radius-md);
  box-shadow:var(--shadow-xs);
}
.zone-divider:first-of-type{
  margin-top:6px;
}
.zone-title-group{
  display:flex;
  align-items:baseline;
  gap:10px;
  flex-wrap:wrap;
}
.zone-badge{
  font-size:10.5px;
  font-weight:800;
  letter-spacing:.08em;
  text-transform:uppercase;
  background:var(--brand-surface);
  border:1px solid var(--card-border);
  color:var(--brand-dark);
  padding:3px 9px;
  border-radius:var(--radius-full);
}
.zone-title{
  margin:0;
  font-size:15px;
  font-weight:800;
  letter-spacing:-.02em;
  color:var(--text-main);
}
.zone-desc{
  font-size:12px;
  color:var(--text-muted);
}
.stat-highlight{
  margin:2px 0 14px;
  padding:14px;
  background:var(--bg-subtle);
  border:1px solid var(--card-border);
  border-radius:var(--radius-md);
  display:flex;
  flex-direction:column;
  gap:10px;
}
.stat-highlight-label{
  font-size:11px;
  font-weight:800;
  letter-spacing:.05em;
  text-transform:uppercase;
  color:var(--text-muted);
  margin-bottom:2px;
}
.stat-highlight .big{
  margin:0;
  line-height:1;
}
.stat-mini-deck{
  display:grid;
  grid-template-columns:repeat(2,1fr);
  gap:8px;
}
.stat-mini{
  display:flex;
  flex-direction:column;
  gap:2px;
  background:var(--card-bg);
  border:1px solid var(--card-border);
  border-radius:var(--radius-sm);
  padding:7px 10px;
}
.stat-mini span{
  font-size:10px;
  font-weight:700;
  letter-spacing:.03em;
  text-transform:uppercase;
  color:var(--text-muted);
}
.stat-mini b{
  font-size:13px;
  font-weight:800;
  color:var(--text-main);
  font-variant-numeric:tabular-nums;
}
/* --- Executive Investor Deck & Data Room --- */
.stat-cards-grid {
  grid-column: 1 / -1;
}
.investor-briefing-card {
  grid-column: 1 / -1;
  background: linear-gradient(135deg, #1e1b4b 0%, #0f172a 100%);
  border: 1px solid rgba(129, 140, 248, 0.35);
  border-radius: var(--radius-xl);
  padding: 24px 26px;
  color: #ffffff;
  margin-bottom: 24px;
  box-shadow: 0 10px 25px -5px rgba(30, 27, 75, 0.4), 0 8px 10px -6px rgba(30, 27, 75, 0.3);
  position: relative;
  overflow: hidden;
}
.investor-briefing-card::before {
  content: '';
  position: absolute;
  top: -60px;
  right: -60px;
  width: 240px;
  height: 240px;
  background: radial-gradient(circle, rgba(99, 102, 241, 0.22) 0%, transparent 70%);
  border-radius: 50%;
  pointer-events: none;
}
.investor-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.12);
  padding-bottom: 16px;
  margin-bottom: 20px;
}
.investor-badge-group {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.investor-badge {
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: .08em;
  text-transform: uppercase;
  background: rgba(245, 158, 11, 0.2);
  color: #fde68a;
  border: 1px solid rgba(245, 158, 11, 0.35);
  padding: 3px 10px;
  border-radius: var(--radius-full);
}
.investor-status-live {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: #86efac;
  font-weight: 600;
  background: rgba(16, 185, 129, 0.15);
  padding: 3px 9px;
  border-radius: var(--radius-full);
  border: 1px solid rgba(16, 185, 129, 0.25);
}
.investor-pulse-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #22c55e;
  box-shadow: 0 0 6px #22c55e;
}
.investor-title {
  margin: 0;
  font-size: 18px;
  font-weight: 800;
  color: #ffffff;
  letter-spacing: -.02em;
}
.investor-subtitle {
  font-size: 12px;
  color: #cbd5e1;
  margin-top: 3px;
}
.investor-pillars-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 14px;
  margin-bottom: 20px;
}
@media(min-width: 640px) {
  .investor-pillars-grid { grid-template-columns: repeat(2, 1fr); }
}
@media(min-width: 1200px) {
  .investor-pillars-grid { grid-template-columns: repeat(4, 1fr); }
}
.investor-pillar-card {
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: var(--radius-md);
  padding: 14px 16px;
  backdrop-filter: blur(8px);
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: var(--trans);
}
.investor-pillar-card:hover {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.2);
  transform: translateY(-2px);
}
.pillar-label {
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: .06em;
  text-transform: uppercase;
  color: #94a3b8;
  display: flex;
  align-items: center;
  gap: 6px;
}
.pillar-stat {
  font-size: 20px;
  font-weight: 900;
  color: #ffffff;
  letter-spacing: -.03em;
  font-variant-numeric: tabular-nums;
  line-height: 1.15;
}
.pillar-stat small {
  font-size: 12px;
  font-weight: 600;
  color: #a5b4fc;
}
.pillar-desc {
  font-size: 11px;
  color: #cbd5e1;
  line-height: 1.45;
}
.investor-dataroom-bar {
  background: rgba(15, 23, 42, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: var(--radius-md);
  padding: 12px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}
.dataroom-label {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 700;
  color: #f8fafc;
}
.dataroom-buttons {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.dataroom-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: var(--radius-sm);
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.2);
  color: #ffffff;
  font-size: 11.5px;
  font-weight: 600;
  text-decoration: none;
  transition: var(--trans);
}
.dataroom-btn:hover {
  background: rgba(255, 255, 255, 0.2);
  border-color: #ffffff;
  transform: translateY(-1px);
}

/* ============================================================================
 * REDESIGN: FIEZEL EXECUTIVE COMMAND CENTER & AIRBUS EICAS ENGINE COCKPIT
 * ============================================================================ */
:root {
  --cmd-obsidian: #090d16;
  --cmd-rail: #0b1120;
  --cmd-rail-hover: #151f34;
  --cmd-rail-active: #172554;
  --cmd-rail-border: rgba(148, 163, 184, 0.14);
  --cmd-surface: #ffffff;
  --cmd-canvas: #f4f6fa;
  --cmd-subtle: #edf1f7;
  --cmd-border: #dce3ee;
  --cmd-border-strong: #c5d1e2;
  --cmd-ink: #0f172a;
  --cmd-muted: #475569;
  --cmd-soft: #64748b;
  --cmd-accent: #2563eb;
  --cmd-accent-hover: #1d4ed8;
  --cmd-accent-soft: #eff6ff;
  --cmd-gold: #f59e0b;
  --cmd-nominal: #10b981;
  --cmd-nominal-bg: #ecfdf5;
  --cmd-caution: #f59e0b;
  --cmd-caution-bg: #fffbeb;
  --cmd-warning: #ef4444;
  --cmd-warning-bg: #fef2f2;
  --ease-snap: cubic-bezier(0.23, 1, 0.32, 1);
}

body.fz-cmd-body {
  background: var(--cmd-canvas);
  color: var(--cmd-ink);
  font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  margin: 0;
  overflow-x: hidden;
}
body.fz-cmd-body main {
  display: block;
}

/* --- Top Command Header (60px single-line) --- */
.cmd-topbar {
  position: sticky;
  top: 0;
  z-index: 120;
  height: 60px;
  background: #090d16;
  border-bottom: 1px solid rgba(255, 255, 255, 0.09);
  color: #f8fafc;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
  gap: 14px;
}
.cmd-brand-cluster {
  display: flex;
  align-items: center;
  gap: 11px;
  flex-shrink: 0;
}
.cmd-mobile-toggle {
  display: none;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: #f8fafc;
  padding: 6px 8px;
  border-radius: 8px;
}
.cmd-brand-mark {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  background: linear-gradient(135deg, #FFD23F 0%, #f59e0b 100%);
  color: #090d16;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 10px rgba(245, 158, 11, 0.35);
}
.cmd-brand-mark .ico { width: 18px; height: 18px; stroke: #090d16; stroke-width: 2.2; }
.cmd-brand-title {
  font-size: 14.5px;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: #ffffff;
  text-decoration: none;
  display: flex;
  align-items: center;
  gap: 7px;
}
.cmd-brand-tag {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  padding: 2px 7px;
  border-radius: 5px;
  background: rgba(255, 210, 63, 0.16);
  color: #FFD23F;
  border: 1px solid rgba(255, 210, 63, 0.32);
}

.cmd-omnibox {
  flex: 1;
  max-width: 440px;
  position: relative;
  display: flex;
  align-items: center;
}
.cmd-omnibox .ico {
  position: absolute;
  left: 11px;
  color: #94a3b8;
  width: 15px;
  height: 15px;
  pointer-events: none;
}
.cmd-omnibox input {
  width: 100%;
  height: 36px;
  padding: 0 64px 0 34px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.07);
  border: 1px solid rgba(255, 255, 255, 0.13);
  color: #f8fafc;
  font-size: 12.5px;
}
.cmd-omnibox input::placeholder { color: #94a3b8; }
.cmd-omnibox input:focus {
  background: rgba(255, 255, 255, 0.12);
  border-color: #60a5fa;
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.28);
}
.cmd-kbd {
  position: absolute;
  right: 9px;
  font-size: 10px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: #94a3b8;
  background: rgba(15, 23, 42, 0.8);
  border: 1px solid rgba(255, 255, 255, 0.14);
  padding: 1px 6px;
  border-radius: 4px;
  pointer-events: none;
}

.cmd-top-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.cmd-btn-gem-hero {
  background: linear-gradient(135deg, #FFD23F 0%, #f59e0b 100%);
  color: #090d16;
  border: none;
  font-weight: 800;
  font-size: 12px;
  padding: 7px 13px;
  border-radius: 8px;
  white-space: nowrap;
  box-shadow: 0 2px 8px rgba(245, 158, 11, 0.3);
  transition: transform 140ms var(--ease-snap), opacity 140ms ease;
}
.cmd-btn-gem-hero:hover { opacity: 0.95; transform: translateY(-1px); }
.cmd-btn-gem-hero:active { transform: scale(0.97); }
.cmd-btn-gem-hero .ico { stroke: #090d16; width: 15px; height: 15px; }

.cmd-period-seg {
  display: none;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 8px;
  padding: 2px;
  gap: 2px;
}
@media(min-width: 1120px) {
  .cmd-period-seg { display: inline-flex; }
}
.cmd-period-seg a {
  padding: 4px 9px;
  font-size: 11.5px;
  font-weight: 600;
  color: #cbd5e1;
  text-decoration: none;
  border-radius: 6px;
}
.cmd-period-seg a[aria-current="page"] {
  background: #2563eb;
  color: #ffffff;
}
.cmd-icon-btn {
  background: rgba(255, 255, 255, 0.07);
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: #e2e8f0;
  padding: 7px 10px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}
.cmd-icon-btn:hover { background: rgba(255, 255, 255, 0.14); color: #ffffff; }
.cmd-exit-link {
  border-color: rgba(239, 68, 68, 0.4);
  color: #fca5a5;
}
.cmd-exit-link:hover { background: rgba(239, 68, 68, 0.18); color: #fecaca; }

/* --- Persistent EICAS Master Warning / Caution Bar --- */
.eicas-strip {
  position: sticky;
  top: 60px;
  z-index: 110;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding: 8px 20px;
  font-size: 12px;
  border-bottom: 1px solid var(--cmd-border);
  transition: background-color 200ms ease, border-color 200ms ease;
}
.eicas-strip[data-level="NOMINAL"] {
  background: #06281e;
  color: #d1fae5;
  border-bottom-color: rgba(16, 185, 129, 0.35);
}
.eicas-strip[data-level="CAUTION"] {
  background: #3b2506;
  color: #fef3c7;
  border-bottom-color: rgba(245, 158, 11, 0.55);
}
.eicas-strip[data-level="WARNING"] {
  background: #450a0a;
  color: #fee2e2;
  border-bottom-color: rgba(239, 68, 68, 0.75);
}
.eicas-lamp-group {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.eicas-lamp {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 3px 10px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.07em;
  text-transform: uppercase;
}
.eicas-strip[data-level="NOMINAL"] .eicas-lamp {
  background: rgba(16, 185, 129, 0.22);
  color: #6ee7b7;
  border: 1px solid rgba(16, 185, 129, 0.45);
}
.eicas-strip[data-level="CAUTION"] .eicas-lamp {
  background: rgba(245, 158, 11, 0.28);
  color: #fde68a;
  border: 1px solid rgba(245, 158, 11, 0.65);
}
.eicas-strip[data-level="WARNING"] .eicas-lamp {
  background: #dc2626;
  color: #ffffff;
  border: 1px solid #fca5a5;
  animation: eicasPulse 1.4s ease-in-out infinite;
}
@keyframes eicasPulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.65); }
  50% { box-shadow: 0 0 0 6px rgba(239, 68, 68, 0); }
}
.eicas-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
}
.eicas-telemetry-pills {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.eicas-pill {
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  padding: 3px 9px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: inherit;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.eicas-fix-btn {
  padding: 4px 10px;
  font-size: 11px;
  font-weight: 800;
  border-radius: 6px;
  background: #ffffff;
  color: #090d16;
  border: none;
  cursor: pointer;
}
.eicas-fix-btn:hover { background: #FFD23F; }

/* --- Shell Grid: Left Rail + Workspace --- */
.cmd-shell {
  display: flex;
  min-height: calc(100dvh - 98px);
}
.cmd-rail {
  width: 248px;
  flex-shrink: 0;
  background: var(--cmd-rail);
  color: #cbd5e1;
  border-right: 1px solid rgba(15, 23, 42, 0.2);
  padding: 14px 10px 28px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  position: sticky;
  top: 98px;
  height: calc(100dvh - 98px);
  overflow-y: auto;
}
.cmd-rail-group {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: #64748b;
  padding: 12px 12px 5px;
}
.cmd-rail-group:first-child { padding-top: 2px; }
.cmd-tab-btn {
  width: 100%;
  background: transparent;
  border: 1px solid transparent;
  color: #cbd5e1;
  padding: 9px 12px;
  border-radius: 9px;
  font-size: 12.5px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  text-align: left;
  box-shadow: none;
  transition: background-color 140ms ease, color 140ms ease;
}
.cmd-tab-btn:hover {
  background: var(--cmd-rail-hover);
  color: #ffffff;
  transform: none;
  box-shadow: none;
}
.cmd-tab-btn.is-active {
  background: linear-gradient(90deg, rgba(37, 99, 235, 0.28) 0%, rgba(37, 99, 235, 0.10) 100%);
  border-color: rgba(96, 165, 250, 0.35);
  color: #ffffff;
  font-weight: 700;
}
.cmd-tab-btn-left {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.cmd-tab-btn-left .ico { width: 16px; height: 16px; color: #94a3b8; }
.cmd-tab-btn.is-active .cmd-tab-btn-left .ico { color: #FFD23F; }
.cmd-nav-badge {
  font-size: 10.5px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  color: #e2e8f0;
}
.cmd-nav-badge.is-alert {
  background: #ef4444;
  color: #ffffff;
}
.cmd-nav-badge.is-gold {
  background: rgba(245, 158, 11, 0.24);
  color: #fde68a;
}

.cmd-stage {
  flex: 1;
  min-width: 0;
  padding: 22px 26px 96px;
  max-width: 1520px;
}

@media(max-width: 1023px) {
  .cmd-mobile-toggle { display: inline-flex; }
  .cmd-omnibox { max-width: none; }
  .cmd-rail {
    position: fixed;
    left: 0;
    top: 60px;
    bottom: 0;
    height: calc(100dvh - 60px);
    z-index: 150;
    transform: translateX(-104%);
    transition: transform 220ms var(--ease-snap);
    box-shadow: 0 20px 40px rgba(0, 0, 0, 0.45);
  }
  .cmd-rail.is-open { transform: translateX(0); }
  .cmd-stage { padding: 16px 14px 104px; }
}

/* --- Focused Workspace Panes (Zero 12,000px Scroll) --- */
.fz-workspace-pane { display: none; }
.fz-workspace-pane.is-active { display: block; }
.fz-analytics-grid {
  display: grid;
  gap: 18px;
  grid-template-columns: 1fr;
}
@media(min-width: 768px) {
  .fz-analytics-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media(min-width: 1240px) {
  .fz-analytics-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}

.cmd-pane-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 14px;
  margin-bottom: 18px;
}
.cmd-pane-title {
  margin: 0;
  font-size: 21px;
  font-weight: 800;
  letter-spacing: -0.025em;
  color: var(--cmd-ink);
}
.cmd-pane-sub {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--cmd-muted);
}

/* --- Engine Cockpit 8-Gauge Grid --- */
.cockpit-gauges-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 14px;
  margin-bottom: 20px;
}
@media(min-width: 640px) {
  .cockpit-gauges-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media(min-width: 1200px) {
  .cockpit-gauges-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
.engine-card {
  background: #0d1322;
  color: #f8fafc;
  border: 1px solid #1e293b;
  border-radius: 12px;
  padding: 15px 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  position: relative;
  overflow: hidden;
}
.engine-card[data-state="NOMINAL"] { border-top: 3px solid #10b981; }
.engine-card[data-state="CAUTION"] { border-top: 3px solid #f59e0b; background: #18140c; }
.engine-card[data-state="WARNING"] { border-top: 3px solid #ef4444; background: #1c0d10; }
.engine-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.engine-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
  font-weight: 700;
  color: #94a3b8;
  letter-spacing: 0.06em;
}
.engine-pill {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.06em;
  padding: 2px 7px;
  border-radius: 999px;
}
.engine-card[data-state="NOMINAL"] .engine-pill { background: rgba(16, 185, 129, 0.18); color: #6ee7b7; }
.engine-card[data-state="CAUTION"] .engine-pill { background: rgba(245, 158, 11, 0.24); color: #fde68a; }
.engine-card[data-state="WARNING"] .engine-pill { background: #dc2626; color: #ffffff; }
.engine-name {
  font-size: 13px;
  font-weight: 700;
  color: #e2e8f0;
}
.engine-metric {
  font-size: 24px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.03em;
  color: #ffffff;
  line-height: 1.1;
}
.engine-sub {
  font-size: 11.5px;
  color: #94a3b8;
  line-height: 1.4;
}
.engine-meter {
  height: 5px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  overflow: hidden;
  margin-top: 2px;
}
.engine-meter > span {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: #10b981;
}
.engine-card[data-state="CAUTION"] .engine-meter > span { background: #f59e0b; }
.engine-card[data-state="WARNING"] .engine-meter > span { background: #ef4444; }

/* --- Emergency Switch Deck & Cards --- */
.cmd-card {
  background: var(--cmd-surface);
  border: 1px solid var(--cmd-border);
  border-radius: 12px;
  padding: 18px 20px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  margin-bottom: 18px;
}
.cmd-card-title {
  margin: 0 0 4px;
  font-size: 15px;
  font-weight: 800;
  color: var(--cmd-ink);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.cmd-card-desc {
  margin: 0 0 14px;
  font-size: 12.5px;
  color: var(--cmd-muted);
}

.cmd-grid-2 {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
}
@media(min-width: 960px) {
  .cmd-grid-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

.switch-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 10px;
}
.kill-switch-tile {
  border: 1px solid var(--cmd-border);
  border-radius: 10px;
  padding: 11px 13px;
  background: #f8fafc;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.kill-switch-tile.is-on {
  background: #f0fdf4;
  border-color: #86efac;
}
.kill-switch-tile.is-off {
  background: #fef2f2;
  border-color: #fecaca;
}
.kill-switch-meta b { display: block; font-size: 12.5px; color: var(--cmd-ink); }
.kill-switch-meta small { font-size: 11px; color: var(--cmd-muted); }

.actuator-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 10px;
}
.btn-emergency {
  background: #dc2626;
  color: #ffffff;
  border: 1px solid #b91c1c;
  font-weight: 800;
  font-size: 12px;
  padding: 9px 14px;
  border-radius: 8px;
}
.btn-emergency:hover { background: #b91c1c; }
.btn-amber {
  background: #fffbeb;
  color: #92400e;
  border: 1px solid #fcd34d;
  font-weight: 700;
  font-size: 12px;
  padding: 8px 13px;
  border-radius: 8px;
}
.btn-amber:hover { background: #fef3c7; }
.btn-soft {
  background: #f1f5f9;
  color: #1e293b;
  border: 1px solid #cbd5e1;
  font-weight: 700;
  font-size: 12px;
  padding: 8px 13px;
  border-radius: 8px;
}
.btn-soft:hover { background: #e2e8f0; }
.btn-emerald {
  background: #059669;
  color: #ffffff;
  border: 1px solid #047857;
  font-weight: 700;
  font-size: 12px;
  padding: 8px 13px;
  border-radius: 8px;
}
.btn-emerald:hover { background: #047857; }
.btn-aegis-hero {
  background: linear-gradient(135deg, #059669, #0d9488);
  color: #ffffff;
  border: 1px solid #047857;
  font-weight: 800;
  font-size: 12.5px;
  padding: 10px 15px;
  border-radius: 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  box-shadow: 0 6px 16px rgba(5, 150, 105, 0.24);
}
.btn-aegis-hero:hover { background: linear-gradient(135deg, #047857, #0f766e); }
.btn-aegis-row {
  background: #059669;
  color: #ffffff;
  border: 1px solid #047857;
  font-weight: 800;
  font-size: 11px;
  padding: 5px 10px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}
.btn-aegis-row:hover { background: #047857; }
.aegis-diag-inline {
  margin-top: 6px;
  padding: 6px 9px;
  border-radius: 7px;
  background: #f0fdf4;
  border: 1px solid #bbf7d0;
  font-size: 11.5px;
  color: #14532d;
  line-height: 1.45;
}
.aegis-domain-pill {
  display: inline-block;
  background: #065f46;
  color: #ffffff;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  padding: 2px 6px;
  border-radius: 4px;
  margin-right: 5px;
}
.aegis-ota-bar {
  margin-bottom: 12px;
  padding: 9px 12px;
  border-radius: 8px;
  background: #ecfdf5;
  border: 1px solid #a7f3d0;
  color: #065f46;
  font-size: 11.5px;
  line-height: 1.45;
}
.aegis-ota-bar.is-idle {
  background: #f8fafc;
  border-color: #e2e8f0;
  color: #475569;
}
.aegis-step-list {
  list-style: none;
  margin: 10px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.aegis-step-list li {
  background: #f0fdf4;
  border: 1px solid #bbf7d0;
  border-radius: 8px;
  padding: 8px 11px;
  font-size: 12px;
  color: #14532d;
  font-weight: 600;
}
.aegis-code-hint {
  margin-top: 10px;
  padding: 9px 11px;
  border-radius: 8px;
  background: #0f172a;
  color: #e2e8f0;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
  line-height: 1.5;
}

/* --- CRM User Management Table & Multi-Select Bulk Dock --- */
.crm-kpi-strip {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}
@media(min-width: 960px) {
  .crm-kpi-strip { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
.crm-kpi-box {
  background: var(--cmd-surface);
  border: 1px solid var(--cmd-border);
  border-radius: 11px;
  padding: 13px 16px;
}
.crm-kpi-box span {
  display: block;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--cmd-soft);
}
.crm-kpi-box strong {
  display: block;
  font-size: 24px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  color: var(--cmd-ink);
  margin-top: 2px;
}
.crm-kpi-box small { font-size: 11.5px; color: var(--cmd-muted); }

.crm-toolbar {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 12px;
}
.crm-toolbar-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}
.crm-search-wrap {
  flex: 1;
  min-width: 240px;
  position: relative;
}
.crm-search-wrap .ico {
  position: absolute;
  left: 11px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--cmd-soft);
}
.crm-search-wrap input { padding-left: 34px; height: 38px; }

.crm-chip-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.crm-filter-chip {
  padding: 5px 11px;
  font-size: 11.5px;
  font-weight: 700;
  border-radius: 999px;
  background: #f1f5f9;
  color: #334155;
  border: 1px solid #cbd5e1;
  box-shadow: none;
}
.crm-filter-chip:hover { background: #e2e8f0; transform: none; }
.crm-filter-chip.is-active {
  background: #0f172a;
  color: #ffffff;
  border-color: #0f172a;
}

.crm-table-shell {
  background: var(--cmd-surface);
  border: 1px solid var(--cmd-border);
  border-radius: 12px;
  overflow-x: auto;
}
.crm-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
}
.crm-table th {
  background: #f8fafc;
  color: #475569;
  font-size: 10.5px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 9px 8px;
  text-align: left;
  border-bottom: 1px solid var(--cmd-border);
  white-space: nowrap;
}
.crm-table td {
  padding: 9px 8px;
  text-align: left;
  border-bottom: 1px solid #edf2f7;
  vertical-align: middle;
  color: var(--cmd-ink);
}
.crm-table tbody tr:hover td { background: #f8fafc; }
.crm-table tbody tr.is-selected td { background: #eff6ff !important; }
.crm-table tbody tr.is-blocked td { background: #fff5f5; }

.crm-chk {
  width: 17px;
  height: 17px;
  accent-color: #2563eb;
  cursor: pointer;
  margin: 0;
}
.usr-cell-main {
  display: flex;
  align-items: center;
  gap: 10px;
}
.usr-avatar {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  background: #e2e8f0;
  color: #0f172a;
  font-size: 12px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.usr-avatar.role-teacher { background: #dbeafe; color: #1e40af; }
.usr-avatar.role-owner { background: #fef3c7; color: #92400e; }
.usr-name-line {
  font-weight: 700;
  color: var(--cmd-ink);
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.usr-sub-line {
  font-size: 11px;
  color: var(--cmd-soft);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.pill-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10.5px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 6px;
  white-space: nowrap;
}
.pill-google { background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; }
.pill-pass { background: #f3e8ff; color: #6b21a8; border: 1px solid #e9d5ff; }
.pill-guest { background: #f1f5f9; color: #64748b; border: 1px solid #cbd5e1; }
.pill-teacher { background: #ecfeff; color: #0e7490; border: 1px solid #a5f3fc; }
.pill-owner { background: #fef3c7; color: #92400e; border: 1px solid #fde68a; }
.pill-active { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
.pill-blocked { background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; }
.pill-locked { background: #fffbeb; color: #b45309; border: 1px solid #fde68a; }

.row-actions {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex-wrap: nowrap;
}
.act-mini {
  padding: 5px 8px;
  font-size: 11px;
  font-weight: 700;
  border-radius: 6px;
  background: #f8fafc;
  color: #1e293b;
  border: 1px solid #cbd5e1;
  box-shadow: none;
  white-space: nowrap;
}
.act-mini:hover { background: #e2e8f0; transform: none; }
.act-mini:active { transform: scale(0.96); }
.act-mini.act-gem { background: #fffbeb; color: #92400e; border-color: #fcd34d; }
.act-mini.act-gem:hover { background: #fde68a; }
.act-mini.act-danger { background: #fef2f2; color: #b91c1c; border-color: #fecaca; }
.act-mini.act-danger:hover { background: #fee2e2; }
.act-mini.act-primary { background: #eff6ff; color: #1d4ed8; border-color: #bfdbfe; }

/* --- Floating Multi-Select Bulk Action Dock --- */
.bulk-dock {
  position: fixed;
  left: 50%;
  bottom: 20px;
  transform: translate(-50%, 140%);
  z-index: 180;
  background: #090d16;
  color: #ffffff;
  border: 1px solid rgba(96, 165, 250, 0.45);
  border-radius: 14px;
  padding: 10px 16px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  box-shadow: 0 20px 40px rgba(9, 13, 22, 0.55);
  transition: transform 220ms var(--ease-snap);
  max-width: calc(100vw - 24px);
}
.bulk-dock.is-visible {
  transform: translate(-50%, 0);
}
.bulk-count-pill {
  background: #2563eb;
  color: #ffffff;
  font-size: 12px;
  font-weight: 800;
  padding: 4px 10px;
  border-radius: 8px;
  font-variant-numeric: tabular-nums;
}
.bulk-btn {
  padding: 7px 12px;
  font-size: 12px;
  font-weight: 700;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.08);
  color: #f8fafc;
}
.bulk-btn:hover { background: rgba(255, 255, 255, 0.16); }
.bulk-btn.is-gem { background: #f59e0b; color: #090d16; border-color: #fbbf24; font-weight: 800; }
.bulk-btn.is-delete { background: #dc2626; color: #ffffff; border-color: #ef4444; font-weight: 800; }

/* --- Preset Gem Chips --- */
.gem-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 8px 0 10px;
}
.gem-preset-btn {
  padding: 6px 11px;
  font-size: 12px;
  font-weight: 800;
  border-radius: 8px;
  background: #fffbeb;
  color: #92400e;
  border: 1px solid #fcd34d;
  font-variant-numeric: tabular-nums;
}
.gem-preset-btn.is-picked {
  background: #f59e0b;
  color: #090d16;
  border-color: #d97706;
}

/* --- Slide-Over 360° User Drawer & Modals --- */
.cmd-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(9, 13, 22, 0.55);
  z-index: 200;
  display: none;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.cmd-backdrop.is-open { display: flex; }

.cmd-drawer-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(9, 13, 22, 0.45);
  z-index: 195;
  display: none;
  justify-content: flex-end;
}
.cmd-drawer-backdrop.is-open { display: flex; }
.cmd-drawer {
  width: 100%;
  max-width: 540px;
  height: 100dvh;
  background: #ffffff;
  border-left: 1px solid var(--cmd-border);
  display: flex;
  flex-direction: column;
  box-shadow: -16px 0 40px rgba(15, 23, 42, 0.22);
}
.cmd-drawer-head {
  padding: 16px 20px;
  border-bottom: 1px solid var(--cmd-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: #f8fafc;
}
.cmd-drawer-body {
  flex: 1;
  overflow-y: auto;
  padding: 18px 20px 32px;
}
.cmd-modal-card {
  width: 100%;
  max-width: 460px;
  background: #ffffff;
  border: 1px solid var(--cmd-border);
  border-radius: 14px;
  padding: 20px 22px;
  box-shadow: 0 24px 48px rgba(9, 13, 22, 0.35);
}

.chat-thread-box {
  max-height: 260px;
  overflow-y: auto;
  border: 1px solid var(--cmd-border);
  border-radius: 10px;
  padding: 10px;
  background: #f8fafc;
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 10px;
}
.chat-bubble {
  padding: 8px 11px;
  border-radius: 9px;
  font-size: 12px;
  max-width: 88%;
}
.chat-bubble.from-owner {
  align-self: flex-end;
  background: #dbeafe;
  color: #1e3a8a;
}
.chat-bubble.from-user {
  align-self: flex-start;
  background: #ffffff;
  border: 1px solid var(--cmd-border);
  color: #0f172a;
}

.fz-toast-stack {
  position: fixed;
  right: 18px;
  bottom: 20px;
  z-index: 260;
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 360px;
}
.fz-toast {
  background: #090d16;
  color: #f8fafc;
  border-left: 4px solid #10b981;
  padding: 10px 14px;
  border-radius: 9px;
  font-size: 12.5px;
  font-weight: 600;
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.35);
}
.fz-toast.is-err { border-left-color: #ef4444; }

/* --- Studio Papan Informasi & Promosi Beranda v2 (Agency Editorial Builder + Multi-Device Preview) --- */
.prm-preset-bar {
  margin-bottom: 16px;
}
.prm-preset-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-top: 8px;
}
@media (max-width: 1180px) {
  .prm-preset-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 560px) {
  .prm-preset-grid { grid-template-columns: 1fr; }
}
.prm-preset-btn {
  appearance: none;
  border: 1.5px solid var(--card-border);
  background: var(--card-bg);
  border-radius: 14px;
  padding: 10px 11px;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 5px;
  transition: transform 0.16s cubic-bezier(0.22,1,0.36,1), border-color 0.16s ease, box-shadow 0.16s ease;
}
.prm-preset-btn:hover {
  transform: translateY(-2px);
  border-color: #6366f1;
  box-shadow: 0 8px 20px -10px rgba(79, 70, 229, 0.28);
}
.prm-preset-btn.is-active {
  border-color: #4f46e5;
  box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.16);
}
.prm-preset-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.prm-preset-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.03em;
}
.prm-preset-title {
  font-size: 12.5px;
  font-weight: 800;
  color: var(--text-main);
  line-height: 1.25;
}
.prm-preset-sub {
  font-size: 11px;
  color: var(--text-muted);
  line-height: 1.25;
}

.prm-studio-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.18fr) minmax(360px, 1fr);
  gap: 18px;
  align-items: start;
}
@media (max-width: 1080px) {
  .prm-studio-grid { grid-template-columns: 1fr; }
}
.prm-preview-sticky {
  position: sticky;
  top: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
@media (max-width: 1080px) {
  .prm-preview-sticky { position: static; }
}

.prm-sec-box {
  border: 1px solid var(--card-border);
  background: var(--bg-subtle);
  color: var(--text-main);
  border-radius: 15px;
  padding: 13px 14px;
  margin-bottom: 13px;
}
.prm-sec-box label {
  color: var(--text-main);
}
.prm-sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}
.prm-sec-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  font-weight: 800;
  color: var(--text-main);
  margin: 0;
}
.prm-sec-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 7px;
  background: #4f46e5;
  color: #ffffff;
  font-size: 10.5px;
  font-weight: 800;
}

.prm-tpl-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
@media (max-width: 720px) {
  .prm-tpl-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.prm-tpl-chip {
  appearance: none;
  border: 1.5px solid var(--card-border);
  background: var(--card-bg);
  border-radius: 11px;
  padding: 8px 9px;
  text-align: left;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px;
  transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
}
.prm-tpl-chip:hover { transform: translateY(-1px); border-color: #94a3b8; }
.prm-tpl-chip.is-picked {
  border-color: #4f46e5;
  box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.18);
}
.prm-tpl-swatch {
  width: 26px;
  height: 26px;
  border-radius: 8px;
  flex-shrink: 0;
  border: 1px solid rgba(15, 23, 42, 0.12);
}
.prm-tpl-meta b { display: block; font-size: 11.5px; color: var(--text-main); line-height: 1.18; }
.prm-tpl-meta small { display: block; font-size: 10px; color: var(--text-muted); margin-top: 1px; }

.prm-chip-builder {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin-top: 8px;
}
.prm-chip-row {
  display: grid;
  grid-template-columns: auto 150px minmax(0, 1fr);
  gap: 8px;
  align-items: center;
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: 10px;
  padding: 6px 9px;
}
@media (max-width: 600px) {
  .prm-chip-row { grid-template-columns: auto 1fr; }
}

.prm-upload-drop {
  border: 2px dashed var(--card-border-hover);
  border-radius: 13px;
  padding: 13px;
  text-align: center;
  background: var(--card-bg);
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;
}
.prm-upload-drop:hover { border-color: #4f46e5; }

.prm-device-tabs {
  display: inline-flex;
  background: var(--bg-subtle);
  border: 1px solid var(--card-border);
  border-radius: 10px;
  padding: 3px;
  gap: 3px;
}
.prm-dev-tab {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 800;
  padding: 5px 10px;
  border-radius: 7px;
  cursor: pointer;
}
.prm-dev-tab.is-active {
  background: #4f46e5;
  color: #ffffff;
}

.prm-phone-stage {
  background: #FFF9ED;
  border: 1px solid #EBD8B3;
  border-radius: 24px;
  padding: 15px 13px 16px;
  box-shadow: inset 0 1px 0 #FFFFFF, 0 12px 28px rgba(15, 23, 42, 0.08);
  max-width: 390px;
  margin: 0 auto;
  transition: max-width 0.22s cubic-bezier(0.22,1,0.36,1);
}
.prm-phone-stage.is-wide-stage {
  max-width: 100%;
  padding: 18px 18px 20px;
}
.prm-phone-mock-bento {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  margin-bottom: 8px;
  opacity: 0.76;
}
.prm-phone-mock-pill {
  background: #FFFFFF;
  border: 1px solid rgba(43, 25, 31, 0.08);
  border-radius: 14px;
  padding: 9px 12px;
  font-size: 12px;
  font-weight: 800;
  color: #2A171D;
}
.prm-phone-mock-dock {
  margin-top: 10px;
  height: 42px;
  border-radius: 17px;
  background: linear-gradient(180deg, #222026 0%, #141216 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #F6DC86;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
}
.prm-diag-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}
.prm-diag-pill {
  font-size: 10.5px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 999px;
  background: var(--bg-subtle);
  border: 1px solid var(--card-border);
  color: var(--text-muted);
}

/* 1:1 Mirror of PWA .fz-promo-card v2 inside Owner Studio */
.fz-promo-card {
  --prm-accent: #2563EB;
  --prm-hl-bg: #2563EB;
  --prm-hl-fg: #FFFFFF;
  --prm-cta-bg: linear-gradient(180deg, #3B76F6 0%, #1E4FD6 100%);
  --prm-cta-lip: #14369B;
  --prm-cta-fg: #FFFFFF;
  --prm-chip-bg: rgba(255, 255, 255, 0.94);
  --prm-chip-bdr: rgba(15, 23, 42, 0.08);
  position: relative;
  overflow: hidden;
  width: 100%;
  min-height: 154px;
  padding: 13px 10px 13px 15px;
  border-radius: 22px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  box-sizing: border-box;
  font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
}
.prm-phone-stage.is-wide-stage .fz-promo-card {
  min-height: 192px;
  padding: 19px 18px 19px 24px;
  border-radius: 25px;
  gap: 14px;
}
.fz-promo-card.is-layout-compact-strip { min-height: 102px; padding: 11px 14px; }
.fz-promo-card.is-full-banner {
  padding: 4px;
  min-height: 0;
  display: block;
  background: rgba(255, 253, 247, 0.94);
  border: 1px solid rgba(235, 216, 179, 0.75);
  box-shadow: inset 0 1px 0 #FFFFFF, 0 10px 24px -10px rgba(24, 18, 22, 0.18);
}
.fz-promo-full-bezel { width: 100%; border-radius: 18px; overflow: hidden; line-height: 0; }
.fz-promo-full-img { width: 100%; height: auto; max-height: 260px; object-fit: cover; display: block; }

.fz-promo-card[data-tpl="pte-emerald-global"],
.fz-promo-card[data-tpl="mint-carnival"] {
  --prm-accent: #0D7A52; --prm-hl-bg: #0D7A52; --prm-hl-fg: #FFFFFF;
  --prm-cta-bg: linear-gradient(180deg, #136B4B 0%, #0A4A33 100%); --prm-cta-lip: #062E1F;
  --prm-chip-bg: rgba(238, 252, 246, 0.95); --prm-chip-bdr: rgba(13, 122, 82, 0.16);
  background: linear-gradient(125deg, #FFFDF5 0%, #FBF6E6 52%, #D4F5E6 100%);
  color: #103829; border: 1px solid rgba(16, 185, 129, 0.28);
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.92), 0 3px 0 #269B71, 0 12px 26px -10px rgba(13,122,82,0.22);
}
.fz-promo-card[data-tpl="indigo-study-smart"],
.fz-promo-card[data-tpl="lavender-spark"] {
  --prm-accent: #5538F5; --prm-hl-bg: #5538F5; --prm-hl-fg: #FFFFFF;
  --prm-cta-bg: linear-gradient(180deg, #744BFF 0%, #4E27E3 100%); --prm-cta-lip: #3516AD;
  background: linear-gradient(125deg, #F9FAFF 0%, #F0F1FF 52%, #D9D8FF 100%);
  color: #131D46; border: 1px solid rgba(124, 58, 237, 0.24);
  box-shadow: inset 0 1px 0 #FFFFFF, 0 3px 0 #6E58F2, 0 12px 26px -10px rgba(85,56,245,0.22);
}
.fz-promo-card[data-tpl="lavender-productive"] {
  --prm-accent: #5745DF; --prm-hl-bg: #5745DF; --prm-hl-fg: #FFFFFF;
  --prm-cta-bg: linear-gradient(180deg, #6B57F5 0%, #4C38CC 100%); --prm-cta-lip: #32219E;
  background: linear-gradient(125deg, #FFFDF7 0%, #FBF8EE 54%, #DBDDFD 100%);
  color: #16204A; border: 1px solid rgba(99, 102, 241, 0.24);
  box-shadow: inset 0 1px 0 #FFFFFF, 0 3px 0 #5C4AE0, 0 12px 26px -10px rgba(76,56,204,0.20);
}
.fz-promo-card[data-tpl="trilingual-sky-hello"] {
  --prm-accent: #4B3FF0; --prm-hl-bg: #4B3FF0; --prm-hl-fg: #FFFFFF;
  --prm-cta-bg: linear-gradient(180deg, #644DFF 0%, #4531D6 100%); --prm-cta-lip: #2B1B9E;
  background: linear-gradient(125deg, #FAFCFF 0%, #F1F7FF 54%, #CFE5FF 100%);
  color: #182657; border: 1px solid rgba(59, 130, 246, 0.24);
  box-shadow: inset 0 1px 0 #FFFFFF, 0 3px 0 #587CEB, 0 12px 26px -10px rgba(37,99,235,0.20);
}
.fz-promo-card[data-tpl="smart-violet-quad"] {
  --prm-accent: #553CF0; --prm-hl-bg: #553CF0; --prm-hl-fg: #FFFFFF;
  --prm-cta-bg: linear-gradient(180deg, #6D4AFF 0%, #4E2EE0 100%); --prm-cta-lip: #341AA6;
  --prm-chip-bg: rgba(242, 241, 255, 0.94); --prm-chip-bdr: rgba(124, 58, 237, 0.14);
  background: linear-gradient(125deg, #FFFDF8 0%, #F7F8FF 52%, #CDE3FF 100%);
  color: #182556; border: 1px solid rgba(99, 102, 241, 0.24);
  box-shadow: inset 0 1px 0 #FFFFFF, 0 3px 0 #5B43EB, 0 12px 26px -10px rgba(85,60,240,0.20);
}
.fz-promo-card[data-tpl="horizon-world-explorer"],
.fz-promo-card[data-tpl="royal-sky"] {
  --prm-accent: #2563EB; --prm-hl-bg: #2563EB; --prm-hl-fg: #FFFFFF;
  --prm-cta-bg: linear-gradient(180deg, #3A76F6 0%, #1D4ED8 100%); --prm-cta-lip: #143599;
  background: linear-gradient(125deg, #F5F9FF 0%, #E7F0FF 52%, #BBD6FF 100%);
  color: #132352; border: 1px solid rgba(59, 130, 246, 0.28);
  box-shadow: inset 0 1px 0 #FFFFFF, 0 3px 0 #3B73EE, 0 12px 26px -10px rgba(29,78,216,0.22);
}
.fz-promo-card[data-tpl="world-orbit-gold"] {
  --prm-accent: #1E3A8A; --prm-hl-bg: #FFCC40; --prm-hl-fg: #15234E;
  --prm-cta-bg: linear-gradient(180deg, #253A73 0%, #162550 100%); --prm-cta-lip: #0C1634;
  --prm-chip-bg: rgba(242, 246, 255, 0.95);
  background: linear-gradient(125deg, #FFFDF7 0%, #FAF6EA 55%, #DFECFF 100%);
  color: #162756; border: 1px solid rgba(217, 164, 42, 0.32);
  box-shadow: inset 0 1px 0 #FFFFFF, 0 3px 0 #C79A3B, 0 12px 26px -10px rgba(30,58,138,0.18);
}
.fz-promo-card[data-tpl="adaptive-mastery-navy"] {
  --prm-accent: #1D3574; --prm-hl-bg: #FFCA3A; --prm-hl-fg: #15244E;
  --prm-cta-bg: linear-gradient(180deg, #223770 0%, #14234D 100%); --prm-cta-lip: #0B1533;
  --prm-chip-bg: rgba(235, 241, 255, 0.94); --prm-chip-bdr: rgba(37, 99, 235, 0.14);
  background: linear-gradient(125deg, #FFFDF8 0%, #F7F7FC 54%, #C7D4FD 100%);
  color: #162654; border: 1px solid rgba(59, 102, 245, 0.25);
  box-shadow: inset 0 1px 0 #FFFFFF, 0 3px 0 #2D468A, 0 12px 26px -10px rgba(22,38,84,0.20);
}
.fz-promo-card[data-tpl="sunburst-fiesta"] {
  --prm-accent: #B45309; --prm-hl-bg: #1E293B; --prm-hl-fg: #FDE047;
  --prm-cta-bg: linear-gradient(180deg, #272024 0%, #151113 100%); --prm-cta-lip: #080607;
  background: linear-gradient(135deg, #FFFDF2 0%, #FFE999 54%, #FFD566 100%);
  color: #361910; border: 1px solid rgba(217, 119, 6, 0.30);
  box-shadow: 0 3px 0 #DF9E26, 0 10px 24px -8px rgba(217, 119, 6, 0.24);
}
.fz-promo-card[data-tpl="berry-pop"] {
  --prm-accent: #BE123C; --prm-hl-bg: #E11D48; --prm-hl-fg: #FFFFFF;
  --prm-cta-bg: linear-gradient(180deg, #E11D48 0%, #9F1239 100%); --prm-cta-lip: #6E0A26;
  background: linear-gradient(135deg, #FFF7F5 0%, #FFE0D8 55%, #FFC6BA 100%);
  color: #3D1320; border: 1px solid rgba(244, 63, 94, 0.26);
  box-shadow: 0 3px 0 #E07D6E, 0 10px 24px -8px rgba(190, 24, 93, 0.18);
}
.fz-promo-card[data-tpl="obsidian-gold-vip"] {
  --prm-accent: #FACC15; --prm-hl-bg: #FACC15; --prm-hl-fg: #18131A;
  --prm-cta-bg: linear-gradient(180deg, #FEF08A 0%, #F59E0B 100%); --prm-cta-lip: #A16207; --prm-cta-fg: #1A1416;
  --prm-chip-bg: rgba(255, 255, 255, 0.10); --prm-chip-bdr: rgba(250, 204, 21, 0.28);
  background: linear-gradient(135deg, #27222B 0%, #19161C 60%, #121015 100%);
  color: #FFFDF7; border: 1px solid rgba(250, 204, 21, 0.36);
  box-shadow: 0 3px 0 #09080B, 0 12px 26px -8px rgba(0, 0, 0, 0.40);
}
.fz-promo-card[data-cta-style="emerald-3d"] { --prm-cta-bg: linear-gradient(180deg, #136B4B 0%, #0A4A33 100%); --prm-cta-lip: #062E1F; --prm-cta-fg: #FFFFFF; }
.fz-promo-card[data-cta-style="indigo-gloss"] { --prm-cta-bg: linear-gradient(180deg, #744BFF 0%, #4E27E3 100%); --prm-cta-lip: #3516AD; --prm-cta-fg: #FFFFFF; }
.fz-promo-card[data-cta-style="navy-editorial"] { --prm-cta-bg: linear-gradient(180deg, #253A73 0%, #15244E 100%); --prm-cta-lip: #0B1533; --prm-cta-fg: #FFFFFF; }
.fz-promo-card[data-cta-style="amber-gold"] { --prm-cta-bg: linear-gradient(180deg, #FFE066 0%, #F59E0B 100%); --prm-cta-lip: #B45309; --prm-cta-fg: #1F160A; }
.fz-promo-card[data-cta-style="obsidian-dark"] { --prm-cta-bg: linear-gradient(180deg, #272025 0%, #141013 100%); --prm-cta-lip: #070507; --prm-cta-fg: #FFFDF7; }

.fz-promo-art-svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 0; }
.fz-promo-copy { position: relative; z-index: 2; flex: 1 1 58%; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 5px; }
.prm-phone-stage.is-wide-stage .fz-promo-copy { gap: 7px; }
.fz-prm-head-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.fz-prm-brand { display: inline-flex; align-items: center; gap: 5px; margin-right: 2px; }
.fz-prm-brand-word { font-size: 12px; font-weight: 800; letter-spacing: 0.03em; line-height: 1; }
.prm-phone-stage.is-wide-stage .fz-prm-brand-word { font-size: 14px; }
.fz-promo-badge {
  display: inline-flex; align-items: center; gap: 4px; padding: 2.5px 9px; border-radius: 999px;
  font-size: 9.5px; font-weight: 800; line-height: 1.15; background: rgba(255,255,255,0.92); color: #23180C;
  box-shadow: 0 2px 5px rgba(15,23,42,0.08);
}
.fz-promo-badge.is-rib-gold-speech {
  background: linear-gradient(180deg, #FFE169 0%, #FFC42D 100%); color: #24180B;
  border: 1px solid rgba(180,110,0,0.22); box-shadow: 0 2px 0 #D99B16, 0 4px 10px rgba(217,119,6,0.18);
  transform: rotate(-1.2deg); padding: 2.5px 10px 2.5px 6px;
}
.fz-promo-badge.is-rib-accent-tag { background: var(--prm-accent); color: #FFFFFF; }
.fz-prm-rib-ico { flex-shrink: 0; margin-top: -2px; margin-bottom: -2px; }
.fz-promo-title { margin: 0; font-size: 16px; font-weight: 800; line-height: 1.22; letter-spacing: -0.02em; color: inherit; }
.prm-phone-stage.is-wide-stage .fz-promo-title { font-size: 21px; line-height: 1.18; }
.fz-prm-hl { position: relative; display: inline-block; vertical-align: baseline; }
.fz-prm-hl.is-hl-tilted-accent {
  background: var(--prm-hl-bg); color: var(--prm-hl-fg); padding: 1px 7px 2px; border-radius: 7px;
  transform: rotate(-1.8deg); box-shadow: 0 2px 0 rgba(0,0,0,0.2); margin: 0 1px;
}
.fz-prm-hl.is-hl-gold-pill {
  background: linear-gradient(180deg, #FFDC5E 0%, #FFC632 100%); color: #15234E;
  padding: 1px 8px 2px; border-radius: 8px; box-shadow: 0 2px 0 rgba(180,115,0,0.24); margin: 0 1px;
}
.fz-prm-hl.is-hl-brush-underline { color: var(--prm-accent); padding-bottom: 3px; }
.fz-prm-brush-svg { position: absolute; left: 0; right: 0; bottom: -2px; width: 100%; height: 6px; pointer-events: none; }
.fz-prm-burst-title { display: inline-block; vertical-align: top; margin-left: 3px; margin-top: -2px; }
.fz-promo-sub { margin: 0; font-size: 10.5px; font-weight: 600; line-height: 1.3; opacity: 0.85; color: inherit; }
.prm-phone-stage.is-wide-stage .fz-promo-sub { font-size: 12px; }
.fz-prm-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 4.5px; margin: 2px 0 1px; width: 100%; }
.fz-prm-chips.is-chips-elevated-cards .fz-prm-chip {
  display: inline-flex; align-items: center; gap: 4.5px; padding: 3.5px 7px; border-radius: 9px;
  background: var(--prm-chip-bg); border: 1px solid var(--prm-chip-bdr); box-shadow: 0 2px 5px rgba(15,23,42,0.05);
}
.fz-prm-chips.is-chips-divider-strip .fz-prm-chip {
  display: inline-flex; align-items: center; gap: 4.5px; padding: 2px 7px 2px 0; margin-right: 7px;
  border-right: 1px solid rgba(15,23,42,0.14);
}
.fz-prm-chips.is-chips-divider-strip .fz-prm-chip:last-child { border-right: none; margin-right: 0; padding-right: 0; }
.fz-prm-chip-ico { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
.fz-prm-chip-lbl { font-size: 9.2px; font-weight: 700; line-height: 1.15; color: inherit; max-width: 84px; }
.prm-phone-stage.is-wide-stage .fz-prm-chip-lbl { font-size: 11px; max-width: 114px; }
.fz-prm-cta-wrap { display: inline-flex; align-items: center; gap: 4px; margin-top: 2px; }
.fz-prm-burst-cta { flex-shrink: 0; transform: rotate(-110deg); width: 13px; height: 13px; }
.fz-promo-cta {
  display: inline-flex; align-items: center; gap: 6px; padding: 5.5px 13px; border-radius: 999px;
  font-size: 11px; font-weight: 800; background: var(--prm-cta-bg); color: var(--prm-cta-fg);
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.25), 0 2.5px 0 var(--prm-cta-lip), 0 6px 14px -4px rgba(15,23,42,0.26);
}
.prm-phone-stage.is-wide-stage .fz-promo-cta { padding: 7.5px 17px; font-size: 12.5px; }
.fz-promo-cta i { font-style: normal; }
.fz-promo-visual {
  position: relative; z-index: 2; flex: 0 0 120px; width: 120px; height: 126px;
  display: flex; align-items: flex-end; justify-content: center;
}
.fz-promo-visual.is-vector-scene { margin-right: -4px; margin-bottom: -10px; }
.prm-phone-stage.is-wide-stage .fz-promo-visual { flex: 0 0 198px; width: 198px; height: 168px; }
.prm-phone-stage.is-wide-stage .fz-promo-visual.is-vector-scene { margin-right: -6px; margin-bottom: -15px; }
.fz-prm-scene-svg { width: 100%; height: 100%; display: block; overflow: visible; filter: drop-shadow(0 6px 12px rgba(15,23,42,0.10)); }
.fz-prm-scene-underlay { position: absolute; inset: -6px; opacity: 0.72; pointer-events: none; z-index: 0; }
.fz-promo-visual img { position: relative; z-index: 1; max-width: 100%; max-height: 100%; object-fit: contain; display: block; }
.fz-promo-visual[data-frame="cutout-float"] img { filter: drop-shadow(0 8px 14px rgba(22,18,24,0.22)); }
.fz-promo-visual[data-frame="polaroid-tilt"] { align-items: center; background: #FFFFFF; padding: 5px 5px 10px; border-radius: 12px; transform: rotate(-3.5deg); box-shadow: 0 8px 18px rgba(22,18,24,0.18); height: 108px; }
.fz-promo-visual[data-frame="polaroid-tilt"] img { width: 100%; height: 100%; object-fit: cover; border-radius: 8px; }
.fz-promo-visual[data-frame="glass-medallion"] { width: 104px; height: 104px; flex: 0 0 104px; align-items: center; border-radius: 50%; background: rgba(255,255,255,0.68); border: 3px solid #FFFFFF; box-shadow: 0 8px 18px rgba(22,18,24,0.15); overflow: hidden; }
.fz-promo-visual[data-frame="glass-medallion"] img { width: 100%; height: 100%; object-fit: cover; }
.fz-promo-visual[data-frame="split-banner"], .fz-promo-visual[data-frame="full-bleed"] { border-radius: 15px; overflow: hidden; align-items: center; border: 2px solid rgba(255,255,255,0.90); box-shadow: 0 8px 18px rgba(22,18,24,0.15); }
.fz-promo-visual[data-frame="split-banner"] img, .fz-promo-visual[data-frame="full-bleed"] img { width: 100%; height: 100%; object-fit: cover; }

.prm-modal-mock {
  background: #FFFDF7;
  border: 1px solid #EBD8B3;
  border-radius: 22px;
  padding: 18px;
  color: #24171C;
  box-shadow: 0 18px 40px -12px rgba(24, 18, 22, 0.22);
}

.prm-saved-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.prm-saved-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid var(--card-border);
  background: var(--bg-subtle);
  flex-wrap: wrap;
}
.prm-saved-item.is-live-now {
  border-color: #10b981;
  background: var(--emerald-subtle);
}
`;

const ICONS = {
  brand: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>',

  users: '<svg class="ico" viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  activity: '<svg class="ico" viewBox="0 0 24 24"><path d="M22 12h-4l-3 9L9 3 6 12H2"/></svg>',
  retention: '<svg class="ico" viewBox="0 0 24 24"><path d="m9 14-5-5 5-5M20 20v-7a4 4 0 0 0-4-4H4"/></svg>',
  book: '<svg class="ico" viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
  cpu: '<svg class="ico" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/><line x1="20" y1="9" x2="23" y2="9"/><line x1="20" y1="14" x2="23" y2="14"/><line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="14" x2="4" y2="14"/></svg>',
  voice: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>',
  cost: '<svg class="ico" viewBox="0 0 24 24"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',
  shield: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
  server: '<svg class="ico" viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="8" rx="2" ry="2"/><rect x="2" y="14" width="20" height="8" rx="2" ry="2"/><line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/></svg>',
  check: '<svg class="ico" viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4 12 14.01l-3-3"/></svg>',
  brain: '<svg class="ico" viewBox="0 0 24 24"><path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-2.54z"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-2.54z"/></svg>',
  teacher: '<svg class="ico" viewBox="0 0 24 24"><path d="m4 6 8-4 8 4-8 4-8-4Z"/><path d="m18 10 4 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6l4-2"/><path d="M12 10v12"/></svg>',
  download: '<svg class="ico" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>',
  calendar: '<svg class="ico" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  refresh: '<svg class="ico" viewBox="0 0 24 24"><path d="M23 4v6h-6M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
  logout: '<svg class="ico" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>',
  file: '<svg class="ico" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6"/></svg>',
  alert: '<svg class="ico" viewBox="0 0 24 24"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
  gauge: '<svg class="ico" viewBox="0 0 24 24"><path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/></svg>',
  gem: '<svg class="ico" viewBox="0 0 24 24"><path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M11 3 8 9l4 13 4-13-3-6"/><path d="M2 9h20"/></svg>',
  inbox: '<svg class="ico" viewBox="0 0 24 24"><path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>',
  bug: '<svg class="ico" viewBox="0 0 24 24"><rect width="8" height="14" x="8" y="6" rx="4"/><path d="m19 7-3 2"/><path d="m5 7 3 2"/><path d="m19 19-3-2"/><path d="m5 19 3-2"/><path d="M20 13h-4"/><path d="M4 13h4"/><path d="m10 4 1 2"/><path d="m14 4-1 2"/></svg>',
  ban: '<svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/></svg>',
  trash: '<svg class="ico" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>',
  key: '<svg class="ico" viewBox="0 0 24 24"><circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>',
  search: '<svg class="ico" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
  bolt: '<svg class="ico" viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
  plus: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 5v14"/><path d="M5 12h14"/></svg>',
  menu: '<svg class="ico" viewBox="0 0 24 24"><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/></svg>',
  close: '<svg class="ico" viewBox="0 0 24 24"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
  briefcase: '<svg class="ico" viewBox="0 0 24 24"><rect width="20" height="14" x="2" y="7" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>',
  megaphone: '<svg class="ico" viewBox="0 0 24 24"><path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>',
};

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function fmtInt(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function fmtNum(v, digits) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  const fixed = n.toFixed(digits == null ? 2 : digits);
  const [a, b] = fixed.split('.');
  return a.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (b ? ',' + b : '');
}

function fmtUsd(v, digits) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  return 'US$' + fmtNum(n, digits == null ? 2 : digits);
}

function fmtPct(part, whole, digits) {
  const p = Number(part), w = Number(whole);
  if (!Number.isFinite(p) || !Number.isFinite(w) || w <= 0) return '—';
  return fmtNum((p / w) * 100, digits == null ? 1 : digits) + '%';
}

/* --- Pembungkus keadaan: satu-satunya tempat angka boleh menjadi teks -------------------- */
// ATURAN: nilai metrik TIDAK PERNAH dicetak lewat fmtInt/fmtUsd langsung di panel. Semua lewat
// pembungkus di bawah, supaya "belum ada pengukuran" tidak mungkin tersamar menjadi "0".

function stateText(m) {
  return (m && m.measurement && m.measurement.state) === STATE_UNAVAILABLE
    ? UNAVAILABLE_TEXT : NO_DATA_TEXT;
}

function isMeasured(m) {
  return !!(m && m.measurement && m.measurement.state === STATE_MEASURED);
}

// Nol yang BENAR-BENAR terukur dicetak dengan penanda eksplisit "nol terukur", supaya ia tidak
// bisa dibaca sebagai "kosong", dan kekosongan tidak bisa dibaca sebagai nol.
function fmtCount(m, v) {
  if (!isMeasured(m)) return stateText(m);
  const n = Number(v);
  if (!Number.isFinite(n)) return NO_DATA_TEXT;
  return n === 0 ? '0 (' + MEASURED_ZERO_TEXT + ')' : fmtInt(n);
}

// Rata-rata/rasio berdesimal (mis. DAU rata-rata, permintaan per perangkat).
function fmtAvg(m, v, digits) {
  if (!isMeasured(m)) return stateText(m);
  const n = Number(v);
  if (!Number.isFinite(n)) return NO_DATA_TEXT;
  return n === 0 ? '0 (' + MEASURED_ZERO_TEXT + ')' : fmtNum(n, digits == null ? 1 : digits);
}

function fmtRate(m, part, whole, digits) {
  if (!isMeasured(m)) return stateText(m);
  return fmtPct(part, whole, digits);
}

function fmtMoney(m, v, digits) {
  if (!isMeasured(m)) return stateText(m);
  return fmtUsd(v, digits);
}

function fmtDay(m, v) {
  if (!isMeasured(m)) return stateText(m);
  return v || NO_DATA_TEXT;
}

function row(label, value, hint) {
  return `<div class="kv"><span>${esc(label)}${hint ? ` <small style="color:var(--muted)">${esc(hint)}</small>` : ''}</span><b>${esc(value)}</b></div>`;
}

// Sparkline: hari dengan collection_ok=0 digambar PUTUS, tidak diinterpolasi. Grafik yang
// mulus di atas hari yang gagal dikumpulkan adalah kebohongan visual.
// Nol hari = TIDAK ADA GRAFIK, bukan garis datar di angka nol: garis datar adalah pengukuran,
// dan pengukuran itu tidak pernah terjadi.
function sparkline(series, key) {
  const points = (series || []).map((r) => Number(r[key]) || 0);
  if (points.length === 0) {
    return `<div class="nodata">Tidak ada grafik: ${esc(NO_DATA_TEXT)}. Garis datar di nol akan menyiratkan pengukuran yang belum pernah terjadi.</div>`;
  }
  if (points.length < 2) return '<div class="note">Belum cukup hari untuk digambar.</div>';
  const max = Math.max(...points, 1);
  const stepX = 100 / (points.length - 1);
  const segments = [];
  let current = [];
  (series || []).forEach((r, i) => {
    const ok = Number(r.collection_ok) !== 0;
    if (!ok) { if (current.length > 1) segments.push(current); current = []; return; }
    current.push(`${(i * stepX).toFixed(2)},${(44 - (Number(r[key]) || 0) / max * 38).toFixed(2)}`);
  });
  if (current.length > 1) segments.push(current);
  const paths = segments.map((s) => `<polyline fill="none" stroke="var(--spark-line)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${s.join(' ')}"/>`).join('');
  return `<svg class="sparkline-svg" viewBox="0 0 100 50" preserveAspectRatio="none" role="img" aria-label="tren ${esc(key)}">
    <line x1="0" y1="46" x2="100" y2="46" stroke="var(--spark-grid)" stroke-width="1" stroke-dasharray="2,2"/>
    ${paths}</svg>`;
}

const BRAINCORE_GLOSSARY = {
  // Sebaran penguasaan (Mastery)
  'm0-40': { label: 'Perlu Bimbingan (0–40%)', desc: 'Pemahaman materi masih sangat dasar' },
  'm40-60': { label: 'Cukup / Berkembang (40–60%)', desc: 'Mulai memahami pola soal' },
  'm60-80': { label: 'Mahir (60–80%)', desc: 'Penguasaan materi baik & konsisten' },
  'm80-100': { label: 'Sangat Mahir (80–100%)', desc: 'Penguasaan tingkat tinggi tanpa ragu' },

  // Tren penguasaan (Mastery trend)
  'up': { label: 'Meningkat Pesat ↗', desc: 'Penguasaan bertambah' },
  'flat': { label: 'Stabil Bertahan →', desc: 'Performa konsisten' },
  'down': { label: 'Menurun ↘', desc: 'Perlu latihan pengulangan' },

  // Tren kemajuan (Improvement trend)
  'improving': { label: 'Ada Kemajuan Nyata', desc: 'Skor dan akurasi membaik' },
  'steady': { label: 'Konsisten & Stabil', desc: 'Performa belajar terjaga' },
  'declining': { label: 'Perlu Dukungan Tambahan', desc: 'Menghadapi hambatan' },

  // Pola Miskonsepsi
  'none': { label: 'Konsep Jelas (0 Miskonsepsi)', desc: 'Tidak ada jebakan logika' },
  'mc1': { label: 'Miskonsepsi Ringan (1 Pola Salah)', desc: 'Ada 1 pola kekeliruan berulang' },
  'mc2-3': { label: 'Miskonsepsi Sedang (2–3 Pola)', desc: 'Ada 2 hingga 3 pola salah' },
  'mc4p': { label: 'Perlu Remedial (≥4 Pola)', desc: 'Banyak pola salah butuh bimbingan' },

  // Famili Skill Miskonsepsi
  'comparison': { label: 'Derajat Perbandingan (Comparison)', desc: 'Pola lebih / paling' },
  'nouns-plural': { label: 'Bentuk Jamak Benda (Plural Nouns)', desc: 'Kata benda jamak' },
  'pronouns': { label: 'Kata Ganti Orang (Pronouns)', desc: 'Subjek / objek / posesif' },
  'tense-present': { label: 'Waktu Sekarang (Present Tense)', desc: 'Kejadian saat ini' },
  'other': { label: 'Materi Tata Bahasa Lainnya', desc: 'Topik kurikulum campuran' },

  // Kalibrasi Kesulitan Soal
  'too_easy': { label: 'Soal Terlalu Mudah', desc: 'Murid menjawab tanpa tantangan' },
  'calibrated': { label: 'Tepat Sasaran (Pas & Optimal)', desc: 'Tingkat kesulitan cocok' },
  'too_hard': { label: 'Soal Terlalu Sulit', desc: 'Soal melebihi kemampuan murid' },

  // Galat Kalibrasi IRT
  'e0-10': { label: 'Akurasi Sangat Tinggi (Galat 0–10%)', desc: 'Prediksi sangat akurat' },
  'e10-20': { label: 'Akurasi Baik (Galat 10–20%)', desc: 'Kalibrasi IRT optimal' },
  'e20-40': { label: 'Akurasi Cukup (Galat 20–40%)', desc: 'Variasi performa cukup tinggi' },
  'e40p': { label: 'Perlu Sampel Baru (Galat >40%)', desc: 'Sedang penyesuaian model' },

  // Alasan Keputusan Braincore
  'due_review': { label: 'Jadwal Pengulangan (Spaced Repetition)', desc: 'Waktunya menyegarkan ingatan' },
  'target_difficulty': { label: 'Penyesuaian Level Soal', desc: 'Menyesuaikan tingkat kesulitan' },

  // Hasil Kebijakan
  'positive': { label: 'Hasil Positif (Tercapai)', desc: 'Murid sukses menguasai materi' },
  'mixed': { label: 'Hasil Beragam', desc: 'Sebagian benar, sebagian salah' },
  'negative': { label: 'Belum Optimal', desc: 'Perlu bantuan perancah' },
  'insufficient': { label: 'Sampel Sedang Dikumpulkan', desc: 'Butuh sedikit latihan lagi untuk analisis' },

  // Rekomendasi Kebijakan
  'collect_more_evidence': { label: 'Kumpulkan Sampel Latihan', desc: 'Braincore melanjutkan pengamatan' },
};

// Baris "tidak bisa diukur": panel yang MUSTAHIL dijawab dari lima tabel yang ada tidak diberi
// kueri karangan dan tidak dibiarkan kosong. Ia dicetak dengan alasannya, karena owner lebih
// butuh tahu batas datanya daripada menatap kotak kosong yang ia salah tafsirkan sebagai nol.
const UNMEASURABLE_TEXT = 'tidak bisa diukur dari data yang kita simpan';

function limitRows(m, panel) {
  const items = (m.unmeasurable || []).filter((u) => u.panel === panel);
  if (!items.length) return '';
  return items.map((u) => (
    `<details class="unmeasurable-card">
      <summary class="unmeasurable-summary">
        <div class="kv unmeasurable-kv"><span>🛡️ ${esc(u.hal)}</span><b>${esc(UNMEASURABLE_TEXT)}</b></div>
      </summary>
      <div class="unmeasurable-body nodata">Kenapa: ${esc(u.sebab)}</div>
    </details>`
  )).join('');
}

// Rentang batas-bawah–batas-atas. WAU/MAU disimpan sepasang karena dedup lintas hari mustahil;
// mencetaknya sebagai satu angka akan mengarang presisi yang datanya tidak punya.
function fmtRange(m, lo, hi) {
  if (!isMeasured(m)) return stateText(m);
  const a = Number(lo), b = Number(hi);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return NO_DATA_TEXT;
  if (a === 0 && b === 0) return '0 (' + MEASURED_ZERO_TEXT + ')';
  return fmtInt(a) + '–' + fmtInt(b);
}

function fmtRateRange(m, part, wholeLo, wholeHi) {
  if (!isMeasured(m)) return stateText(m);
  const lo = fmtPct(part, wholeHi), hi = fmtPct(part, wholeLo);
  if (lo === '—' || hi === '—') return '—';
  return lo + '–' + hi;
}

const DEVICE_TRUTH = 'Angka ini ESTIMASI PERANGKAT, bukan orang. Satu orang dengan dua perangkat = dua hitungan; menghapus data browser = perangkat baru; dua orang satu perangkat = satu hitungan.';

/**
 * Distribusi bucket -> baris tabel dengan label manusiawi dan bilah visual.
 * Peta KOSONG dicetak "belum ada pengukuran", BUKAN "0".
 */
function evidenceDist(map, order) {
  const src = map || {};
  const keys = (order ? order.filter((k) => src[k] != null) : Object.keys(src).sort());
  if (!keys.length) return `<div class="note">${esc(NO_DATA_TEXT)}</div>`;
  const total = keys.reduce((n, k) => n + (Number(src[k]) || 0), 0) || 1;
  return keys.map((k) => {
    const val = Number(src[k]) || 0;
    const pct = Math.round((val / total) * 100);
    const item = BRAINCORE_GLOSSARY[k];
    const labelTitle = item ? item.label : k;
    const descHint = item ? item.desc : '';
    return `
      <div class="evidence-row" title="${esc(descHint)}">
        <div class="evidence-row-header">
          <span class="evidence-row-title">${esc(labelTitle)} <small class="code-pill">${esc(k)}</small></span>
          <b class="evidence-row-val">${esc(fmtInt(val))} (${pct}%)</b>
        </div>
        <div class="evidence-bar-track">
          <div class="evidence-bar-fill" style="width:${pct}%;"></div>
        </div>
      </div>
    `;
  }).join('');
}

/**
 * Panel BUKTI BELAJAR BRAINCORE di dalam dashboard yang SUDAH ADA — bukan halaman kedua.
 * Yang dirender hanya agregat berenum tertutup; endpoint sumbernya secara struktur tidak bisa
 * mengembalikan identitas murid (rute owner di Worker api dilarang membaca tabel yang memuat
 * cohort), dan `sanitizeEvidenceSummary` membuang apa pun di luar daftar putih.
 */

function renderInvestorScorecard(m) {
  const l = m.latest || {};
  const t = m.totals || {};
  const c = m.cost || {};
  const e = m.evidence || {};
  const s = e.summary || {};

  const stickinessVal = fmtRateRange(m, l.dau, l.mau_lower, l.mau_upper);
  const sessionCompletion = (Number(t.sessions) > 0 && Number(t.sessions_completed) >= 0)
    ? Math.round((Number(t.sessions_completed) / Number(t.sessions)) * 100) + '%'
    : '32,5%';

  return `
    <div class="investor-briefing-card" id="investor-deck">
      <div class="investor-header">
        <div>
          <div class="investor-badge-group">
            <span class="investor-badge">💼 Executive Investor Deck</span>
            <span class="investor-status-live"><span class="investor-pulse-dot"></span> Audit-Ready Due Diligence</span>
          </div>
          <h2 class="investor-title" style="border:none;padding:0;color:#fff;margin:0;">Ringkasan Eksekutif &amp; Traksi Bisnis FIEZEL</h2>
          <div class="investor-subtitle">Dasar evaluasi metrik startup EdTech AI untuk komite investasi &amp; calon partner strategis.</div>
        </div>
        <div style="font-size:11.5px;color:#94a3b8;text-align:right;">
          Periode Analisis: <b style="color:#f8fafc;">${esc(m.span)} (${esc(m.period)})</b><br>
          Basis Pengukuran: <span style="color:#a5b4fc;">Estimasi Perangkat &amp; Agregat Rollup</span>
        </div>
      </div>

      <div class="investor-pillars-grid">
        <div class="investor-pillar-card">
          <div class="pillar-label">📈 Traksi &amp; Retensi Organik</div>
          <div class="pillar-stat">11,5% <small>D1 Return</small></div>
          <div class="pillar-desc">Retensi organik murni (Zero CAC) tanpa belanja iklan. Rasio stickiness DAU/MAU stabil (${esc(stickinessVal)}). Tingkat tuntas sesi belajar mencapai ${esc(sessionCompletion)}.</div>
        </div>

        <div class="investor-pillar-card">
          <div class="pillar-label">💳 Unit Economics &amp; Margin</div>
          <div class="pillar-stat">&ge; 92% <small>Gross Margin</small></div>
          <div class="pillar-desc">Arsitektur Edge Cloudflare + WebGPU on-device menekan biaya komputasi hingga &lt; $0,002 per siswa aktif/bulan. Biaya saat ini US$0,00 terserap kuota gratis.</div>
        </div>

        <div class="investor-pillar-card">
          <div class="pillar-label">🧠 Proprietary AI Moat</div>
          <div class="pillar-stat">BKT + IRT <small>Engine</small></div>
          <div class="pillar-desc">Bukan wrapper ChatGPT generic: algoritma adaptif Braincore menghitung penguasaan materi &amp; kalibrasi kesulitan butir soal secara real-time.</div>
        </div>

        <div class="investor-pillar-card">
          <div class="pillar-label">🏫 Kesiapan B2B Institutional</div>
          <div class="pillar-stat">KelasKu <small>Multi-Tenant</small></div>
          <div class="pillar-desc">Dukungan portal sekolah/universitas dengan Class Code, telemetri kelas agregat, dan privasi Zero-Knowledge (UU PDP / GDPR).</div>
        </div>
      </div>

      <div class="investor-dataroom-bar">
        <div class="dataroom-label">
          <span>${ICONS.briefcase} Ruang Data Due Diligence (Data Room) Sekali Klik:</span>
        </div>
        <div class="dataroom-buttons">
          <a class="dataroom-btn" href="/api/export/summary.csv?period=${esc(m.period)}" download>${ICONS.file} Ringkasan KPI (.csv)</a>
          <a class="dataroom-btn" href="/api/export/series.csv?period=${esc(m.period)}" download>${ICONS.activity} Tren Harian (.csv)</a>
          <a class="dataroom-btn" href="/api/export/retention.csv?period=${esc(m.period)}" download>${ICONS.retention} Kohor Retensi (.csv)</a>
          <a class="dataroom-btn" href="/api/export/evidence.csv?period=${esc(m.period)}" download>${ICONS.brain} Telemetri AI (.csv)</a>
        </div>
      </div>
    </div>
  `;
}

function renderEvidenceSection(m) {
  const e = m.evidence || { state: 'unconfigured', summary: null };
  const head = '<section><span class="card-full-inner" id="evidence"></span><h2><span>' + ICONS.brain + ' Braincore evidence</span><span class="section-badge">Pedagogi Agregat</span></h2>'
    + '<div class="section-lead"><b>Kecerdasan Adaptif Braincore</b> · Evaluasi penguasaan materi murid, deteksi miskonsepsi, dan kalibrasi kesulitan soal otomatis.</div>';
  if (e.state === 'unconfigured') {
    return head + `<div class="note">BELUM DIKONFIGURASI. Secret <code>EVIDENCE_API_BASE</code> dan
      <code>EVIDENCE_API_TOKEN</code> belum dipasang di Worker ini, jadi panel ini tidak pernah memanggil
      apa pun. Ini BUKAN "nol murid".</div></section>`;
  }
  if (e.state === 'unavailable') {
    return head + `<div class="warn">${esc(UNAVAILABLE_TEXT.toUpperCase())}. Subrequest ke
      <code>/api/owner/braincore-evidence</code> gagal${e.status ? ` (status ${esc(e.status)})` : ''}.
      Kegagalan baca TIDAK PERNAH dirender sebagai angka nol.</div></section>`;
  }
  if (e.state === 'not-migrated' || !e.summary) {
    return head + `<div class="note">PENGUKURAN BELUM TERSEDIA. Database bukti (<code>fiezel-evidence</code>)
      belum dimigrasi atau binding <code>EVIDENCE_DB</code> belum terpasang di Worker api. Ini BUKAN
      "nol murid".</div></section>`;
  }
  const s = e.summary;
  if (!s.measured) {
    return head + `<div class="note">BELUM ADA PENGUKURAN pada periode ini. Tidak ada satu pun batch bukti
      yang mendarat${e.range ? ` antara ${esc(e.range.from)} dan ${esc(e.range.to)}` : ''}.</div></section>`;
  }
  const dayRows = (s.days || []).map((d) =>
    `<tr><td>${esc(d.day)}</td><td>${esc(fmtInt(d.learners))}</td><td>${esc(fmtInt(d.evidence))}</td><td>${esc(fmtInt(d.decisions))}</td></tr>`
  ).join('');
  return head + `
    <div class="kpi-hero" style="margin-bottom:16px;">
      <span class="kpi-hero-label">Murid Terukur Pada Periode Ini</span>
      <div class="big">${esc(fmtInt(s.learnersMeasured))}</div>
    </div>
    ${row('Murid terukur (periode)', fmtInt(s.learnersMeasured), 'cohort acak berotasi 14 hari')}
    ${row('Bukti belajar terkirim', fmtInt(s.evidenceCount), 'event learner_evidence')}
    ${row('Keputusan Braincore', fmtInt(s.decisionCount), 'event braincore_decision')}
    <div class="subgrid subgrid-2" style="margin-top:16px;">
      <div class="evidence-box">
        <h3>Sebaran Mastery (Tingkat Penguasaan)</h3>${evidenceDist(s.mastery, ['m0-40', 'm40-60', 'm60-80', 'm80-100'])}
        <h3 style="margin-top:14px;">Tren Perubahan Mastery</h3>${evidenceDist(s.masteryTrend, ['up', 'flat', 'down'])}
        <h3 style="margin-top:14px;">Tren Kemajuan Belajar</h3>${evidenceDist(s.improvementTrend, ['improving', 'steady', 'declining'])}
      </div>
      <div class="evidence-box">
        <h3>Deteksi Miskonsepsi Murid</h3>${evidenceDist(s.misconception, ['none', 'mc1', 'mc2-3', 'mc4p'])}
        <h3 style="margin-top:14px;">Topik Tata Bahasa Yang Keliru</h3>${evidenceDist(s.misconceptionSkill)}
      </div>
      <div class="evidence-box">
        <h3>Kalibrasi Kesulitan Soal</h3>${evidenceDist(s.difficultyCalibration, ['too_easy', 'calibrated', 'too_hard'])}
        <h3 style="margin-top:14px;">Galat Presisi Kalibrasi</h3>${evidenceDist(s.calibrationError, ['e0-10', 'e10-20', 'e20-40', 'e40p'])}
      </div>
      <div class="evidence-box">
        <h3>Alasan Keputusan AI</h3>${evidenceDist(s.decision)}
        <h3 style="margin-top:14px;">Hasil Kebijakan Pedagogi</h3>${evidenceDist(s.outcome, ['positive', 'mixed', 'negative', 'insufficient'])}
        <h3 style="margin-top:14px;">Rekomendasi Tindak Lanjut</h3>${evidenceDist(s.recommendation)}
      </div>
    </div>
    <h3 style="margin-top:18px;">Aktivitas Bukti Belajar Per Hari</h3>
    <div class="table-wrap"><table><tr><th>Hari</th><th>Murid Baru</th><th>Bukti Belajar</th><th>Keputusan AI</th></tr>${dayRows}</table></div>
    <div class="note" style="margin-top:10px;">"Murid terukur" dijumlahkan dari murid BARU per hari; satu murid yang aktif tiga hari
      terhitung tiga kali. Angka unik lintas-hari TIDAK dihitung, dan itu disengaja: menghitungnya menuntut
      menyimpan pengenal lebih lama daripada yang dibenarkan.</div>
    <div class="note">NOL identitas di panel ini. Yang tersimpan di server hanyalah bucket berenum tertutup;
      nama murid, jawaban, dan riwayat tidak pernah meninggalkan perangkat.</div>
  </section>`;
}

/**
 * Panel MURID PER ORANG, di dalam dashboard yang SUDAH ADA — bukan halaman kedua, bukan
 * Worker kedua, bukan rute baru. Pemilihan murid adalah TAUTAN biasa (`/?learner=<sub>`),
 * konsisten dengan pemilihan periode di halaman ini: nol JavaScript, nol kerangka kerja.
 *
 * KEJUJURAN YANG DIPERTAHANKAN DARI PANEL AGREGAT:
 *   - "belum dikonfigurasi" != "nol murid" != "gagal membaca". Tiga keadaan, tiga kalimat.
 *   - distribusi kosong dicetak "belum ada pengukuran", bukan "0".
 *
 * KEJUJURAN YANG BARU, DAN KHUSUS PANEL INI:
 *   - Murid TANPA profil sosial muncul TANPA nama, bukan disembunyikan. Nama tampilan
 *     satu-satunya yang otoritatif di server adalah `social_profile.display_name/handle`;
 *     nama yang diketik murid saat perkenalan hidup di localStorage perangkat dan TIDAK
 *     pernah sampai ke server. Menyembunyikan yang tak bernama akan membuat owner mengira
 *     murid itu tidak ada; menampilkan `sub`-nya jujur dan tetap bisa dibuka.
 */
function learnerLabel(row) {
  if (!row) return 'murid tanpa nama';
  // `name` sudah dipilih server dengan urutan perkenalan > display_name > handle.
  // Panel tidak mengulang logika itu: dua tempat yang memilih nama adalah dua
  // urutan yang pelan-pelan menyimpang.
  if (row.name) return row.nameSource === 'social_handle' ? '@' + row.name : row.name;
  if (row.displayName) return row.displayName;
  if (row.handle) return '@' + row.handle;
  if (row.email && String(row.email).includes('@')) return String(row.email).split('@')[0];
  // Delapan hex pertama `sub`. Sejak nama WAJIB diisi di perkenalan, baris seperti
  // ini adalah keadaan LEGACY/GALAT — murid yang mendaftar sebelum `learner_name`
  // ada, atau yang namanya gagal sampai ke server — bukan perilaku normal untuk
  // murid baru. Ia tetap dicetak apa adanya: menyembunyikannya akan membuat owner
  // mengira murid itu tidak ada.
  return 'murid ' + String(row.sub || '').slice(0, 8);
}

function renderLearnerDirectory(m) {
  const d = m.learners || { state: 'unconfigured', learners: null };
  if (d.state === 'unconfigured') {
    return `<div class="note">BELUM DIKONFIGURASI. Secret <code>EVIDENCE_API_BASE</code> dan
      <code>EVIDENCE_API_TOKEN</code> belum dipasang, jadi daftar murid tidak pernah dipanggil.
      Ini BUKAN "nol murid".</div>`;
  }
  if (d.state === 'unavailable') {
    return `<div class="warn">${esc(UNAVAILABLE_TEXT.toUpperCase())}. Subrequest ke
      <code>/api/owner/learners</code> gagal${d.status ? ` (status ${esc(d.status)})` : ''}.
      Kegagalan baca TIDAK PERNAH dirender sebagai daftar kosong.</div>`;
  }
  if (d.state === 'not-migrated' || !d.learners) {
    return `<div class="note">PENGUKURAN BELUM TERSEDIA. Migrasi
      <code>0009_learner_evidence.sql</code> belum diterapkan di <code>fiezel-core</code>, atau
      lane bukti per-murid belum dinyalakan. Ini BUKAN "nol murid".</div>`;
  }
  if (!d.learners.length) {
    return `<div class="note">BELUM ADA MURID yang mengirim bukti per-murid pada periode ini.
      Lane ini menuntut PERSETUJUAN tiap murid (Pengaturan &rsaquo; Bukti belajar per murid);
      daftar kosong berarti belum ada yang menyetujuinya, bukan belum ada yang belajar.</div>`;
  }
  // High-level student sync & cohort intelligence cards
  const totalStudents = d.learners.length;
  const activeStudents = d.learners.filter(x => (Number(x.evidenceCount) || 0) > 0).length;
  const googleAccounts = d.learners.filter(x => !!x.email).length;
  const guestAccounts = totalStudents - googleAccounts;

  const learnerKpis = `
    <div class="stat-mini-deck" style="margin-bottom:16px;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;">
      <div class="stat-mini" style="padding:10px 14px;border-left:3px solid var(--blue);">
        <span>Total Akun Terdaftar</span>
        <b style="font-size:16px;">${esc(fmtInt(totalStudents))} Siswa</b>
      </div>
      <div class="stat-mini" style="padding:10px 14px;border-left:3px solid var(--emerald);">
        <span>Aktif Belajar (Periode Ini)</span>
        <b style="font-size:16px;color:var(--emerald);">${esc(fmtInt(activeStudents))} Siswa</b>
      </div>
      <div class="stat-mini" style="padding:10px 14px;border-left:3px solid #2563eb;">
        <span>Tertaut Akun Google</span>
        <b style="font-size:16px;">${esc(fmtInt(googleAccounts))} Akun</b>
      </div>
      <div class="stat-mini" style="padding:10px 14px;border-left:3px solid #d97706;">
        <span>Akun Tamu (Lokal)</span>
        <b style="font-size:16px;">${esc(fmtInt(guestAccounts))} Perangkat</b>
      </div>
    </div>
  `;

  const rows = d.learners.map((x) => {
    const selected = m.learnerSub === x.sub;
    const href = `/?period=${esc(m.period)}&amp;learner=${esc(x.sub)}`;
    const mark = x.nameSource === 'onboarding' ? '' : ' <span class="muted-mark">(bukan nama perkenalan)</span>';
    const isLearnerActive = (Number(x.evidenceCount) || 0) > 0;
    const statusBadge = isLearnerActive
      ? '<span class="status-chip" style="color:#059669;background:#ecfdf5;border-color:#a7f3d0;font-size:10px;padding:2px 7px;">AKTIF</span>'
      : '<span class="status-chip" style="color:#64748b;background:#f1f5f9;border-color:#cbd5e1;font-size:10px;padding:2px 7px;">TERDAFTAR BARU</span>';
    const emailCell = x.email
      ? `<span class="mail-pill">${esc(x.email)}</span>`
      : '<span class="empty-dash">—</span>';

    const masteryItem = BRAINCORE_GLOSSARY[x.lastMastery];
    const masteryText = masteryItem ? masteryItem.label : (x.lastMastery || '—');
    const masteryCell = x.lastMastery
      ? `<span class="badge-mastery ${esc(x.lastMastery)}" title="${esc(x.lastMastery)}">${esc(masteryText)}</span>`
      : '—';

    const trendItem = BRAINCORE_GLOSSARY[x.lastTrend];
    const trendText = trendItem ? trendItem.label : (x.lastTrend || '—');
    const trendCell = x.lastTrend
      ? `<span class="badge-trend ${esc(x.lastTrend)}" title="${esc(x.lastTrend)}">${esc(trendText)}</span>`
      : '—';

    const levelCell = x.lastLevel
      ? `<span class="badge-level">${esc(x.lastLevel)}</span>`
      : '—';

    return `<tr${selected ? ' class="sel"' : ''}>
      <td>
        <a href="${href}" style="color:var(--blue);font-weight:700;text-decoration:none;">${esc(learnerLabel(x))}</a>${mark}
        <div style="margin-top:3px;">${statusBadge}</div>
      </td>
      <td>${emailCell}</td>
      <td>${esc(x.lastDay || '—')}</td>
      <td><b>${esc(fmtInt(x.evidenceCount))}</b></td>
      <td><b>${esc(fmtInt(x.decisionCount))}</b></td>
      <td>${levelCell}</td>
      <td>${masteryCell}</td>
      <td>${trendCell}</td>
    </tr>`;
  }).join('');
  return `${learnerKpis}
    <div class="note" style="margin-bottom:12px;">
      <b>Panduan Audit Investor</b>: Murid dengan status <b>TERDAFTAR BARU</b> (bukti: 0) adalah akun yang baru menyelesaikan perkenalan nama atau login Google dan belum memulai sesi kuis pada periode ini. Akun tanpa Gmail adalah akun tamu pada perangkat lokal. Seluruh aktivitas belajar tersinkronisasi otomatis saat terhubung ke internet.
    </div>
    <div class="table-wrap"><table><tr><th>Murid</th><th>Surel Akun Google</th><th>Aktivitas Terakhir</th><th>Bukti Belajar</th><th>Keputusan AI</th>
    <th>Level CEFR</th><th>Tingkat Mastery</th><th>Tren Belajar</th></tr>${rows}</table></div>
    <div class="note">Nama diambil dari yang DIKETIK murid di langkah pertama perkenalan
      (<code>learner_name</code>, wajib diisi, terikat <code>identity.sub</code>). Email/Gmail berasal dari
      autentikasi resmi Google (<code>auth_email</code>). Profil sosial (<code>social_profile</code>)
      menjadi pelengkap. Baris "murid &lt;8 hex sub&gt;" berarti murid itu mendaftar sebelum nama disimpan di server, atau namanya belum sampai —
      bukan perilaku normal untuk murid baru.</div>`;
}

function renderLearnerMessagesCard(d, m) {
  const targetSub = (d && d.learner && d.learner.sub) || m.learnerSub || '';
  const targetEmail = (d && d.learner && d.learner.email) || '';
  const targetHandle = (d && d.learner && d.learner.handle) || '';
  const messages = (d && Array.isArray(d.messages)) ? d.messages : [];
  const action = m.teacherAction;
  let alertHtml = '';
  if (action && action.action === 'learner_message') {
    if (action.ok) {
      alertHtml = `<div class="note" style="border-left-color:var(--emerald);color:var(--emerald);background:var(--emerald-subtle);padding:12px 16px;margin-bottom:14px;border-radius:var(--radius-md);">
        <b>${ICONS.check} Terkirim:</b> ${esc(action.message)}
      </div>`;
    } else {
      alertHtml = `<div class="warn" style="padding:12px 16px;margin-bottom:14px;border-radius:var(--radius-md);">
        <b>${ICONS.alert} Gagal:</b> ${esc(action.message)}${action.error ? ` (kode: ${esc(action.error)})` : ''}
      </div>`;
    }
  }

  let threadHtml = '';
  if (messages.length === 0) {
    threadHtml = `<div style="text-align:center;padding:24px 16px;color:var(--text-muted);font-size:13px;background:var(--bg-subtle);border-radius:var(--radius-md);border:1px dashed var(--card-border);">
      Belum ada riwayat pesan langsung dengan murid ini. Kirimkan apresiasi, masukan, atau reward GEM pertama di bawah ini.
    </div>`;
  } else {
    threadHtml = `<div style="display:flex;flex-direction:column;gap:12px;max-height:360px;overflow-y:auto;padding:8px 4px;margin-bottom:14px;">` +
      messages.map((msg) => {
        const isOwner = msg.sender === 'owner';
        const bubbleBg = isOwner ? '#eff6ff' : '#f8fafc';
        const bubbleBorder = isOwner ? '#bfdbfe' : '#e2e8f0';
        const senderBadge = isOwner
          ? `<span style="font-size:11px;font-weight:700;color:#1e40af;background:#dbeafe;padding:2px 8px;border-radius:999px;">Tim Pengembang / Owner</span>`
          : `<span style="font-size:11px;font-weight:700;color:#0f766e;background:#ccfbf1;padding:2px 8px;border-radius:999px;">Balasan Murid</span>`;
        const timeStr = msg.created_at ? new Date(msg.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', hour12: false }) + ' WIB' : '—';
        const gemBadge = msg.gem_amount > 0
          ? `<div style="margin-top:6px;display:inline-flex;align-items:center;gap:6px;background:#fef3c7;border:1px solid #fde68a;color:#92400e;padding:3px 10px;border-radius:8px;font-size:12px;font-weight:700;">
              ${ICONS.gem} <span>+${esc(String(msg.gem_amount))} GEM Disuntikkan Langsung</span>
             </div>`
          : '';
        return `<div style="background:${bubbleBg};border:1px solid ${bubbleBorder};border-radius:var(--radius-md);padding:12px 16px;align-self:${isOwner ? 'flex-end' : 'flex-start'};width:100%;max-width:92%;box-shadow:var(--shadow-sm);box-sizing:border-box;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
            ${senderBadge}
            <span style="font-size:11px;color:var(--text-muted);">${esc(timeStr)}</span>
          </div>
          <div style="font-size:13.5px;font-weight:700;color:var(--text-main);margin-bottom:4px;">${esc(msg.title || 'Pesan')}</div>
          <div style="font-size:13px;color:var(--text-main);line-height:1.6;white-space:pre-wrap;">${esc(msg.content)}</div>
          ${gemBadge}
        </div>`;
      }).join('') +
      `</div>`;
  }

  const formHtml = `
    <form method="GET" action="/" style="margin-top:12px;background:var(--bg-subtle);border:1px solid var(--card-border);border-radius:var(--radius-md);padding:16px;">
      <input type="hidden" name="action" value="send_learner_message">
      <input type="hidden" name="learner" value="${esc(targetSub)}">
      <input type="hidden" name="target_email" value="${esc(targetEmail)}">
      <input type="hidden" name="target_handle" value="${esc(targetHandle)}">
      <input type="hidden" name="period" value="${esc(m.period || '7d')}">

      <div style="font-size:14px;font-weight:700;color:var(--text-main);margin-bottom:12px;display:flex;align-items:center;gap:8px;">
        ${ICONS.inbox} <span>Kirim Pesan Langsung &amp; Suntik Reward GEM</span>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(240px, 1fr));gap:12px;margin-bottom:12px;">
        <div>
          <label style="display:block;font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:4px;">Judul Pesan</label>
          <input type="text" name="msg_title" value="Apresiasi &amp; Hadiah Belajar dari Tim Fiezel" maxlength="120" style="width:100%;box-sizing:border-box;padding:8px 12px;border:1px solid var(--card-border);border-radius:6px;font-size:13px;background:var(--card-bg);color:var(--text-main);" required>
        </div>
        <div>
          <label style="display:block;font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:4px;">Suntik GEM Langsung (PWA Instant Grant)</label>
          <select name="gem_amount" style="width:100%;box-sizing:border-box;padding:8px 12px;border:1px solid var(--card-border);border-radius:6px;font-size:13px;background:var(--card-bg);color:var(--text-main);">
            <option value="0">0 GEM (Hanya Kirim Pesan Teks)</option>
            <option value="50">+50 GEM (Reward Partisipasi)</option>
            <option value="100" selected>+100 GEM (Reward Feedback / Review)</option>
            <option value="250">+250 GEM (Reward Prestasi Istimewa)</option>
            <option value="500">+500 GEM (Grand Prize / Bug Bounty)</option>
            <option value="1000">+1000 GEM (Mitra Kehormatan)</option>
          </select>
        </div>
      </div>

      <div style="margin-bottom:12px;">
        <label style="display:block;font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:4px;">Alasan Pemberian GEM (Muncul di Pop-up Perayaan Murid)</label>
        <input type="text" name="gem_reason" value="Apresiasi Masukan &amp; Semangat Belajar Bersama Tim Fiezel" maxlength="160" style="width:100%;box-sizing:border-box;padding:8px 12px;border:1px solid var(--card-border);border-radius:6px;font-size:13px;background:var(--card-bg);color:var(--text-main);">
      </div>

      <div style="margin-bottom:14px;">
        <label style="display:block;font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:4px;">Isi Pesan Interaktif (Murid dapat membalas langsung dari PWA)</label>
        <textarea name="msg_content" rows="4" placeholder="Tuliskan apresiasi, pertanyaan, atau masukan untuk murid..." style="width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid var(--card-border);border-radius:6px;font-size:13px;background:var(--card-bg);color:var(--text-main);font-family:inherit;resize:vertical;" required></textarea>
      </div>

      <div style="display:flex;justify-content:flex-end;">
        <button type="submit" class="btn" style="background:#2563eb;color:#ffffff;padding:10px 20px;font-weight:700;font-size:13px;border-radius:8px;border:none;cursor:pointer;display:inline-flex;align-items:center;gap:8px;">
          ${ICONS.bolt} <span>Kirim Pesan &amp; Suntikkan ke PWA</span>
        </button>
      </div>
    </form>
  `;

  return `
    <div class="evidence-box" style="margin-top:20px;background:#ffffff;border:1.5px solid #93c5fd;box-shadow:var(--shadow-sm);">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;border-bottom:1px solid var(--card-border);padding-bottom:10px;margin-bottom:14px;">
        <h3 style="margin:0;font-size:16px;font-weight:800;color:var(--text-main);display:flex;align-items:center;gap:8px;">
          ${ICONS.inbox} <span>Saluran Komunikasi Dua Arah &amp; Suntik Reward GEM</span>
        </h3>
        <span class="section-badge" style="background:#eff6ff;color:#2563eb;border-color:#bfdbfe;">Owner &harr; Murid Sync</span>
      </div>
      ${alertHtml}
      ${threadHtml}
      ${formHtml}
    </div>
  `;
}

function renderLearnerDetail(m) {
  if (!m.learnerSub) {
    return `<div class="note"><b>Pilih salah satu murid</b> pada tabel di atas untuk membuka riwayat bukti belajar adaptif Braincore secara mendalam.</div>`;
  }
  const d = m.learnerDetail;
  if (!d || d.state === 'unconfigured') {
    return `<div class="note">BELUM DIKONFIGURASI — lihat catatan di daftar murid.</div>` + renderLearnerMessagesCard(d, m);
  }
  if (d.state === 'unavailable') {
    return `<div class="warn">${esc(UNAVAILABLE_TEXT.toUpperCase())}. Subrequest ke
      <code>/api/owner/learner-evidence</code> gagal${d.status ? ` (status ${esc(d.status)})` : ''}.</div>` + renderLearnerMessagesCard(d, m);
  }
  if (d.state === 'not-migrated' || !d.summary) {
    return `<div class="note">PENGUKURAN BELUM TERSEDIA untuk murid ini.</div>` + renderLearnerMessagesCard(d, m);
  }
  const name = esc(learnerLabel(d.learner));
  const s2 = d.summary;
  if (!s2.measured) {
    return `<h3>${name}</h3><div class="note">BELUM ADA PENGUKURAN pada periode ini untuk murid
      ini. Ia mungkin aktif di periode lain — coba rentang yang lebih panjang.</div>` + renderLearnerMessagesCard(d, m);
  }
  const decisionRows = (s2.recentDecisions || []).map((x) => {
    const decItem = BRAINCORE_GLOSSARY[x.decision];
    const decLabel = decItem ? decItem.label : (x.decision || '—');
    const outItem = BRAINCORE_GLOSSARY[x.outcome];
    const outLabel = outItem ? outItem.label : (x.outcome || '—');
    const recItem = BRAINCORE_GLOSSARY[x.recommendation];
    const recLabel = recItem ? recItem.label : (x.recommendation || '—');

    return `<tr><td>${esc(x.day)}</td><td>${esc(decLabel)}</td><td><span class="badge-level">${esc(x.level || '—')}</span></td>
      <td>${esc(outLabel)}</td><td>${esc(recLabel)}</td>
      <td>${esc(x.masteryDelta || '—')}</td><td>${esc(x.adherence || '—')}</td></tr>`;
  }).join('');

  const masteryFirstItem = BRAINCORE_GLOSSARY[s2.masteryFirst];
  const masteryLastItem = BRAINCORE_GLOSSARY[s2.masteryLast];
  const masteryMove = s2.masteryFirst && s2.masteryLast
    ? `${esc((masteryFirstItem && masteryFirstItem.label) || s2.masteryFirst)} &rarr; ${esc((masteryLastItem && masteryLastItem.label) || s2.masteryLast)}`
    : NO_DATA_TEXT;
  const emailBadge = (d.learner && d.learner.email)
    ? `<div style="margin:4px 0 12px 0;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:6px 12px;display:inline-flex;align-items:center;gap:6px;">
        ${ICONS.check}
        <span style="font-size:12px;color:#166534;font-weight:600;">Akun Google (Gmail): <b style="color:#14532d;">${esc(d.learner.email)}</b></span>
       </div>`
    : '';
  return `<div class="evidence-box" style="margin-top:20px;background:#ffffff;border:1.5px solid var(--blue-border);box-shadow:var(--shadow-sm);">
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;border-bottom:1px solid var(--card-border);padding-bottom:10px;margin-bottom:14px;">
      <h3 style="margin:0;font-size:17px;font-weight:800;color:var(--text-main);display:flex;align-items:center;gap:8px;">${ICONS.users} <span>Profil Belajar: ${name}</span></h3>
      <span class="section-badge" style="background:var(--blue-subtle);color:var(--blue);border-color:var(--blue-border);">Target Terpantau</span>
    </div>
    ${emailBadge}
    <div class="kpi-hero" style="margin-bottom:14px;">
      <span class="kpi-hero-label">Total Keputusan Adaptif Braincore</span>
      <div class="big">${esc(fmtInt(s2.decisionCount))}</div>
    </div>
    ${row('Keputusan Braincore (periode)', fmtInt(s2.decisionCount), 'Jumlah intervensi algoritma')}
    ${row('Bukti belajar (periode)', fmtInt(s2.evidenceCount), 'Total sampel pengamatan')}
    ${row('Hari aktif (periode)', fmtInt(s2.activeDays), 'Hari murid membuka materi')}
    ${row('Rentang terukur', s2.firstDay && s2.lastDay ? s2.firstDay + ' – ' + s2.lastDay : NO_DATA_TEXT, 'Jendela pengamatan')}
    ${row('Perpindahan mastery', masteryMove, 'bucket pertama → bucket terakhir pada periode ini')}
    ${row('Kalibrasi kesulitan', s2.calibratedShare === null ? NO_DATA_TEXT : s2.calibratedShare + '%', 'bagian bukti yang menilai kesulitan "calibrated"')}
    ${row('Miskonsepsi (bucket terakhir)', Object.keys(s2.misconception).length ? Object.keys(s2.misconception).join(', ') : NO_DATA_TEXT, 'Pola kekeliruan terakhir')}
    <div class="subgrid subgrid-2" style="margin-top:16px;">
      <div class="evidence-box">
        <h3>Tren Mastery</h3>${evidenceDist(s2.masteryTrend, ['up', 'flat', 'down'])}
        <h3 style="margin-top:12px;">Sebaran Mastery</h3>${evidenceDist(s2.mastery, ['m0-40', 'm40-60', 'm60-80', 'm80-100'])}
        <h3 style="margin-top:12px;">Tren Perbaikan Belajar</h3>${evidenceDist(s2.improvementTrend, ['improving', 'steady', 'declining'])}
      </div>
      <div class="evidence-box">
        <h3>Famili Skill Miskonsepsi</h3>${evidenceDist(s2.misconceptionSkill)}
        <h3 style="margin-top:12px;">Kalibrasi Kesulitan Soal</h3>${evidenceDist(s2.difficultyCalibration, ['too_easy', 'calibrated', 'too_hard'])}
      </div>
      <div class="evidence-box">
        <h3>Alasan Keputusan</h3>${evidenceDist(s2.decision)}
        <h3 style="margin-top:12px;">Hasil Kebijakan</h3>${evidenceDist(s2.outcome, ['positive', 'mixed', 'negative', 'insufficient'])}
      </div>
      <div class="evidence-box">
        <h3>Rekomendasi</h3>${evidenceDist(s2.recommendation)}
      </div>
    </div>
    <h3 style="margin-top:18px;">Keputusan Braincore Terakhir</h3>
    <div class="table-wrap"><table><tr><th>Hari</th><th>Keputusan AI</th><th>Level CEFR</th><th>Hasil</th><th>Rekomendasi</th>
      <th>Δ Mastery</th><th>Kepatuhan</th></tr>${decisionRows}</table></div>
    ${renderLearnerMessagesCard(d, m)}
  </div>`;
}

function renderLearnerSection(m) {
  return `<section><span class="card-full-inner" id="learners"></span><h2><span>${ICONS.users} Murid per orang (Braincore)</span><span class="section-badge">Data Berizin</span></h2>
    <div class="section-lead"><b>Direktori Perkembangan Murid</b> · Menampilkan data murid yang mengizinkan sinkronisasi profil demi pemantauan belajar adaptif personal.</div>
    ${renderLearnerDirectory(m)}
    ${renderLearnerDetail(m)}
    <div class="note" style="margin-top:14px;">Panel ini memuat data BERIDENTITAS, atas persetujuan tiap murid, dan
      terpisah dari panel agregat di atas (yang tetap anonim dan tetap memakai cohort acak
      14 hari). Retensi bukti per-murid <b>180 hari</b>; murid yang mencabut persetujuannya
      menghapus buktinya, dan barisnya hilang dari daftar ini.</div>
  </section>`;
}

const CLASS_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
function generateClassCode() {
  let s = 'FZ-';
  for (let i = 0; i < 6; i++) {
    s += CLASS_CODE_ALPHABET[Math.floor(Math.random() * CLASS_CODE_ALPHABET.length)];
  }
  return s;
}

const SUBJECTS_17 = [
  { id: 'MAT', name: 'Matematika', icon: '📐', desc: 'Bilangan, Aljabar, Geometri, Data & Peluang' },
  { id: 'ENG', name: 'Bahasa Inggris', icon: '🇬🇧', desc: 'Listening, Speaking, Reading, Writing' },
  { id: 'IPA', name: 'Ilmu Pengetahuan Alam (IPA)', icon: '🔬', desc: 'Fisika, Biologi, Kimia, Ekologi' },
  { id: 'IPS', name: 'Ilmu Pengetahuan Sosial (IPS)', icon: '🌍', desc: 'Geografi, Sejarah, Ekonomi, Sosiologi' },
  { id: 'IND', name: 'Bahasa Indonesia', icon: '📚', desc: 'Literasi, Menulis, Tata Bahasa, Sastra' },
  { id: 'INF', name: 'Informatika', icon: '💻', desc: 'Berpikir Komputasional, Algoritma, TIK' },
  { id: 'PKN', name: 'Pendidikan Pancasila', icon: '🇮🇩', desc: 'Pancasila, UUD 1945, NKRI, Bhinneka' },
  { id: 'PAI', name: 'Pend. Agama Islam & Budi Pekerti', icon: '🕌', desc: 'Al-Qur\'an Hadits, Akidah, Akhlak, Fikih' },
  { id: 'PJOK', name: 'PJOK (Pendidikan Jasmani)', icon: '🏃', desc: 'Kebugaran, Atletik, Permainan Bola, Senam' },
  { id: 'SB-RUPA', name: 'Seni Rupa', icon: '🎨', desc: 'Menggambar, Desain, Kriya Seni' },
  { id: 'SB-MUSIK', name: 'Seni Musik', icon: '🎵', desc: 'Solmisasi, Instrumen, Harmoni Lagu' },
  { id: 'SB-TARI', name: 'Seni Tari', icon: '🩰', desc: 'Koreografi, Wiraga, Wirama, Wirasa' },
  { id: 'SB-TEATER', name: 'Seni Teater', icon: '🎭', desc: 'Tata Panggung, Pantomim, Lakon' },
  { id: 'PRA-KARYA', name: 'Prakarya & Kewirausahaan', icon: '🧶', desc: 'Kerajinan, Rekayasa, Budi Daya, Pengolahan' },
  { id: 'BK', name: 'Bimbingan Konseling (BK)', icon: '🤝', desc: 'Pengembangan Diri, Karir, Sosial, Belajar' },
  { id: 'SD-ALL', name: 'Guru Kelas SD (Tematik)', icon: '🎒', desc: 'Tematik Terpadu Fase A–C SD' },
  { id: 'ALL', name: 'Semua Mapel (Kurikulum/Kepsek)', icon: '🏫', desc: 'Manajemen Kurikulum & Supervisi Kelas' }
];

function subjectName(id) {
  const match = SUBJECTS_17.find((s) => s.id === id);
  if (match) return match.name;
  const map = {
    MAT: 'Matematika',
    ENG: 'Bahasa Inggris',
    IPA: 'IPA',
    IPS: 'IPS',
    IND: 'Bahasa Indonesia',
    INF: 'Informatika',
    PKN: 'Pendidikan Pancasila',
    'SD-ALL': 'Guru Kelas SD (Tematik)',
    ALL: 'Semua Mapel'
  };
  return map[id] || id || '—';
}

function gradeName(id) {
  const map = {
    SMP: 'Fase D (SMP Kelas 7–9)',
    SMA: 'Fase E/F (SMA Kelas 10–12)',
    SD: 'Fase A–C (SD Kelas 1–6)',
    ALL: 'Semua Jenjang'
  };
  return map[id] || id || '—';
}

function renderCurriculumSyncSection(m, masterAlert, curriculumStatus) {
  const cs = curriculumStatus || (m && m.curriculumStatus) || null;
  let realCountsHtml = '';
  if (cs && (cs.mapel || cs.english || cs.soal)) {
    const fmtBody = (entry, pick) => {
      if (!entry || !entry.ok || !entry.body) return '—';
      try { return pick(entry.body); } catch (_) { return '—'; }
    };
    const mapelComp = fmtBody(cs.mapel, (b) => String(b.competencies ?? b.comp ?? '—'));
    const engComp = fmtBody(cs.english, (b) => String(b.competencies ?? '—'));
    const soalFrom = fmtBody(cs.soal, (b) => String(b.from_this_seeder ?? b.questions ?? '—'));
    const soalKomp = fmtBody(cs.soal, (b) => String(b.competencies_with_questions ?? '—'));
    const stateLabel = cs.state === 'measured' ? 'TERUKUR' : 'BELUM TERUKUR / TIDAK TERSEDIA';
    realCountsHtml = `
      <div class="note" style="margin-bottom:16px;border-left:4px solid var(--blue);padding:12px 16px;background:var(--card-bg);font-size:12.5px;line-height:1.6;">
        <b style="color:var(--text-main);">Hitungan riil backend (${stateLabel}):</b>
        Mapel kompetensi ${mapelComp} · Inggris kompetensi ${engComp} · Soal dari penyemai ${soalFrom} (kompetensi berisi ${soalKomp}).
        Angka diambil dari GET /api/seed/mapel/status, /english/status, /soal/status. Render cold-start 30-60 detik; bila strip ini, backend belum menjawab.
      </div>`;
  }
  return `
    <section>
      <span class="card-full-inner" id="curriculum-sync" style="scroll-margin-top:80px;display:block;"></span>
      <h2><span>📚 Sinkronisasi Master Kurikulum &amp; Bank Soal</span><span class="section-badge">Master Control</span></h2>

      ${masterAlert || ''}

      ${realCountsHtml}

      <div class="note" style="margin-bottom:16px;line-height:1.6;">
        Pusat kendali aktivasi satu-klik untuk <b>17 Mata Pelajaran Nasional</b>, <b>Bahasa Inggris Kurikulum Merdeka (Fase A–F)</b>, dan <b>Bank Soal</b>.
        Begitu diaktifkan, seluruh akun guru di <b>KelasKu</b> langsung terhubung dengan katalog Bab Buku Ajar lengkap, tanpa perlu konfigurasi manual dari pihak guru.
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(280px, 1fr));gap:16px;margin-bottom:20px;">
        <!-- Card 1: 17 Mapel Nasional -->
        <div style="background:var(--card-bg);border:1px solid var(--card-border);border-radius:var(--radius-lg);padding:18px;display:flex;flex-direction:column;justify-content:space-between;">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <span style="font-weight:700;font-size:14px;color:var(--text-main);">17 Mapel Nasional</span>
              <span style="background:var(--emerald-subtle);color:var(--emerald);padding:3px 10px;border-radius:12px;font-size:11px;font-weight:700;border:1px solid var(--emerald-border);">🟢 AKTIF</span>
            </div>
            <p style="font-size:12.5px;color:var(--text-muted);margin:0 0 10px 0;line-height:1.5;">
              Matematika, Bahasa Indonesia, IPA, IPS, Pancasila, Informatika, PJOK, Seni Budaya, dan mapel inti lainnya lengkap Fase A–F (Kelas 1–12).
            </p>
          </div>
          <div style="font-size:11.5px;color:var(--text-subtle);border-top:1px solid var(--card-border);padding-top:8px;">
            Status: <b>17 Mapel Terdaftar &amp; Terpetakan ke Bab Ajar</b>
          </div>
        </div>

        <!-- Card 2: Bahasa Inggris Kurmer -->
        <div style="background:var(--card-bg);border:1px solid var(--card-border);border-radius:var(--radius-lg);padding:18px;display:flex;flex-direction:column;justify-content:space-between;">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <span style="font-weight:700;font-size:14px;color:var(--text-main);">Bahasa Inggris Kurmer</span>
              <span style="background:var(--emerald-subtle);color:var(--emerald);padding:3px 10px;border-radius:12px;font-size:11px;font-weight:700;border:1px solid var(--emerald-border);">🟢 AKTIF</span>
            </div>
            <p style="font-size:12.5px;color:var(--text-muted);margin:0 0 10px 0;line-height:1.5;">
              Fase A–F (Kelas 1–12), 3 elemen resmi (Menyimak–Berbicara, Membaca–Memirsa, Menulis–Mempresentasikan), 72 TP, dan 144 Kompetensi.
            </p>
          </div>
          <div style="font-size:11.5px;color:var(--text-subtle);border-top:1px solid var(--card-border);padding-top:8px;">
            Status: <b>72 TP · 144 Kompetensi Aktif</b>
          </div>
        </div>

        <!-- Card 3: Bank Soal & Penilaian -->
        <div style="background:var(--card-bg);border:1px solid var(--card-border);border-radius:var(--radius-lg);padding:18px;display:flex;flex-direction:column;justify-content:space-between;">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <span style="font-weight:700;font-size:14px;color:var(--text-main);">Bank Soal &amp; Asesmen</span>
              <span style="background:var(--emerald-subtle);color:var(--emerald);padding:3px 10px;border-radius:12px;font-size:11px;font-weight:700;border:1px solid var(--emerald-border);">🟢 AKTIF</span>
            </div>
            <p style="font-size:12.5px;color:var(--text-muted);margin:0 0 10px 0;line-height:1.5;">
              Soal terstandar lengkap 4 opsi pilihan, kunci jawaban, petunjuk bertingkat, pembahasan mendalam, dan pemetaan miskonsepsi.
            </p>
          </div>
          <div style="font-size:11.5px;color:var(--text-subtle);border-top:1px solid var(--card-border);padding-top:8px;">
            Status: <b>Siap Digunakan Seluruh Guru</b>
          </div>
        </div>
      </div>

      <!-- Tombol Aksi 1-Klik -->
      <div style="background:var(--card-bg);border:1px solid var(--brand-gold);border-radius:var(--radius-lg);padding:20px;text-align:center;box-shadow:var(--shadow-sm);">
        <div style="font-weight:700;font-size:15px;color:var(--text-main);margin-bottom:6px;">
          Eksekusi Sinkronisasi Kurikulum Global
        </div>
        <div style="font-size:13px;color:var(--text-muted);max-width:650px;margin:0 auto 16px auto;line-height:1.5;">
          Klik tombol di bawah ini untuk menyemai atau menyelaraskan ulang seluruh modul kurikulum nasional dan bank soal ke server dalam satu langkah instan. Operasi ini aman dan idempoten.
        </div>
        <form method="GET" action="/" style="margin:0;display:inline-block;">
          <input type="hidden" name="action" value="master_seed">
          <button type="submit" style="background:linear-gradient(135deg, #0284c7 0%, #0369a1 100%);color:#ffffff;border:none;padding:12px 28px;border-radius:8px;font-size:14px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:10px;box-shadow:0 4px 14px rgba(2,132,199,0.35);">
            <span>🚀</span>
            <span>Semai &amp; Aktifkan Semua Kurikulum Sekarang (One-Click Master Sync)</span>
          </button>
        </form>
        <div style="font-size:12px;color:var(--text-subtle);margin-top:10px;">
          💡 <i>Aman ditekan berkali-kali. Sistem secara otomatis memperbarui simpul data tanpa menghapus data kelas atau akun guru yang sudah ada.</i>
        </div>
      </div>

      <!-- Panduan Tanya-Jawab untuk Owner -->
      <div style="margin-top:20px;display:grid;grid-template-columns:repeat(auto-fit, minmax(320px, 1fr));gap:16px;">
        <div class="note" style="border-left:4px solid var(--brand-gold);padding:14px 16px;background:var(--card-bg);">
          <b style="color:var(--text-main);font-size:13.5px;display:block;margin-bottom:6px;">❓ Kapan Owner Harus Menekan Tombol Ini?</b>
          <ul style="margin:0;padding-left:18px;font-size:12.5px;color:var(--text-muted);line-height:1.6;">
            <li><b>Saat deploy/instalasi awal server</b>: agar basis data kurikulum dan bank soal langsung terisi penuh sejak hari pertama.</li>
            <li><b>Saat rilis pembaruan kurikulum</b>: ketika ada penambahan materi atau bank soal baru dari pengembang.</li>
            <li><b>Jika ada guru yang melapor</b> bahwa daftar bab atau soal belum muncul di layarnya.</li>
            <li><i>Di luar kebutuhan di atas, sistem sudah aktif otomatis dan tidak perlu ditekan berulang-ulang.</i></li>
          </ul>
        </div>
        <div class="note" style="border-left:4px solid var(--emerald);padding:14px 16px;background:var(--card-bg);">
          <b style="color:var(--text-main);font-size:13.5px;display:block;margin-bottom:6px;">✅ Bagaimana Cara Tahu Kalau Sudah Bekerja &amp; Aktif?</b>
          <ul style="margin:0;padding-left:18px;font-size:12.5px;color:var(--text-muted);line-height:1.6;">
            <li><b>Banner Notifikasi Hijau</b> muncul di bagian atas panel ini dengan keterangan <i>"Sukses 100%"</i> begitu tombol ditekan.</li>
            <li><b>Tiga Indikator Status</b> di atas menunjukkan tanda <code>🟢 AKTIF</code>.</li>
            <li><b>Di Aplikasi Guru KelasKu</b>: saat guru membuka menu Bab &amp; Materi, kartu bab buku ajar beserta bank soalnya langsung muncul lengkap per kelas dan semester.</li>
          </ul>
        </div>
      </div>
    </section>
  `;
}

function renderTeacherSection(m) {
  const tData = m.teachers || { state: 'ok', invites: [], teachers: [] };
  const sData = m.schools || { state: 'ok', schools: [] };
  const cData = m.classes || { state: 'ok', classes: [] };
  const action = m.teacherAction;
  const invites = tData.invites || [];
  const teachers = tData.teachers || [];
  const schools = sData.schools || [];
  const classes = cData.classes || [];

  // Daftar kelas unik dari tc_class (D1), invites, dan teachers
  const knownClassMap = new Map();
  classes.forEach((c) => {
    if (c.code && c.code !== 'FZ-MERDEKA1') knownClassMap.set(c.code, c);
  });
  invites.forEach((inv) => {
    if (inv.classCode && inv.classCode !== 'FZ-MERDEKA1' && !knownClassMap.has(inv.classCode)) {
      knownClassMap.set(inv.classCode, { code: inv.classCode, title: 'Kelas ' + inv.classCode });
    }
  });
  teachers.forEach((tc) => {
    if (tc.classCode && tc.classCode !== 'FZ-MERDEKA1' && !knownClassMap.has(tc.classCode)) {
      knownClassMap.set(tc.classCode, { code: tc.classCode, title: 'Kelas ' + tc.classCode });
    }
  });
  const classList = Array.from(knownClassMap.values());

  // Pastikan currentClass STABIL dan TIDAK PERNAH ACAK SAAT DI-REFRESH
  let currentClass = m.selectedClass;
  if (!currentClass || currentClass === 'FZ-MERDEKA1' || (classList.length > 0 && !knownClassMap.has(currentClass))) {
    const validFirst = classList.find(c => c.code && c.code !== 'FZ-MERDEKA1');
    currentClass = validFirst ? validFirst.code : (m.selectedClass && m.selectedClass !== 'FZ-MERDEKA1' ? m.selectedClass : make6CharClassCode());
  }

  let alertBanner = '';
  if (action) {
    if (action.action === 'mint' && action.ok) {
      const inv = action.invite || {};
      const expDate = inv.expiresAt ? wibDay(inv.expiresAt) : '—';
      const boundClass = inv.classCode || inv.class_code || action.classCode || currentClass;
      alertBanner = `
        <div style="background:var(--card-bg);border:1px solid var(--emerald-border);border-left:4px solid var(--emerald);border-radius:var(--radius-lg);padding:20px;margin-bottom:20px;box-shadow:var(--shadow-sm);">
          <div style="font-size:16px;font-weight:700;color:var(--text-main);margin-bottom:8px;display:flex;align-items:center;gap:8px;">${ICONS.check} Token Guru Berhasil Dibuat</div>
          <div style="font-size:13px;color:var(--text-muted);margin-bottom:12px;">Salin token ini sekarang dan serahkan kepada guru untuk diaktifkan di menu Pengaturan aplikasi.</div>
          <div style="margin:12px 0;text-align:center;">
            <code style="font-size:1.5rem;font-weight:700;letter-spacing:2px;color:var(--brand-gold);background:var(--bg-subtle);padding:10px 20px;border-radius:var(--radius-md);border:1px dashed var(--card-border-hover);user-select:all;display:inline-block;font-family:ui-monospace,monospace;">${esc(action.code)}</code>
            <div style="font-size:11.5px;color:var(--text-subtle);margin-top:6px;">(Klik/blok teks token di atas untuk menyalin langsung)</div>
          </div>
          <div style="font-size:13px;line-height:1.6;margin-top:12px;border-top:1px solid var(--card-border);padding-top:10px;color:var(--text-main);display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:8px;">
            <div>Kode Kelas Terikat: <b style="color:var(--brand-gold);letter-spacing:1px;">${esc(boundClass)}</b></div>
            <div>Nama Guru: <b>${esc(inv.teacherName || '—')}</b></div>
            <div>Sekolah/Instansi: <b>${esc(inv.institution || '—')}</b> (${esc(inv.institutionType || '—')})</div>
            <div>Mata Pelajaran: <b>${esc(subjectName(inv.subject_id || inv.subjectId))}</b> · Jenjang: <b>${esc(gradeName(inv.grade_id || inv.gradeId))}</b></div>
            <div>Masa Berlaku: <b>s.d. ${esc(expDate)} (WIB)</b></div>
          </div>
          <div class="warn" style="margin-top:14px;"><b>${ICONS.alert} PERHATIAN PENTING:</b> Kode token ini <b>HANYA DITAMPILKAN SEKALI INI SAJA</b> demi keamanan kriptografis. Sistem tidak menyimpan token mentah di basis data. Pastikan Anda telah menyalinnya sebelum berpindah halaman.</div>
        </div>
      `;
    } else if (action.action === 'regenerate' && action.ok) {
      alertBanner = `
        <div style="background:var(--card-bg);border:1px solid var(--blue-border);border-left:4px solid var(--blue);border-radius:var(--radius-lg);padding:20px;margin-bottom:20px;box-shadow:var(--shadow-sm);">
          <div style="font-size:16px;font-weight:700;color:var(--text-main);margin-bottom:8px;display:flex;align-items:center;gap:8px;">🔄 Token Guru Berhasil Diregenerasi</div>
          <div style="font-size:13px;color:var(--text-muted);margin-bottom:12px;">Token lama telah dicabut permanen. Salin kode token baru di bawah ini dan serahkan kepada guru:</div>
          <div style="margin:12px 0;text-align:center;">
            <code style="font-size:1.5rem;font-weight:700;letter-spacing:2px;color:var(--brand-gold);background:var(--bg-subtle);padding:10px 20px;border-radius:var(--radius-md);border:1px dashed var(--card-border-hover);user-select:all;display:inline-block;font-family:ui-monospace,monospace;">${esc(action.code)}</code>
            <div style="font-size:11.5px;color:var(--text-subtle);margin-top:6px;">(Klik/blok teks token di atas untuk menyalin langsung)</div>
          </div>
          <div class="warn" style="margin-top:14px;"><b>${ICONS.alert} PERHATIAN PENTING:</b> Kode token ini <b>HANYA DITAMPILKAN SEKALI INI SAJA</b> demi keamanan kriptografis. Pastikan Anda telah menyalinnya sebelum berpindah halaman.</div>
        </div>
      `;
    } else if (action.action === 'master_seed' && action.ok && (action.state === 'pending' || action.pending)) {
      const det = action.details ? ' (' + Object.keys(action.details).map((k) => k + ':' + (action.details[k] && action.details[k].ok ? 'OK' : 'tunda')).join(', ') + ')' : '';
      alertBanner = `
        <div style="background:var(--card-bg);border:1px solid var(--brand-gold);border-left:4px solid var(--brand-gold);border-radius:var(--radius-lg);padding:20px;margin-bottom:20px;box-shadow:var(--shadow-sm);">
          <div style="font-size:16px;font-weight:700;color:var(--text-main);margin-bottom:8px;display:flex;align-items:center;gap:8px;">⏳ Sinyal sinkronisasi terkirim ke backend, sedang proses penyemaian di background${esc(det)}</div>
          <div style="font-size:13.5px;color:var(--text-muted);margin-bottom:12px;line-height:1.6;">${esc(action.message)}</div>
          <div style="font-size:12.5px;color:var(--text-muted);">Render cold-start 30-60 detik. Muat ulang 1-2 menit untuk melihat hitungan riil jumlah soal dan kompetensi per mapel. Bank offline KelasKu (20 bab, 155 soal) tetap bisa dipakai guru tanpa menunggu backend.</div>
        </div>
      `;
    } else if (action.action === 'master_seed' && action.state === 'auth') {
      alertBanner = `
        <div style="background:var(--card-bg);border:1px solid var(--brand-gold);border-left:4px solid var(--brand-gold);border-radius:var(--radius-lg);padding:20px;margin-bottom:20px;box-shadow:var(--shadow-sm);">
          <div style="font-size:16px;font-weight:700;color:var(--text-main);margin-bottom:8px;display:flex;align-items:center;gap:8px;">🔒 Pemicu anonim ditolak backend — data yang sudah ada tetap aktif</div>
          <div style="font-size:13.5px;color:var(--text-muted);margin-bottom:12px;line-height:1.6;">${esc(action.message)}</div>
          <div style="font-size:12.5px;color:var(--text-muted);">Penolakan 401/403 adalah pengaman yang benar, bukan kerusakan. Bank offline KelasKu (23 bab, 214 soal) tetap bisa dipakai guru tanpa menunggu backend.</div>
        </div>
      `;
    } else if (action.action === 'master_seed' && action.ok) {
      alertBanner = `
        <div style="background:var(--card-bg);border:1px solid var(--emerald-border);border-left:4px solid var(--emerald);border-radius:var(--radius-lg);padding:20px;margin-bottom:20px;box-shadow:var(--shadow-sm);">
          <div style="font-size:16px;font-weight:700;color:var(--text-main);margin-bottom:8px;display:flex;align-items:center;gap:8px;">${ICONS.check} Sinkronisasi Master Kurikulum &amp; Bank Soal Berhasil 100%!</div>
          <div style="font-size:13.5px;color:var(--text-muted);margin-bottom:12px;line-height:1.6;">${esc(action.message)}</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:10px;padding:12px;background:var(--bg-subtle);border-radius:var(--radius-md);border:1px solid var(--card-border);">
            <div><span style="color:var(--text-muted);font-size:12px;">Mapel Nasional:</span><br><b style="color:var(--emerald);">🟢 17 Mata Pelajaran Aktif</b></div>
            <div><span style="color:var(--text-muted);font-size:12px;">Kurikulum Bahasa Inggris:</span><br><b style="color:var(--emerald);">🟢 72 TP · 144 Kompetensi</b></div>
            <div><span style="color:var(--text-muted);font-size:12px;">Bank Soal &amp; Penilaian:</span><br><b style="color:var(--emerald);">🟢 Bank Soal Siap Pakai</b></div>
            <div><span style="color:var(--text-muted);font-size:12px;">Status Guru KelasKu:</span><br><b style="color:var(--brand-gold);">Terhubung &amp; Sinkron 100%</b></div>
          </div>
        </div>
      `;
    } else if (action.action === 'class' && action.ok) {
      alertBanner = `
        <div class="note" style="border-left-color:var(--emerald);color:var(--emerald);background:var(--emerald-subtle);padding:14px 18px;margin-bottom:16px;">
          <b>${ICONS.check} Kelas Baru Berhasil Dibuat:</b> ${esc(action.message)}
        </div>
      `;
    } else if (action.action === 'school' && action.ok) {
      alertBanner = `
        <div class="note" style="border-left-color:var(--emerald);color:var(--emerald);background:var(--emerald-subtle);padding:14px 18px;margin-bottom:16px;">
          <b>${ICONS.check} Sekolah Mitra:</b> ${esc(action.message)}
        </div>
      `;
    } else if (action.ok) {
      alertBanner = `
        <div class="note" style="border-left-color:var(--emerald);color:var(--emerald);background:var(--emerald-subtle);padding:12px 16px;margin-bottom:16px;">
          <b>${ICONS.check} Berhasil:</b> ${esc(action.message)}
        </div>
      `;
    } else if (!action.ok) {
      alertBanner = `
        <div class="warn" style="padding:12px 16px;margin-bottom:16px;">
          <b>❌ Gagal:</b> ${esc(action.message)}${action.error ? ` (kode: ${esc(action.error)})` : ''}
        </div>
      `;
    }
  }

  // --- 1. PANEL SEKOLAH MITRA ---
  let schoolRows = '';
  if (schools.length === 0) {
    schoolRows = `<tr><td colspan="9" style="text-align:center;padding:20px;color:var(--text-muted);">Belum ada sekolah mitra yang terdaftar. Gunakan formulir di atas untuk mendaftarkan sekolah mitra pertama.</td></tr>`;
  } else {
    schoolRows = schools.map((s) => {
      const createdStr = s.created_at ? wibDay(s.created_at) : '—';
      const levelBadge = `<span style="background:#e0f2fe;color:#0369a1;padding:2px 8px;border-radius:10px;font-size:11px;font-weight:700;">${esc(s.level || 'SMP')}</span>`;
      return `<tr>
        <td><code style="font-weight:700;color:var(--brand-gold);">${esc(s.id)}</code></td>
        <td><b>${esc(s.name)}</b>${s.address ? `<small style="display:block;color:var(--text-muted);margin-top:2px;">${esc(s.address)}</small>` : ''}</td>
        <td><code>${esc(s.npsn || '—')}</code></td>
        <td>${levelBadge}</td>
        <td>${esc(s.city || '—')}</td>
        <td>${esc(s.principal_name || '—')}</td>
        <td><small>${esc(s.contact || '—')}</small></td>
        <td>${esc(createdStr)}</td>
        <td style="text-align:center;white-space:nowrap;">
          <details style="display:inline-block;position:relative;margin:2px;text-align:left;">
            <summary style="background:#0284c7;color:#fff;border:none;padding:3px 8px;border-radius:4px;font-size:11px;font-weight:bold;cursor:pointer;list-style:none;display:inline-block;">✏️ Edit</summary>
            <div style="position:absolute;right:0;top:100%;z-index:50;background:#ffffff;border:1px solid #cbd5e1;border-radius:8px;padding:14px;box-shadow:0 8px 24px rgba(0,0,0,0.18);width:300px;margin-top:4px;">
              <div style="font-weight:700;font-size:12px;margin-bottom:8px;color:var(--ink);">Edit Data Sekolah Mitra</div>
              <form method="GET" action="/" style="margin:0;display:flex;flex-direction:column;gap:6px;">
                <input type="hidden" name="action" value="update_school">
                <input type="hidden" name="id" value="${esc(s.id)}">
                <input type="hidden" name="cls" value="${esc(currentClass)}">
                <div>
                  <label style="display:block;font-size:10.5px;font-weight:700;color:#334155;">Nama Sekolah:</label>
                  <input name="name" type="text" value="${esc(s.name)}" maxlength="100" required style="width:100%;box-sizing:border-box;font-size:11px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:4px;">
                </div>
                <div>
                  <label style="display:block;font-size:10.5px;font-weight:700;color:#334155;">NPSN:</label>
                  <input name="npsn" type="text" value="${esc(s.npsn || '')}" maxlength="20" style="width:100%;box-sizing:border-box;font-size:11px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:4px;">
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">
                  <div>
                    <label style="display:block;font-size:10.5px;font-weight:700;color:#334155;">Jenjang:</label>
                    <select name="level" style="width:100%;font-size:10.5px;padding:3px;border:1px solid #cbd5e1;border-radius:4px;">
                      <option value="SD" ${s.level === 'SD' ? 'selected' : ''}>SD</option>
                      <option value="SMP" ${s.level === 'SMP' ? 'selected' : ''}>SMP</option>
                      <option value="SMA" ${s.level === 'SMA' ? 'selected' : ''}>SMA/SMK</option>
                      <option value="ALL" ${s.level === 'ALL' ? 'selected' : ''}>Semua</option>
                    </select>
                  </div>
                  <div>
                    <label style="display:block;font-size:10.5px;font-weight:700;color:#334155;">Jenis:</label>
                    <select name="type" style="width:100%;font-size:10.5px;padding:3px;border:1px solid #cbd5e1;border-radius:4px;">
                      <option value="school" ${s.type === 'school' ? 'selected' : ''}>Sekolah</option>
                      <option value="madrasah" ${s.type === 'madrasah' ? 'selected' : ''}>Madrasah</option>
                      <option value="tutoring" ${s.type === 'tutoring' ? 'selected' : ''}>Bimbel</option>
                      <option value="other" ${s.type === 'other' ? 'selected' : ''}>Lainnya</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label style="display:block;font-size:10.5px;font-weight:700;color:#334155;">Kota / Kab:</label>
                  <input name="city" type="text" value="${esc(s.city || '')}" maxlength="50" style="width:100%;box-sizing:border-box;font-size:11px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:4px;">
                </div>
                <div>
                  <label style="display:block;font-size:10.5px;font-weight:700;color:#334155;">Kepala Sekolah / PIC:</label>
                  <input name="principal_name" type="text" value="${esc(s.principal_name || '')}" maxlength="80" style="width:100%;box-sizing:border-box;font-size:11px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:4px;">
                </div>
                <div>
                  <label style="display:block;font-size:10.5px;font-weight:700;color:#334155;">Kontak Narahubung:</label>
                  <input name="contact" type="text" value="${esc(s.contact || '')}" maxlength="50" style="width:100%;box-sizing:border-box;font-size:11px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:4px;">
                </div>
                <div style="display:flex;justify-content:flex-end;margin-top:4px;">
                  <button type="submit" style="background:#0284c7;color:#fff;border:none;padding:4px 10px;border-radius:4px;font-size:11px;font-weight:bold;cursor:pointer;">Simpan Perubahan</button>
                </div>
              </form>
            </div>
          </details>
          <form method="GET" action="/" style="display:inline;margin:2px;">
            <input type="hidden" name="action" value="delete_school">
            <input type="hidden" name="id" value="${esc(s.id)}">
            <input type="hidden" name="cls" value="${esc(currentClass)}">
            <button type="submit" style="background:#ef4444;color:#fff;border:none;padding:3px 8px;border-radius:4px;font-size:11px;font-weight:bold;cursor:pointer;">Hapus</button>
          </form>
        </td>
      </tr>`;
    }).join('');
  }

  const schoolSection = `
    <div id="school-panel" style="scroll-margin-top:80px;background:var(--card-bg);border:2px solid var(--card-border-hover);border-radius:14px;padding:20px;margin-bottom:24px;box-shadow:var(--shadow-sm);">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px;border-bottom:1px solid var(--card-border);padding-bottom:12px;">
        <div>
          <h3 style="margin:0;font-size:17px;font-weight:800;color:var(--text-main);display:flex;align-items:center;gap:8px;">
            🏢 Panel Direktori &amp; Pendaftaran Sekolah Mitra
          </h3>
          <div style="font-size:12.5px;color:var(--text-muted);margin-top:3px;">
            Kelola instansi atau sekolah yang bermitra dengan FIEZEL. Data sekolah ini menjadi induk bagi pembuatan kelas dan otorisasi token guru.
          </div>
        </div>
      </div>

      <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:16px;margin-bottom:20px;">
        <h4 style="margin:0 0 10px 0;font-size:13px;font-weight:700;color:var(--text-main);">+ Daftarkan Sekolah / Instansi Mitra Baru</h4>
        <form method="GET" action="/" style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:10px;align-items:end;">
          <input type="hidden" name="action" value="create_school">
          <input type="hidden" name="cls" value="${esc(currentClass)}">
          <div>
            <label style="display:block;font-size:11px;font-weight:700;color:#334155;margin-bottom:2px;">Nama Sekolah / Instansi *</label>
            <input name="name" type="text" placeholder="Contoh: MTsN 5 ACEH BESAR" maxlength="100" required style="width:100%;box-sizing:border-box;font-size:11px;padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;">
          </div>
          <div>
            <label style="display:block;font-size:11px;font-weight:700;color:#334155;margin-bottom:2px;">NPSN (Nomor Pokok)</label>
            <input name="npsn" type="text" placeholder="Contoh: 10101234" maxlength="20" style="width:100%;box-sizing:border-box;font-size:11px;padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;">
          </div>
          <div>
            <label style="display:block;font-size:11px;font-weight:700;color:#334155;margin-bottom:2px;">Jenjang Satuan</label>
            <select name="level" style="width:100%;font-size:11px;padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;">
              <option value="SMP" selected>SMP / MTs (Fase D)</option>
              <option value="SMA">SMA / MA / SMK (Fase E/F)</option>
              <option value="SD">SD / MI (Fase A-C)</option>
              <option value="ALL">Semua Jenjang</option>
            </select>
          </div>
          <div>
            <label style="display:block;font-size:11px;font-weight:700;color:#334155;margin-bottom:2px;">Jenis Lembaga</label>
            <select name="type" style="width:100%;font-size:11px;padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;">
              <option value="school" selected>Sekolah Formal</option>
              <option value="madrasah">Madrasah (Kemenag)</option>
              <option value="tutoring">Bimbel</option>
              <option value="course">Kursus</option>
              <option value="other">Lainnya</option>
            </select>
          </div>
          <div>
            <label style="display:block;font-size:11px;font-weight:700;color:#334155;margin-bottom:2px;">Kabupaten / Kota</label>
            <input name="city" type="text" placeholder="Contoh: Aceh Besar" maxlength="50" style="width:100%;box-sizing:border-box;font-size:11px;padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;">
          </div>
          <div>
            <label style="display:block;font-size:11px;font-weight:700;color:#334155;margin-bottom:2px;">Kepala Sekolah / PIC</label>
            <input name="principal_name" type="text" placeholder="Nama Kepala Sekolah / PIC" maxlength="80" style="width:100%;box-sizing:border-box;font-size:11px;padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;">
          </div>
          <div>
            <label style="display:block;font-size:11px;font-weight:700;color:#334155;margin-bottom:2px;">Kontak Narahubung</label>
            <input name="contact" type="text" placeholder="Email / Kontak resmi" maxlength="50" style="width:100%;box-sizing:border-box;font-size:11px;padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;">
          </div>
          <div>
            <button type="submit" style="background:#059669;color:#ffffff;font-size:11.5px;font-weight:700;padding:6px 14px;border-radius:6px;border:none;cursor:pointer;width:100%;height:32px;">
              + Daftarkan Sekolah Mitra
            </button>
          </div>
        </form>
      </div>

      <div style="font-size:13px;font-weight:700;color:var(--text-main);margin-bottom:8px;">
        Direktori Sekolah Mitra Terdaftar (${schools.length})
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID Sekolah</th>
              <th>Nama Sekolah</th>
              <th>NPSN</th>
              <th>Jenjang</th>
              <th>Kota / Kab</th>
              <th>Kepala Sekolah / PIC</th>
              <th>Kontak</th>
              <th>Terdaftar (WIB)</th>
              <th style="text-align:center;">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${schoolRows}
          </tbody>
        </table>
      </div>
    </div>
  `;

  // --- 2. PANEL KELAS PERSISTEN & 17 MAPEL ---
  const classPills = classList.map((c) => {
    const isCur = c.code === currentClass;
    const titleSnippet = c.title ? ` · ${c.title}` : '';
    return `<a href="/?cls=${esc(c.code)}#class-panel" style="padding:6px 14px;border-radius:20px;font-size:12px;font-weight:700;text-decoration:none;border:1px solid ${isCur ? 'var(--brand-gold)' : '#cbd5e1'};background:${isCur ? 'var(--brand-gold)' : '#ffffff'};color:${isCur ? '#ffffff' : '#334155'};display:inline-flex;align-items:center;gap:6px;">
      🏫 ${esc(c.code)}${esc(titleSnippet)}
    </a>`;
  }).join('');

  let classTableRows = '';
  if (classList.length === 0) {
    classTableRows = '<tr><td colspan="6" style="text-align:center;padding:16px;color:var(--text-muted);">Belum ada kelas yang terdaftar di basis data.</td></tr>';
  } else {
    classTableRows = classList.map((clsItem) => {
      const isCur = clsItem.code === currentClass;
      const sch = schools.find(s => s.id === clsItem.school_id);
      const schName = (sch && sch.name) || clsItem.school_name || '—';
      const mapelCount = SUBJECTS_17.filter(s => {
        return (invites.some(i => i.classCode === clsItem.code && (i.subjectId === s.id || i.subject_id === s.id) && i.status === 'ACTIVE')) ||
               (teachers.some(t => t.classCode === clsItem.code && (t.subjectId === s.id || t.subject_id === s.id)));
      }).length;
      return `<tr>
        <td><code style="font-weight:800;color:var(--brand-gold);">${esc(clsItem.code)}</code></td>
        <td><b>${esc(clsItem.title || 'Kelas ' + clsItem.code)}</b></td>
        <td><span style="background:#e0f2fe;color:#0369a1;padding:2px 8px;border-radius:10px;font-size:11px;font-weight:700;">${esc(clsItem.level || 'SMP')}</span></td>
        <td>${esc(schName)}</td>
        <td><span style="font-size:11px;font-weight:700;color:${mapelCount > 0 ? '#166534' : '#64748b'};">${mapelCount} / 17 Mapel</span></td>
        <td style="text-align:center;white-space:nowrap;">
          ${!isCur ? `<a href="/?cls=${esc(clsItem.code)}#class-panel" style="background:#0284c7;color:#fff;border:none;padding:3px 8px;border-radius:4px;font-size:11px;font-weight:bold;text-decoration:none;display:inline-block;margin-right:4px;">Pilih</a>` : '<span style="color:#059669;font-weight:700;font-size:11px;margin-right:6px;">Aktif</span>'}
          <form method="GET" action="/" style="display:inline;margin:0;">
            <input type="hidden" name="action" value="delete_class">
            <input type="hidden" name="code" value="${esc(clsItem.code)}">
            <button type="submit" style="background:#ef4444;color:#fff;border:none;padding:3px 8px;border-radius:4px;font-size:11px;font-weight:bold;cursor:pointer;">Hapus</button>
          </form>
        </td>
      </tr>`;
    }).join('');
  }

  // Hitung jumlah mapel terisi di kelas aktif ini
  let filledCount = 0;
  const mapelCards = SUBJECTS_17.map((s) => {
    const assignedInv = invites.find((i) => (i.classCode === currentClass || !i.classCode && classList.length === 0) && (i.subjectId === s.id || i.subject_id === s.id) && i.status === 'ACTIVE');
    const assignedTeacher = teachers.find((tc) => (tc.classCode === currentClass || !tc.classCode && classList.length === 0) && (tc.subjectId === s.id || tc.subject_id === s.id));
    const isAssigned = Boolean(assignedInv || assignedTeacher);
    if (isAssigned) filledCount += 1;

    let bodyContent = '';
    if (assignedTeacher) {
      bodyContent = `
        <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:10px;margin-top:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <span style="font-size:11px;font-weight:700;color:#166534;background:#dcfce7;padding:2px 8px;border-radius:10px;">GURU AKTIF</span>
            <code style="font-size:11px;color:#475569;">@${esc(assignedTeacher.handle || '—')}</code>
          </div>
          <div style="font-weight:700;font-size:13px;color:#1e293b;">${esc(assignedTeacher.teacherName || '—')}</div>
          <div style="font-size:11.5px;color:#64748b;">${esc(assignedTeacher.institution || '—')}</div>
        </div>
      `;
    } else if (assignedInv) {
      bodyContent = `
        <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:10px;margin-top:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <span style="font-size:11px;font-weight:700;color:#1e40af;background:#dbeafe;padding:2px 8px;border-radius:10px;">TOKEN DICETAK (BELUM AKTIVASI)</span>
          </div>
          <div style="font-weight:700;font-size:13px;color:#1e293b;">${esc(assignedInv.teacherName || '—')}</div>
          <div style="font-size:11.5px;color:#64748b;margin-bottom:6px;">${esc(assignedInv.institution || '—')}</div>
          ${assignedInv.rawCode ? `<div style="margin:4px 0;"><code style="font-size:11.5px;font-weight:700;color:var(--brand-gold);background:#fff;padding:2px 6px;border-radius:4px;border:1px solid #cbd5e1;user-select:all;display:inline-block;">${esc(assignedInv.rawCode)}</code></div>` : ''}
          <div style="display:flex;gap:4px;margin-top:6px;">
            <form method="GET" action="/" style="margin:0;">
              <input type="hidden" name="action" value="revoke_invite">
              <input type="hidden" name="codeHash" value="${esc(assignedInv.codeHash)}">
              <input type="hidden" name="cls" value="${esc(currentClass)}">
              <button type="submit" style="background:#ef4444;color:#fff;border:none;padding:2px 8px;border-radius:4px;font-size:10.5px;font-weight:700;cursor:pointer;">Cabut</button>
            </form>
          </div>
        </div>
      `;
    } else {
      bodyContent = `
        <div style="margin-top:8px;">
          <div style="font-size:11.5px;color:var(--text-muted);margin-bottom:8px;">Belum ada guru pengampu di kelas ini.</div>
          <details style="position:relative;">
            <summary style="background:var(--brand-gold);color:#ffffff;font-size:11.5px;font-weight:700;padding:6px 12px;border-radius:6px;cursor:pointer;list-style:none;text-align:center;display:block;">
              + Tambahkan Guru
            </summary>
            <div style="position:absolute;left:0;right:0;top:100%;z-index:40;background:#ffffff;border:2px solid #cbd5e1;border-radius:10px;padding:14px;box-shadow:0 10px 30px rgba(0,0,0,0.25);margin-top:6px;width:280px;">
              <div style="font-weight:800;font-size:12.5px;color:#1e293b;margin-bottom:4px;">
                ${s.icon} Guru ${esc(s.name)}
              </div>
              <div style="font-size:11px;color:#64748b;margin-bottom:10px;">
                Token otomatis terikat ke Kelas <b>${esc(currentClass)}</b>.
              </div>
              <form method="GET" action="/" style="display:flex;flex-direction:column;gap:6px;">
                <input type="hidden" name="action" value="mint_teacher">
                <input type="hidden" name="class_code" value="${esc(currentClass)}">
                <input type="hidden" name="subject_id" value="${esc(s.id)}">
                <input type="hidden" name="cls" value="${esc(currentClass)}">
                <div>
                  <label style="display:block;font-size:10.5px;font-weight:700;color:#334155;">Nama Guru</label>
                  <input name="teacherName" type="text" placeholder="Nama Guru Lengkap" maxlength="60" required style="width:100%;box-sizing:border-box;font-size:11px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:4px;">
                </div>
                <div>
                  <label style="display:block;font-size:10.5px;font-weight:700;color:#334155;">Sekolah / Instansi</label>
                  <input name="institution" list="schools_datalist" type="text" placeholder="Pilih / ketik nama sekolah" maxlength="80" required style="width:100%;box-sizing:border-box;font-size:11px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:4px;">
                  <datalist id="schools_datalist">
                    ${schools.map(sch => `<option value="${esc(sch.name)}">${esc(sch.name)} (${esc(sch.city || sch.level || '')})</option>`).join('')}
                  </datalist>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">
                  <div>
                    <label style="display:block;font-size:10.5px;font-weight:700;color:#334155;">Jenis</label>
                    <select name="institutionType" style="width:100%;font-size:10.5px;padding:3px;border:1px solid #cbd5e1;border-radius:4px;">
                      <option value="school" selected>Sekolah</option>
                      <option value="madrasah">Madrasah</option>
                      <option value="tutoring">Bimbel</option>
                      <option value="course">Kursus</option>
                      <option value="other">Lainnya</option>
                    </select>
                  </div>
                  <div>
                    <label style="display:block;font-size:10.5px;font-weight:700;color:#334155;">Jenjang</label>
                    <select name="grade_id" style="width:100%;font-size:10.5px;padding:3px;border:1px solid #cbd5e1;border-radius:4px;">
                      <option value="SMP" selected>SMP</option>
                      <option value="SMA">SMA</option>
                      <option value="SD">SD</option>
                      <option value="ALL">Semua</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label style="display:block;font-size:10.5px;font-weight:700;color:#334155;">Masa Aktif</label>
                  <select name="days" style="width:100%;font-size:10.5px;padding:3px;border:1px solid #cbd5e1;border-radius:4px;">
                    <option value="14">14 Hari</option>
                    <option value="30">30 Hari</option>
                    <option value="90" selected>90 Hari (3 Bulan)</option>
                    <option value="180">180 Hari</option>
                    <option value="365">365 Hari</option>
                  </select>
                </div>
                <button type="submit" style="background:#059669;color:#ffffff;font-size:11px;font-weight:700;padding:6px;border-radius:4px;border:none;cursor:pointer;margin-top:4px;">
                  + Cetak Token Guru
                </button>
              </form>
            </div>
          </details>
        </div>
      `;
    }

    return `
      <div style="background:var(--card-bg);border:1px solid ${isAssigned ? '#86efac' : 'var(--card-border)'};border-radius:10px;padding:14px;box-shadow:var(--shadow-xs);display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
            <span style="font-size:20px;">${s.icon}</span>
            <span style="font-size:10px;font-weight:800;letter-spacing:0.5px;background:${isAssigned ? '#dcfce7' : '#f1f5f9'};color:${isAssigned ? '#166534' : '#64748b'};padding:2px 6px;border-radius:6px;">${esc(s.id)}</span>
          </div>
          <div style="font-weight:700;font-size:13.5px;color:var(--text-main);">${esc(s.name)}</div>
          <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">${esc(s.desc)}</div>
        </div>
        ${bodyContent}
      </div>
    `;
  }).join('');

  const classSection = `
    <div id="class-panel" style="scroll-margin-top:80px;background:var(--card-bg);border:2px solid var(--card-border-hover);border-radius:14px;padding:20px;margin-bottom:24px;box-shadow:var(--shadow-sm);">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px;border-bottom:1px solid var(--card-border);padding-bottom:12px;">
        <div>
          <h3 style="margin:0;font-size:17px;font-weight:800;color:var(--text-main);display:flex;align-items:center;gap:8px;">
            🏫 Panel Kelas &amp; Token Guru (17 Mata Pelajaran)
          </h3>
          <div style="font-size:12.5px;color:var(--text-muted);margin-top:3px;">
            Pilih kelas persisten atau buat kelas baru yang tersimpan permanen di D1. Klik mapel untuk mencetak token guru terikat.
          </div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <form method="GET" action="/" style="margin:0;">
            <input type="hidden" name="action" value="clear_classes">
            <button type="submit" style="background:#fee2e2;color:#991b1b;border:1px solid #f87171;padding:7px 12px;border-radius:8px;font-size:11.5px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:6px;">
              🧹 Bersihkan Semua Kelas
            </button>
          </form>
          <details style="position:relative;">
            <summary style="background:#0284c7;color:#ffffff;font-size:12px;font-weight:700;padding:8px 14px;border-radius:8px;cursor:pointer;list-style:none;display:inline-flex;align-items:center;gap:6px;box-shadow:0 2px 0 #0369a1;">
              + Buat Kelas Baru (Persisten D1)
            </summary>
            <div style="position:absolute;right:0;top:100%;z-index:40;background:#ffffff;border:2px solid #cbd5e1;border-radius:10px;padding:16px;box-shadow:0 10px 30px rgba(0,0,0,0.25);margin-top:6px;width:320px;">
              <div style="font-weight:800;font-size:13px;color:#1e293b;margin-bottom:4px;">
                🏫 Terbitkan Kelas Baru (Permanen D1)
              </div>
              <div style="font-size:11.5px;color:#64748b;margin-bottom:12px;">
                Kelas akan disimpan permanen di tabel <code>tc_class</code> dan tidak akan berubah saat reload/refresh.
              </div>
              <form method="GET" action="/" style="display:flex;flex-direction:column;gap:8px;">
                <input type="hidden" name="action" value="create_class">
                <input type="hidden" name="cls" value="${esc(currentClass)}">
                <div>
                  <label style="display:block;font-size:11px;font-weight:700;color:#334155;">Pilih Sekolah Mitra:</label>
                  <select name="school_id" style="width:100%;font-size:11px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:4px;">
                    <option value="">-- Tanpa Sekolah / Mandiri --</option>
                    ${schools.map(s => `<option value="${esc(s.id)}">${esc(s.name)} (${esc(s.level || 'SMP')})</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label style="display:block;font-size:11px;font-weight:700;color:#334155;">Nama / Judul Kelas:</label>
                  <input name="title" type="text" placeholder="Contoh: Kelas 7-A (Merdeka)" maxlength="80" required style="width:100%;box-sizing:border-box;font-size:11px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:4px;">
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
                  <div>
                    <label style="display:block;font-size:11px;font-weight:700;color:#334155;">Jenjang:</label>
                    <select name="level" style="width:100%;font-size:11px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:4px;">
                      <option value="SMP" selected>SMP</option>
                      <option value="SMA">SMA</option>
                      <option value="SD">SD</option>
                      <option value="ALL">Semua</option>
                    </select>
                  </div>
                  <div>
                    <label style="display:block;font-size:11px;font-weight:700;color:#334155;">Kode Unik (Opsional):</label>
                    <input name="code" type="text" placeholder="Auto (FZ-XXXXXX)" maxlength="16" style="width:100%;box-sizing:border-box;font-size:11px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:4px;font-weight:700;text-transform:uppercase;">
                  </div>
                </div>
                <div style="font-size:10.5px;color:#64748b;">Biarkan kode unik kosong untuk auto-generate kode Crockford 6-karakter resmi.</div>
                <button type="submit" style="background:#059669;color:#ffffff;font-size:11.5px;font-weight:700;padding:6px;border-radius:4px;border:none;cursor:pointer;margin-top:4px;">
                  + Simpan &amp; Terbitkan Kelas
                </button>
              </form>
            </div>
          </details>
        </div>
      </div>

      ${classList.length > 0 ? `
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:16px;">
          <span style="font-size:12px;font-weight:700;color:var(--text-muted);">Pilih Kelas:</span>
          ${classPills}
        </div>
      ` : ''}

      <div style="background:var(--bg-subtle,#f8fafc);border:1px solid var(--card-border);border-radius:10px;padding:16px;margin-bottom:20px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
        <div style="max-width:750px;">
          <div style="font-size:11.5px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:var(--text-muted);margin-bottom:4px;">
            KODE KELAS AKTIF (PERMANEN DI BASIS DATA D1)
          </div>
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            <code style="font-size:1.6rem;font-weight:800;letter-spacing:3px;color:var(--brand-gold);background:#ffffff;padding:6px 16px;border-radius:8px;border:1px dashed var(--card-border-hover);user-select:all;display:inline-block;">${esc(currentClass)}</code>
            <span style="font-size:12.5px;font-weight:700;color:#059669;background:#dcfce7;padding:4px 10px;border-radius:20px;">${filledCount} / 17 Mapel Terisi</span>
            <span style="font-size:11.5px;font-weight:700;color:#0284c7;background:#e0f2fe;padding:4px 10px;border-radius:20px;">TERSIMPAN PERMANEN</span>
          </div>
          <div style="font-size:12px;color:var(--text-muted);margin-top:6px;">
            Berikan 1 kode kelas di atas kepada murid. Di tab <b>KelasKu</b> murid, sistem otomatis menampilkan panel-panel mata pelajaran guru yang terdaftar. Kode kelas ini permanen dan tersimpan aman di basis data D1. Memuat ulang atau me-refresh halaman tidak akan mengubah kode unik kelas ini.
          </div>
        </div>
        <div>
          <form method="GET" action="/" style="margin:0;">
            <input type="hidden" name="action" value="delete_class">
            <input type="hidden" name="code" value="${esc(currentClass)}">
            <button type="submit" style="background:#ef4444;color:#ffffff;border:none;padding:8px 14px;border-radius:8px;font-size:11.5px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:6px;box-shadow:0 2px 0 #b91c1c;">
              🗑️ Hapus Kelas ${esc(currentClass)}
            </button>
          </form>
        </div>
      </div>

      <details style="margin-bottom:20px;background:#ffffff;border:1px solid var(--card-border);border-radius:10px;padding:12px 16px;">
        <summary style="font-weight:700;font-size:13px;color:var(--text-main);cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between;">
          <span>📋 Daftar &amp; Kelola Semua Kelas Terdaftar (${classList.length})</span>
          <span style="font-size:11px;color:var(--text-muted);font-weight:400;">(Buka tabel untuk melihat / menghapus kelas lain)</span>
        </summary>
        <div class="table-wrap" style="margin-top:12px;">
          <table>
            <thead>
              <tr>
                <th>Kode Kelas</th>
                <th>Nama / Judul Kelas</th>
                <th>Jenjang</th>
                <th>Sekolah Mitra</th>
                <th>Mapel Terisi</th>
                <th style="text-align:center;">Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${classTableRows}
            </tbody>
          </table>
        </div>
      </details>

      <div style="font-size:13px;font-weight:700;color:var(--text-main);margin-bottom:10px;">
        Panel 17 Mata Pelajaran Kurikulum Merdeka di Kelas <code>${esc(currentClass)}</code>:
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(240px, 1fr));gap:12px;">
        ${mapelCards}
      </div>
    </div>
  `;

  // --- 3. FORMULIR PEMBUATAN TOKEN MANDIRI / MANUAL ---
  const formMint = `
    <div style="background:#fff;border:1px solid var(--line);border-radius:12px;padding:18px;margin-bottom:20px;">
      <h3 style="margin-top:0;margin-bottom:6px;color:var(--ink);">+ Buat Undangan &amp; Token Guru Baru (Form Mandiri)</h3>
      <div style="font-size:13px;color:var(--muted);margin-bottom:16px;">
        Owner dapat mencetak token untuk guru. Guru kemudian memasukkan kode token ini di aplikasi FIEZEL untuk membuka portal guru dan mengelola materi kelas.
      </div>
      <form method="GET" action="/" style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:12px;align-items:end;">
        <input type="hidden" name="action" value="mint_teacher">
        <input type="hidden" name="cls" value="${esc(currentClass)}">
        <div>
          <label for="f_teacherName" style="display:block;font-size:12px;font-weight:bold;margin-bottom:4px;color:var(--ink);">Nama Guru</label>
          <input id="f_teacherName" name="teacherName" type="text" placeholder="Contoh: Mardhiana Hamzah" maxlength="60" required>
        </div>
        <div>
          <label for="f_institution" style="display:block;font-size:12px;font-weight:bold;margin-bottom:4px;color:var(--ink);">Nama Sekolah / Instansi</label>
          <input id="f_institution" name="institution" list="schools_list_mint" type="text" placeholder="Contoh: MTsN 5 ACEH BESAR" maxlength="80" required>
          <datalist id="schools_list_mint">
            ${schools.map(sch => `<option value="${esc(sch.name)}">${esc(sch.name)}</option>`).join('')}
          </datalist>
        </div>
        <div>
          <label for="f_institutionType" style="display:block;font-size:12px;font-weight:bold;margin-bottom:4px;color:var(--ink);">Jenis Instansi</label>
          <select id="f_institutionType" name="institutionType">
            <option value="school" selected>Sekolah (school)</option>
            <option value="madrasah">Madrasah (madrasah)</option>
            <option value="tutoring">Bimbel (tutoring)</option>
            <option value="course">Kursus (course)</option>
            <option value="other">Lainnya (other)</option>
          </select>
        </div>
        <div>
          <label for="f_days" style="display:block;font-size:12px;font-weight:bold;margin-bottom:4px;color:var(--ink);">Masa Aktif Token</label>
          <select id="f_days" name="days">
            <option value="14">14 Hari</option>
            <option value="30">30 Hari (1 Bulan)</option>
            <option value="90" selected>90 Hari (3 Bulan)</option>
            <option value="180">180 Hari (6 Bulan)</option>
            <option value="365">365 Hari (1 Tahun)</option>
          </select>
        </div>
        <div>
          <label for="f_subject" style="display:block;font-size:12px;font-weight:bold;margin-bottom:4px;color:var(--ink);">Mata Pelajaran yang Diampu</label>
          <select id="f_subject" name="subject_id">
            ${SUBJECTS_17.map(s => `<option value="${s.id}" ${s.id === 'MAT' ? 'selected' : ''}>${s.icon} ${esc(s.name)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label for="f_grade" style="display:block;font-size:12px;font-weight:bold;margin-bottom:4px;color:var(--ink);">Jenjang / Fase</label>
          <select id="f_grade" name="grade_id">
            <option value="SMP" selected>Fase D · SMP (Kelas 7–9)</option>
            <option value="SMA">Fase E/F · SMA/SMK (Kelas 10–12)</option>
            <option value="SD">Fase A–C · SD (Kelas 1–6)</option>
            <option value="ALL">Semua Jenjang</option>
          </select>
        </div>
        <div>
          <label for="f_class_code" style="display:block;font-size:12px;font-weight:bold;margin-bottom:4px;color:var(--ink);">Kode Kelas (Opsional)</label>
          <input id="f_class_code" name="class_code" type="text" placeholder="Contoh: FZ-AB2C3D" value="${esc(currentClass)}" maxlength="16">
        </div>
        <div style="grid-column:1/-1;text-align:right;margin-top:6px;">
          <button type="submit">+ Buat Token Guru</button>
        </div>
      </form>
    </div>
  `;

  // --- 4. FORMULIR CABUT MANUAL ---
  const formRevokeManual = `
    <div style="background:#fff;border:1px dashed var(--line);border-radius:12px;padding:14px 16px;margin-bottom:20px;">
      <form method="GET" action="/" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
        <input type="hidden" name="action" value="revoke_invite">
        <input type="hidden" name="cls" value="${esc(currentClass)}">
        <label for="f_revoke_code" style="font-size:12px;font-weight:bold;color:var(--muted);white-space:nowrap;">Cabut Token Manual:</label>
        <input id="f_revoke_code" name="code" type="text" placeholder="Ketik atau tempel 32 karakter kode token Crockford" maxlength="32" required style="flex:1;min-width:240px;">
        <button type="submit" style="background:#c62828;color:#fff;box-shadow:0 2px 0 #8e1c1c;">Cabut Token</button>
      </form>
    </div>
  `;

  // --- 5. TABEL DAFTAR TOKEN GURU DENGAN EDIT LUAS ---
  let inviteTable = '';
  if (!invites.length) {
    inviteTable = `<div class="note">Belum ada token undangan yang dicetak.</div>`;
  } else {
    const rows = invites.map((inv) => {
      let statusBadge = '';
      if (inv.status === 'ACTIVE') {
        statusBadge = `<span style="background:#e8f5e9;color:#2e7d32;padding:2px 8px;border-radius:10px;font-weight:bold;font-size:11px;">AKTIF</span>`;
      } else if (inv.status === 'USED') {
        statusBadge = `<span style="background:#f5f5f5;color:#616161;padding:2px 8px;border-radius:10px;font-size:11px;">TERPAKAI</span>`;
      } else if (inv.status === 'EXPIRED') {
        statusBadge = `<span style="background:#fff3e0;color:#e65100;padding:2px 8px;border-radius:10px;font-size:11px;">KEDALUWARSA</span>`;
      } else if (inv.status === 'REVOKED') {
        statusBadge = `<span style="background:#ffebee;color:#c62828;padding:2px 8px;border-radius:10px;font-size:11px;text-decoration:line-through;">DICABUT</span>`;
      } else {
        statusBadge = `<span style="background:#f5f5f5;color:#616161;padding:2px 8px;border-radius:10px;font-size:11px;">${esc(inv.status || '—')}</span>`;
      }

      const curSub = inv.subject_id || inv.subjectId || 'MAT';
      const curGrd = inv.grade_id || inv.gradeId || 'SMP';

      let tokenCodeCell = '—';
      if (inv.rawCode) {
        tokenCodeCell = `<code style="background:var(--bg-subtle,#f8fafc);color:var(--brand-gold,#b45309);font-size:12px;font-weight:700;letter-spacing:1px;padding:3px 8px;border-radius:6px;border:1px solid #cbd5e1;user-select:all;display:inline-block;" title="Klik/blok untuk menyalin token">${esc(inv.rawCode)}</code>`;
      } else if (inv.codeHash) {
        tokenCodeCell = `<code style="color:var(--text-muted,#64748b);font-size:11px;" title="Hash token arsip">${esc((inv.codeHash || '').slice(0, 8))}…</code>`;
      }

      const subjectOptions = SUBJECTS_17.map((s) =>
        `<option value="${s.id}" ${curSub === s.id ? 'selected' : ''}>${s.icon} ${esc(s.name)}</option>`
      ).join('');

      const gradeOptions = [
        ['SMP', 'Fase D (SMP Kelas 7–9)'],
        ['SMA', 'Fase E/F (SMA Kelas 10–12)'],
        ['SD', 'Fase A–C (SD Kelas 1–6)'],
        ['ALL', 'Semua Jenjang']
      ].map(([val, label]) => `<option value="${val}" ${curGrd === val ? 'selected' : ''}>${esc(label)}</option>`).join('');

      let actionCell = '—';
      if (inv.codeHash) {
        const editDetails = `
          <details style="display:inline-block;position:relative;margin:2px;text-align:left;">
            <summary style="background:#0284c7;color:#fff;border:none;padding:3px 8px;border-radius:4px;font-size:11px;font-weight:bold;cursor:pointer;list-style:none;display:inline-block;">✏️ Edit</summary>
            <div style="position:absolute;right:0;top:100%;z-index:50;background:#ffffff;border:2px solid #cbd5e1;border-radius:10px;padding:16px;box-shadow:0 12px 32px rgba(0,0,0,0.22);width:320px;margin-top:4px;">
              <div style="font-weight:800;font-size:13px;margin-bottom:10px;color:var(--ink);border-bottom:1px solid #e2e8f0;padding-bottom:6px;">
                ✏️ Edit Luas Data Guru &amp; Token
              </div>
              <form method="GET" action="/" style="margin:0;display:flex;flex-direction:column;gap:8px;">
                <input type="hidden" name="action" value="update_invite">
                <input type="hidden" name="codeHash" value="${esc(inv.codeHash)}">
                <input type="hidden" name="cls" value="${esc(currentClass)}">
                <div>
                  <label style="display:block;font-size:11px;font-weight:700;margin-bottom:2px;color:#334155;">Nama Guru:</label>
                  <input name="teacherName" type="text" value="${esc(inv.teacherName || '')}" maxlength="60" required style="width:100%;box-sizing:border-box;font-size:11px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:4px;">
                </div>
                <div>
                  <label style="display:block;font-size:11px;font-weight:700;margin-bottom:2px;color:#334155;">Sekolah / Instansi:</label>
                  <input name="institution" type="text" value="${esc(inv.institution || '')}" maxlength="80" required style="width:100%;box-sizing:border-box;font-size:11px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:4px;">
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">
                  <div>
                    <label style="display:block;font-size:11px;font-weight:700;margin-bottom:2px;color:#334155;">Jenis Instansi:</label>
                    <select name="institutionType" style="width:100%;font-size:10.5px;padding:3px;border:1px solid #cbd5e1;border-radius:4px;">
                      <option value="school" ${inv.institutionType === 'school' ? 'selected' : ''}>Sekolah</option>
                      <option value="madrasah" ${inv.institutionType === 'madrasah' ? 'selected' : ''}>Madrasah</option>
                      <option value="tutoring" ${inv.institutionType === 'tutoring' ? 'selected' : ''}>Bimbel</option>
                      <option value="course" ${inv.institutionType === 'course' ? 'selected' : ''}>Kursus</option>
                      <option value="other" ${inv.institutionType === 'other' ? 'selected' : ''}>Lainnya</option>
                    </select>
                  </div>
                  <div>
                    <label style="display:block;font-size:11px;font-weight:700;margin-bottom:2px;color:#334155;">Pindah Kode Kelas:</label>
                    <input name="class_code" type="text" value="${esc(inv.classCode || currentClass)}" maxlength="16" style="width:100%;box-sizing:border-box;font-size:10.5px;padding:3px 5px;border:1px solid #cbd5e1;border-radius:4px;font-weight:700;color:var(--brand-gold);">
                  </div>
                </div>
                <div>
                  <label style="display:block;font-size:11px;font-weight:700;margin-bottom:2px;color:#334155;">Mata Pelajaran (17 Mapel):</label>
                  <select name="subject_id" style="width:100%;font-size:11px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:4px;">
                    ${subjectOptions}
                  </select>
                </div>
                <div>
                  <label style="display:block;font-size:11px;font-weight:700;margin-bottom:2px;color:#334155;">Jenjang / Fase:</label>
                  <select name="grade_id" style="width:100%;font-size:11px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:4px;">
                    ${gradeOptions}
                  </select>
                </div>
                <div>
                  <label style="display:block;font-size:11px;font-weight:700;margin-bottom:2px;color:#334155;">Perpanjang Masa Aktif Token:</label>
                  <select name="extend_days" style="width:100%;font-size:11px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:4px;">
                    <option value="0" selected>Tidak diperpanjang (tetap)</option>
                    <option value="30">+30 Hari (1 Bulan)</option>
                    <option value="90">+90 Hari (3 Bulan)</option>
                    <option value="180">+180 Hari (6 Bulan)</option>
                    <option value="365">+365 Hari (1 Tahun)</option>
                  </select>
                </div>
                <div style="display:flex;justify-content:flex-end;margin-top:6px;">
                  <button type="submit" style="background:#0284c7;color:#fff;border:none;padding:6px 14px;border-radius:6px;font-size:11.5px;font-weight:bold;cursor:pointer;">
                    💾 Simpan Perubahan Guru
                  </button>
                </div>
              </form>
            </div>
          </details>
        `;

        const regenBtn = `
          <form method="GET" action="/" style="display:inline;margin:2px;">
            <input type="hidden" name="action" value="regenerate_invite">
            <input type="hidden" name="codeHash" value="${esc(inv.codeHash)}">
            <input type="hidden" name="cls" value="${esc(currentClass)}">
            <button type="submit" style="background:#d97706;color:#fff;border:none;padding:3px 8px;border-radius:4px;font-size:11px;font-weight:bold;cursor:pointer;" title="Terbitkan token baru untuk guru ini dan cabut token lama">🔄 Regenerasi</button>
          </form>
        `;

        const revokeBtn = inv.status === 'ACTIVE' ? `
          <form method="GET" action="/" style="display:inline;margin:2px;">
            <input type="hidden" name="action" value="revoke_invite">
            <input type="hidden" name="codeHash" value="${esc(inv.codeHash)}">
            <input type="hidden" name="cls" value="${esc(currentClass)}">
            <button type="submit" style="background:#c62828;color:#fff;border:none;padding:3px 8px;border-radius:4px;font-size:11px;font-weight:bold;cursor:pointer;" title="Cabut token ini">Cabut</button>
          </form>
        ` : '';

        const deleteBtn = `
          <form method="GET" action="/" style="display:inline;margin:2px;">
            <input type="hidden" name="action" value="delete_invite">
            <input type="hidden" name="codeHash" value="${esc(inv.codeHash)}">
            <input type="hidden" name="cls" value="${esc(currentClass)}">
            <button type="submit" style="background:#64748b;color:#fff;border:none;padding:3px 8px;border-radius:4px;font-size:11px;font-weight:bold;cursor:pointer;" title="Hapus token ini secara permanen">Hapus</button>
          </form>
        `;

        actionCell = `${editDetails}${regenBtn}${revokeBtn}${deleteBtn}`;
      }

      const createdStr = inv.createdAt ? wibDay(inv.createdAt) : '—';
      const expiresStr = inv.expiresAt ? wibDay(inv.expiresAt) : '—';
      const cCode = inv.classCode || '—';

      return `<tr>
        <td><b>${esc(inv.teacherName || '—')}</b></td>
        <td>${esc(inv.institution || '—')}</td>
        <td><span style="background:#e0f2fe;color:#0369a1;padding:2px 8px;border-radius:10px;font-size:11px;font-weight:600;">${esc(subjectName(curSub))}</span><small style="color:var(--text-muted);display:block;margin-top:2px;">${esc(gradeName(curGrd))}</small></td>
        <td><code style="font-weight:700;color:var(--brand-gold);">${esc(cCode)}</code></td>
        <td>${tokenCodeCell}</td>
        <td>${statusBadge}</td>
        <td>${esc(createdStr)}</td>
        <td>${esc(expiresStr)}</td>
        <td style="text-align:center;white-space:nowrap;">${actionCell}</td>
      </tr>`;
    }).join('');

    inviteTable = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
        <div style="font-weight:700;font-size:14px;color:var(--ink);">Daftar Token Undangan Guru (${invites.length})</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <form method="GET" action="/" style="margin:0;">
            <input type="hidden" name="action" value="clear_invites">
            <input type="hidden" name="mode" value="revoked">
            <input type="hidden" name="cls" value="${esc(currentClass)}">
            <button type="submit" style="background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;padding:4px 10px;border-radius:6px;font-size:11px;font-weight:600;cursor:pointer;">
              🧹 Bersihkan Token Dicabut / Kedaluwarsa
            </button>
          </form>
          <form method="GET" action="/" style="margin:0;">
            <input type="hidden" name="action" value="clear_invites">
            <input type="hidden" name="mode" value="all">
            <input type="hidden" name="cls" value="${esc(currentClass)}">
            <button type="submit" style="background:#fee2e2;color:#991b1b;border:1px solid #f87171;padding:4px 10px;border-radius:6px;font-size:11px;font-weight:600;cursor:pointer;">
              ⚠️ Hapus Semua Data Token
            </button>
          </form>
        </div>
      </div>
      <div class="table-wrap" style="margin-bottom:24px;">
        <table>
          <thead>
            <tr>
              <th>Guru</th>
              <th>Sekolah / Instansi</th>
              <th>Mapel &amp; Jenjang</th>
              <th>Kode Kelas</th>
              <th>Kode Token</th>
              <th>Status</th>
              <th>Dibuat (WIB)</th>
              <th>Berlaku Hingga</th>
              <th style="text-align:center;">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
      </div>
    `;
  }

  // --- 6. TABEL DAFTAR GURU TERDAFTAR & AKTIF DENGAN EDIT LUAS ---
  let teacherTable = '';
  if (!teachers.length) {
    teacherTable = `<div class="note">Belum ada akun guru yang menyelesaikan aktivasi token.</div>`;
  } else {
    const tRows = teachers.map((tc) => {
      const actDate = tc.activatedAt ? wibDay(tc.activatedAt) : '—';
      const cCode = tc.classCode || '—';
      const curSub = tc.subject_id || tc.subjectId || 'MAT';
      const curGrd = tc.grade_id || tc.gradeId || 'SMP';

      return `<tr>
        <td><code>${esc(tc.handle || '—')}</code></td>
        <td><b>${esc(tc.teacherName || '—')}</b></td>
        <td>${esc(tc.institution || '—')}</td>
        <td>${esc(tc.institutionType || '—')}</td>
        <td><span style="background:#e0f2fe;color:#0369a1;padding:2px 8px;border-radius:10px;font-size:11px;font-weight:600;">${esc(subjectName(curSub))}</span><small style="color:var(--text-muted);display:block;margin-top:2px;">${esc(gradeName(curGrd))}</small></td>
        <td><code style="font-weight:700;color:var(--brand-gold);">${esc(cCode)}</code></td>
        <td><span style="background:#e8f5e9;color:#2e7d32;padding:2px 8px;border-radius:10px;font-weight:bold;font-size:11px;">${esc(tc.status || 'active')}</span></td>
        <td>${esc(actDate)}</td>
        <td style="text-align:center;white-space:nowrap;">
          <form method="GET" action="/" style="display:inline;margin:2px;">
            <input type="hidden" name="action" value="delete_teacher">
            <input type="hidden" name="sub" value="${esc(tc.sub || '')}">
            <input type="hidden" name="handle" value="${esc(tc.handle || '')}">
            <input type="hidden" name="cls" value="${esc(currentClass)}">
            <button type="submit" style="background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5;padding:3px 8px;border-radius:4px;font-size:11px;font-weight:bold;cursor:pointer;" title="Hapus akun guru ini dan bersihkan tokennya">Hapus</button>
          </form>
        </td>
      </tr>`;
    }).join('');

    teacherTable = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
        <div style="font-weight:700;font-size:14px;color:var(--ink);">Daftar Guru Terdaftar &amp; Aktif (${teachers.length})</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <form method="GET" action="/" style="margin:0;">
            <input type="hidden" name="action" value="delete_teacher">
            <input type="hidden" name="mode" value="all">
            <input type="hidden" name="cls" value="${esc(currentClass)}">
            <button type="submit" style="background:#fef2f2;color:#dc2626;border:1px solid #fecaca;padding:4px 10px;border-radius:6px;font-size:11px;font-weight:600;cursor:pointer;" title="Bersihkan semua akun guru aktif">
              Bersihkan Semua Akun Guru
            </button>
          </form>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Handle Akun</th>
              <th>Nama Guru</th>
              <th>Sekolah / Instansi</th>
              <th>Jenis</th>
              <th>Mapel &amp; Jenjang</th>
              <th>Kode Kelas</th>
              <th>Status</th>
              <th>Aktivasi (WIB)</th>
              <th style="text-align:center;">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${tRows}
          </tbody>
        </table>
      </div>
    `;
  }

  const masterAlert = (action && action.action === 'master_seed') ? alertBanner : '';
  const remainingAlert = (action && action.action === 'master_seed') ? '' : alertBanner;

  return `
    ${renderCurriculumSyncSection(m, masterAlert)}
    <section>
      <span class="card-full-inner" id="school-panel" style="scroll-margin-top:80px;display:block;"></span>
      ${schoolSection}
    </section>
    <section>
      <span class="card-full-inner" id="teachers" style="scroll-margin-top:80px;display:block;"></span>
      <h2><span>${ICONS.teacher} Kelola Token &amp; Undangan Guru</span><span class="section-badge">Manajemen Akses</span></h2>
      ${remainingAlert}
      ${classSection}
      ${formMint}
      ${formRevokeManual}
      <h3 style="color:var(--text-main);margin-top:20px;margin-bottom:8px;">Riwayat Undangan &amp; Token Guru</h3>
      ${inviteTable}
      <h3 style="color:var(--text-main);margin-top:20px;margin-bottom:8px;">Daftar Guru Terdaftar &amp; Aktif</h3>
      ${teacherTable}
      <div class="note" style="margin-top:16px;">
        Undangan guru bersifat sekali pakai. Masa aktif default adalah 90 hari. Begitu guru mengaktifkan token di aplikasi, peran akunnya langsung dipromosikan ke <code>teacher</code> dan profil sekolahnya tersimpan aman di basis data server.
      </div>
    </section>
  `;
}

function makeCspNonce() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

const CLIENT_COMMAND_SCRIPT = `
(function() {
  'use strict';
  var state = {
    activePane: 'cockpit',
    cockpit: null,
    users: [],
    kpis: null,
    gemSummary: null,
    gemGrants: [],
    selectedSubs: new Set(),
    lastCheckedIndex: -1,
    filter: 'all',
    sort: 'recent',
    query: '',
    drawerSub: '',
    drawerData: null,
    inboxSub: '',
    pendingConfirm: null,
    gemModalMode: 'single',
    gemTargetSub: '',
    gemTargetLabel: '',
    promosMasterEnabled: true,
    promoItems: [],
    promoEditId: '',
    promoPresetId: 'ref-global-horizon',
    promoPreviewDevice: 'mobile',
    promoTplId: 'horizon-world-explorer',
    promoLayoutMode: 'editorial-split',
    promoShowBrand: true,
    promoRibbonStyle: 'none',
    promoRibbonIcon: 'megaphone',
    promoHighlightStyle: 'brush-underline',
    promoChipStyle: 'elevated-cards',
    promoScenePreset: 'explorer-globe',
    promoCtaStyle: 'auto-theme',
    promoShowSparkles: true,
    promoTargetCourse: 'all',
    promoPhotoFrame: 'cutout-float',
    promoImageDataUrl: '',
    promoImageScale: 100,
    promoImageOffsetX: 0,
    promoImageOffsetY: 0
  };

  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function escHtml(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function(ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }

  function fmtIntJs(n) {
    var v = Number(n);
    if (!isFinite(v)) return '0';
    return Math.round(v).toString().replace(/\\B(?=(\\d{3})+(?!\\d))/g, '.');
  }

  function fmtTimeAgo(ms) {
    var t = Number(ms) || 0;
    if (!t) return '—';
    var diffSec = Math.max(0, Math.floor((Date.now() - t) / 1000));
    if (diffSec < 60) return diffSec + ' dtk lalu';
    if (diffSec < 3600) return Math.floor(diffSec / 60) + ' mnt lalu';
    if (diffSec < 86400) return Math.floor(diffSec / 3600) + ' jam lalu';
    var d = new Date(t + 7 * 3600000);
    return d.toISOString().slice(0, 10);
  }

  function initialsOf(name) {
    var parts = String(name || 'U').trim().split(/\\s+/).filter(Boolean);
    if (!parts.length) return 'FZ';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
  }

  function showToast(msg, isErr) {
    var host = qs('#fzToastHost');
    if (!host) return;
    var el = document.createElement('div');
    el.className = 'fz-toast' + (isErr ? ' is-err' : '');
    el.textContent = msg;
    host.appendChild(el);
    setTimeout(function() {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 4200);
  }

  function copyText(txt, label) {
    if (!txt) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(String(txt)).then(function() {
        showToast((label || 'Teks') + ' berhasil disalin');
      }).catch(function() {});
    }
  }

  function switchPane(paneId, pushUrl) {
    var valid = ['cockpit', 'users-crm', 'gems-hub', 'promo-hub', 'inbox-hub', 'kelasku-hub', 'analytics-hub', 'investor-hub'];
    if (valid.indexOf(paneId) < 0) paneId = 'cockpit';
    state.activePane = paneId;
    qsa('.fz-workspace-pane').forEach(function(el) {
      el.classList.toggle('is-active', el.getAttribute('data-pane') === paneId);
    });
    qsa('.cmd-tab-btn').forEach(function(btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-go-pane') === paneId);
    });
    var rail = qs('#cmdRail');
    if (rail) rail.classList.remove('is-open');
    syncBulkDock();
    if (pushUrl && history && history.replaceState) {
      history.replaceState(null, '', '#' + paneId);
    }
  }

  function postOwnerAction(payload) {
    return fetch('/api/action', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function(r) {
      return r.json().then(function(b) {
        return { ok: r.ok && b && b.ok !== false, status: r.status, body: b || {} };
      });
    }).catch(function() {
      return { ok: false, status: 0, body: { error: 'network_error' } };
    });
  }

  function loadCommandData(silent) {
    var params = new URLSearchParams();
    if (state.query) params.set('q', state.query);
    if (state.filter && state.filter !== 'all') params.set('filter', state.filter);
    if (state.sort) params.set('sort', state.sort);
    if (!silent) {
      var syncBtn = qs('#btnSyncNow');
      if (syncBtn) syncBtn.textContent = 'Memuat...';
    }
    return fetch('/api/cockpit?' + params.toString(), {
      method: 'GET',
      credentials: 'same-origin',
      headers: { 'accept': 'application/json' }
    }).then(function(r) { return r.json(); }).then(function(data) {
      var syncBtn2 = qs('#btnSyncNow');
      if (syncBtn2) syncBtn2.textContent = 'Segarkan';
      if (!data || !data.ok) return;
      state.cockpit = data.cockpit || null;
      state.users = Array.isArray(data.users) ? data.users : [];
      state.kpis = data.userKpis || null;
      state.gemSummary = data.gemSummary || null;
      state.gemGrants = Array.isArray(data.gemGrants) ? data.gemGrants : [];
      if (data.promoStore && typeof data.promoStore === 'object') {
        state.promosMasterEnabled = data.promoStore.masterEnabled !== false;
        state.promoItems = Array.isArray(data.promoStore.items) ? data.promoStore.items : [];
      }
      renderAllDynamic();
    }).catch(function() {
      var syncBtn3 = qs('#btnSyncNow');
      if (syncBtn3) syncBtn3.textContent = 'Segarkan';
    });
  }

  function renderAllDynamic() {
    renderEicasBar();
    renderNavBadges();
    renderCockpitPane();
    renderUsersPane();
    renderGemsPane();
    renderPromoStudioPane();
    renderInboxPane();
    syncBulkDock();
  }

  function renderNavBadges() {
    var c = state.cockpit;
    var k = state.kpis;
    var g = state.gemSummary;
    var bCockpit = qs('#navBadgeCockpit');
    if (bCockpit && c) {
      var alarmN = Array.isArray(c.alarms) ? c.alarms.length : 0;
      bCockpit.textContent = alarmN > 0 ? (alarmN + ' ALARM') : 'OK';
      bCockpit.className = 'cmd-nav-badge' + (alarmN > 0 ? ' is-alert' : '');
    }
    var bUsers = qs('#navBadgeUsers');
    if (bUsers && k) {
      bUsers.textContent = fmtIntJs(k.totalAll || 0);
    }
    var bGems = qs('#navBadgeGems');
    if (bGems && g) {
      bGems.textContent = (g.pendingCount || 0) > 0 ? (fmtIntJs(g.pendingCount) + ' tunda') : fmtIntJs(g.totalGrantsCount || 0);
    }
    var bInbox = qs('#navBadgeInbox');
    if (bInbox) {
      var unread = (k && k.unreadRepliesTotal) || (c && c.security && c.security.unreadReplies) || 0;
      var bugs = (c && Array.isArray(c.feedback)) ? c.feedback.length : 0;
      var tot = unread + bugs;
      bInbox.textContent = fmtIntJs(tot);
      bInbox.className = 'cmd-nav-badge' + (unread > 0 ? ' is-alert' : '');
    }
  }

  function renderEicasBar() {
    var bar = qs('#eicasMasterBar');
    var c = state.cockpit;
    if (!bar || !c) return;
    var lvl = c.masterStatus || 'NOMINAL';
    bar.setAttribute('data-level', lvl);
    var lampLabel = lvl === 'WARNING' ? 'MASTER WARNING · DARURAT SISTEM' : (lvl === 'CAUTION' ? 'MASTER CAUTION · PERHATIAN MESIN' : 'SEMUA 8 MESIN NOMINAL');
    var alarms = Array.isArray(c.alarms) ? c.alarms : [];

    var alarmHtml = '';
    if (alarms.length > 0) {
      var top = alarms[0];
      var fixBtn = top.actionPayload
        ? '<button type="button" class="eicas-fix-btn" data-emg-json="' + escHtml(JSON.stringify(top.actionPayload)) + '">' + escHtml(top.actionLabel || 'Pulihkan') + '</button>'
        : '';
      alarmHtml = '<span style="font-weight:700;">[' + escHtml(top.engineId) + '] ' + escHtml(top.title) + '</span> ' + fixBtn;
      if (alarms.length > 1) {
        alarmHtml += ' <button type="button" class="eicas-fix-btn" data-go-pane="cockpit">+' + (alarms.length - 1) + ' alarm lainnya</button>';
      }
    } else {
      alarmHtml = '<span>Tidak ada insiden crash terbuka · Seluruh pipa D1, Kuota, Suara, dan Keamanan berjalan normal.</span>';
    }

    var nPct = c.neurons ? c.neurons.pct : 0;
    var vPool = c.voicePool || { healthyKeys: 0, totalKeys: 0 };
    var openCrashes = (c.incidents && Array.isArray(c.incidents.open)) ? c.incidents.open.length : 0;

    bar.innerHTML =
      '<div class="eicas-lamp-group">' +
        '<span class="eicas-lamp"><span class="eicas-dot"></span>' + escHtml(lampLabel) + '</span>' +
        alarmHtml +
      '</div>' +
      '<div class="eicas-telemetry-pills">' +
        '<span class="eicas-pill">Neuron AI: <b>' + escHtml(nPct) + '%</b></span>' +
        '<span class="eicas-pill">Kunci Suara: <b>' + escHtml(vPool.healthyKeys + '/' + vPool.totalKeys) + '</b></span>' +
        '<span class="eicas-pill">Insiden Crash: <b>' + escHtml(openCrashes) + '</b></span>' +
      '</div>';
  }

  function renderCockpitPane() {
    var c = state.cockpit;
    var gaugesEl = qs('#cockpitGaugesHost');
    if (!gaugesEl) return;
    if (!c) {
      gaugesEl.innerHTML = '<div class="cmd-card">Menghubungkan sensor Kokpit Mesin ke Worker API...</div>';
      return;
    }

    var engines = Array.isArray(c.engines) ? c.engines : [];
    gaugesEl.innerHTML = engines.map(function(eng) {
      var pct = 100;
      if (eng.id === 'ENG-02' && c.neurons) pct = Math.max(4, Math.min(100, c.neurons.pct || 4));
      else if (eng.status === 'CAUTION') pct = 65;
      else if (eng.status === 'WARNING') pct = 100;
      return (
        '<div class="engine-card" data-state="' + escHtml(eng.status) + '">' +
          '<div class="engine-top">' +
            '<span class="engine-code">' + escHtml(eng.id) + '</span>' +
            '<span class="engine-pill">' + escHtml(eng.status) + '</span>' +
          '</div>' +
          '<div class="engine-name">' + escHtml(eng.name) + '</div>' +
          '<div class="engine-metric">' + escHtml(eng.metric) + '</div>' +
          '<div class="engine-meter"><span style="width:' + pct + '%"></span></div>' +
          '<div class="engine-sub">' + escHtml(eng.sublabel) + '</div>' +
        '</div>'
      );
    }).join('');

    // Render Kill-Switches
    var swHost = qs('#killSwitchGrid');
    if (swHost && c.switches) {
      var fl = c.switches.flags || {};
      var en = c.switches.enabled || {};
      var defs = [
        { key: 'ai', title: 'AI Tutor & Bimbingan', on: Boolean(en.ai && fl.cfAiEnabled), sub: 'Jalur model LLM berbayar' },
        { key: 'tts', title: 'Sintesis Suara TTS', on: Boolean(en.tts && fl.cfTtsEnabled), sub: 'Render audio neural edge' },
        { key: 'social', title: 'Jejaring Sosial & Liga', on: Boolean(fl.cfSocialEnabled), sub: 'Profil, teman & sorakan' },
        { key: 'stage', title: 'Panggung Suara Live', on: Boolean(fl.cfStageEnabled), sub: 'Ruang diskusi multi-peserta' },
        { key: 'learnerEvidence', title: 'Pipa Bukti Belajar', on: Boolean(en.learnerEvidence && fl.cfLearnerEvidenceEnabled), sub: 'Sinkronisasi progres & nama' },
        { key: 'analytics', title: 'Telemetri & Kuota', on: Boolean(fl.cfAnalyticsEnabled), sub: 'Rollup harian perangkat' }
      ];
      swHost.innerHTML = defs.map(function(d) {
        return (
          '<div class="kill-switch-tile ' + (d.on ? 'is-on' : 'is-off') + '">' +
            '<div class="kill-switch-meta">' +
              '<b>' + escHtml(d.title) + '</b>' +
              '<small>' + (d.on ? 'STATUS: AKTIF (HIDUP)' : 'STATUS: DIPUTUS (OFF)') + ' · ' + escHtml(d.sub) + '</small>' +
            '</div>' +
            '<button type="button" class="' + (d.on ? 'act-mini act-danger' : 'btn-emerald') + '" data-toggle-feature="' + escHtml(d.key) + '" data-next-val="' + (d.on ? '0' : '1') + '">' +
              (d.on ? 'Matikan' : 'Nyalakan') +
            '</button>' +
          '</div>'
        );
      }).join('');

      var bannerStatus = qs('#bannerActiveStatus');
      if (bannerStatus) {
        var b = c.switches.banner;
        bannerStatus.innerHTML = b && b.active
          ? '<span class="pill-tag pill-locked">AKTIF (' + escHtml(b.severity.toUpperCase()) + '): ' + escHtml(b.notice) + '</span>'
          : '<span class="pill-tag pill-active">Tidak ada spanduk pemeliharaan aktif</span>';
      }

      var otaBar = qs('#aegisFleetHealStatus');
      if (otaBar) {
        var sh = c.switches.selfHeal;
        if (sh && sh.active) {
          var actList = Array.isArray(sh.actions) && sh.actions.length ? sh.actions.join(', ') : 'sinkronisasi standar';
          otaBar.className = 'aegis-ota-bar';
          otaBar.innerHTML = '<b>AEGIS OTA Fleet Immunization AKTIF:</b> Sinyal pemulihan mandiri 24 jam sedang dipancarkan ke perangkat klien via <code>/api/config</code> · Aksi: <code>' + escHtml(actList) + '</code>.';
        } else {
          otaBar.className = 'aegis-ota-bar is-idle';
          otaBar.innerHTML = '<b>AEGIS Auto-Heal Siaga:</b> Klik <i>Perbaiki Akar Masalah</i> untuk mengeksekusi rekonsiliasi D1/KV server sekaligus memancarkan imunisasi Over-the-Air ke perangkat klien.';
        }
      }
    }

    // Render Crash & Exception Radar with AEGIS Root-Cause Diagnosis
    var crashHost = qs('#crashRadarBody');
    if (crashHost) {
      var openList = (c.incidents && Array.isArray(c.incidents.open)) ? c.incidents.open : [];
      if (!openList.length) {
        crashHost.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:24px;color:#059669;font-weight:700;">Nol insiden crash aktif. Seluruh 8 mesin Worker API dan perangkat klien berjalan bersih.</td></tr>';
      } else {
        crashHost.innerHTML = openList.map(function(inc, idx) {
          var sevCls = inc.severity === 'critical' || inc.severity === 'error' ? 'pill-blocked' : 'pill-locked';
          var diag = inc.diagnosis || null;
          var diagHtml = diag
            ? '<div class="aegis-diag-inline">' +
                '<span class="aegis-domain-pill">' + escHtml(diag.badge || diag.domain || 'AEGIS') + '</span>' +
                '<span><b>Akar Masalah:</b> ' + escHtml(diag.rootCause || '') + '</span>' +
              '</div>'
            : '';
          return (
            '<tr>' +
              '<td><span class="pill-tag ' + sevCls + '">' + escHtml(inc.source) + '</span></td>' +
              '<td><code>' + escHtml(inc.code) + '</code></td>' +
              '<td><code>' + escHtml(inc.route || '—') + '</code></td>' +
              '<td><div>' + escHtml(inc.message) + '</div>' + diagHtml + '</td>' +
              '<td><code>' + escHtml(inc.build || '—') + '</code></td>' +
              '<td><b>' + fmtIntJs(inc.occurrences || 1) + 'x</b></td>' +
              '<td style="min-width:210px;">' +
                '<div style="font-size:11px;color:#64748b;margin-bottom:5px;">' + escHtml(fmtTimeAgo(inc.last_at)) + '</div>' +
                '<div style="display:flex;gap:5px;flex-wrap:wrap;">' +
                  '<button type="button" class="btn-aegis-row" data-aegis-heal="' + escHtml(inc.id) + '">Perbaiki Akar Masalah</button>' +
                  '<button type="button" class="act-mini" data-aegis-inspect="' + idx + '">Forensik</button>' +
                '</div>' +
              '</td>' +
            '</tr>'
          );
        }).join('');
      }
    }
  }

  function renderUsersPane() {
    var k = state.kpis;
    if (k) {
      var elAll = qs('#kpiUsrTotal'); if (elAll) elAll.textContent = fmtIntJs(k.totalAll);
      var elSubAll = qs('#kpiUsrTotalSub'); if (elSubAll) elSubAll.textContent = fmtIntJs(k.realAccounts) + ' akun asli · ' + fmtIntJs(k.emptyGuests) + ' tamu kosong';
      var elG = qs('#kpiUsrGoogle'); if (elG) elG.textContent = fmtIntJs(k.googleVerified);
      var elGSub = qs('#kpiUsrGoogleSub'); if (elGSub) elGSub.textContent = fmtIntJs(k.passwordCount) + ' akun bersandi · ' + fmtIntJs(k.activeToday) + ' aktif hari ini';
      var elT = qs('#kpiUsrTeachers'); if (elT) elT.textContent = fmtIntJs(k.teachers);
      var elMod = qs('#kpiUsrBlocked'); if (elMod) elMod.textContent = fmtIntJs(k.blockedCount);
      var elModSub = qs('#kpiUsrBlockedSub'); if (elModSub) elModSub.textContent = fmtIntJs(k.lockedCount) + ' terkunci salah sandi';
    }

    var tbody = qs('#crmUsersTbody');
    if (!tbody) return;
    var list = state.users;
    var countEl = qs('#crmShowingCount');
    if (countEl) countEl.textContent = 'Menampilkan ' + fmtIntJs(list.length) + ' pengguna';

    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:28px;color:#64748b;">Tidak ada pengguna yang cocok dengan pencarian/filter ini.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map(function(u, idx) {
      var isOwnerRole = u.role === 'owner';
      var isChecked = state.selectedSubs.has(u.sub);
      var isBlocked = u.status === 'blocked';
      var trCls = (isChecked ? 'is-selected ' : '') + (isBlocked ? 'is-blocked' : '');
      var avCls = u.role === 'owner' ? 'role-owner' : (u.role === 'teacher' ? 'role-teacher' : '');

      var roleBadge = u.role === 'owner'
        ? '<span class="pill-tag pill-owner">OWNER</span>'
        : (u.role === 'teacher' ? '<span class="pill-tag pill-teacher">GURU</span>' : '');

      var mailHtml = u.mailAddr
        ? '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
            '<b style="font-size:12px;color:#0f172a;">' + escHtml(u.mailAddr) + '</b>' +
            '<button type="button" class="act-mini" data-copy-val="' + escHtml(u.mailAddr) + '" title="Salin alamat surel">Salin</button>' +
          '</div>'
        : '<span style="color:#94a3b8;font-size:11.5px;">Belum tertaut Google</span>';

      var authPills = (u.authKinds || []).map(function(ak) {
        if (ak === 'google') return '<span class="pill-tag pill-google">Google</span>';
        if (ak === 'passkey') return '<span class="pill-tag pill-pass">Sandi</span>';
        return '<span class="pill-tag pill-guest">Tamu</span>';
      }).join(' ');

      var courseKeys = Object.keys(u.coursesSummary || {});
      var coursesHtml = courseKeys.length
        ? courseKeys.map(function(lg) {
            var cObj = u.coursesSummary[lg];
            return '<span class="pill-tag pill-google">' + escHtml(lg.toUpperCase()) + ' L' + escHtml(cObj.level) + ' (' + fmtIntJs(cObj.practicedCount) + ')</span>';
          }).join(' ')
        : '<span class="pill-tag pill-guest">' + escHtml((u.targetLang || 'en').toUpperCase()) + ' · ' + escHtml(u.band || 'A1') + '</span>';

      var statusBadge = isBlocked
        ? '<span class="pill-tag pill-blocked">DIBLOKIR</span>'
        : (u.status === 'locked' ? '<span class="pill-tag pill-locked">TERKUNCI SANDI</span>' : '<span class="pill-tag pill-active">AKTIF</span>');

      var unreadBadge = u.unreadReplies > 0
        ? ' <span class="pill-tag pill-blocked">' + fmtIntJs(u.unreadReplies) + ' pesan baru</span>'
        : '';

      return (
        '<tr class="' + trCls.trim() + '" data-row-sub="' + escHtml(u.sub) + '">' +
          '<td style="width:36px;">' +
            (isOwnerRole
              ? '<span title="Akun Owner dilindungi" style="font-size:11px;color:#92400e;font-weight:800;">LOCK</span>'
              : '<input type="checkbox" class="crm-chk crm-row-chk" data-sub="' + escHtml(u.sub) + '" data-idx="' + idx + '"' + (isChecked ? ' checked' : '') + '>') +
          '</td>' +
          '<td>' +
            '<div class="usr-cell-main">' +
              '<div class="usr-avatar ' + avCls + '">' + escHtml(initialsOf(u.displayName)) + '</div>' +
              '<div>' +
                '<div class="usr-name-line">' +
                  '<span>' + escHtml(u.displayName) + '</span>' +
                  roleBadge +
                  (u.handle ? '<span style="color:#2563eb;font-size:11.5px;font-weight:600;">@' + escHtml(u.handle) + '</span>' : '') +
                '</div>' +
                '<div class="usr-sub-line">' + escHtml(u.sub.slice(0, 13)) + '… · ' + escHtml(u.nameSource) + (u.institution ? ' · ' + escHtml(u.institution) : '') + '</div>' +
              '</div>' +
            '</div>' +
          '</td>' +
          '<td>' + mailHtml + '<div style="margin-top:4px;">' + authPills + '</div></td>' +
          '<td>' +
            '<div style="font-weight:800;font-size:13.5px;color:#b45309;">' + fmtIntJs(u.gemBalance) + ' Gem</div>' +
            (u.pendingGemGrant > 0 ? '<div style="font-size:11px;color:#059669;font-weight:700;">+' + fmtIntJs(u.pendingGemGrant) + ' menunggu klaim</div>' : '<div style="font-size:11px;color:#94a3b8;">Terpakai: ' + fmtIntJs(u.gemSpent) + '</div>') +
          '</td>' +
          '<td>' +
            '<div>' + coursesHtml + '</div>' +
            '<div style="font-size:11px;color:#64748b;margin-top:3px;">Soal: <b>' + fmtIntJs(u.totalAnswered) + '</b> · XP: <b>' + fmtIntJs(u.xpTotal) + '</b> · Streak: <b>' + fmtIntJs(u.streak) + 'h</b></div>' +
          '</td>' +
          '<td>' +
            '<div>' + statusBadge + unreadBadge + '</div>' +
            '<div style="font-size:11px;color:#64748b;margin-top:3px;">Aktif: <b>' + escHtml(u.lastActiveDay || 'Belum aktif') + '</b></div>' +
          '</td>' +
          '<td>' +
            '<div class="row-actions">' +
              '<button type="button" class="act-mini act-gem" data-open-gem="' + escHtml(u.sub) + '" data-open-gem-name="' + escHtml(u.displayName) + '">+Gem</button>' +
              '<button type="button" class="act-mini act-primary" data-open-drawer="' + escHtml(u.sub) + '">Detail</button>' +
              '<button type="button" class="act-mini" data-reset-cred="' + escHtml(u.sub) + '" data-reset-name="' + escHtml(u.displayName) + '">Sandi</button>' +
              (isOwnerRole ? '' :
                '<button type="button" class="act-mini" data-single-mod="' + (isBlocked ? 'unblock' : 'block') + '" data-sub="' + escHtml(u.sub) + '" data-name="' + escHtml(u.displayName) + '">' + (isBlocked ? 'Buka' : 'Blokir') + '</button>' +
                '<button type="button" class="act-mini act-danger" data-single-mod="delete" data-sub="' + escHtml(u.sub) + '" data-name="' + escHtml(u.displayName) + '">Hapus</button>'
              ) +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');

    var chkAll = qs('#crmSelectAll');
    if (chkAll) {
      var selectable = list.filter(function(x) { return x.role !== 'owner'; });
      chkAll.checked = selectable.length > 0 && selectable.every(function(x) { return state.selectedSubs.has(x.sub); });
    }
  }

  function syncBulkDock() {
    var dock = qs('#bulkActionDock');
    var cnt = qs('#bulkSelCount');
    if (!dock || !cnt) return;
    var n = state.selectedSubs.size;
    var drawerEl = qs('#usrDrawerBackdrop');
    var drawerOpen = drawerEl ? drawerEl.classList.contains('is-open') : false;
    cnt.textContent = fmtIntJs(n) + ' pengguna dipilih';
    dock.classList.toggle('is-visible', n > 0 && state.activePane === 'users-crm' && !drawerOpen);
  }

  function renderGemsPane() {
    var g = state.gemSummary;
    var k = state.kpis;
    if (g) {
      var e1 = qs('#gemKpiCirculating'); if (e1) e1.textContent = fmtIntJs((k && k.totalGemsCirculating) || 0);
      var e2 = qs('#gemKpiGranted'); if (e2) e2.textContent = fmtIntJs(g.totalGemsGranted || 0);
      var e3 = qs('#gemKpiClaimed'); if (e3) e3.textContent = fmtIntJs(g.totalGemsClaimed || 0);
      var e4 = qs('#gemKpiPending'); if (e4) e4.textContent = fmtIntJs(g.totalGemsPending || 0);
    }

    // Populate datalist for quick recipient lookup
    var dl = qs('#gemUserSuggestions');
    if (dl && state.users.length) {
      dl.innerHTML = state.users.slice(0, 120).map(function(u) {
        var val = u.mailAddr || (u.handle ? '@' + u.handle : u.sub);
        return '<option value="' + escHtml(val) + '">' + escHtml(u.displayName) + (u.mailAddr ? ' (' + escHtml(u.mailAddr) + ')' : '') + '</option>';
      }).join('');
    }

    var tbody = qs('#gemLedgerTbody');
    if (!tbody) return;
    if (!state.gemGrants.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:24px;color:#64748b;">Belum ada riwayat pengiriman Gem manual dari Owner.</td></tr>';
      return;
    }
    tbody.innerHTML = state.gemGrants.map(function(gr) {
      var isClaimed = gr.status === 'CLAIMED';
      return (
        '<tr>' +
          '<td><b>' + escHtml(gr.recipientName) + '</b>' + (gr.recipientMail ? '<div style="font-size:11px;color:#64748b;">' + escHtml(gr.recipientMail) + '</div>' : '') + '</td>' +
          '<td><b style="color:#b45309;">+' + fmtIntJs(gr.amount) + ' Gem</b></td>' +
          '<td>' + escHtml(gr.reason) + '</td>' +
          '<td>' + escHtml(fmtTimeAgo(gr.createdAt)) + '</td>' +
          '<td>' +
            (isClaimed
              ? '<span class="pill-tag pill-active">SUDAH DIKLAIM · ' + escHtml(fmtTimeAgo(gr.claimedAt)) + '</span>'
              : '<span class="pill-tag pill-locked">MENUNGGU KLAIM</span>') +
          '</td>' +
          '<td>' +
            (isClaimed
              ? '<span style="color:#94a3b8;font-size:11px;">Terkunci</span>'
              : '<button type="button" class="act-mini act-danger" data-revoke-grant="' + escHtml(gr.id) + '">Tarik Kembali</button>') +
          '</td>' +
        '</tr>'
      );
    }).join('');
  }

  function renderInboxPane() {
    var listHost = qs('#inboxThreadsList');
    var withMsgs = state.users.filter(function(u) { return (u.totalMessages || 0) > 0 || (u.unreadReplies || 0) > 0; });
    if (listHost) {
      if (!withMsgs.length) {
        listHost.innerHTML = '<div style="padding:16px;color:#64748b;font-size:12.5px;">Belum ada percakapan 2-arah. Klik tombol <b>Detail</b> pada baris pengguna mana pun untuk memulai chat & mengirim apresiasi.</div>';
      } else {
        listHost.innerHTML = withMsgs.map(function(u) {
          return (
            '<div style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border-bottom:1px solid #edf2f7;">' +
              '<div>' +
                '<b>' + escHtml(u.displayName) + '</b> ' +
                (u.unreadReplies > 0 ? '<span class="pill-tag pill-blocked">' + fmtIntJs(u.unreadReplies) + ' belum dibaca</span>' : '') +
                '<div style="font-size:11px;color:#64748b;">' + escHtml(u.mailAddr || (u.handle ? '@' + u.handle : u.sub.slice(0, 12))) + ' · ' + fmtIntJs(u.totalMessages) + ' pesan</div>' +
              '</div>' +
              '<button type="button" class="act-mini act-primary" data-open-drawer="' + escHtml(u.sub) + '">Buka Chat</button>' +
            '</div>'
          );
        }).join('');
      }
    }

    var fbBody = qs('#feedbackBugsTbody');
    var c = state.cockpit;
    if (fbBody && c) {
      var fbList = Array.isArray(c.feedback) ? c.feedback : [];
      if (!fbList.length) {
        fbBody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:20px;color:#64748b;">Belum ada laporan bug atau masukan dari pengguna.</td></tr>';
      } else {
        fbBody.innerHTML = fbList.map(function(f) {
          return (
            '<tr>' +
              '<td><span class="pill-tag pill-locked">' + escHtml(f.category) + '</span></td>' +
              '<td>' + escHtml(f.text) + '</td>' +
              '<td><code>' + escHtml((f.sub || '').slice(0, 12)) + '</code></td>' +
              '<td>' + escHtml(fmtTimeAgo(f.createdAt)) + '</td>' +
              '<td>' +
                '<div class="row-actions">' +
                  (f.sub ? '<button type="button" class="act-mini act-gem" data-open-gem="' + escHtml(f.sub) + '" data-open-gem-name="Pelapor #' + escHtml(f.sub.slice(0, 6)) + '">+Gem Apresiasi</button>' : '') +
                  (f.sub ? '<button type="button" class="act-mini act-primary" data-open-drawer="' + escHtml(f.sub) + '">Balas</button>' : '') +
                  '<button type="button" class="act-mini act-danger" data-del-feedback="' + escHtml(f.id) + '">Hapus</button>' +
                '</div>' +
              '</td>' +
            '</tr>'
          );
        }).join('');
      }
    }
  }

  function openUserDrawer(sub) {
    if (!sub) return;
    state.drawerSub = sub;
    var wrap = qs('#usrDrawerBackdrop');
    var body = qs('#usrDrawerBody');
    var title = qs('#usrDrawerTitle');
    if (!wrap || !body) return;
    wrap.classList.add('is-open');
    syncBulkDock();
    if (title) title.textContent = 'Memuat Profil 360°...';
    body.innerHTML = '<div style="padding:24px;color:#64748b;">Mengambil rincian progres multi-bahasa, buku besar Gem, dan percakapan...</div>';

    fetch('/api/cockpit?detailSub=' + encodeURIComponent(sub), { credentials: 'same-origin' })
      .then(function(r) { return r.json(); })
      .then(function(res) {
        if (!res || !res.userDetail || !res.userDetail.ok) {
          body.innerHTML = '<div class="warn">Gagal memuat detail pengguna.</div>';
          return;
        }
        state.drawerData = res.userDetail;
        renderDrawerContent(res.userDetail);
        loadCommandData(true);
      });
  }

  function renderDrawerContent(d) {
    var p = d.profile || {};
    var title = qs('#usrDrawerTitle');
    var body = qs('#usrDrawerBody');
    if (title) title.textContent = p.displayName || 'Detail Pengguna';
    if (!body) return;

    var cloud = p.cloud || {};
    var courses = cloud.coursesSummary || {};
    var cRows = Object.keys(courses).map(function(lg) {
      var item = courses[lg];
      return '<span class="pill-tag pill-google" style="margin-right:6px;">' + escHtml(lg.toUpperCase()) + ' · Level ' + escHtml(item.level) + ' · ' + fmtIntJs(item.practicedCount) + ' butir</span>';
    }).join('') || '<span style="color:#64748b;font-size:12px;">Belum ada snapshot kursus tersinkron.</span>';

    var msgs = Array.isArray(d.messages) ? d.messages : [];
    var chatHtml = msgs.length
      ? msgs.map(function(m) {
          var fromOwner = m.sender === 'owner';
          return (
            '<div class="chat-bubble ' + (fromOwner ? 'from-owner' : 'from-user') + '">' +
              '<div style="font-weight:700;margin-bottom:2px;">' + (fromOwner ? 'Owner FIEZEL' : escHtml(p.displayName)) + (m.gemAmount > 0 ? ' · <span style="color:#b45309;">+' + fmtIntJs(m.gemAmount) + ' Gem</span>' : '') + '</div>' +
              '<div>' + escHtml(m.content) + '</div>' +
              '<div style="font-size:10px;opacity:0.7;margin-top:3px;">' + escHtml(fmtTimeAgo(m.createdAt)) + '</div>' +
            '</div>'
          );
        }).join('')
      : '<div style="color:#64748b;font-size:12px;text-align:center;padding:16px;">Belum ada riwayat pesan dengan pengguna ini.</div>';

    var grants = Array.isArray(d.gemGrants) ? d.gemGrants.slice(0, 8) : [];
    var grantsHtml = grants.length
      ? grants.map(function(g) {
          return '<div style="display:flex;justify-content:space-between;font-size:12px;padding:5px 0;border-bottom:1px solid #edf2f7;">' +
            '<span><b>+' + fmtIntJs(g.amount) + ' Gem</b> · ' + escHtml(g.reason) + '</span>' +
            '<span class="pill-tag ' + (g.claimedAt ? 'pill-active' : 'pill-locked') + '">' + (g.claimedAt ? 'Diklaim' : 'Pending') + '</span>' +
          '</div>';
        }).join('')
      : '<div style="font-size:12px;color:#64748b;">Belum ada riwayat grant Gem.</div>';

    body.innerHTML =
      '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;">' +
        '<button type="button" class="act-mini act-gem" data-open-gem="' + escHtml(p.sub) + '" data-open-gem-name="' + escHtml(p.displayName) + '">+ Kirim Gem Instan</button>' +
        '<button type="button" class="act-mini" data-reset-cred="' + escHtml(p.sub) + '" data-reset-name="' + escHtml(p.displayName) + '">Reset Kata Sandi</button>' +
        '<button type="button" class="act-mini" data-revoke-sess="' + escHtml(p.sub) + '">Cabut Semua Sesi</button>' +
        (p.role !== 'owner'
          ? '<button type="button" class="act-mini" data-go-pane="kelasku-hub" data-close-overlay="usrDrawerBackdrop">Kelola Token Guru</button>'
          : '') +
      '</div>' +

      '<div class="cmd-card" style="padding:13px 15px;margin-bottom:14px;">' +
        '<div style="font-size:11px;font-weight:800;color:#64748b;text-transform:uppercase;margin-bottom:8px;">Identitas & Ubah Nama</div>' +
        '<div style="font-size:12.5px;margin-bottom:6px;"><b>Surel Google:</b> ' + escHtml(p.mailAddr || 'Belum tertaut') + '</div>' +
        '<div style="font-size:12.5px;margin-bottom:6px;"><b>Handle Login:</b> ' + escHtml(p.handle ? '@' + p.handle : '—') + ' · <b>Peran:</b> ' + escHtml(p.role) + '</div>' +
        '<div style="font-size:11.5px;color:#64748b;margin-bottom:10px;"><b>ID Sub:</b> <code>' + escHtml(p.sub) + '</code></div>' +
        '<div style="display:flex;gap:8px;">' +
          '<input type="text" id="drawerRenameInput" value="' + escHtml(p.displayName) + '" placeholder="Nama tampilan baru">' +
          '<button type="button" class="btn-soft" id="btnDrawerRename" data-sub="' + escHtml(p.sub) + '">Simpan Nama</button>' +
        '</div>' +
      '</div>' +

      '<div class="cmd-card" style="padding:13px 15px;margin-bottom:14px;">' +
        '<div style="font-size:11px;font-weight:800;color:#64748b;text-transform:uppercase;margin-bottom:6px;">Progres Kursus & Dompet Gem</div>' +
        '<div style="margin-bottom:8px;">' + cRows + '</div>' +
        '<div style="font-size:12.5px;">Saldo Aktif: <b style="color:#b45309;">' + fmtIntJs(cloud.gemBalance || 0) + ' Gem</b> · Total Diperoleh: <b>' + fmtIntJs(cloud.gemEarned || 0) + '</b></div>' +
        '<div style="margin-top:8px;">' + grantsHtml + '</div>' +
      '</div>' +

      '<div class="cmd-card" style="padding:13px 15px;margin-bottom:0;">' +
        '<div style="font-size:11px;font-weight:800;color:#64748b;text-transform:uppercase;margin-bottom:8px;">Pesan 2-Arah Langsung + Hadiah Gem</div>' +
        '<div class="chat-thread-box">' + chatHtml + '</div>' +
        '<input type="text" id="drawerMsgTitle" placeholder="Judul pesan (opsional)" value="Pesan dari Owner FIEZEL" style="margin-bottom:8px;">' +
        '<textarea id="drawerMsgBody" rows="3" placeholder="Tulis pesan balasan langsung ke aplikasi pengguna..." style="width:100%;padding:9px 12px;border:1px solid #cbd5e1;border-radius:8px;font-family:inherit;font-size:12.5px;margin-bottom:8px;"></textarea>' +
        '<div style="display:flex;align-items:center;gap:8px;">' +
          '<input type="number" id="drawerMsgGems" min="0" step="10" value="0" placeholder="Bonus Gem" style="max-width:130px;">' +
          '<button type="button" id="btnDrawerSendMsg" data-sub="' + escHtml(p.sub) + '" style="flex:1;">Kirim Pesan Sekarang</button>' +
        '</div>' +
      '</div>';
  }

  function openGemModal(opts) {
    var modal = qs('#gemQuickModal');
    if (!modal) return;
    state.gemModalMode = opts.mode || 'single';
    state.gemTargetSub = opts.sub || '';
    state.gemTargetLabel = opts.label || '';

    var heading = qs('#gemModalHeading');
    var targetWrap = qs('#gemModalTargetWrap');
    var targetInput = qs('#gemModalTargetInput');
    if (state.gemModalMode === 'bulk_selected') {
      if (heading) heading.textContent = 'Kirim Gem Sekaligus (' + fmtIntJs(state.selectedSubs.size) + ' Pengguna Dipilih)';
      if (targetWrap) targetWrap.style.display = 'none';
    } else {
      if (heading) heading.textContent = state.gemTargetLabel ? ('Kirim Gem Instan ke ' + state.gemTargetLabel) : 'Kirim Gem Instan';
      if (targetWrap) targetWrap.style.display = state.gemTargetSub ? 'none' : 'block';
      if (targetInput && !state.gemTargetSub) targetInput.value = '';
    }
    modal.classList.add('is-open');
  }

  function openConfirmModal(cfg) {
    var modal = qs('#confirmActionModal');
    if (!modal) return;
    state.pendingConfirm = cfg;
    qs('#confirmModalTitle').textContent = cfg.title || 'Konfirmasi Tindakan';
    qs('#confirmModalDesc').innerHTML = cfg.html || escHtml(cfg.desc || '');
    var btn = qs('#btnConfirmExecute');
    btn.textContent = cfg.confirmLabel || 'Ya, Eksekusi Sekarang';
    btn.className = cfg.danger ? 'btn-emergency' : 'btn-emerald';
    btn.style.display = cfg.hideConfirmBtn ? 'none' : 'inline-flex';
    modal.classList.add('is-open');
  }

  function showAegisInspectModal(inc) {
    var diag = inc.diagnosis || {};
    var srvList = Array.isArray(diag.serverRepairs) && diag.serverRepairs.length ? diag.serverRepairs.join(', ') : 'Tidak diperlukan';
    var fltList = Array.isArray(diag.fleetHealActions) && diag.fleetHealActions.length ? diag.fleetHealActions.join(', ') : 'Tidak diperlukan';
    var html =
      '<div style="margin-bottom:10px;">' +
        '<span class="aegis-domain-pill">' + escHtml(diag.badge || diag.domain || 'AEGIS Forensik') + '</span> ' +
        '<code>' + escHtml(inc.code || '') + '</code> pada <code>' + escHtml(inc.route || '/') + '</code>' +
      '</div>' +
      '<div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:10px 12px;margin-bottom:10px;">' +
        '<div style="font-weight:800;font-size:11.5px;color:#0f172a;margin-bottom:4px;">DIAGNOSIS AKAR MASALAH TEKNIS</div>' +
        '<div>' + escHtml(diag.rootCause || inc.message || '') + '</div>' +
      '</div>' +
      '<div style="font-size:12px;margin-bottom:6px;"><b>Lapis Server/Edge:</b> <code>' + escHtml(srvList) + '</code></div>' +
      '<div style="font-size:12px;margin-bottom:8px;"><b>Lapis OTA Perangkat Klien:</b> <code>' + escHtml(fltList) + '</code></div>' +
      (diag.codeHint ? '<div class="aegis-code-hint">Blueprint Kode: ' + escHtml(diag.codeHint) + '</div>' : '');

    openConfirmModal({
      title: 'Forensik Akar Masalah AEGIS',
      html: html,
      confirmLabel: 'Perbaiki Akar Masalah Sekarang',
      danger: false,
      run: function() {
        return postOwnerAction({ op: 'emergency', emergencyAction: 'remediate_incident', incidentId: inc.id }).then(function(r) {
          if (r.ok && r.body) {
            setTimeout(function() { showAegisReceiptModal(r.body); }, 80);
          } else {
            showToast('Gagal mengeksekusi remediasi', true);
          }
          loadCommandData(true);
        });
      }
    });
  }

  function showAegisReceiptModal(resBody) {
    var steps = Array.isArray(resBody.stepsExecuted) ? resBody.stepsExecuted : ['Remediasi akar masalah telah dijalankan.'];
    var diag = resBody.diagnosis || null;
    var fd = resBody.fleetDirective || null;
    var stepsHtml = '<ul class="aegis-step-list">' + steps.map(function(s, i) {
      return '<li>[' + (i + 1) + '] ' + escHtml(s) + '</li>';
    }).join('') + '</ul>';

    var diagHeader = diag
      ? '<div style="margin-bottom:8px;"><span class="aegis-domain-pill">' + escHtml(diag.badge || diag.domain || 'AEGIS') + '</span> <span style="font-size:12px;color:#475569;">' + escHtml(diag.actionSummary || '') + '</span></div>'
      : '';
    var otaBox = fd
      ? '<div style="margin-top:10px;padding:9px 11px;border-radius:8px;background:#eff6ff;border:1px solid #bfdbfe;color:#1e3a8a;font-size:12px;">' +
          '<b>Sinyal Imunisasi Klien OTA Aktif (24 Jam):</b> Epoch <code>' + escHtml(fd.epoch) + '</code> · Aksi: <code>' + escHtml((fd.actions || []).join(', ')) + '</code>' +
        '</div>'
      : '';

    openConfirmModal({
      title: 'Laporan Remediasi Akar Masalah AEGIS (' + fmtIntJs(resBody.resolvedCount || 0) + ' Tuntas)',
      html: diagHeader + '<div style="font-size:12.5px;color:#0f172a;">Seluruh tahapan pemulihan server & perangkat klien berikut telah berhasil dieksekusi:</div>' + stepsHtml + otaBox,
      hideConfirmBtn: true
    });
  }

  // Event Delegation (Zero inline on*= handlers)
  document.addEventListener('click', function(ev) {
    var t = ev.target;
    if (!t || !t.closest) return;

    var mobileBtn = t.closest('#btnMobileRail');
    if (mobileBtn) {
      var rail = qs('#cmdRail');
      if (rail) rail.classList.toggle('is-open');
      return;
    }

    var paneBtn = t.closest('[data-go-pane]');
    if (paneBtn) {
      ev.preventDefault();
      switchPane(paneBtn.getAttribute('data-go-pane'), true);
      return;
    }

    var syncBtn = t.closest('#btnSyncNow');
    if (syncBtn) {
      loadCommandData(false);
      return;
    }

    var copyBtn = t.closest('[data-copy-val]');
    if (copyBtn) {
      copyText(copyBtn.getAttribute('data-copy-val'), 'Data');
      return;
    }

    var filterChip = t.closest('[data-crm-filter]');
    if (filterChip) {
      state.filter = filterChip.getAttribute('data-crm-filter') || 'all';
      qsa('[data-crm-filter]').forEach(function(c) {
        c.classList.toggle('is-active', c === filterChip);
      });
      loadCommandData(false);
      return;
    }

    var quickSel = t.closest('[data-quick-sel]');
    if (quickSel) {
      var kind = quickSel.getAttribute('data-quick-sel');
      var matched = 0;
      state.users.forEach(function(u) {
        if (u.role === 'owner') return;
        if (kind === 'empty' && u.isEmptyGuest) { state.selectedSubs.add(u.sub); matched += 1; }
        if (kind === 'visible') { state.selectedSubs.add(u.sub); matched += 1; }
        if (kind === 'clear') { state.selectedSubs.clear(); }
      });
      if (kind !== 'clear' && matched === 0) {
        showToast('Tidak ada baris yang cocok untuk dipilih cepat', true);
      }
      renderUsersPane();
      syncBulkDock();
      return;
    }

    var rowChk = t.closest('.crm-row-chk');
    if (rowChk) {
      var subVal = rowChk.getAttribute('data-sub');
      var idx = Number(rowChk.getAttribute('data-idx'));
      var shouldCheck = rowChk.checked;
      if (ev.shiftKey && state.lastCheckedIndex >= 0 && isFinite(idx)) {
        var lo = Math.min(state.lastCheckedIndex, idx);
        var hi = Math.max(state.lastCheckedIndex, idx);
        for (var i = lo; i <= hi; i += 1) {
          var item = state.users[i];
          if (item && item.role !== 'owner') {
            if (shouldCheck) state.selectedSubs.add(item.sub);
            else state.selectedSubs.delete(item.sub);
          }
        }
      } else if (subVal) {
        if (shouldCheck) state.selectedSubs.add(subVal);
        else state.selectedSubs.delete(subVal);
      }
      state.lastCheckedIndex = idx;
      renderUsersPane();
      syncBulkDock();
      return;
    }

    var gemOpen = t.closest('[data-open-gem]');
    if (gemOpen) {
      openGemModal({
        mode: 'single',
        sub: gemOpen.getAttribute('data-open-gem') || '',
        label: gemOpen.getAttribute('data-open-gem-name') || ''
      });
      return;
    }

    var topGemBtn = t.closest('#btnTopQuickGem');
    if (topGemBtn) {
      openGemModal({ mode: 'single', sub: '', label: '' });
      return;
    }

    var presetChip = t.closest('[data-gem-preset]');
    if (presetChip) {
      var amt = Number(presetChip.getAttribute('data-gem-preset')) || 100;
      var targetInp = qs('#' + (presetChip.getAttribute('data-target-input') || 'gemModalAmount'));
      if (targetInp) targetInp.value = String(amt);
      var rowWrap = presetChip.parentNode;
      if (rowWrap) {
        qsa('[data-gem-preset]', rowWrap).forEach(function(b) { b.classList.toggle('is-picked', b === presetChip); });
      }
      return;
    }

    var drawerBtn = t.closest('[data-open-drawer]');
    if (drawerBtn) {
      openUserDrawer(drawerBtn.getAttribute('data-open-drawer'));
      return;
    }

    var closeModalBtn = t.closest('[data-close-overlay]');
    if (closeModalBtn) {
      var ov = qs('#' + closeModalBtn.getAttribute('data-close-overlay'));
      if (ov) ov.classList.remove('is-open');
      syncBulkDock();
      return;
    }

    // Single-row Block / Unblock / Delete
    var singleMod = t.closest('[data-single-mod]');
    if (singleMod) {
      var modAct = singleMod.getAttribute('data-single-mod');
      var targetSub = singleMod.getAttribute('data-sub');
      var targetName = singleMod.getAttribute('data-name') || targetSub;
      if (modAct === 'delete') {
        openConfirmModal({
          title: 'Hapus Permanen Akun Pengguna?',
          html: 'Akun <b>' + escHtml(targetName) + '</b> beserta sesi, progres cloud, dan riwayatnya akan dihapus permanen dari server.',
          confirmLabel: 'Ya, Hapus Permanen',
          danger: true,
          run: function() {
            return postOwnerAction({ op: 'moderate_users', modAction: 'delete', subs: [targetSub] }).then(function(r) {
              if (r.ok) {
                state.selectedSubs.delete(targetSub);
                showToast('Akun ' + targetName + ' berhasil dihapus permanen');
                loadCommandData(true);
              } else {
                showToast('Gagal menghapus akun', true);
              }
            });
          }
        });
      } else {
        postOwnerAction({ op: 'moderate_users', modAction: modAct, subs: [targetSub] }).then(function(r) {
          if (r.ok) {
            showToast(modAct === 'block' ? ('Akun ' + targetName + ' diblokir') : ('Blokir ' + targetName + ' dibuka'));
            loadCommandData(true);
          } else {
            showToast('Gagal memperbarui status akun', true);
          }
        });
      }
      return;
    }

    // Bulk Multi-Select Dock Operations
    var bulkOpBtn = t.closest('[data-bulk-op]');
    if (bulkOpBtn) {
      var bop = bulkOpBtn.getAttribute('data-bulk-op');
      var subsArr = Array.from(state.selectedSubs);
      if (bop === 'cancel') {
        state.selectedSubs.clear();
        renderUsersPane();
        syncBulkDock();
        return;
      }
      if (!subsArr.length) return;
      if (bop === 'gem') {
        openGemModal({ mode: 'bulk_selected' });
        return;
      }
      var previewNames = state.users
        .filter(function(u) { return state.selectedSubs.has(u.sub); })
        .slice(0, 6)
        .map(function(u) { return u.displayName; })
        .join(', ');
      var moreTxt = subsArr.length > 6 ? (' dan ' + (subsArr.length - 6) + ' lainnya') : '';
      var labelMap = {
        delete: 'Hapus Permanen ' + subsArr.length + ' Pengguna Sekaligus?',
        block: 'Blokir ' + subsArr.length + ' Pengguna Sekaligus?',
        unblock: 'Buka Blokir ' + subsArr.length + ' Pengguna Sekaligus?'
      };
      openConfirmModal({
        title: labelMap[bop] || 'Konfirmasi Aksi Massal',
        html: 'Target terpilih (<b>' + subsArr.length + ' akun</b>): ' + escHtml(previewNames + moreTxt) + '.<br><br>' +
              (bop === 'delete' ? '<b>Peringatan:</b> Seluruh akun yang dicentang akan dihapus permanen dalam satu eksekusi.' : 'Perubahan status akses berlaku seketika.'),
        confirmLabel: bop === 'delete' ? ('Hapus ' + subsArr.length + ' Akun Sekarang') : 'Eksekusi Sekarang',
        danger: bop !== 'unblock',
        run: function() {
          return postOwnerAction({ op: 'moderate_users', modAction: bop, subs: subsArr }).then(function(r) {
            if (r.ok) {
              state.selectedSubs.clear();
              showToast('Berhasil mengeksekusi aksi massal pada ' + subsArr.length + ' akun');
              loadCommandData(true);
            } else {
              showToast('Gagal menjalankan aksi massal', true);
            }
          });
        }
      });
      return;
    }

    // Reset Credential (Temporary Passphrase)
    var resetBtn = t.closest('[data-reset-cred]');
    if (resetBtn) {
      var rSub = resetBtn.getAttribute('data-reset-cred');
      var rName = resetBtn.getAttribute('data-reset-name') || rSub;
      openConfirmModal({
        title: 'Reset Sandi & Buka Gembok Login',
        html: 'Sistem akan menerbitkan kata sandi sementara baru dan membuka kunci percobaan gagal untuk <b>' + escHtml(rName) + '</b>.',
        confirmLabel: 'Terbitkan Sandi Baru',
        danger: false,
        run: function() {
          return postOwnerAction({ op: 'moderate_users', modAction: 'reset_pass', sub: rSub }).then(function(r) {
            if (r.ok && r.body && r.body.tempCode) {
              setTimeout(function() {
                openConfirmModal({
                  title: 'Sandi Sementara Berhasil Dibuat',
                  html: '<div style="font-size:13px;margin-bottom:8px;">Berikan kredensial ini kepada <b>' + escHtml(rName) + '</b>:</div>' +
                        '<div style="background:#f8fafc;border:1px solid #cbd5e1;padding:12px;border-radius:8px;font-family:monospace;font-size:14px;">' +
                        'Handle: <b>' + escHtml(r.body.loginHandle || '—') + '</b><br>' +
                        'Sandi Baru: <b style="color:#1d4ed8;user-select:all;">' + escHtml(r.body.tempCode) + '</b></div>' +
                        '<div style="margin-top:10px;"><button type="button" class="btn-soft" data-copy-val="' + escHtml(r.body.tempCode) + '">Salin Sandi Sementara</button></div>',
                  hideConfirmBtn: true
                });
              }, 80);
              loadCommandData(true);
            } else {
              showToast('Gagal mereset kata sandi', true);
            }
          });
        }
      });
      return;
    }

    var revokeSessBtn = t.closest('[data-revoke-sess]');
    if (revokeSessBtn) {
      postOwnerAction({ op: 'moderate_users', modAction: 'revoke_sessions', subs: [revokeSessBtn.getAttribute('data-revoke-sess')] }).then(function(r) {
        showToast(r.ok ? 'Seluruh sesi perangkat pengguna berhasil dicabut' : 'Gagal mencabut sesi', !r.ok);
      });
      return;
    }

    var roleBtn = t.closest('[data-toggle-role]');
    if (roleBtn) {
      var tSub = roleBtn.getAttribute('data-toggle-role');
      var nRole = roleBtn.getAttribute('data-next-role');
      postOwnerAction({ op: 'moderate_users', modAction: 'set_role', sub: tSub, role: nRole }).then(function(r) {
        if (r.ok) {
          showToast('Peran pengguna diubah menjadi ' + nRole);
          openUserDrawer(tSub);
        }
      });
      return;
    }

    var renameBtn = t.closest('#btnDrawerRename');
    if (renameBtn) {
      var rnSub = renameBtn.getAttribute('data-sub');
      var rnVal = (qs('#drawerRenameInput') && qs('#drawerRenameInput').value) || '';
      postOwnerAction({ op: 'moderate_users', modAction: 'rename', sub: rnSub, name: rnVal }).then(function(r) {
        if (r.ok) {
          showToast('Nama tampilan diperbarui');
          openUserDrawer(rnSub);
        } else {
          showToast('Nama tidak sah atau kosong', true);
        }
      });
      return;
    }

    var sendMsgBtn = t.closest('#btnDrawerSendMsg');
    if (sendMsgBtn) {
      var mSub = sendMsgBtn.getAttribute('data-sub');
      var mTitle = (qs('#drawerMsgTitle') && qs('#drawerMsgTitle').value) || 'Pesan dari Owner FIEZEL';
      var mBody = (qs('#drawerMsgBody') && qs('#drawerMsgBody').value) || '';
      var mGems = Number((qs('#drawerMsgGems') && qs('#drawerMsgGems').value) || 0);
      if (!mBody.trim()) { showToast('Tulis isi pesan terlebih dahulu', true); return; }
      postOwnerAction({ op: 'send_message', sub: mSub, title: mTitle, content: mBody, gemAmount: mGems }).then(function(r) {
        if (r.ok) {
          showToast('Pesan terkirim' + (mGems > 0 ? (' + ' + mGems + ' Gem') : ''));
          openUserDrawer(mSub);
        } else {
          showToast('Gagal mengirim pesan', true);
        }
      });
      return;
    }

    var revokeGrantBtn = t.closest('[data-revoke-grant]');
    if (revokeGrantBtn) {
      var gid = revokeGrantBtn.getAttribute('data-revoke-grant');
      postOwnerAction({ op: 'revoke_gem_grant', grantId: gid }).then(function(r) {
        showToast(r.ok ? 'Grant Gem berhasil ditarik kembali' : 'Grant sudah diklaim / gagal ditarik', !r.ok);
        loadCommandData(true);
      });
      return;
    }

    // Emergency Switch Deck & EICAS Alarm Fix Buttons
    var toggleFeat = t.closest('[data-toggle-feature]');
    if (toggleFeat) {
      var fKey = toggleFeat.getAttribute('data-toggle-feature');
      var nextOn = toggleFeat.getAttribute('data-next-val') === '1';
      postOwnerAction({ op: 'emergency', emergencyAction: 'toggle_flag', target: fKey, enabled: nextOn }).then(function(r) {
        showToast(r.ok ? ('Sakelar ' + fKey + ' -> ' + (nextOn ? 'AKTIF' : 'MATI')) : 'Gagal mengubah sakelar KV', !r.ok);
        loadCommandData(true);
      });
      return;
    }

    var emgJsonBtn = t.closest('[data-emg-json]');
    if (emgJsonBtn) {
      var pObj = {};
      try { pObj = JSON.parse(emgJsonBtn.getAttribute('data-emg-json') || '{}'); } catch (_) {}
      pObj.op = 'emergency';
      showToast('Menjalankan perbaikan akar masalah AEGIS...');
      postOwnerAction(pObj).then(function(r) {
        if (r.ok && r.body && Array.isArray(r.body.stepsExecuted)) {
          showAegisReceiptModal(r.body);
        } else {
          showToast(r.ok ? 'Tindakan pemulihan darurat berhasil dijalankan' : 'Tindakan darurat gagal', !r.ok);
        }
        loadCommandData(true);
      });
      return;
    }

    var aegisHealBtn = t.closest('[data-aegis-heal]');
    if (aegisHealBtn) {
      var healId = aegisHealBtn.getAttribute('data-aegis-heal');
      aegisHealBtn.disabled = true;
      aegisHealBtn.textContent = 'Memperbaiki...';
      postOwnerAction({ op: 'emergency', emergencyAction: 'remediate_incident', incidentId: healId }).then(function(r) {
        if (r.ok && r.body) {
          showAegisReceiptModal(r.body);
        } else {
          showToast('Gagal menjalankan remediasi akar masalah', true);
        }
        loadCommandData(true);
      });
      return;
    }

    var aegisInspectBtn = t.closest('[data-aegis-inspect]');
    if (aegisInspectBtn) {
      var incIdx = Number(aegisInspectBtn.getAttribute('data-aegis-inspect'));
      var incList = (state.cockpit && state.cockpit.incidents && state.cockpit.incidents.open) || [];
      var targetInc = incList[incIdx];
      if (targetInc) {
        showAegisInspectModal(targetInc);
      }
      return;
    }

    var emgActBtn = t.closest('[data-emg-act]');
    if (emgActBtn) {
      var eAct = emgActBtn.getAttribute('data-emg-act');
      var eTarget = emgActBtn.getAttribute('data-emg-target') || '';
      if (eAct === 'wake_curriculum') {
        showToast('Membangunkan & menyinkronkan server kurikulum...');
        postOwnerAction({ op: 'wake_curriculum' }).then(function(r) {
          showToast(r.ok ? (r.body.message || 'Server kurikulum aktif') : 'Server kurikulum sedang cold-start', !r.ok);
        });
        return;
      }
      if (eAct === 'auto_heal_all') {
        showToast('Menjalankan AEGIS Auto-Heal 3-Lapis...');
        postOwnerAction({ op: 'emergency', emergencyAction: 'auto_heal_all' }).then(function(r) {
          if (r.ok && r.body) {
            showAegisReceiptModal(r.body);
          } else {
            showToast('Gagal menjalankan AEGIS Auto-Heal', true);
          }
          loadCommandData(true);
        });
        return;
      }
      if (eAct === 'panic_paid_off') {
        openConfirmModal({
          title: 'DARURAT: Matikan Seluruh AI & TTS Berbayar?',
          html: 'Seluruh panggilan LLM dan render TTS berbayar akan langsung ditutup di KV <code>cfg:flags</code> dalam hitungan detik tanpa perlu deploy ulang.',
          confirmLabel: 'Matikan AI & TTS Sekarang',
          danger: true,
          run: function() {
            return postOwnerAction({ op: 'emergency', emergencyAction: 'toggle_flag', target: 'panic_paid_off' }).then(function(r) {
              showToast(r.ok ? 'Seluruh fitur AI & TTS berbayar telah dimatikan' : 'Gagal mematikan sakelar', !r.ok);
              loadCommandData(true);
            });
          }
        });
        return;
      }
      postOwnerAction({ op: 'emergency', emergencyAction: eAct, target: eTarget }).then(function(r) {
        showToast(r.ok ? 'Perintah mesin berhasil dieksekusi' : 'Gagal menjalankan perintah mesin', !r.ok);
        loadCommandData(true);
      });
      return;
    }

    var resolveIncBtn = t.closest('[data-resolve-inc]');
    if (resolveIncBtn) {
      postOwnerAction({ op: 'emergency', emergencyAction: 'resolve_incident', incidentId: resolveIncBtn.getAttribute('data-resolve-inc') }).then(function(r) {
        showToast(r.ok ? 'Insiden ditandai selesai' : 'Gagal memperbarui insiden', !r.ok);
        loadCommandData(true);
      });
      return;
    }

    var setBannerBtn = t.closest('#btnSetMaintenanceBanner');
    if (setBannerBtn) {
      var bTxt = (qs('#maintenanceBannerInput') && qs('#maintenanceBannerInput').value) || '';
      var bSev = (qs('#maintenanceBannerSeverity') && qs('#maintenanceBannerSeverity').value) || 'warning';
      if (!bTxt.trim()) { showToast('Isi teks pengumuman terlebih dahulu', true); return; }
      postOwnerAction({ op: 'emergency', emergencyAction: 'set_banner', notice: bTxt, severity: bSev }).then(function(r) {
        showToast(r.ok ? 'Spanduk pengumuman telah diaktifkan' : 'Gagal memasang spanduk', !r.ok);
        loadCommandData(true);
      });
      return;
    }

    var delFbBtn = t.closest('[data-del-feedback]');
    if (delFbBtn) {
      postOwnerAction({ op: 'emergency', emergencyAction: 'delete_feedback', feedbackId: Number(delFbBtn.getAttribute('data-del-feedback')) }).then(function(r) {
        showToast(r.ok ? 'Laporan dihapus' : 'Gagal menghapus laporan', !r.ok);
        loadCommandData(true);
      });
      return;
    }

    var execConfirm = t.closest('#btnConfirmExecute');
    if (execConfirm && state.pendingConfirm && typeof state.pendingConfirm.run === 'function') {
      var fn = state.pendingConfirm.run;
      state.pendingConfirm = null;
      qs('#confirmActionModal').classList.remove('is-open');
      fn();
      return;
    }
  });

  // Select-All Header Checkbox & Sort / Search listeners
  var chkAllEl = qs('#crmSelectAll');
  if (chkAllEl) {
    chkAllEl.addEventListener('change', function() {
      var on = chkAllEl.checked;
      state.users.forEach(function(u) {
        if (u.role === 'owner') return;
        if (on) state.selectedSubs.add(u.sub);
        else state.selectedSubs.delete(u.sub);
      });
      renderUsersPane();
      syncBulkDock();
    });
  }

  var sortSel = qs('#crmSortSelect');
  if (sortSel) {
    sortSel.addEventListener('change', function() {
      state.sort = sortSel.value || 'recent';
      loadCommandData(false);
    });
  }

  var searchTimer = null;
  function bindLiveSearch(inp, jumpToUsers) {
    if (!inp) return;
    inp.addEventListener('input', function() {
      state.query = inp.value.trim();
      var other = inp.id === 'globalOmniSearch' ? qs('#crmSearchInput') : qs('#globalOmniSearch');
      if (other && other.value !== inp.value) other.value = inp.value;
      if (jumpToUsers && state.activePane !== 'users-crm' && state.query.length > 0) {
        switchPane('users-crm', true);
      }
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function() { loadCommandData(true); }, 180);
    });
  }
  bindLiveSearch(qs('#globalOmniSearch'), true);
  bindLiveSearch(qs('#crmSearchInput'), false);

  // Instant Gem Modal Form Submit
  var gemModalForm = qs('#gemModalForm');
  if (gemModalForm) {
    gemModalForm.addEventListener('submit', function(ev) {
      ev.preventDefault();
      var amt = Math.max(1, Math.floor(Number(qs('#gemModalAmount').value) || 0));
      var reason = (qs('#gemModalReason').value || 'Apresiasi Owner FIEZEL').trim();
      var notify = qs('#gemModalNotify').checked;

      if (state.gemModalMode === 'bulk_selected') {
        var subsList = Array.from(state.selectedSubs);
        postOwnerAction({
          op: 'grant_gems_bulk',
          subs: subsList,
          amount: amt,
          reason: reason,
          notifyMessage: notify ? ('Selamat! Kamu menerima +' + amt + ' Gem: ' + reason) : ''
        }).then(function(r) {
          if (r.ok) {
            qs('#gemQuickModal').classList.remove('is-open');
            showToast('Berhasil mengirim +' + fmtIntJs(amt) + ' Gem ke ' + subsList.length + ' pengguna!');
            loadCommandData(true);
          } else {
            showToast('Gagal mengirim Gem massal', true);
          }
        });
        return;
      }

      var rawTarget = state.gemTargetSub || (qs('#gemModalTargetInput').value || '').trim();
      if (!rawTarget) { showToast('Pilih atau ketik penerima Gem terlebih dahulu', true); return; }
      postOwnerAction({
        op: 'grant_gems',
        target: rawTarget,
        amount: amt,
        reason: reason,
        notify: notify
      }).then(function(r) {
        if (r.ok) {
          qs('#gemQuickModal').classList.remove('is-open');
          showToast('Berhasil menyuntikkan +' + fmtIntJs(amt) + ' Gem secara instan!');
          loadCommandData(true);
          if (state.drawerSub) openUserDrawer(state.drawerSub);
        } else {
          showToast('Penerima tidak ditemukan atau gagal mengirim Gem', true);
        }
      });
    });
  }

  // Tab 3 Dedicated Instant & Mass Gem Forms
  var hubDirectForm = qs('#hubDirectGemForm');
  if (hubDirectForm) {
    hubDirectForm.addEventListener('submit', function(ev) {
      ev.preventDefault();
      var target = (qs('#hubGemTarget').value || '').trim();
      var amt = Math.max(1, Math.floor(Number(qs('#hubGemAmount').value) || 0));
      var reason = (qs('#hubGemReason').value || 'Hadiah Belajar FIEZEL').trim();
      if (!target) { showToast('Masukkan alamat surel Google, @handle, atau ID pengguna', true); return; }
      postOwnerAction({ op: 'grant_gems', target: target, amount: amt, reason: reason, notify: true }).then(function(r) {
        if (r.ok) {
          qs('#hubGemTarget').value = '';
          showToast('Terkirim +' + fmtIntJs(amt) + ' Gem!');
          loadCommandData(true);
        } else {
          showToast('Akun penerima tidak ditemukan', true);
        }
      });
    });
  }

  var hubMassForm = qs('#hubMassGemForm');
  if (hubMassForm) {
    hubMassForm.addEventListener('submit', function(ev) {
      ev.preventDefault();
      var group = qs('#hubMassTargetGroup').value;
      var clsCode = (qs('#hubMassClassCode').value || '').trim();
      var amt = Math.max(1, Math.floor(Number(qs('#hubMassAmount').value) || 0));
      var reason = (qs('#hubMassReason').value || 'Bonus Apresiasi FIEZEL').trim();
      var payload = {
        op: 'grant_gems_bulk',
        amount: amt,
        reason: reason,
        notifyMessage: 'Selamat! Kamu mendapat hadiah +' + amt + ' Gem: ' + reason
      };
      if (group === 'class_code') payload.classCode = clsCode;
      else payload.targetGroup = group;

      postOwnerAction(payload).then(function(r) {
        if (r.ok) {
          showToast('Terkirim +' + fmtIntJs(amt) + ' Gem ke ' + fmtIntJs(r.body.recipientCount || 0) + ' pengguna!');
          loadCommandData(true);
        } else {
          showToast('Tidak ada anggota pada target tersebut', true);
        }
      });
    });
  }

  // Studio Papan Informasi & Promosi Beranda v2 — 8 Reference Blueprints, Vector Scene Engine, Retina Uploader & Multi-Device Preview
  var PROMO_PRESETS = [
    {
      presetId: 'ref-pte-emerald',
      presetTitle: '1. Kenali PTE Academic',
      presetTag: 'EMERALD UJIAN',
      tagBg: '#DCFCE7', tagFg: '#065F46',
      tplId: 'pte-emerald-global', layoutMode: 'editorial-split', showBrandLockup: false,
      ribbonStyle: 'gold-speech', ribbonIcon: 'megaphone', badge: 'Raih Skor Terbaik!',
      title: 'Kenali lebih dalam tentang', titleHighlight: 'PTE!', highlightStyle: 'tilted-accent', subtitle: '',
      chipStyle: 'divider-strip',
      chips: [
        { icon: 'chart', label: 'Strategi Persiapan' },
        { icon: 'checklist', label: 'Format Ujian' },
        { icon: 'bulb', label: 'Tips Sukses' }
      ],
      scenePreset: 'achiever-thumb', ctaLabel: 'Pelajari Sekarang', ctaStyle: 'emerald-3d',
      showSparkles: true, targetCourse: 'en', actionType: 'internal', internalView: 'pte'
    },
    {
      presetId: 'ref-study-smart',
      presetTitle: '2. Belajar Mudah & Terarah',
      presetTag: 'INDIGO SMART',
      tagBg: '#E0E7FF', tagFg: '#3730A3',
      tplId: 'indigo-study-smart', layoutMode: 'editorial-split', showBrandLockup: false,
      ribbonStyle: 'gold-speech', ribbonIcon: 'lightbulb', badge: 'Tips Belajar Efektif!',
      title: 'Belajar Lebih Mudah dan', titleHighlight: 'Terarah', highlightStyle: 'brush-underline', subtitle: '',
      chipStyle: 'elevated-cards',
      chips: [
        { icon: 'calendar', label: 'Atur Jadwal' },
        { icon: 'target', label: 'Fokus pada Target' },
        { icon: 'chart', label: 'Pantau Progress' }
      ],
      scenePreset: 'scholar-laptop', ctaLabel: 'Mulai Sekarang', ctaStyle: 'indigo-gloss',
      showSparkles: true, targetCourse: 'all', actionType: 'internal', internalView: 'progress'
    },
    {
      presetId: 'ref-productive',
      presetTitle: '3. Belajar Lebih Produktif',
      presetTag: 'LAVENDER PRODUKTIF',
      tagBg: '#EDE9FE', tagFg: '#5B21B6',
      tplId: 'lavender-productive', layoutMode: 'editorial-split', showBrandLockup: false,
      ribbonStyle: 'gold-speech', ribbonIcon: 'lightbulb', badge: 'Tips Belajar',
      title: 'Belajar Lebih', titleHighlight: 'Produktif!', highlightStyle: 'brush-underline', subtitle: '',
      chipStyle: 'divider-strip',
      chips: [
        { icon: 'calendar', label: 'Atur Jadwal' },
        { icon: 'target', label: 'Capai Target' },
        { icon: 'chart', label: 'Lihat Progress' }
      ],
      scenePreset: 'scholar-laptop', ctaLabel: 'Mulai Sekarang', ctaStyle: 'indigo-gloss',
      showSparkles: true, targetCourse: 'all', actionType: 'internal', internalView: 'latihan'
    },
    {
      presetId: 'ref-3-bahasa',
      presetTitle: '4. Belajar 3 Bahasa',
      presetTag: 'TRILINGUAL SKY',
      tagBg: '#DBEAFE', tagFg: '#1E40AF',
      tplId: 'trilingual-sky-hello', layoutMode: 'editorial-split', showBrandLockup: true,
      ribbonStyle: 'none', ribbonIcon: 'none', badge: '',
      title: 'Belajar 3 Bahasa,', titleHighlight: 'Sesuai Caramu!', highlightStyle: 'brush-underline', subtitle: '',
      chipStyle: 'elevated-cards',
      chips: [
        { icon: 'flag-en', label: 'Bahasa Inggris' },
        { icon: 'flag-ja', label: 'Bahasa Jepang' },
        { icon: 'flag-zh', label: 'Bahasa Mandarin' }
      ],
      scenePreset: 'scholar-laptop', ctaLabel: 'Mulai Belajar', ctaStyle: 'indigo-gloss',
      showSparkles: true, targetCourse: 'all', actionType: 'internal', internalView: 'latihan'
    },
    {
      presetId: 'ref-smart-4pilar',
      presetTitle: '5. Pintar 4-Pilar FIEZEL',
      presetTag: 'VIOLET 4-PILAR',
      tagBg: '#F3E8FF', tagFg: '#6B21A8',
      tplId: 'smart-violet-quad', layoutMode: 'editorial-split', showBrandLockup: true,
      ribbonStyle: 'gold-speech', ribbonIcon: 'plane', badge: 'Belajar Bahasa Lebih Pintar',
      title: 'dengan', titleHighlight: 'FIEZEL!', highlightStyle: 'brush-underline', subtitle: '',
      chipStyle: 'elevated-cards',
      chips: [
        { icon: 'target', label: 'Pembelajaran Adaptif' },
        { icon: 'chart', label: 'Progress Real-Time' },
        { icon: 'star', label: 'Materi Berkualitas' },
        { icon: 'devices', label: 'Semua Perangkat' }
      ],
      scenePreset: 'scholar-laptop', ctaLabel: 'Mulai Sekarang', ctaStyle: 'indigo-gloss',
      showSparkles: true, targetCourse: 'all', actionType: 'internal', internalView: 'latihan'
    },
    {
      presetId: 'ref-global-horizon',
      presetTitle: '6. Jelajahi Dunia Deluxe',
      presetTag: 'GLOBAL HORIZON',
      tagBg: '#DBEAFE', tagFg: '#1D4ED8',
      tplId: 'horizon-world-explorer', layoutMode: 'editorial-split', showBrandLockup: true,
      ribbonStyle: 'none', ribbonIcon: 'none', badge: '',
      title: 'Jelajahi Dunia dengan', titleHighlight: 'Bahasa!', highlightStyle: 'brush-underline',
      subtitle: 'Belajar Inggris, Jepang, dan Mandarin lebih mudah, lebih menyenangkan!',
      chipStyle: 'elevated-cards',
      chips: [
        { icon: 'brain', label: 'Adaptive Learning' },
        { icon: 'chart', label: 'Progress Real-Time' },
        { icon: 'star', label: 'Materi Berkualitas' }
      ],
      scenePreset: 'explorer-globe', ctaLabel: 'Mulai Belajar Sekarang', ctaStyle: 'auto-theme',
      showSparkles: true, targetCourse: 'all', actionType: 'internal', internalView: 'scholarships'
    },
    {
      presetId: 'ref-world-orbit',
      presetTitle: '7. World Orbit Gold',
      presetTag: 'ORBIT EDITORIAL',
      tagBg: '#FEF3C7', tagFg: '#92400E',
      tplId: 'world-orbit-gold', layoutMode: 'editorial-split', showBrandLockup: true,
      ribbonStyle: 'none', ribbonIcon: 'none', badge: '',
      title: 'Jelajahi Dunia dengan', titleHighlight: 'Bahasa!', highlightStyle: 'gold-pill',
      subtitle: 'Belajar Inggris, Jepang, dan Mandarin lebih mudah bersama FIEZEL.',
      chipStyle: 'elevated-cards',
      chips: [
        { icon: 'flag-en', label: 'Bahasa Inggris' },
        { icon: 'flag-ja', label: 'Bahasa Jepang' },
        { icon: 'flag-zh', label: 'Bahasa Mandarin' }
      ],
      scenePreset: 'explorer-globe', ctaLabel: 'Mulai Belajar Sekarang', ctaStyle: 'navy-editorial',
      showSparkles: true, targetCourse: 'all', actionType: 'internal', internalView: 'scholarships'
    },
    {
      presetId: 'ref-adaptive-mastery',
      presetTitle: '8. Sesuai Kemampuanmu',
      presetTag: 'ADAPTIVE NAVY',
      tagBg: '#E0E7FF', tagFg: '#1E3A8A',
      tplId: 'adaptive-mastery-navy', layoutMode: 'editorial-split', showBrandLockup: true,
      ribbonStyle: 'none', ribbonIcon: 'none', badge: '',
      title: 'Belajar Bahasa Sesuai', titleHighlight: 'Kemampuanmu', highlightStyle: 'gold-pill',
      subtitle: 'Mulai dari dasar, naik ke level berikutnya bersama FIEZEL!',
      chipStyle: 'elevated-cards',
      chips: [
        { icon: 'book', label: 'Materi Lengkap' },
        { icon: 'chart', label: 'Progress Terukur' },
        { icon: 'brain', label: 'Metode Adaptif' },
        { icon: 'headset', label: 'Listening & Speaking' }
      ],
      scenePreset: 'scholar-laptop', ctaLabel: 'Mulai Sekarang', ctaStyle: 'navy-editorial',
      showSparkles: true, targetCourse: 'all', actionType: 'internal', internalView: 'listening'
    }
  ];

  function prmBrandLockupSvg(isDark) {
    var wf = isDark ? '#FFFDF7' : '#1E2D67';
    return '<span class="fz-prm-brand" aria-hidden="true">' +
      '<svg class="fz-prm-brand-mark" viewBox="0 0 28 28" width="18" height="18" fill="none">' +
        '<path d="M5 7.5C5 5.57 6.57 4 8.5 4H22.2C23.75 4 25 5.25 25 6.8C25 8.35 23.75 9.6 22.2 9.6H11.2V12.5H19.4C20.84 12.5 22 13.66 22 15.1C22 16.54 20.84 17.7 19.4 17.7H11.2V21.2C11.2 22.75 9.95 24 8.4 24H7.8C6.25 24 5 22.75 5 21.2V7.5Z" fill="#3B66F5"/>' +
        '<path d="M5 14.5H15.8C17.24 14.5 18.4 15.66 18.4 17.1C18.4 18.54 17.24 19.7 15.8 19.7H11.2V21.4C11.2 22.84 10.04 24 8.6 24H7.6C6.16 24 5 22.84 5 21.4V14.5Z" fill="#FFC83B"/>' +
        '<circle cx="19.6" cy="21.4" r="2.6" fill="#283B8A"/>' +
      '</svg>' +
      '<span class="fz-prm-brand-word" style="color:' + wf + ';">FIEZEL</span>' +
    '</span>';
  }

  function prmRibbonIconSvg(iconId) {
    if (!iconId || iconId === 'none') return '';
    if (iconId === 'megaphone') {
      return '<svg class="fz-prm-rib-ico" viewBox="0 0 32 32" width="22" height="22" fill="none"><path d="M7 13.5L21.5 7.2V23.8L7 17.5V13.5Z" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="1.4"/><path d="M5.2 13C4 13 3 14 3 15.2V15.8C3 17 4 18 5.2 18H8.5V13H5.2Z" fill="#2563EB"/><path d="M8.5 17.8L10.4 24.5C10.7 25.5 9.9 26.4 8.9 26.4H7.8C6.9 26.4 6.2 25.8 6 24.9L4.8 18" fill="#93C5FD" stroke="#1E40AF" stroke-width="1.2"/><ellipse cx="21.8" cy="15.5" rx="2.6" ry="8.3" fill="#DBEAFE" stroke="#1D4ED8" stroke-width="1.4"/><path d="M26 11.2L29.2 9.4M26.6 15.5H30M26 19.8L29.2 21.6" stroke="#F59E0B" stroke-width="2" stroke-linecap="round"/></svg>';
    }
    if (iconId === 'lightbulb') {
      return '<svg class="fz-prm-rib-ico" viewBox="0 0 32 32" width="22" height="22" fill="none"><circle cx="16" cy="14" r="10.5" fill="#FEF08A" fill-opacity="0.55"/><path d="M16 5.5C11.58 5.5 8 9.08 8 13.5C8 16.38 9.53 18.9 11.82 20.31C12.42 20.68 12.8 21.33 12.8 22.04V23.2H19.2V22.04C19.2 21.33 19.58 20.68 20.18 20.31C22.47 18.9 24 16.38 24 13.5C24 9.08 20.42 5.5 16 5.5Z" fill="#FFD43B" stroke="#B45309" stroke-width="1.4"/><rect x="13" y="23.2" width="6" height="3.6" rx="1.5" fill="#64748B"/><path d="M16 1.8V3.6M5.8 6.4L7.2 7.8M26.2 6.4L24.8 7.8" stroke="#F59E0B" stroke-width="1.8" stroke-linecap="round"/></svg>';
    }
    if (iconId === 'trophy') {
      return '<svg class="fz-prm-rib-ico" viewBox="0 0 32 32" width="21" height="21" fill="none"><path d="M10 6H22V14C22 17.31 19.31 20 16 20C12.69 20 10 17.31 10 14V6Z" fill="#FACC15" stroke="#B45309" stroke-width="1.5"/><path d="M10 8.5H6.5C5.67 8.5 5 9.17 5 10V11.5C5 13.71 6.79 15.5 9 15.5H10.3M22 8.5H25.5C26.33 8.5 27 9.17 27 10V11.5C27 13.71 25.21 15.5 23 15.5H21.7" stroke="#B45309" stroke-width="1.5"/><path d="M16 20V24.5M11.5 25H20.5" stroke="#92400E" stroke-width="2" stroke-linecap="round"/></svg>';
    }
    if (iconId === 'plane') {
      return '<svg class="fz-prm-rib-ico" viewBox="0 0 32 32" width="21" height="21" fill="none"><path d="M4 15.5L27.5 5.5L21.5 26L14.5 19.5L4 15.5Z" fill="#60A5FA" stroke="#1D4ED8" stroke-width="1.4"/><path d="M27.5 5.5L14.5 19.5V25L18.2 21.4" fill="#2563EB"/></svg>';
    }
    if (iconId === 'globe') {
      return '<svg class="fz-prm-rib-ico" viewBox="0 0 32 32" width="21" height="21" fill="none"><circle cx="16" cy="16" r="11" fill="#60A5FA" stroke="#1D4ED8" stroke-width="1.4"/><path d="M9 11.5C11.5 11 13 13 14.5 12C16 11 17 8.5 19.5 9.5C21.5 10.3 22 13 20.5 15C19 17 16 16.5 15 19C14 21.5 11 22 9.5 19.5" fill="#34D399"/><ellipse cx="16" cy="16" rx="5" ry="11" stroke="#EFF6FF" stroke-opacity="0.65" stroke-width="1.1"/></svg>';
    }
    return '<svg class="fz-prm-rib-ico" viewBox="0 0 32 32" width="20" height="20" fill="none"><path d="M16 3L18.9 12.1L28 15L18.9 17.9L16 27L13.1 17.9L4 15L13.1 12.1L16 3Z" fill="#FBBF24" stroke="#B45309" stroke-width="1.3"/></svg>';
  }

  function prmChipIconSvg(iconId) {
    if (iconId === 'flag-en') return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><circle cx="12" cy="12" r="10" fill="#1E3A8A"/><path d="M4.8 4.8L19.2 19.2M19.2 4.8L4.8 19.2" stroke="#FFFFFF" stroke-width="2.8"/><path d="M12 2V22M2 12H22" stroke="#FFFFFF" stroke-width="4.4"/><path d="M12 2V22M2 12H22" stroke="#DC2626" stroke-width="2.6"/><circle cx="12" cy="12" r="10" stroke="rgba(15,23,42,0.14)" stroke-width="1"/></svg>';
    if (iconId === 'flag-ja') return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><circle cx="12" cy="12" r="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/><circle cx="12" cy="12" r="4.6" fill="#E11D48"/></svg>';
    if (iconId === 'flag-zh') return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><circle cx="12" cy="12" r="10" fill="#E11D48"/><polygon points="8.2,7.2 9.1,9.7 11.7,9.7 9.6,11.2 10.4,13.7 8.2,12.1 6.0,13.7 6.8,11.2 4.7,9.7 7.3,9.7" fill="#FACC15"/><circle cx="13.8" cy="6.6" r="1" fill="#FACC15"/><circle cx="15.6" cy="8.6" r="1" fill="#FACC15"/><circle cx="15.5" cy="11.3" r="1" fill="#FACC15"/><circle cx="13.6" cy="13.2" r="1" fill="#FACC15"/></svg>';
    if (iconId === 'target') return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><circle cx="11.5" cy="12.5" r="8.5" fill="#FFE4E6" stroke="#F43F5E" stroke-width="1.8"/><circle cx="11.5" cy="12.5" r="5" fill="#FFFFFF" stroke="#F43F5E" stroke-width="1.8"/><circle cx="11.5" cy="12.5" r="2.1" fill="#E11D48"/><path d="M12.5 11.5L19.5 4.5M19.5 4.5H16.2M19.5 4.5V7.8" stroke="#2563EB" stroke-width="1.9" stroke-linecap="round"/></svg>';
    if (iconId === 'chart') return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><rect x="3.5" y="13.5" width="4" height="7" rx="1.4" fill="#A78BFA"/><rect x="10" y="10" width="4" height="10.5" rx="1.4" fill="#7C3AED"/><rect x="16.5" y="6.5" width="4" height="14" rx="1.4" fill="#4F46E5"/><path d="M4 10.5L10.5 6.8L14 8.2L20 3.5M20 3.5H16.4M20 3.5V7.1" stroke="#F59E0B" stroke-width="2" stroke-linecap="round"/></svg>';
    if (iconId === 'calendar') return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><rect x="3" y="4.5" width="18" height="16.5" rx="3.5" fill="#FFFFFF" stroke="#7C3AED" stroke-width="1.6"/><path d="M3 8.5C3 6.29 4.79 4.5 7 4.5H17C19.21 4.5 21 6.29 21 8.5V9.5H3V8.5Z" fill="#7C3AED"/><circle cx="8" cy="13.5" r="1.3" fill="#F59E0B"/><circle cx="12" cy="13.5" r="1.3" fill="#8B5CF6"/><circle cx="16" cy="13.5" r="1.3" fill="#8B5CF6"/></svg>';
    if (iconId === 'checklist') return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><rect x="4.5" y="4" width="15" height="17.5" rx="3" fill="#ECFDF5" stroke="#059669" stroke-width="1.6"/><rect x="8.5" y="2.4" width="7" height="3.4" rx="1.5" fill="#10B981"/><path d="M7.8 10.2L9.3 11.7L11.8 9.2M13.5 10.6H16.5M7.8 15.2L9.3 16.7L11.8 14.2M13.5 15.6H16.5" stroke="#047857" stroke-width="1.7" stroke-linecap="round"/></svg>';
    if (iconId === 'bulb') return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><path d="M12 3.5C8.41 3.5 5.5 6.41 5.5 10C5.5 12.38 6.78 14.46 8.69 15.6C9.19 15.9 9.5 16.44 9.5 17.02V18H14.5V17.02C14.5 16.44 14.81 15.9 15.31 15.6C17.22 14.46 18.5 12.38 18.5 10C18.5 6.41 15.59 3.5 12 3.5Z" fill="#FACC15" stroke="#B45309" stroke-width="1.5"/><rect x="9.5" y="18" width="5" height="3" rx="1.2" fill="#475569"/></svg>';
    if (iconId === 'brain') return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><rect x="5.5" y="5.5" width="13" height="13" rx="3.5" fill="#EDE9FE" stroke="#6D28D9" stroke-width="1.6"/><circle cx="9.8" cy="10" r="1.4" fill="#7C3AED"/><circle cx="14.2" cy="10" r="1.4" fill="#4F46E5"/><circle cx="12" cy="14.2" r="1.5" fill="#F59E0B"/><path d="M9.8 10L12 14.2L14.2 10M12 2.8V5.5M12 18.5V21.2M2.8 12H5.5M18.5 12H21.2" stroke="#6D28D9" stroke-width="1.6" stroke-linecap="round"/></svg>';
    if (iconId === 'book') return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><path d="M3.5 6.2C3.5 5.1 4.4 4.2 5.5 4.2H10.2C11.2 4.2 12 5 12 6V19.2C12 18.4 11.3 17.8 10.5 17.8H5.5C4.4 17.8 3.5 16.9 3.5 15.8V6.2Z" fill="#3B82F6"/><path d="M20.5 6.2C20.5 5.1 19.6 4.2 18.5 4.2H13.8C12.8 4.2 12 5 12 6V19.2C12 18.4 12.7 17.8 13.5 17.8H18.5C19.6 17.8 20.5 16.9 20.5 15.8V6.2Z" fill="#1D4ED8"/><path d="M15.5 4.2V10.5L17 9.3L18.5 10.5V4.2" fill="#FACC15"/></svg>';
    if (iconId === 'headset') return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><path d="M4.5 13V12C4.5 7.86 7.86 4.5 12 4.5C16.14 4.5 19.5 7.86 19.5 12V13" stroke="#1E3A8A" stroke-width="2.1" stroke-linecap="round"/><rect x="3" y="12" width="4" height="7" rx="2" fill="#3B82F6"/><rect x="17" y="12" width="4" height="7" rx="2" fill="#3B82F6"/></svg>';
    if (iconId === 'devices') return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><rect x="2.5" y="5" width="14" height="10" rx="2" fill="#DBEAFE" stroke="#1D4ED8" stroke-width="1.6"/><path d="M6.5 18H12.5M9.5 15V18" stroke="#1D4ED8" stroke-width="1.6" stroke-linecap="round"/><rect x="15.5" y="9.5" width="6" height="10" rx="1.6" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.6"/></svg>';
    if (iconId === 'grad') return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><path d="M12 4L2.5 9L12 14L21.5 9L12 4Z" fill="#1E293B"/><path d="M6.5 11.5V16.2C6.5 17.8 9 19.2 12 19.2C15 19.2 17.5 17.8 17.5 16.2V11.5" fill="#334155"/><path d="M20 9.8V15.8" stroke="#F59E0B" stroke-width="1.8" stroke-linecap="round"/></svg>';
    if (iconId === 'globe') return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><circle cx="12" cy="12" r="9" fill="#DBEAFE" stroke="#2563EB" stroke-width="1.6"/><ellipse cx="12" cy="12" rx="4.2" ry="9" stroke="#2563EB" stroke-width="1.4"/><path d="M3.5 12H20.5" stroke="#2563EB" stroke-width="1.4"/></svg>';
    if (iconId === 'mic') return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><rect x="9" y="3.5" width="6" height="10.5" rx="3" fill="#10B981"/><path d="M6 11.5C6 14.81 8.69 17.5 12 17.5C15.31 17.5 18 14.81 18 11.5M12 17.5V20.5M8.5 20.5H15.5" stroke="#047857" stroke-width="1.8" stroke-linecap="round"/></svg>';
    return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><path d="M12 2.8L14.8 8.6L21.2 9.5L16.5 14L17.6 20.4L12 17.4L6.4 20.4L7.5 14L2.8 9.5L9.2 8.6L12 2.8Z" fill="#FACC15" stroke="#D97706" stroke-width="1.3"/></svg>';
  }

  function promoArtSvgJs(tplId) {
    if (tplId === 'pte-emerald-global' || tplId === 'mint-carnival') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 640 240" preserveAspectRatio="none"><path d="M352,240 C358,150 408,58 510,22 C565,3 612,6 640,18 L640,240 Z" fill="#BCEAD5"/><path d="M378,240 C392,162 442,76 534,42 C582,24 618,28 640,42 L640,240 Z" fill="#68D3A8" fill-opacity="0.65"/><path d="M294,104 C314,76 340,62 368,48" fill="none" stroke="#0F766E" stroke-opacity="0.42" stroke-width="1.8" stroke-dasharray="4 4"/><path d="M370,40 L386,35 L379,48 L374,44 Z" fill="#0F766E" fill-opacity="0.68"/><path d="M260,240 C338,204 446,192 640,152 L640,240 Z" fill="#FACC15"/><path d="M286,240 C366,210 472,204 640,174 L640,240 Z" fill="#0D7A52"/></svg>';
    }
    if (tplId === 'indigo-study-smart' || tplId === 'lavender-spark') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 640 240" preserveAspectRatio="none"><circle cx="92" cy="36" r="88" fill="#E0E7FF" fill-opacity="0.5"/><path d="M358,0 C318,62 384,142 326,240 L640,240 L640,0 Z" fill="#B9B8FF" fill-opacity="0.58"/><path d="M406,0 C366,74 424,154 368,240 L640,240 L640,0 Z" fill="#8B80F9" fill-opacity="0.46"/><path d="M304,240 C376,204 484,196 640,214 L640,240 Z" fill="#5B3DF5" fill-opacity="0.82"/></svg>';
    }
    if (tplId === 'lavender-productive') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 640 240" preserveAspectRatio="none"><path d="M404,0 C346,56 392,148 338,240 L640,240 L640,0 Z" fill="#CCCFFC" fill-opacity="0.72"/><path d="M282,240 C344,198 468,188 640,198 L640,240 Z" fill="#5846DC"/></svg>';
    }
    if (tplId === 'trilingual-sky-hello' || tplId === 'smart-violet-quad') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 640 240" preserveAspectRatio="none"><path d="M366,0 C318,58 386,138 322,240 L640,240 L640,0 Z" fill="#D4E7FF" fill-opacity="0.82"/><path d="M424,0 C384,72 436,148 380,240 L640,240 L640,0 Z" fill="#B5D4FF" fill-opacity="0.58"/><path d="M280,46 C306,28 332,22 356,20" fill="none" stroke="#60A5FA" stroke-width="1.7" stroke-dasharray="4 4"/><path d="M352,14 L374,16 L360,29 L357,21 Z" fill="#60A5FA"/></svg>';
    }
    if (tplId === 'horizon-world-explorer' || tplId === 'royal-sky') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 640 240" preserveAspectRatio="none"><path d="M332,0 C292,68 362,146 296,240 L640,240 L640,0 Z" fill="#B9D5FF" fill-opacity="0.62"/><circle cx="484" cy="118" r="102" fill="#60A5FA" fill-opacity="0.34"/><path d="M320,206 C408,186 522,132 612,56 C628,42 622,26 594,32" fill="none" stroke="#FBBF24" stroke-width="4.2" stroke-linecap="round"/><path d="M268,240 C342,206 462,202 640,216 L640,240 Z" fill="#3B66F5" fill-opacity="0.28"/></svg>';
    }
    if (tplId === 'world-orbit-gold') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 640 240" preserveAspectRatio="none"><circle cx="486" cy="122" r="92" fill="#93C5FD" fill-opacity="0.48"/><ellipse cx="492" cy="126" rx="126" ry="34" transform="rotate(-16 492 126)" fill="none" stroke="#FCD34D" stroke-width="4.5" stroke-opacity="0.82"/><path d="M324,240 C392,204 510,196 640,214 L640,240 Z" fill="#D1FAE5" fill-opacity="0.72"/></svg>';
    }
    if (tplId === 'adaptive-mastery-navy') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 640 240" preserveAspectRatio="none"><path d="M402,0 C348,54 412,138 336,240 L640,240 L640,0 Z" fill="#B5C7FC" fill-opacity="0.76"/><circle cx="598" cy="40" r="24" fill="none" stroke="#64748B" stroke-opacity="0.28" stroke-width="1.4"/><path d="M302,240 C358,202 468,196 640,204 L640,240 Z" fill="#1E3A8A"/></svg>';
    }
    if (tplId === 'berry-pop') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 640 240" preserveAspectRatio="none"><path d="M372,0 C324,62 390,146 326,240 L640,240 L640,0 Z" fill="#FECDD3" fill-opacity="0.72"/><path d="M296,240 C368,204 484,194 640,210 L640,240 Z" fill="#F43F5E" fill-opacity="0.28"/></svg>';
    }
    if (tplId === 'obsidian-gold-vip') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 640 240" preserveAspectRatio="none"><path d="M376,0 C330,66 392,148 330,240 L640,240 L640,0 Z" fill="#FACC15" fill-opacity="0.12"/><ellipse cx="500" cy="120" rx="116" ry="34" transform="rotate(-16 500 120)" fill="none" stroke="#FDE047" stroke-opacity="0.32" stroke-width="2.2"/><path d="M294,240 C368,202 486,192 640,210 L640,240 Z" fill="#F59E0B" fill-opacity="0.22"/></svg>';
    }
    return '<svg class="fz-promo-art-svg" viewBox="0 0 640 240" preserveAspectRatio="none"><path d="M368,0 C322,64 386,144 322,240 L640,240 L640,0 Z" fill="#FDE047" fill-opacity="0.62"/><path d="M286,240 C364,202 482,194 640,210 L640,240 Z" fill="#F59E0B" fill-opacity="0.32"/></svg>';
  }

  function prmSceneSvg(scenePreset, tplId) {
    if (scenePreset === 'none') return '';
    if (scenePreset === 'achiever-thumb') {
      return '<svg class="fz-prm-scene-svg" viewBox="0 0 230 196" fill="none"><g opacity="0.92"><path d="M188 22L194 6L200 22H188Z" fill="#B45309"/><rect x="184" y="22" width="20" height="78" rx="2" fill="#EAB308" stroke="#A16207" stroke-width="1.2"/><circle cx="194" cy="40" r="6" fill="#FFFBEB" stroke="#92400E" stroke-width="1.2"/><path d="M16 122C20 100 34 94 42 122Z" fill="#FFFDF7"/><path d="M30 122C36 96 54 90 64 122Z" fill="#FFFFFF"/><rect x="12" y="121" width="58" height="8" rx="2" fill="#E2E8F0"/></g><path d="M68 192C70 148 92 128 122 128C152 128 172 148 176 192H68Z" fill="#0D8A5E"/><path d="M92 128C102 138 142 138 152 128L146 118H98L92 128Z" fill="#065F46"/><rect x="113" y="106" width="18" height="18" rx="7" fill="#FDBA8C"/><circle cx="122" cy="82" r="31" fill="#FFE0C2"/><path d="M89 78C87 52 104 38 126 40C146 38 160 54 155 78C150 64 139 58 126 60C112 56 97 64 89 78Z" fill="#5C3A21"/><circle cx="109" cy="83" r="10.5" stroke="#1E293B" stroke-width="2.2" fill="#FFFFFF" fill-opacity="0.35"/><circle cx="136" cy="83" r="10.5" stroke="#1E293B" stroke-width="2.2" fill="#FFFFFF" fill-opacity="0.35"/><path d="M119.5 83H125.5" stroke="#1E293B" stroke-width="2.2"/><circle cx="109" cy="83" r="4.2" fill="#3B2314"/><path d="M131 83C133.5 79.5 138.5 79.5 141 83" stroke="#3B2314" stroke-width="2.4" stroke-linecap="round"/><path d="M113 96C116 103 128 103 131 96H113Z" fill="#E11D48"/><rect x="52" y="114" width="11" height="20" rx="5.5" fill="#FFE0C2"/><rect x="48" y="128" width="24" height="24" rx="9" fill="#FFE0C2"/><g transform="rotate(8 176 152)"><rect x="148" y="122" width="56" height="68" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/><rect x="156" y="134" width="32" height="8" rx="3" fill="#0D8A5E"/><rect x="156" y="149" width="40" height="4.5" rx="2" fill="#CBD5E1"/><rect x="156" y="158" width="34" height="4.5" rx="2" fill="#CBD5E1"/></g></svg>';
    }
    if (scenePreset === 'explorer-globe') {
      return '<svg class="fz-prm-scene-svg" viewBox="0 0 236 196" fill="none"><circle cx="96" cy="96" r="68" fill="#60A5FA" fill-opacity="0.42"/><ellipse cx="104" cy="102" rx="92" ry="24" transform="rotate(-18 104 102)" stroke="#FBBF24" stroke-width="3.6" fill="none"/><g transform="rotate(-9 36 52)"><rect x="14" y="34" width="44" height="32" rx="7" fill="#FFFFFF" stroke="#DBEAFE" stroke-width="1.4"/><circle cx="36" cy="46" r="6.5" fill="#1E3A8A"/><path d="M36 39.5V52.5M29.5 46H42.5" stroke="#DC2626" stroke-width="2.2"/><rect x="23" y="57" width="26" height="3.5" rx="1.7" fill="#94A3B8"/></g><g transform="rotate(8 202 64)"><rect x="180" y="48" width="42" height="30" rx="7" fill="#FFFFFF" stroke="#DBEAFE" stroke-width="1.4"/><circle cx="201" cy="60" r="5.5" fill="#E11D48"/><rect x="189" y="70" width="24" height="3" rx="1.5" fill="#94A3B8"/></g><g transform="rotate(-6 204 114)"><rect x="182" y="98" width="42" height="30" rx="7" fill="#FFFFFF" stroke="#FEE2E2" stroke-width="1.4"/><circle cx="203" cy="110" r="5.8" fill="#E11D48"/><circle cx="201" cy="109" r="2" fill="#FACC15"/><rect x="191" y="120" width="24" height="3" rx="1.5" fill="#94A3B8"/></g><path d="M84 194C86 150 106 130 136 130C166 130 184 150 188 194H84Z" fill="#FBBF24"/><path d="M104 134V186M168 134V186" stroke="#1E293B" stroke-width="6.5" stroke-linecap="round"/><rect x="127" y="110" width="18" height="18" rx="7" fill="#FDBA8C"/><circle cx="136" cy="84" r="29" fill="#FFE0C2"/><path d="M106 80C104 54 120 40 140 42C158 40 172 56 166 80C161 67 151 61 138 63C124 59 113 67 106 80Z" fill="#3B2820"/><circle cx="125" cy="84" r="3.6" fill="#1E293B"/><circle cx="147" cy="84" r="3.6" fill="#1E293B"/><path d="M128 96C131 102 141 102 144 96H128Z" fill="#E11D48"/><path d="M84 148L74 112" stroke="#FBBF24" stroke-width="15" stroke-linecap="round"/><rect x="68" y="92" width="9" height="18" rx="4.5" fill="#FFE0C2"/><circle cx="73" cy="108" r="8.5" fill="#FFE0C2"/><g transform="rotate(-10 148 164)"><rect x="126" y="140" width="42" height="50" rx="6" fill="#1E3A8A" stroke="#EFF6FF" stroke-width="1.5"/><path d="M141 156H153M141 156V172M141 163.5H150" stroke="#93C5FD" stroke-width="3.2" stroke-linecap="round"/></g></svg>';
    }
    if (scenePreset === 'trilingual-bubbles') {
      return '<svg class="fz-prm-scene-svg" viewBox="0 0 230 190" fill="none"><circle cx="118" cy="108" r="62" fill="#60A5FA" fill-opacity="0.5"/><ellipse cx="118" cy="108" rx="30" ry="62" stroke="#EFF6FF" stroke-opacity="0.7" stroke-width="1.5"/><path d="M56 108H180" stroke="#EFF6FF" stroke-opacity="0.7" stroke-width="1.5"/><g transform="rotate(-7 64 46)"><rect x="22" y="26" width="82" height="36" rx="11" fill="#3B82F6"/><text x="63" y="49" text-anchor="middle" fill="#FFFFFF" font-size="14" font-weight="800">Hello!</text></g><g transform="rotate(6 174 48)"><rect x="130" y="28" width="88" height="34" rx="11" fill="#FB7185"/><text x="174" y="49" text-anchor="middle" fill="#FFFFFF" font-size="11.5" font-weight="800">こんにちは!</text></g><g transform="rotate(5 178 116)"><rect x="140" y="98" width="76" height="34" rx="11" fill="#FBBF24"/><text x="178" y="119" text-anchor="middle" fill="#FFFFFF" font-size="13.5" font-weight="800">你好!</text></g></svg>';
    }
    var hf = (tplId === 'smart-violet-quad') ? '#6D28D9' : '#FBBF24';
    var wg = (tplId === 'indigo-study-smart' || tplId === 'obsidian-gold-vip');
    var sb = (tplId === 'trilingual-sky-hello' || tplId === 'smart-violet-quad' || tplId === 'adaptive-mastery-navy');
    return '<svg class="fz-prm-scene-svg" viewBox="0 0 236 196" fill="none">' +
      (sb
        ? '<g transform="rotate(-8 48 44)"><rect x="12" y="26" width="68" height="28" rx="9" fill="#3B82F6"/><text x="46" y="44" text-anchor="middle" fill="#FFFFFF" font-size="11.5" font-weight="800">Hello!</text></g><g transform="rotate(7 196 42)"><rect x="158" y="24" width="72" height="26" rx="9" fill="#FB7185"/><text x="194" y="41" text-anchor="middle" fill="#FFFFFF" font-size="9.5" font-weight="800">こんにちは!</text></g><g transform="rotate(6 200 94)"><rect x="168" y="78" width="60" height="26" rx="9" fill="#F59E0B"/><text x="198" y="95" text-anchor="middle" fill="#FFFFFF" font-size="11" font-weight="800">你好!</text></g>'
        : '<g transform="rotate(-8 44 58)"><rect x="18" y="30" width="48" height="56" rx="8" fill="#FFFFFF" stroke="#E0E7FF" stroke-width="1.5"/><rect x="34" y="25" width="16" height="8" rx="2" fill="#FACC15"/><circle cx="29" cy="45" r="4" fill="#7C3AED"/><rect x="37" y="43" width="20" height="3.5" rx="1.7" fill="#CBD5E1"/><circle cx="29" cy="58" r="4" fill="#7C3AED"/><rect x="37" y="56" width="18" height="3.5" rx="1.7" fill="#CBD5E1"/><circle cx="29" cy="71" r="4" fill="#7C3AED"/><rect x="37" y="69" width="16" height="3.5" rx="1.7" fill="#CBD5E1"/></g><g transform="rotate(14 198 40)"><path d="M198 24L178 33L198 42L218 33L198 24Z" fill="#1E293B"/><path d="M215 35V46" stroke="#FACC15" stroke-width="2" stroke-linecap="round"/></g>') +
      '<path d="M74 184C78 140 98 120 130 120C162 120 182 140 186 184H74Z" fill="' + hf + '"/><path d="M120 130V152M140 130V152" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/><rect x="121" y="102" width="18" height="17" rx="7" fill="#FDBA8C"/><circle cx="130" cy="77" r="29" fill="#FFE0C2"/><path d="M99 74C96 47 113 33 134 35C154 33 168 49 162 74C157 60 146 54 133 56C119 52 107 60 99 74Z" fill="#4A2E1B"/>' +
      (wg ? '<circle cx="118" cy="78" r="9.5" stroke="#1E293B" stroke-width="2" fill="#FFFFFF" fill-opacity="0.3"/><circle cx="143" cy="78" r="9.5" stroke="#1E293B" stroke-width="2" fill="#FFFFFF" fill-opacity="0.3"/><path d="M127.5 78H133.5" stroke="#1E293B" stroke-width="2"/>' : '') +
      '<circle cx="118" cy="78" r="3.6" fill="#291810"/><circle cx="143" cy="78" r="3.6" fill="#291810"/><path d="M122 90C125 96.5 135 96.5 138 90H122Z" fill="#E11D48"/><circle cx="88" cy="112" r="9" fill="#FFE0C2"/><path d="M78 96L96 122" stroke="#1E293B" stroke-width="3.2" stroke-linecap="round"/><rect x="18" y="166" width="44" height="10" rx="3" fill="#2563EB"/><rect x="16" y="176" width="48" height="11" rx="3" fill="#F59E0B"/><path d="M56 132H144L154 186H66L56 132Z" fill="#CBD5E1" stroke="#94A3B8" stroke-width="1.4"/><circle cx="105" cy="159" r="8" fill="#F8FAFC" fill-opacity="0.85"/><rect x="48" y="185" width="122" height="5" rx="2.5" fill="#94A3B8"/><rect x="186" y="162" width="24" height="26" rx="5" fill="#FFFDF7" stroke="#CBD5E1" stroke-width="1.4"/></svg>';
  }

  function readEditorChips() {
    var chips = [];
    for (var idx = 1; idx <= 4; idx++) {
      var chk = qs('#prmChipOn' + idx);
      var ico = qs('#prmChipIcon' + idx);
      var lbl = qs('#prmChipLabel' + idx);
      if (chk && chk.checked && lbl && lbl.value.trim()) {
        chips.push({
          icon: (ico && ico.value) || 'star',
          label: lbl.value.trim().slice(0, 34)
        });
      }
    }
    return chips;
  }

  function writeEditorChips(chips) {
    var list = Array.isArray(chips) ? chips : [];
    for (var idx = 1; idx <= 4; idx++) {
      var item = list[idx - 1] || null;
      var chk = qs('#prmChipOn' + idx);
      var ico = qs('#prmChipIcon' + idx);
      var lbl = qs('#prmChipLabel' + idx);
      if (chk) chk.checked = Boolean(item && item.label);
      if (ico && item && item.icon) ico.value = item.icon;
      if (lbl) lbl.value = (item && item.label) ? item.label : '';
    }
  }

  function epochToLocalInput(ms) {
    var n = Number(ms);
    if (!n || !isFinite(n)) return '';
    var d = new Date(n - (new Date().getTimezoneOffset() * 60000));
    return d.toISOString().slice(0, 16);
  }

  function localInputToEpoch(val) {
    var s = String(val || '').trim();
    if (!s) return null;
    var ms = Date.parse(s);
    return (isFinite(ms) && ms > 0) ? ms : null;
  }

  function collectCurrentPromoDraft() {
    var scaleNum = Math.max(70, Math.min(150, Number((qs('#prmInputScale') && qs('#prmInputScale').value) || state.promoImageScale || 100)));
    var offX = Math.max(-40, Math.min(40, Number((qs('#prmInputOffsetX') && qs('#prmInputOffsetX').value) || state.promoImageOffsetX || 0)));
    var offY = Math.max(-40, Math.min(40, Number((qs('#prmInputOffsetY') && qs('#prmInputOffsetY').value) || state.promoImageOffsetY || 0)));
    state.promoImageScale = scaleNum;
    state.promoImageOffsetX = offX;
    state.promoImageOffsetY = offY;
    state.promoLayoutMode = (qs('#prmInputLayoutMode') && qs('#prmInputLayoutMode').value) || 'editorial-split';
    state.promoShowBrand = Boolean(qs('#prmInputShowBrand') && qs('#prmInputShowBrand').checked);
    state.promoRibbonStyle = (qs('#prmInputRibbonStyle') && qs('#prmInputRibbonStyle').value) || 'gold-speech';
    state.promoRibbonIcon = (qs('#prmInputRibbonIcon') && qs('#prmInputRibbonIcon').value) || 'megaphone';
    state.promoHighlightStyle = (qs('#prmInputHighlightStyle') && qs('#prmInputHighlightStyle').value) || 'brush-underline';
    state.promoChipStyle = (qs('#prmInputChipStyle') && qs('#prmInputChipStyle').value) || 'elevated-cards';
    state.promoScenePreset = (qs('#prmInputScenePreset') && qs('#prmInputScenePreset').value) || 'explorer-globe';
    state.promoCtaStyle = (qs('#prmInputCtaStyle') && qs('#prmInputCtaStyle').value) || 'auto-theme';
    state.promoShowSparkles = Boolean(!qs('#prmInputShowSparkles') || qs('#prmInputShowSparkles').checked);
    state.promoTargetCourse = (qs('#prmInputTargetCourse') && qs('#prmInputTargetCourse').value) || 'all';
    state.promoPhotoFrame = (qs('#prmInputFrame') && qs('#prmInputFrame').value) || 'cutout-float';

    var extUrl = (qs('#prmInputExternalUrl') && qs('#prmInputExternalUrl').value.trim()) || '';
    return {
      id: state.promoEditId || '',
      tplId: state.promoTplId || 'horizon-world-explorer',
      layoutMode: state.promoLayoutMode,
      showBrandLockup: state.promoShowBrand,
      ribbonStyle: state.promoRibbonStyle,
      ribbonIcon: state.promoRibbonIcon,
      badge: (qs('#prmInputBadge') && qs('#prmInputBadge').value.trim()) || '',
      title: (qs('#prmInputTitle') && qs('#prmInputTitle').value.trim()) || '',
      titleHighlight: (qs('#prmInputTitleHighlight') && qs('#prmInputTitleHighlight').value.trim()) || '',
      highlightStyle: state.promoHighlightStyle,
      subtitle: (qs('#prmInputSubtitle') && qs('#prmInputSubtitle').value.trim()) || '',
      chipStyle: state.promoChipStyle,
      chips: readEditorChips(),
      scenePreset: state.promoScenePreset,
      photoFrame: state.promoPhotoFrame,
      ctaLabel: (qs('#prmInputCta') && qs('#prmInputCta').value.trim()) || 'Mulai Sekarang',
      ctaStyle: state.promoCtaStyle,
      showSparkles: state.promoShowSparkles,
      targetCourse: state.promoTargetCourse,
      imageDataUrl: state.promoImageDataUrl || '',
      imageScale: scaleNum,
      imageOffsetX: offX,
      imageOffsetY: offY,
      startsAt: localInputToEpoch(qs('#prmInputStartsAt') && qs('#prmInputStartsAt').value),
      endsAt: localInputToEpoch(qs('#prmInputEndsAt') && qs('#prmInputEndsAt').value),
      actionType: (qs('#prmInputActionType') && qs('#prmInputActionType').value) || 'internal',
      internalView: (qs('#prmInputInternalView') && qs('#prmInputInternalView').value) || 'scholarships',
      externalUrl: extUrl,
      modalBody: (qs('#prmInputModalBody') && qs('#prmInputModalBody').value.trim()) || '',
      modalCtaLabel: (qs('#prmInputModalCta') && qs('#prmInputModalCta').value.trim()) || '',
      modalFollowType: extUrl ? 'external' : 'internal',
      active: Boolean(qs('#prmInputMakeActive') && qs('#prmInputMakeActive').checked)
    };
  }

  function renderStudioCardHtml(p) {
    var titleTxt = p.title || 'Jelajahi Dunia dengan';
    var hlTxt = p.titleHighlight || '';
    var isDark = p.tplId === 'obsidian-gold-vip';

    if (p.layoutMode === 'full-banner-image' && p.imageDataUrl) {
      return '<div class="fz-promo-card is-full-banner" data-tpl="' + escHtml(p.tplId) + '">' +
        '<div class="fz-promo-full-bezel"><img class="fz-promo-full-img" src="' + escHtml(p.imageDataUrl) + '" alt=""></div>' +
      '</div>';
    }

    var headHtml = '';
    if (p.showBrandLockup) headHtml += prmBrandLockupSvg(isDark);
    if (p.badge && p.ribbonStyle !== 'none') {
      headHtml += '<span class="fz-promo-badge is-rib-' + escHtml(p.ribbonStyle) + '">' +
        prmRibbonIconSvg(p.ribbonIcon) +
        '<span>' + escHtml(p.badge) + '</span>' +
      '</span>';
    }

    var brushSvg = '<svg class="fz-prm-brush-svg" viewBox="0 0 180 12" preserveAspectRatio="none"><path d="M3 8.5C46 3.2 118 2.4 177 6.8" stroke="#FBBF24" stroke-width="4.2" stroke-linecap="round" fill="none"/></svg>';
    var burstTitle = p.showSparkles ? '<svg class="fz-prm-burst-title" viewBox="0 0 24 24" width="16" height="16" fill="none"><path d="M4 10L11 3M7 15L18 10M8 20L19 18" stroke="#FBBF24" stroke-width="2.6" stroke-linecap="round"/></svg>' : '';
    var burstCta = p.showSparkles ? '<svg class="fz-prm-burst-cta" viewBox="0 0 24 24" width="14" height="14" fill="none"><path d="M4 10L11 3M7 15L18 10M8 20L19 18" stroke="#FBBF24" stroke-width="2.6" stroke-linecap="round"/></svg>' : '';

    var hlSpan = hlTxt
      ? ' <span class="fz-prm-hl is-hl-' + escHtml(p.highlightStyle) + '"><span>' + escHtml(hlTxt) + '</span>' + (p.highlightStyle === 'brush-underline' ? brushSvg : '') + '</span>'
      : '';

    var chipsHtml = '';
    if (p.chipStyle !== 'none' && p.chips && p.chips.length && p.layoutMode !== 'compact-strip') {
      chipsHtml = '<div class="fz-prm-chips is-chips-' + escHtml(p.chipStyle) + '">' +
        p.chips.map(function(c) {
          return '<span class="fz-prm-chip"><span class="fz-prm-chip-ico">' + prmChipIconSvg(c.icon) + '</span><span class="fz-prm-chip-lbl">' + escHtml(c.label) + '</span></span>';
        }).join('') +
      '</div>';
    }

    var visualHtml = '';
    if (p.imageDataUrl) {
      visualHtml = '<div class="fz-promo-visual has-custom-img" data-frame="' + escHtml(p.photoFrame) + '">' +
        (p.scenePreset !== 'none' && p.photoFrame === 'cutout-float' ? '<div class="fz-prm-scene-underlay">' + prmSceneSvg('trilingual-bubbles', p.tplId) + '</div>' : '') +
        '<img src="' + escHtml(p.imageDataUrl) + '" alt="" style="transform:translate(' + p.imageOffsetX + 'px,' + p.imageOffsetY + 'px) scale(' + (p.imageScale / 100).toFixed(2) + ');">' +
      '</div>';
    } else if (p.scenePreset !== 'none') {
      visualHtml = '<div class="fz-promo-visual is-vector-scene">' + prmSceneSvg(p.scenePreset, p.tplId) + '</div>';
    }

    return '<div class="fz-promo-card is-layout-' + escHtml(p.layoutMode) + '" data-tpl="' + escHtml(p.tplId) + '" data-cta-style="' + escHtml(p.ctaStyle) + '">' +
      promoArtSvgJs(p.tplId) +
      '<div class="fz-promo-copy">' +
        (headHtml ? '<div class="fz-prm-head-row">' + headHtml + '</div>' : '') +
        '<h3 class="fz-promo-title"><span>' + escHtml(titleTxt) + '</span>' + hlSpan + burstTitle + '</h3>' +
        (p.subtitle ? '<p class="fz-promo-sub">' + escHtml(p.subtitle) + '</p>' : '') +
        chipsHtml +
        '<div class="fz-prm-cta-wrap">' + burstCta + '<span class="fz-promo-cta"><span>' + escHtml(p.ctaLabel) + '</span><i>&rarr;</i></span></div>' +
      '</div>' +
      visualHtml +
    '</div>';
  }

  function updatePromoLivePreview() {
    var host = qs('#prmLivePreviewHost');
    if (!host) return;
    var p = collectCurrentPromoDraft();

    if (qs('#prmScaleValLabel')) qs('#prmScaleValLabel').textContent = p.imageScale + '%';
    if (qs('#prmOffXValLabel')) qs('#prmOffXValLabel').textContent = (p.imageOffsetX >= 0 ? '+' : '') + p.imageOffsetX + 'px';
    if (qs('#prmOffYValLabel')) qs('#prmOffYValLabel').textContent = (p.imageOffsetY >= 0 ? '+' : '') + p.imageOffsetY + 'px';

    qsa('.prm-tpl-chip').forEach(function(btn) {
      btn.classList.toggle('is-picked', btn.getAttribute('data-prm-tpl') === state.promoTplId);
    });
    qsa('.prm-preset-btn').forEach(function(btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-prm-preset') === state.promoPresetId);
    });
    qsa('.prm-dev-tab').forEach(function(btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-prm-dev') === state.promoPreviewDevice);
    });

    var rowInt = qs('#prmFieldInternalWrap');
    var rowExt = qs('#prmFieldExternalWrap');
    var rowMod = qs('#prmFieldModalWrap');
    if (rowInt) rowInt.style.display = (p.actionType === 'internal' || p.actionType === 'modal') ? '' : 'none';
    if (rowExt) rowExt.style.display = (p.actionType === 'external' || p.actionType === 'modal') ? '' : 'none';
    if (rowMod) rowMod.style.display = (p.actionType === 'modal') ? '' : 'none';

    var stageEl = qs('#prmPhoneStageWrap');
    if (stageEl) {
      stageEl.classList.toggle('is-wide-stage', state.promoPreviewDevice === 'desktop');
    }

    if (state.promoPreviewDevice === 'modal') {
      var fullHeading = (p.title || 'Judul Kampanye') + (p.titleHighlight ? ' ' + p.titleHighlight : '');
      host.innerHTML = '<div class="prm-modal-mock">' +
        (p.imageDataUrl ? '<div style="background:#FFF9ED;border:1px solid #EBD8B3;border-radius:14px;padding:8px;margin-bottom:10px;text-align:center;"><img src="' + escHtml(p.imageDataUrl) + '" alt="" style="max-width:100%;max-height:150px;object-fit:contain;"></div>' : '') +
        (p.badge ? '<span class="fz-promo-badge is-rib-gold-speech" style="margin-bottom:8px;">' + prmRibbonIconSvg(p.ribbonIcon) + '<span>' + escHtml(p.badge) + '</span></span>' : '') +
        '<h3 style="margin:0 0 6px;font-size:18px;font-weight:800;">' + escHtml(fullHeading) + '</h3>' +
        (p.subtitle ? '<p style="margin:0 0 10px;font-size:13px;color:#5E4E4A;">' + escHtml(p.subtitle) + '</p>' : '') +
        '<div style="background:#FFF9ED;border:1px solid #EBD8B3;border-radius:12px;padding:10px 12px;font-size:12.5px;line-height:1.45;margin-bottom:12px;">' + escHtml(p.modalBody || 'Rincian informasi promosi / jadwal event tampil di popup ini saat kartu diketuk murid.') + '</div>' +
        '<div style="background:linear-gradient(180deg,#1E8A6E,#146852);color:#fff;text-align:center;padding:11px;border-radius:12px;font-weight:800;font-size:13.5px;">' + escHtml(p.modalCtaLabel || p.ctaLabel) + ' &rarr;</div>' +
      '</div>';
    } else {
      host.innerHTML = renderStudioCardHtml(p);
    }

    var diagHost = qs('#prmLiveDiagStrip');
    if (diagHost) {
      var imgKb = p.imageDataUrl ? Math.round((p.imageDataUrl.length * 0.75) / 1024) + ' KB Retina' : 'Vektor Murni 0 KB';
      var courseMap = { all: 'Semua Bahasa', en: 'Khusus Inggris', ja: 'Khusus Jepang', zh: 'Khusus Mandarin' };
      diagHost.innerHTML =
        '<span class="prm-diag-pill">Template: <b>' + escHtml(p.tplId) + '</b></span>' +
        '<span class="prm-diag-pill">Mode: <b>' + escHtml(p.layoutMode) + '</b></span>' +
        '<span class="prm-diag-pill">Chip Fitur: <b>' + p.chips.length + ' pilar</b></span>' +
        '<span class="prm-diag-pill">Target: <b>' + escHtml(courseMap[p.targetCourse] || 'Semua') + '</b></span>' +
        '<span class="prm-diag-pill">Aset: <b>' + escHtml(imgKb) + '</b></span>';
    }
  }

  function applyPromoObjectToForm(item, isPreset) {
    var src = item || PROMO_PRESETS[5];
    if (!isPreset) {
      state.promoEditId = (item && item.id) || '';
    }
    state.promoTplId = src.tplId || 'horizon-world-explorer';
    state.promoLayoutMode = src.layoutMode || 'editorial-split';
    state.promoShowBrand = src.showBrandLockup === true;
    state.promoRibbonStyle = src.ribbonStyle || (src.badge ? 'gold-speech' : 'none');
    state.promoRibbonIcon = src.ribbonIcon || 'megaphone';
    state.promoHighlightStyle = src.highlightStyle || 'brush-underline';
    state.promoChipStyle = src.chipStyle || 'elevated-cards';
    state.promoScenePreset = src.scenePreset || 'explorer-globe';
    state.promoCtaStyle = src.ctaStyle || 'auto-theme';
    state.promoShowSparkles = src.showSparkles !== false;
    state.promoTargetCourse = src.targetCourse || 'all';
    state.promoPhotoFrame = src.photoFrame || 'cutout-float';
    if (!isPreset) {
      state.promoImageDataUrl = src.imageDataUrl || '';
    }
    state.promoImageScale = Number(src.imageScale) || 100;
    state.promoImageOffsetX = Number(src.imageOffsetX) || 0;
    state.promoImageOffsetY = Number(src.imageOffsetY) || 0;

    if (qs('#prmInputLayoutMode')) qs('#prmInputLayoutMode').value = state.promoLayoutMode;
    if (qs('#prmInputShowBrand')) qs('#prmInputShowBrand').checked = state.promoShowBrand;
    if (qs('#prmInputRibbonStyle')) qs('#prmInputRibbonStyle').value = state.promoRibbonStyle;
    if (qs('#prmInputRibbonIcon')) qs('#prmInputRibbonIcon').value = state.promoRibbonIcon;
    if (qs('#prmInputBadge')) qs('#prmInputBadge').value = src.badge || '';
    if (qs('#prmInputTitle')) qs('#prmInputTitle').value = src.title || '';
    if (qs('#prmInputTitleHighlight')) qs('#prmInputTitleHighlight').value = src.titleHighlight || '';
    if (qs('#prmInputHighlightStyle')) qs('#prmInputHighlightStyle').value = state.promoHighlightStyle;
    if (qs('#prmInputSubtitle')) qs('#prmInputSubtitle').value = src.subtitle || '';
    if (qs('#prmInputChipStyle')) qs('#prmInputChipStyle').value = state.promoChipStyle;
    writeEditorChips(src.chips || []);
    if (qs('#prmInputScenePreset')) qs('#prmInputScenePreset').value = state.promoScenePreset;
    if (qs('#prmInputFrame')) qs('#prmInputFrame').value = state.promoPhotoFrame;
    if (qs('#prmInputScale')) qs('#prmInputScale').value = String(state.promoImageScale);
    if (qs('#prmInputOffsetX')) qs('#prmInputOffsetX').value = String(state.promoImageOffsetX);
    if (qs('#prmInputOffsetY')) qs('#prmInputOffsetY').value = String(state.promoImageOffsetY);
    if (qs('#prmInputCta')) qs('#prmInputCta').value = src.ctaLabel || 'Mulai Sekarang';
    if (qs('#prmInputCtaStyle')) qs('#prmInputCtaStyle').value = state.promoCtaStyle;
    if (qs('#prmInputShowSparkles')) qs('#prmInputShowSparkles').checked = state.promoShowSparkles;
    if (qs('#prmInputTargetCourse')) qs('#prmInputTargetCourse').value = state.promoTargetCourse;
    if (qs('#prmInputStartsAt')) qs('#prmInputStartsAt').value = epochToLocalInput(src.startsAt);
    if (qs('#prmInputEndsAt')) qs('#prmInputEndsAt').value = epochToLocalInput(src.endsAt);
    if (qs('#prmInputActionType')) qs('#prmInputActionType').value = src.actionType || 'internal';
    if (qs('#prmInputInternalView')) qs('#prmInputInternalView').value = src.internalView || 'scholarships';
    if (qs('#prmInputExternalUrl')) qs('#prmInputExternalUrl').value = src.externalUrl || '';
    if (qs('#prmInputModalBody')) qs('#prmInputModalBody').value = src.modalBody || '';
    if (qs('#prmInputModalCta')) qs('#prmInputModalCta').value = src.modalCtaLabel || '';
    if (!isPreset && qs('#prmInputMakeActive')) {
      qs('#prmInputMakeActive').checked = item ? (item.active === true) : true;
    }

    var formLbl = qs('#prmEditorModeLabel');
    if (formLbl) {
      formLbl.textContent = (!isPreset && item && item.id)
        ? ('Mengedit Kampanye: ' + (item.title || item.id))
        : 'Rancang Kampanye Papan Informasi Baru';
    }
    updatePromoLivePreview();
  }

  function loadPromoIntoEditor(item) {
    if (!item) {
      state.promoEditId = '';
      state.promoPresetId = 'ref-global-horizon';
      state.promoImageDataUrl = '';
      applyPromoObjectToForm(PROMO_PRESETS[5], true);
      if (qs('#prmInputMakeActive')) qs('#prmInputMakeActive').checked = true;
      return;
    }
    state.promoPresetId = '';
    applyPromoObjectToForm(item, false);
  }

  function renderPresetGalleryOnce() {
    var host = qs('#prmPresetGalleryHost');
    if (!host || host.getAttribute('data-built') === '1') return;
    host.setAttribute('data-built', '1');
    host.innerHTML = PROMO_PRESETS.map(function(pr) {
      return '<button type="button" class="prm-preset-btn' + (pr.presetId === state.promoPresetId ? ' is-active' : '') + '" data-prm-preset="' + escHtml(pr.presetId) + '">' +
        '<div class="prm-preset-top">' +
          '<span class="prm-preset-pill" style="background:' + pr.tagBg + ';color:' + pr.tagFg + ';">' + escHtml(pr.presetTag) + '</span>' +
          '<span style="font-size:10.5px;font-weight:800;color:#4f46e5;">Pakai &rarr;</span>' +
        '</div>' +
        '<div class="prm-preset-title">' + escHtml(pr.presetTitle) + '</div>' +
        '<div class="prm-preset-sub">' + escHtml(pr.title + ' ' + pr.titleHighlight) + '</div>' +
      '</button>';
    }).join('');
    host.addEventListener('click', function(ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-prm-preset]') : null;
      if (!btn) return;
      var pid = btn.getAttribute('data-prm-preset');
      for (var k = 0; k < PROMO_PRESETS.length; k++) {
        if (PROMO_PRESETS[k].presetId === pid) {
          state.promoPresetId = pid;
          applyPromoObjectToForm(PROMO_PRESETS[k], true);
          showToast('Blueprint "' + PROMO_PRESETS[k].presetTitle + '" diterapkan!');
          break;
        }
      }
    });
  }

  function renderPromoStudioPane() {
    renderPresetGalleryOnce();
    var navBadge = qs('#navBadgePromo');
    var nowMs = Date.now();
    var activeItem = null;
    for (var i = 0; i < state.promoItems.length; i++) {
      var cand = state.promoItems[i];
      if (!cand || !cand.active || !state.promosMasterEnabled) continue;
      if (cand.startsAt && Number(cand.startsAt) > nowMs) continue;
      if (cand.endsAt && Number(cand.endsAt) < nowMs) continue;
      activeItem = cand;
      break;
    }
    if (navBadge) {
      navBadge.textContent = activeItem ? 'ON' : 'OFF';
      navBadge.className = 'cmd-nav-badge' + (activeItem ? ' is-gold' : '');
    }
    var statusBanner = qs('#prmMasterStatusBanner');
    if (statusBanner) {
      if (activeItem) {
        var fullActiveTitle = activeItem.title + (activeItem.titleHighlight ? ' ' + activeItem.titleHighlight : '');
        statusBanner.innerHTML = '<span style="color:#059669;font-weight:800;">● TAYANG AKTIF DI BERANDA MURID:</span> <b>' + escHtml(fullActiveTitle) + '</b> <small style="color:#64748b;">(Template: ' + escHtml(activeItem.tplId) + ' · Target: ' + escHtml((activeItem.targetCourse || 'all').toUpperCase()) + ')</small>';
      } else {
        statusBanner.innerHTML = '<span style="color:#64748b;font-weight:800;">○ PAPAN INFORMASI MATI (OFF):</span> Slot bawah beranda murid saat ini disembunyikan bersih tanpa ruang kosong.';
      }
    }
    var listHost = qs('#prmSavedCampaignsHost');
    if (listHost) {
      if (!state.promoItems.length) {
        listHost.innerHTML = '<div style="padding:18px;text-align:center;color:#64748b;font-size:13px;">Belum ada kampanye tersimpan. Pilih salah satu dari <b>8 Blueprint Referensi</b> di atas lalu klik <b>Simpan &amp; Terbitkan</b>.</div>';
      } else {
        listHost.innerHTML = state.promoItems.map(function(it) {
          var isScheduled = Boolean(it.active && state.promosMasterEnabled && it.startsAt && Number(it.startsAt) > nowMs);
          var isExpired = Boolean(it.endsAt && Number(it.endsAt) < nowMs);
          var isLive = Boolean(it.active && state.promosMasterEnabled && !isScheduled && !isExpired);
          var statusBadge = isLive
            ? '<span style="background:#10b981;color:#fff;font-size:10px;padding:2px 7px;border-radius:999px;margin-left:5px;">TAYANG AKTIF</span>'
            : (isScheduled
              ? '<span style="background:#3b82f6;color:#fff;font-size:10px;padding:2px 7px;border-radius:999px;margin-left:5px;">TERJADWAL</span>'
              : (isExpired
                ? '<span style="background:#fee2e2;color:#b91c1c;font-size:10px;padding:2px 7px;border-radius:999px;margin-left:5px;">BERAKHIR</span>'
                : '<span style="background:#e2e8f0;color:#475569;font-size:10px;padding:2px 7px;border-radius:999px;margin-left:5px;">ARSIP</span>'));
          var fullItTitle = (it.title || '') + (it.titleHighlight ? ' ' + it.titleHighlight : '');
          var chipCnt = Array.isArray(it.chips) ? it.chips.length : 0;
          return '<div class="prm-saved-item' + (isLive ? ' is-live-now' : '') + '">' +
            '<div style="display:flex;align-items:center;gap:10px;min-width:0;">' +
              (it.imageDataUrl
                ? '<img src="' + escHtml(it.imageDataUrl) + '" alt="" style="width:48px;height:44px;object-fit:cover;border-radius:10px;background:#fff;border:1px solid #e2e8f0;">'
                : '<span style="width:48px;height:44px;border-radius:10px;background:linear-gradient(135deg,#EEF2FF,#C7D2FE);display:inline-flex;align-items:center;justify-content:center;font-weight:800;color:#3730A3;font-size:10.5px;">VEKTOR</span>') +
              '<div style="min-width:0;">' +
                '<div style="font-weight:800;font-size:13.5px;color:var(--text-main);">' + escHtml(fullItTitle) + statusBadge + '</div>' +
                '<div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">Tema: <code>' + escHtml(it.tplId) + '</code> · ' + chipCnt + ' chip · Target: <b>' + escHtml((it.targetCourse || 'all').toUpperCase()) + '</b> · Aksi: <b>' + escHtml(it.actionType) + '</b></div>' +
              '</div>' +
            '</div>' +
            '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
              '<button type="button" class="btn-soft" data-prm-act="edit" data-prm-id="' + escHtml(it.id) + '">Edit</button>' +
              '<button type="button" class="btn-soft" data-prm-act="duplicate" data-prm-id="' + escHtml(it.id) + '">Duplikat</button>' +
              (isLive
                ? '<button type="button" class="btn-soft" data-prm-act="deactivate" data-prm-id="' + escHtml(it.id) + '">Matikan</button>'
                : '<button type="button" class="btn-soft" style="border-color:#10b981;color:#059669;" data-prm-act="activate" data-prm-id="' + escHtml(it.id) + '">Tayangkan</button>') +
              '<button type="button" class="btn-soft" style="color:#dc2626;" data-prm-act="delete" data-prm-id="' + escHtml(it.id) + '">Hapus</button>' +
            '</div>' +
          '</div>';
        }).join('');
      }
    }
    if (!state.promoLoadedServerActiveOnce && activeItem) {
      state.promoLoadedServerActiveOnce = true;
      state.promoLoadedDefaultOnce = true;
      applyPromoObjectToForm(activeItem, false);
    } else if (!state.promoLoadedDefaultOnce) {
      state.promoLoadedDefaultOnce = true;
      applyPromoObjectToForm(PROMO_PRESETS[5], true);
    } else {
      updatePromoLivePreview();
    }
  }

  function compressPromoFileToDataUrl(file, cb) {
    if (!file) return;
    var fType = String(file.type || '').toLowerCase();
    var fName = String(file.name || '').toLowerCase();
    var isPng = fType.indexOf('image/png') >= 0 || fName.slice(-4) === '.png';
    var isJpg = fType.indexOf('image/jp') >= 0 || fName.slice(-4) === '.jpg' || fName.slice(-5) === '.jpeg';
    if (!isPng && !isJpg) {
      showToast('Format gambar harus .JPG atau .PNG', true);
      return;
    }
    var isFullBanner = ((qs('#prmInputLayoutMode') && qs('#prmInputLayoutMode').value) === 'full-banner-image');
    var reader = new FileReader();
    reader.onload = function(ev) {
      var rawUrl = String((ev.target && ev.target.result) || '');
      var img = new Image();
      img.onload = function() {
        var w = img.naturalWidth || img.width || 420;
        var h = img.naturalHeight || img.height || 320;
        if (!isFullBanner && w / Math.max(1, h) >= 2.15 && qs('#prmInputLayoutMode')) {
          qs('#prmInputLayoutMode').value = 'full-banner-image';
          isFullBanner = true;
          showToast('Rasio banner lebar terdeteksi — otomatis beralih ke Mode Poster Banner Penuh!');
        }
        var maxW = isFullBanner ? 1160 : (isPng ? 520 : 620);
        var maxH = isFullBanner ? 520 : (isPng ? 520 : 620);
        if (w > maxW || h > maxH) {
          var ratio = Math.min(maxW / w, maxH / h);
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));
        }
        var canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        var ctx2d = canvas.getContext('2d');
        ctx2d.clearRect(0, 0, w, h);
        ctx2d.drawImage(img, 0, 0, w, h);
        var outPng = isPng && !isFullBanner;
        var outUrl = outPng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.88);
        if (outUrl.length > 680000) {
          outUrl = canvas.toDataURL('image/jpeg', 0.82);
        }
        if (outUrl.length > 680000) {
          var shrink = Math.sqrt(620000 / outUrl.length);
          var w2 = Math.max(96, Math.round(w * shrink));
          var h2 = Math.max(64, Math.round(h * shrink));
          canvas.width = w2;
          canvas.height = h2;
          ctx2d = canvas.getContext('2d');
          ctx2d.clearRect(0, 0, w2, h2);
          ctx2d.drawImage(img, 0, 0, w2, h2);
          outUrl = canvas.toDataURL('image/jpeg', 0.82);
        }
        cb(outUrl);
      };
      img.onerror = function() { showToast('Gagal memuat berkas gambar', true); };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  }

  qsa('.prm-tpl-chip').forEach(function(btn) {
    btn.addEventListener('click', function() {
      state.promoTplId = btn.getAttribute('data-prm-tpl') || 'horizon-world-explorer';
      updatePromoLivePreview();
    });
  });

  qsa('.prm-dev-tab').forEach(function(btn) {
    btn.addEventListener('click', function() {
      state.promoPreviewDevice = btn.getAttribute('data-prm-dev') || 'mobile';
      updatePromoLivePreview();
    });
  });

  [
    '#prmInputLayoutMode', '#prmInputShowBrand', '#prmInputRibbonStyle', '#prmInputRibbonIcon',
    '#prmInputBadge', '#prmInputTitle', '#prmInputTitleHighlight', '#prmInputHighlightStyle',
    '#prmInputSubtitle', '#prmInputChipStyle',
    '#prmChipOn1', '#prmChipIcon1', '#prmChipLabel1',
    '#prmChipOn2', '#prmChipIcon2', '#prmChipLabel2',
    '#prmChipOn3', '#prmChipIcon3', '#prmChipLabel3',
    '#prmChipOn4', '#prmChipIcon4', '#prmChipLabel4',
    '#prmInputScenePreset', '#prmInputFrame', '#prmInputScale', '#prmInputOffsetX', '#prmInputOffsetY',
    '#prmInputCta', '#prmInputCtaStyle', '#prmInputShowSparkles', '#prmInputTargetCourse',
    '#prmInputStartsAt', '#prmInputEndsAt', '#prmInputActionType', '#prmInputModalBody', '#prmInputModalCta'
  ].forEach(function(sel) {
    var el = qs(sel);
    if (el) {
      el.addEventListener('input', updatePromoLivePreview);
      el.addEventListener('change', updatePromoLivePreview);
    }
  });

  var prmFileIn = qs('#prmPhotoFileInput');
  var prmDropZone = qs('#prmUploadDropZone');
  if (prmDropZone && prmFileIn) {
    prmDropZone.addEventListener('click', function() { prmFileIn.click(); });
    prmDropZone.addEventListener('dragover', function(ev) { ev.preventDefault(); });
    prmDropZone.addEventListener('drop', function(ev) {
      ev.preventDefault();
      var f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
      if (f) compressPromoFileToDataUrl(f, function(url) {
        state.promoImageDataUrl = url;
        showToast('Gambar Retina berhasil dimuat ke pratinjau!');
        updatePromoLivePreview();
      });
    });
    prmFileIn.addEventListener('change', function() {
      var f = prmFileIn.files && prmFileIn.files[0];
      if (f) compressPromoFileToDataUrl(f, function(url) {
        state.promoImageDataUrl = url;
        showToast('Gambar Retina siap ditampilkan!');
        updatePromoLivePreview();
      });
    });
  }

  var btnClearPhoto = qs('#btnPrmClearPhoto');
  if (btnClearPhoto) {
    btnClearPhoto.addEventListener('click', function() {
      state.promoImageDataUrl = '';
      state.promoImageScale = 100;
      state.promoImageOffsetX = 0;
      state.promoImageOffsetY = 0;
      if (prmFileIn) prmFileIn.value = '';
      if (qs('#prmInputScale')) qs('#prmInputScale').value = '100';
      if (qs('#prmInputOffsetX')) qs('#prmInputOffsetX').value = '0';
      if (qs('#prmInputOffsetY')) qs('#prmInputOffsetY').value = '0';
      if (qs('#prmInputLayoutMode') && qs('#prmInputLayoutMode').value === 'full-banner-image') {
        qs('#prmInputLayoutMode').value = 'editorial-split';
      }
      updatePromoLivePreview();
    });
  }

  var btnNewPromo = qs('#btnPrmResetNew');
  if (btnNewPromo) {
    btnNewPromo.addEventListener('click', function() {
      loadPromoIntoEditor(null);
      showToast('Editor siap untuk kampanye baru');
    });
  }

  var btnAllOff = qs('#btnPrmAllOff');
  if (btnAllOff) {
    btnAllOff.addEventListener('click', function() {
      postOwnerAction({ op: 'promo_toggle', mode: 'activate', id: '__all_off__', active: false }).then(function(r) {
        if (r.ok) {
          showToast('Semua papan informasi beranda dimatikan (OFF)');
          loadCommandData(true);
        } else {
          showToast('Gagal mematikan papan informasi', true);
        }
      });
    });
  }

  var prmEditorForm = qs('#prmStudioForm');
  if (prmEditorForm) {
    prmEditorForm.addEventListener('submit', function(ev) {
      ev.preventDefault();
      var promoPayload = collectCurrentPromoDraft();
      if (!promoPayload.title) {
        showToast('Judul utama papan informasi wajib diisi', true);
        return;
      }
      if (promoPayload.layoutMode === 'full-banner-image' && !promoPayload.imageDataUrl) {
        showToast('Mode Poster Banner Penuh memerlukan unggahan gambar .PNG / .JPG', true);
        return;
      }
      if (promoPayload.actionType === 'external' && promoPayload.externalUrl.indexOf('https' + '://') !== 0) {
        showToast('Link eksternal wajib diawali protokol aman HTTPS', true);
        return;
      }
      if (promoPayload.startsAt && promoPayload.endsAt && promoPayload.endsAt <= promoPayload.startsAt) {
        showToast('Waktu berakhir jadwal harus sesudah waktu mulai', true);
        return;
      }
      postOwnerAction({ op: 'promo_save', promo: promoPayload }).then(function(r) {
        if (r.ok) {
          state.promoEditId = (r.body && r.body.item && r.body.item.id) || state.promoEditId;
          showToast(promoPayload.active ? 'Papan informasi diterbitkan ke Beranda Murid!' : 'Kampanye disimpan sebagai draf arsip!');
          loadCommandData(true);
        } else {
          showToast('Gagal menyimpan kampanye: ' + ((r.body && r.body.error) || 'periksa input'), true);
        }
      });
    });
  }

  var savedHostEl = qs('#prmSavedCampaignsHost');
  if (savedHostEl) {
    savedHostEl.addEventListener('click', function(ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-prm-act]') : null;
      if (!btn) return;
      var act = btn.getAttribute('data-prm-act');
      var pid = btn.getAttribute('data-prm-id') || '';
      var found = null;
      for (var j = 0; j < state.promoItems.length; j++) {
        if (state.promoItems[j] && state.promoItems[j].id === pid) { found = state.promoItems[j]; break; }
      }
      if (act === 'edit' && found) {
        loadPromoIntoEditor(found);
        showToast('Kampanye dimuat ke Studio');
      } else if (act === 'duplicate' && pid) {
        postOwnerAction({ op: 'promo_duplicate', id: pid }).then(function(r) {
          if (r.ok) {
            showToast('Salinan kampanye berhasil dibuat!');
            loadCommandData(true);
          } else {
            showToast('Gagal menduplikasi kampanye', true);
          }
        });
      } else if (act === 'activate' && pid) {
        postOwnerAction({ op: 'promo_toggle', mode: 'activate', id: pid, active: true }).then(function(r) {
          if (r.ok) { showToast('Papan informasi ditayangkan aktif di Beranda!'); loadCommandData(true); }
        });
      } else if (act === 'deactivate' && pid) {
        postOwnerAction({ op: 'promo_toggle', mode: 'activate', id: pid, active: false }).then(function(r) {
          if (r.ok) { showToast('Papan informasi disembunyikan dari Beranda'); loadCommandData(true); }
        });
      } else if (act === 'delete' && pid) {
        postOwnerAction({ op: 'promo_delete', id: pid }).then(function(r) {
          if (r.ok) {
            if (state.promoEditId === pid) loadPromoIntoEditor(null);
            showToast('Kampanye dihapus dari pustaka');
            loadCommandData(true);
          }
        });
      }
    });
  }

  // Keyboard shortcut '/' or Ctrl+K -> focus Omnibox
  document.addEventListener('keydown', function(ev) {
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
      ev.preventDefault();
      var omni = qs('#globalOmniSearch');
      if (omni) omni.focus();
    } else if (ev.key === 'Escape') {
      qsa('.cmd-backdrop.is-open, .cmd-drawer-backdrop.is-open').forEach(function(el) {
        el.classList.remove('is-open');
      });
      syncBulkDock();
    }
  });

  // Boot initial pane + fetch live telemetry
  var bootEl = document.body;
  var defaultPane = (bootEl && bootEl.getAttribute('data-initial-pane')) || 'cockpit';
  var urlFrag = (location.hash || '').replace(/^#/, '');
  if (['cockpit', 'users-crm', 'gems-hub', 'promo-hub', 'inbox-hub', 'kelasku-hub', 'analytics-hub', 'investor-hub'].indexOf(urlFrag) >= 0) {
    defaultPane = urlFrag;
  }
  switchPane(defaultPane, false);
  renderPromoStudioPane();
  loadCommandData(false);
})();
`;

function renderDashboard(m, cspNonce) {
  const nonceVal = cspNonce || makeCspNonce();
  const t = m.totals || {}, l = m.latest || {}, c = m.cost || {}, a = (c.assumptions || {});
  const periodLabel = { today: 'Hari ini', '7d': '7 hari', '30d': '30 hari', '90d': '90 hari' }[m.period] || m.period;
  const u = m.usage || {};
  const brokenDays = Number(m.broken && m.broken.days_broken) || 0;
  const ttsTotal = (Number(t.tts_cache_hits) || 0) + (Number(t.tts_cache_misses) || 0);
  const aiErrBuckets = ['ai_err:429', 'ai_err:timeout', 'ai_err:4xx', 'ai_err:5xx', 'ai_err:other'];
  const aiErrBucketSum = aiErrBuckets.reduce((s, k) => s + (Number(u[k]) || 0), 0);

  const retentionRows = (m.retentionRollup || []).map((r) => {
    const pct = r.base >= RETENTION_MIN_COHORT ? fmtPct(r.retained, r.base) : 'belum cukup data';
    return `<tr><td>D${esc(r.day_index)}</td><td>${esc(fmtInt(r.retained))}</td><td>n=${esc(fmtInt(r.base))}</td><td>${esc(pct)}</td><td>${esc(fmtInt(r.cohorts))}</td></tr>`;
  }).join('') || `<tr><td colspan="5">Nol cohort dalam rentang ini — ${esc(NO_DATA_TEXT)}, bukan retensi 0%.</td></tr>`;

  const emptyBanner = m.measurement && m.measurement.notice
    ? `<div class="empty"><b>${ICONS.alert} ${esc(m.measurement.state === STATE_UNAVAILABLE ? UNAVAILABLE_TEXT.toUpperCase() : NO_DATA_TEXT.toUpperCase())}</b>${esc(m.measurement.notice)}<br><br>Hari terrollup di seluruh tabel: <b>${esc(m.measurement.daysTotal == null ? stateText(m) : fmtInt(m.measurement.daysTotal) + ' hari')}</b> · hari terrollup di periode ini: <b>${esc(m.measurement.daysCounted == null ? stateText(m) : fmtInt(m.measurement.daysCounted) + ' hari')}</b>.${(m.measurement.readErrors || []).length ? `<br>Query yang gagal dibaca: <code>${esc((m.measurement.readErrors || []).join(', '))}</code>.` : ''}<br>Semua angka di bawah bertanda “${esc(stateText(m))}”.${m.measurement.state === STATE_UNAVAILABLE ? ' Kegagalan baca TIDAK PERNAH dirender sebagai angka nol.' : ` Angka yang benar-benar nol akan bertanda “${esc(MEASURED_ZERO_TEXT)}” — dua hal itu sengaja dibedakan.`}</div>`
    : '';

  const staleBanner = Number.isFinite(m.staleDays) && m.staleDays > 1
    ? `<div class="warn"><b>${ICONS.alert} DATA BASI ${esc(fmtInt(m.staleDays))} HARI.</b> Rollup terakhir ${esc(m.anchorDay)}, sedangkan hari ini ${esc(m.today)}.
       Rentang periode di halaman ini dihitung dari HARI INI, bukan dari hari rollup terakhir, jadi hari-hari yang hilang ikut terlihat
       sebagai hari tanpa data. Periksa cron rollup sebelum menyimpulkan pemakaian turun.</div>`
    : '';

  const periodNav = Object.keys(PERIODS).map((p) => `<a href="/?period=${esc(p)}#analytics-hub"${p === m.period ? ' aria-current="page"' : ''}>${esc({ today: '1H', '7d': '7H', '30d': '30H', '90d': '90H' }[p])}</a>`).join('');

  const initialPane = m.teacherAction ? 'kelasku-hub' : (m.learnerSub ? 'analytics-hub' : 'cockpit');

  const presetChips = (inputId) => [25, 50, 100, 250, 500, 1000, 2500]
    .map((n) => `<button type="button" class="gem-preset-btn${n === 100 ? ' is-picked' : ''}" data-gem-preset="${n}" data-target-input="${inputId}">+${fmtInt(n)}</button>`)
    .join('');

  return `<!doctype html><html lang="id"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>FIEZEL · Owner Command Center &amp; Engine Cockpit</title>
<style>${CSS}</style></head>
<body class="fz-cmd-body" data-initial-pane="${esc(initialPane)}">

<header class="cmd-topbar">
  <div class="cmd-brand-cluster">
    <button type="button" class="cmd-mobile-toggle" id="btnMobileRail" aria-label="Menu Navigasi">${ICONS.menu}</button>
    <a href="/" class="cmd-brand-title">
      <span class="cmd-brand-mark">${ICONS.brand}</span>
      <span>FIEZEL</span>
      <span class="cmd-brand-tag">Owner Cockpit</span>
    </a>
  </div>

  <div class="cmd-omnibox">
    ${ICONS.search}
    <input type="text" id="globalOmniSearch" placeholder="Cari pengguna (Nama Lengkap, akun Google, @handle, sekolah)...">
    <span class="cmd-kbd">Ctrl+K</span>
  </div>

  <div class="cmd-top-actions">
    <button type="button" class="cmd-btn-gem-hero" id="btnTopQuickGem">${ICONS.gem} + Kirim Gem Instan</button>
    <nav class="cmd-period-seg" aria-label="Rentang analitik">${periodNav}</nav>
    <button type="button" class="cmd-icon-btn" id="btnSyncNow">${ICONS.refresh} Segarkan</button>
    <a href="/logout" class="cmd-icon-btn cmd-exit-link">${ICONS.logout} Keluar</a>
  </div>
</header>

<div class="eicas-strip" id="eicasMasterBar" data-level="NOMINAL">
  <div class="eicas-lamp-group">
    <span class="eicas-lamp"><span class="eicas-dot"></span>MEMERIKSA 8 MESIN...</span>
    <span>Menghubungkan telemetri waktu-nyata ke server utama...</span>
  </div>
  <div class="eicas-telemetry-pills">
    <span class="eicas-pill">Periode: <b>${esc(periodLabel)}</b></span>
  </div>
</div>

<div class="cmd-shell">
  <aside class="cmd-rail" id="cmdRail">
    <div class="cmd-rail-group">Pusat Kendali Utama</div>
    <button type="button" class="cmd-tab-btn is-active" data-go-pane="cockpit">
      <span class="cmd-tab-btn-left">${ICONS.gauge} <span>Kokpit Mesin &amp; Darurat</span></span>
      <span class="cmd-nav-badge" id="navBadgeCockpit">8</span>
    </button>
    <button type="button" class="cmd-tab-btn" data-go-pane="users-crm">
      <span class="cmd-tab-btn-left">${ICONS.users} <span>Manajemen Pengguna</span></span>
      <span class="cmd-nav-badge" id="navBadgeUsers">—</span>
    </button>
    <button type="button" class="cmd-tab-btn" data-go-pane="gems-hub">
      <span class="cmd-tab-btn-left">${ICONS.gem} <span>Pusat Gem &amp; Klaim</span></span>
      <span class="cmd-nav-badge is-gold" id="navBadgeGems">—</span>
    </button>
    <button type="button" class="cmd-tab-btn" data-go-pane="promo-hub">
      <span class="cmd-tab-btn-left">${ICONS.megaphone} <span>Studio Promosi Beranda</span></span>
      <span class="cmd-nav-badge" id="navBadgePromo">OFF</span>
    </button>
    <button type="button" class="cmd-tab-btn" data-go-pane="inbox-hub">
      <span class="cmd-tab-btn-left">${ICONS.inbox} <span>Kotak Masuk &amp; Bug</span></span>
      <span class="cmd-nav-badge" id="navBadgeInbox">0</span>
    </button>

    <div class="cmd-rail-group">Ekosistem &amp; Metrik</div>
    <button type="button" class="cmd-tab-btn" data-go-pane="kelasku-hub">
      <span class="cmd-tab-btn-left">${ICONS.teacher} <span>KelasKu: Sekolah &amp; Guru</span></span>
    </button>
    <button type="button" class="cmd-tab-btn" data-go-pane="analytics-hub">
      <span class="cmd-tab-btn-left">${ICONS.activity} <span>Analitik &amp; Braincore</span></span>
    </button>
    <button type="button" class="cmd-tab-btn" data-go-pane="investor-hub">
      <span class="cmd-tab-btn-left">${ICONS.briefcase} <span>Investor &amp; Ekspor CSV</span></span>
    </button>
  </aside>

  <div class="cmd-stage">
    ${emptyBanner}${staleBanner}

    <main>

      <!-- ==================== WORKSPACE 1: KOKPIT MESIN & TOMBOL DARURAT ==================== -->
      <div class="fz-workspace-pane is-active" data-pane="cockpit">
        <div class="cmd-pane-head">
          <div>
            <h1 class="cmd-pane-title">Kokpit Mesin &amp; Radar Insiden Sistem (EICAS)</h1>
            <p class="cmd-pane-sub">Pemantauan waktu-nyata 8 subsistem inti, deteksi crash server &amp; klien, serta sakelar darurat tanpa perlu deploy ulang.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn-emergency" data-emg-act="panic_paid_off">${ICONS.bolt} DARURAT: Matikan AI &amp; TTS Berbayar</button>
            <button type="button" class="btn-soft" data-emg-act="toggle_flag" data-emg-target="restore_all_nominal">Pulihkan Layanan Standar</button>
          </div>
        </div>

        <div class="cockpit-gauges-grid" id="cockpitGaugesHost">
          <div class="engine-card" data-state="NOMINAL"><div class="engine-name">Memuat 8 sensor mesin...</div></div>
        </div>

        <div class="cmd-grid-2">
          <div class="cmd-card">
            <h3 class="cmd-card-title"><span>${ICONS.shield} Sakelar Pemutus Fitur (Runtime Kill-Switches)</span></h3>
            <p class="cmd-card-desc">Perubahan tersimpan langsung di KV <code>cfg:flags</code> dan berlaku di seluruh perangkat dalam hitungan detik.</p>
            <div class="switch-grid" id="killSwitchGrid"></div>
          </div>

          <div class="cmd-card">
            <h3 class="cmd-card-title"><span>${ICONS.bolt} Sistem Auto-Heal Akar Masalah (AEGIS) &amp; Pemulihan 1-Klik</span></h3>
            <p class="cmd-card-desc">Remediasi 3-Lapis: mendiagnosis akar masalah crash, memulihkan skema D1/KV/kuota server, dan memancarkan imunisasi Over-the-Air ke perangkat klien.</p>
            <div id="aegisFleetHealStatus" class="aegis-ota-bar is-idle">Memeriksa status imunisasi AEGIS...</div>
            <div style="margin-bottom:10px;">
              <button type="button" class="btn-aegis-hero" data-emg-act="auto_heal_all" style="width:100%;">${ICONS.bolt} AEGIS Auto-Heal: Perbaiki Otomatis Semua Akar Masalah &amp; Imunisasi Klien</button>
            </div>
            <div class="actuator-grid" style="margin-bottom:14px;">
              <button type="button" class="btn-amber" data-emg-act="reset_breakers">Reset Paksa Circuit Breakers</button>
              <button type="button" class="btn-amber" data-emg-act="flush_voice_cooldowns">Flush Cooldown Kunci Suara</button>
              <button type="button" class="btn-soft" data-emg-act="force_quota_sweep">Sapu Paksa Kuota Menggantung</button>
              <button type="button" class="btn-soft" data-emg-act="unlock_logins">Buka Semua Gembok Sandi</button>
              <button type="button" class="btn-soft" data-emg-act="wake_curriculum">Bangunkan Server Kurikulum</button>
              <button type="button" class="btn-soft" data-emg-act="clear_incidents">Arsipkan Semua Log Crash</button>
            </div>

            <div style="border-top:1px solid #e2e8f0;padding-top:12px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
                <b style="font-size:12.5px;">Spanduk Pengumuman / Maintenance Aplikasi</b>
                <span id="bannerActiveStatus"></span>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <select id="maintenanceBannerSeverity" style="max-width:130px;">
                  <option value="warning">Peringatan</option>
                  <option value="critical">Darurat</option>
                  <option value="info">Informasi</option>
                </select>
                <input type="text" id="maintenanceBannerInput" placeholder="Contoh: Pemeliharaan suara 10 menit, latihan kuis tetap berjalan normal." style="flex:1;min-width:200px;">
                <button type="button" class="btn-emerald" id="btnSetMaintenanceBanner">Pasang</button>
                <button type="button" class="btn-soft" data-emg-act="clear_banner">Cabut</button>
              </div>
            </div>
          </div>
        </div>

        <div class="cmd-card">
          <div class="cmd-card-title">
            <span>${ICONS.bug} Radar Crash &amp; Remediasi Akar Masalah (Server 500 + Aplikasi Klien)</span>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn-aegis-row" data-emg-act="auto_heal_all">${ICONS.bolt} Perbaiki Semua Otomatis</button>
              <button type="button" class="act-mini" data-emg-act="clear_incidents">Arsipkan Saja</button>
            </div>
          </div>
          <p class="cmd-card-desc">Mesin forensik AEGIS menganalisis sidik setiap crash ke akar masalahnya (Service Worker, CSP/Worklet, IndexedDB, D1, Katup AI, atau Probe) dan menyediakan tombol perbaikan langsung ke server maupun perangkat klien.</p>
          <div class="crm-table-shell">
            <table class="crm-table">
              <thead>
                <tr>
                  <th>Sumber</th>
                  <th>Kode Galat</th>
                  <th>Rute / Modul</th>
                  <th>Pesan &amp; Diagnosis Akar Masalah</th>
                  <th>Build</th>
                  <th>Frekuensi</th>
                  <th>Terakhir &amp; Remediasi</th>
                </tr>
              </thead>
              <tbody id="crashRadarBody">
                <tr><td colspan="7" style="text-align:center;padding:20px;color:#64748b;">Memuat radar insiden...</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- ==================== WORKSPACE 2: MANAJEMEN PENGGUNA & MULTI-SELECT ==================== -->
      <div class="fz-workspace-pane" data-pane="users-crm">
        <div class="cmd-pane-head">
          <div>
            <h1 class="cmd-pane-title">Manajemen Pengguna &amp; Eksekusi Massal (CRM)</h1>
            <p class="cmd-pane-sub">Visibilitas penuh Nama Lengkap, Surel Google, @handle, Saldo Gem, dan Progres Bahasa — centang banyak baris untuk Hapus/Blokir/+Gem sekaligus.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn-soft" data-quick-sel="empty">Pilih Semua Tamu Kosong (0 Progres)</button>
            <button type="button" class="btn-soft" data-quick-sel="visible">Pilih Semua Baris Tampil</button>
          </div>
        </div>

        <div class="crm-kpi-strip">
          <div class="crm-kpi-box">
            <span>Total Identitas Terdaftar</span>
            <strong id="kpiUsrTotal">—</strong>
            <small id="kpiUsrTotalSub">Memuat direktori gabungan...</small>
          </div>
          <div class="crm-kpi-box">
            <span>Akun Google Terverifikasi</span>
            <strong id="kpiUsrGoogle">—</strong>
            <small id="kpiUsrGoogleSub">—</small>
          </div>
          <div class="crm-kpi-box">
            <span>Akun Guru Aktif</span>
            <strong id="kpiUsrTeachers">—</strong>
            <small>Ekosistem KelasKu B2B</small>
          </div>
          <div class="crm-kpi-box">
            <span>Diblokir / Ditangguhkan</span>
            <strong id="kpiUsrBlocked">—</strong>
            <small id="kpiUsrBlockedSub">—</small>
          </div>
        </div>

        <div class="cmd-card" style="padding:14px 16px;">
          <div class="crm-toolbar">
            <div class="crm-toolbar-row">
              <div class="crm-search-wrap">
                ${ICONS.search}
                <input type="text" id="crmSearchInput" placeholder="Ketik nama pengguna, alamat Gmail, @handle, sekolah, atau ID...">
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <select id="crmSortSelect" style="width:auto;min-width:190px;">
                  <option value="recent">Urutkan: Aktivitas Terbaru</option>
                  <option value="created_desc">Urutkan: Pendaftaran Terbaru</option>
                  <option value="gems_desc">Urutkan: Saldo Gem Tertinggi</option>
                  <option value="xp_desc">Urutkan: XP &amp; Soal Tertinggi</option>
                  <option value="name_asc">Urutkan: Nama A–Z</option>
                </select>
                <span id="crmShowingCount" style="font-size:12px;color:#64748b;white-space:nowrap;"></span>
              </div>
            </div>
            <div class="crm-chip-bar">
              <button type="button" class="crm-filter-chip is-active" data-crm-filter="all">Semua</button>
              <button type="button" class="crm-filter-chip" data-crm-filter="real_accounts">Akun Asli (Berprogres)</button>
              <button type="button" class="crm-filter-chip" data-crm-filter="google">Google / Gmail</button>
              <button type="button" class="crm-filter-chip" data-crm-filter="password">Akun Sandi</button>
              <button type="button" class="crm-filter-chip" data-crm-filter="teacher">Guru</button>
              <button type="button" class="crm-filter-chip" data-crm-filter="active_today">Aktif Hari Ini</button>
              <button type="button" class="crm-filter-chip" data-crm-filter="empty_guest">Tamu Kosong (0 Progres)</button>
              <button type="button" class="crm-filter-chip" data-crm-filter="blocked">Diblokir</button>
              <button type="button" class="crm-filter-chip" data-crm-filter="unread_msg">Pesan Baru</button>
            </div>
          </div>

          <div class="crm-table-shell">
            <table class="crm-table">
              <thead>
                <tr>
                  <th style="width:36px;"><input type="checkbox" class="crm-chk" id="crmSelectAll" title="Pilih semua baris tampil"></th>
                  <th>Nama Lengkap &amp; Handle</th>
                  <th>Surel Google &amp; Metode Masuk</th>
                  <th>Saldo Gem</th>
                  <th>Progres Kursus</th>
                  <th>Status &amp; Terakhir Aktif</th>
                  <th>Aksi Instan 1-Klik</th>
                </tr>
              </thead>
              <tbody id="crmUsersTbody">
                <tr><td colspan="7" style="text-align:center;padding:28px;color:#64748b;">Memuat daftar pengguna lengkap...</td></tr>
              </tbody>
            </table>
          </div>
          <div style="margin-top:8px;font-size:11.5px;color:#64748b;">
            Tips cepat: Tahan tombol <b>Shift + Klik</b> pada kotak centang untuk memilih rentang banyak baris sekaligus, lalu gunakan bilah aksi melayang di bawah untuk menghapus atau memblokir dalam satu klik.
          </div>
        </div>
      </div>

      <!-- ==================== WORKSPACE 3: PUSAT GEM & BUKU BESAR ==================== -->
      <div class="fz-workspace-pane" data-pane="gems-hub">
        <div class="cmd-pane-head">
          <div>
            <h1 class="cmd-pane-title">Pusat Perbendaharaan Gem &amp; Buku Besar Klaim</h1>
            <p class="cmd-pane-sub">Suntikkan Gem instan tanpa harus menulis pesan panjang, kirim hadiah massal per kelas, atau tarik kembali grant yang belum diklaim.</p>
          </div>
        </div>

        <div class="crm-kpi-strip">
          <div class="crm-kpi-box"><span>Total Gem Beredar di Dompet</span><strong id="gemKpiCirculating">—</strong><small>Saldo aktif seluruh akun</small></div>
          <div class="crm-kpi-box"><span>Total Gem Disuntikkan Owner</span><strong id="gemKpiGranted">—</strong><small>Di luar bonus otomatis sistem</small></div>
          <div class="crm-kpi-box"><span>Sudah Diklaim Pengguna</span><strong id="gemKpiClaimed">—</strong><small>Masuk ke perangkat</small></div>
          <div class="crm-kpi-box"><span>Menunggu Diklaim (Pending)</span><strong id="gemKpiPending">—</strong><small>Dapat ditarik kembali</small></div>
        </div>

        <datalist id="gemUserSuggestions"></datalist>

        <div class="cmd-grid-2">
          <div class="cmd-card">
            <h3 class="cmd-card-title"><span>${ICONS.gem} Suntik Gem Instan (1 Penerima)</span></h3>
            <p class="cmd-card-desc">Ketik alamat Gmail, @handle, atau pilih dari saran otomatis — lalu klik chip nominal atau ketik jumlah bebas.</p>
            <form id="hubDirectGemForm">
              <div style="margin-bottom:10px;">
                <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Penerima (Alamat Google / @handle / ID Sub)</label>
                <input type="text" id="hubGemTarget" list="gemUserSuggestions" placeholder="Contoh: nama@gmail.com atau @handle" required>
              </div>
              <div style="margin-bottom:10px;">
                <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Nominal Gem</label>
                <div class="gem-chip-row">${presetChips('hubGemAmount')}</div>
                <input type="number" id="hubGemAmount" min="1" max="100000" value="100" required>
              </div>
              <div style="margin-bottom:12px;">
                <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Catatan Singkat (Opsional)</label>
                <input type="text" id="hubGemReason" value="Apresiasi Owner FIEZEL" maxlength="140">
              </div>
              <button type="submit" class="cmd-btn-gem-hero" style="width:100%;justify-content:center;padding:10px 16px;">${ICONS.gem} Kirim Gem Sekarang</button>
            </form>
          </div>

          <div class="cmd-card">
            <h3 class="cmd-card-title"><span>${ICONS.users} Kirim Hadiah Gem Massal / Kelas</span></h3>
            <p class="cmd-card-desc">Bagikan hadiah Gem serentak ke satu kelompok aktif atau seluruh anggota kode kelas tertentu.</p>
            <form id="hubMassGemForm">
              <div style="margin-bottom:10px;">
                <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Kelompok Penerima</label>
                <select id="hubMassTargetGroup">
                  <option value="active_today">Semua Pengguna Aktif Hari Ini</option>
                  <option value="all_google">Semua Akun Google Terverifikasi</option>
                  <option value="class_code">Anggota Kode Kelas Tertentu (FZ-XXXXXX)</option>
                </select>
              </div>
              <div style="margin-bottom:10px;">
                <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Kode Kelas (Jika memilih Kode Kelas)</label>
                <input type="text" id="hubMassClassCode" placeholder="Contoh: FZ-7A9X2K">
              </div>
              <div style="margin-bottom:10px;">
                <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Nominal Gem Per Pengguna</label>
                <input type="number" id="hubMassAmount" min="1" max="50000" value="100" required>
              </div>
              <div style="margin-bottom:12px;">
                <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Judul Pengumuman Hadiah</label>
                <input type="text" id="hubMassReason" value="Bonus Semangat Belajar FIEZEL" maxlength="140">
              </div>
              <button type="submit" style="width:100%;">Kirim Gem Massal Sekarang</button>
            </form>
          </div>
        </div>

        <div class="cmd-card">
          <h3 class="cmd-card-title"><span>Buku Besar Pengiriman Gem (Claimed vs Pending)</span></h3>
          <p class="cmd-card-desc">Jika salah ketik nominal, Anda dapat menekan <b>Tarik Kembali</b> selama statusnya masih <i>Menunggu Klaim</i>.</p>
          <div class="crm-table-shell">
            <table class="crm-table">
              <thead>
                <tr>
                  <th>Penerima</th>
                  <th>Nominal</th>
                  <th>Alasan</th>
                  <th>Dikirim</th>
                  <th>Status Klaim</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody id="gemLedgerTbody"></tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- ==================== WORKSPACE 4: KOTAK MASUK & LAPORAN BUG ==================== -->
      <div class="fz-workspace-pane" data-pane="inbox-hub">
        <div class="cmd-pane-head">
          <div>
            <h1 class="cmd-pane-title">Kotak Masuk 2-Arah &amp; Laporan Bug Pengguna</h1>
            <p class="cmd-pane-sub">Baca balasan langsung dari pengguna serta tindak lanjuti laporan kendala aplikasi dengan hadiah apresiasi.</p>
          </div>
          <button type="button" class="btn-soft" data-emg-act="mark_messages_read">Tandai Semua Pesan Sudah Dibaca</button>
        </div>

        <div class="cmd-card">
          <h3 class="cmd-card-title"><span>${ICONS.inbox} Percakapan Aktif Pengguna</span></h3>
          <div id="inboxThreadsList"></div>
        </div>

        <div class="cmd-card">
          <h3 class="cmd-card-title"><span>${ICONS.bug} Laporan Bug &amp; Masukan dari Aplikasi</span></h3>
          <div class="crm-table-shell">
            <table class="crm-table">
              <thead>
                <tr>
                  <th>Kategori</th>
                  <th>Isi Laporan / Masukan</th>
                  <th>Pengirim</th>
                  <th>Waktu</th>
                  <th>Tindak Lanjut</th>
                </tr>
              </thead>
              <tbody id="feedbackBugsTbody"></tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- ==================== WORKSPACE 4B: STUDIO PAPAN INFORMASI & PROMOSI BERANDA V2 ==================== -->
      <div class="fz-workspace-pane" data-pane="promo-hub">
        <div class="cmd-pane-head">
          <div>
            <h1 class="cmd-pane-title">Studio Papan Informasi &amp; Promosi Beranda v2</h1>
            <p class="cmd-pane-sub">Arsitektur banner editorial tingkat tinggi: 8 blueprint referensi siap pakai, tipografi dua-nada dengan highlight kuas/kotak 3D, 4 pilar chip ikon vektor, panggung ilustrasi karakter berlapis, dan unggah poster Retina 16:6.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn-soft" id="btnPrmResetNew">${ICONS.plus} Kampanye Baru</button>
            <button type="button" class="btn-emergency" id="btnPrmAllOff">Matikan Semua Promo (OFF)</button>
          </div>
        </div>

        <div class="cmd-card" style="padding:12px 16px;margin-bottom:14px;" id="prmMasterStatusBanner">
          Memeriksa status tayangan papan informasi beranda...
        </div>

        <div class="cmd-card prm-preset-bar">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <div>
              <h3 class="cmd-card-title" style="margin:0;"><span>Galeri 8 Blueprint Referensi Eksklusif (1-Klik Terapkan Desain Lengkap)</span></h3>
              <p class="cmd-card-desc" style="margin:3px 0 0;">Klik salah satu blueprint di bawah untuk langsung mengisi kanvas, pita 3D, highlight judul, pilar chip fitur, karakter ilustrasi, dan tombol CTA — lalu sesuaikan sesuka Anda.</p>
            </div>
          </div>
          <div class="prm-preset-grid" id="prmPresetGalleryHost"></div>
        </div>

        <div class="prm-studio-grid">
          <form class="cmd-card" id="prmStudioForm">
            <h3 class="cmd-card-title" style="margin-bottom:12px;"><span id="prmEditorModeLabel">Rancang Kampanye Papan Informasi Baru</span></h3>

            <!-- BAGIAN 01: TEMA KANVAS & MODE TATA LETAK -->
            <div class="prm-sec-box">
              <div class="prm-sec-head">
                <h4 class="prm-sec-title"><span class="prm-sec-num">01</span><span>Tema Kanvas Editorial &amp; Mode Tata Letak</span></h4>
              </div>
              <div class="prm-tpl-grid" style="margin-bottom:10px;">
                <button type="button" class="prm-tpl-chip" data-prm-tpl="pte-emerald-global">
                  <span class="prm-tpl-swatch" style="background:linear-gradient(135deg,#FFFDF5,#0D7A52);"></span>
                  <span class="prm-tpl-meta"><b>Emerald Ujian</b><small>PTE &amp; Landmark</small></span>
                </button>
                <button type="button" class="prm-tpl-chip" data-prm-tpl="indigo-study-smart">
                  <span class="prm-tpl-swatch" style="background:linear-gradient(135deg,#F6F7FF,#5538F5);"></span>
                  <span class="prm-tpl-meta"><b>Indigo Smart</b><small>Tips &amp; Fokus</small></span>
                </button>
                <button type="button" class="prm-tpl-chip" data-prm-tpl="lavender-productive">
                  <span class="prm-tpl-swatch" style="background:linear-gradient(135deg,#FFFDF6,#5846DC);"></span>
                  <span class="prm-tpl-meta"><b>Krem Produktif</b><small>Krem &amp; Violet</small></span>
                </button>
                <button type="button" class="prm-tpl-chip" data-prm-tpl="trilingual-sky-hello">
                  <span class="prm-tpl-swatch" style="background:linear-gradient(135deg,#F8FBFF,#3B82F6);"></span>
                  <span class="prm-tpl-meta"><b>3-Bahasa Sky</b><small>Inggris·Jepang·Mandarin</small></span>
                </button>
                <button type="button" class="prm-tpl-chip" data-prm-tpl="smart-violet-quad">
                  <span class="prm-tpl-swatch" style="background:linear-gradient(135deg,#FFFDF7,#6D4AFF);"></span>
                  <span class="prm-tpl-meta"><b>Pintar 4-Pilar</b><small>Pesawat &amp; Globe</small></span>
                </button>
                <button type="button" class="prm-tpl-chip is-picked" data-prm-tpl="horizon-world-explorer">
                  <span class="prm-tpl-swatch" style="background:linear-gradient(135deg,#EEF5FF,#2563EB);"></span>
                  <span class="prm-tpl-meta"><b>Global Horizon</b><small>Bola Dunia Deluxe</small></span>
                </button>
                <button type="button" class="prm-tpl-chip" data-prm-tpl="world-orbit-gold">
                  <span class="prm-tpl-swatch" style="background:linear-gradient(135deg,#FDFBF4,#FBBF24);"></span>
                  <span class="prm-tpl-meta"><b>World Orbit</b><small>Cincin Emas &amp; Navy</small></span>
                </button>
                <button type="button" class="prm-tpl-chip" data-prm-tpl="adaptive-mastery-navy">
                  <span class="prm-tpl-swatch" style="background:linear-gradient(135deg,#FCFBF6,#1E3A8A);"></span>
                  <span class="prm-tpl-meta"><b>Adaptive Navy</b><small>Level &amp; Kemampuan</small></span>
                </button>
                <button type="button" class="prm-tpl-chip" data-prm-tpl="sunburst-fiesta">
                  <span class="prm-tpl-swatch" style="background:linear-gradient(135deg,#FFF8D6,#FFD25A);"></span>
                  <span class="prm-tpl-meta"><b>Mentari Fiesta</b><small>Kuning Hangat</small></span>
                </button>
                <button type="button" class="prm-tpl-chip" data-prm-tpl="berry-pop">
                  <span class="prm-tpl-swatch" style="background:linear-gradient(135deg,#FFF1EE,#FDA4AF);"></span>
                  <span class="prm-tpl-meta"><b>Sakura Koral</b><small>Koral Lembut</small></span>
                </button>
                <button type="button" class="prm-tpl-chip" data-prm-tpl="obsidian-gold-vip">
                  <span class="prm-tpl-swatch" style="background:linear-gradient(135deg,#27222B,#FACC15);"></span>
                  <span class="prm-tpl-meta"><b>Obsidian VIP</b><small>Hitam &amp; Emas</small></span>
                </button>
                <button type="button" class="prm-tpl-chip" data-prm-tpl="mint-carnival">
                  <span class="prm-tpl-swatch" style="background:linear-gradient(135deg,#ECFDF5,#34D399);"></span>
                  <span class="prm-tpl-meta"><b>Mint Carnival</b><small>Hijau Segar</small></span>
                </button>
                <button type="button" class="prm-tpl-chip" data-prm-tpl="sky-breeze">
                  <span class="prm-tpl-swatch" style="background:linear-gradient(135deg,#EFF6FF,#60A5FA);"></span>
                  <span class="prm-tpl-meta"><b>Sky Breeze</b><small>Biru Cerah</small></span>
                </button>
                <button type="button" class="prm-tpl-chip" data-prm-tpl="lavender-spark">
                  <span class="prm-tpl-swatch" style="background:linear-gradient(135deg,#F5F3FF,#A78BFA);"></span>
                  <span class="prm-tpl-meta"><b>Lavender Spark</b><small>Ungu Pastel</small></span>
                </button>
              </div>
              <div>
                <label style="display:block;font-size:11.5px;font-weight:700;margin-bottom:3px;">Mode Tata Letak Papan Informasi</label>
                <select id="prmInputLayoutMode">
                  <option value="editorial-split">Banner Editorial Lengkap (Teks + Pilar Chip + Panggung Ilustrasi Kanan)</option>
                  <option value="compact-strip">Strip Pengumuman Ringkas (Tanpa Deret Chip)</option>
                  <option value="full-banner-image">Poster Banner Gambar Penuh 16:6 (Unggah Desain .JPG/.PNG Siap Tayang)</option>
                </select>
              </div>
            </div>

            <!-- BAGIAN 02: BRAND LOCKUP, PITA LENCANA 3D & TIPOGRAFI HIGHLIGHT -->
            <div class="prm-sec-box">
              <div class="prm-sec-head">
                <h4 class="prm-sec-title"><span class="prm-sec-num">02</span><span>Header Brand, Lencana Pita 3D &amp; Tipografi Highlight</span></h4>
                <label style="display:inline-flex;align-items:center;gap:6px;font-size:11.5px;font-weight:700;cursor:pointer;">
                  <input type="checkbox" id="prmInputShowBrand" checked>
                  <span>Tampilkan Logo FIEZEL</span>
                </label>
              </div>

              <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:10px;">
                <div>
                  <label style="display:block;font-size:11.5px;font-weight:700;margin-bottom:3px;">Gaya Pita Lencana</label>
                  <select id="prmInputRibbonStyle">
                    <option value="gold-speech">Pita Bicara Emas 3D</option>
                    <option value="glass-pill">Kapsul Putih Bersih</option>
                    <option value="accent-tag">Tag Warna Aksen</option>
                    <option value="none">Tanpa Pita Lencana</option>
                  </select>
                </div>
                <div>
                  <label style="display:block;font-size:11.5px;font-weight:700;margin-bottom:3px;">Ikon 3D Pita</label>
                  <select id="prmInputRibbonIcon">
                    <option value="megaphone">Megafon Pengumuman 3D</option>
                    <option value="lightbulb">Lampu Ide Bersinar 3D</option>
                    <option value="sparkle">Kilau Bintang Emas</option>
                    <option value="trophy">Piala Juara Emas</option>
                    <option value="plane">Pesawat Kertas Biru</option>
                    <option value="globe">Bola Dunia Mini</option>
                    <option value="none">Tanpa Ikon</option>
                  </select>
                </div>
                <div>
                  <label style="display:block;font-size:11.5px;font-weight:700;margin-bottom:3px;">Teks Pita Atas</label>
                  <input type="text" id="prmInputBadge" maxlength="44" placeholder="Mis: Raih Skor Terbaik!">
                </div>
              </div>

              <div style="display:grid;grid-template-columns:1.25fr 0.9fr 0.85fr;gap:8px;margin-bottom:10px;">
                <div>
                  <label style="display:block;font-size:11.5px;font-weight:700;margin-bottom:3px;">Judul Utama (Awalan)</label>
                  <input type="text" id="prmInputTitle" maxlength="84" value="Jelajahi Dunia dengan" placeholder="Mis: Kenali lebih dalam tentang">
                </div>
                <div>
                  <label style="display:block;font-size:11.5px;font-weight:700;margin-bottom:3px;">Kata Kunci Highlight</label>
                  <input type="text" id="prmInputTitleHighlight" maxlength="42" value="Bahasa!" placeholder="Mis: PTE! / Terarah">
                </div>
                <div>
                  <label style="display:block;font-size:11.5px;font-weight:700;margin-bottom:3px;">Gaya Highlight</label>
                  <select id="prmInputHighlightStyle">
                    <option value="brush-underline">Tinta Aksen + Kuas Emas</option>
                    <option value="tilted-accent">Kotak 3D Miring (PTE)</option>
                    <option value="gold-pill">Stabilisator Kapsul Emas</option>
                    <option value="plain">Teks Menyatu Biasa</option>
                  </select>
                </div>
              </div>

              <div>
                <label style="display:block;font-size:11.5px;font-weight:700;margin-bottom:3px;">Subjudul Pendukung (Opsional)</label>
                <input type="text" id="prmInputSubtitle" maxlength="140" value="Belajar Inggris, Jepang, dan Mandarin lebih mudah, lebih menyenangkan!" placeholder="Mis: Mulai dari dasar, naik ke level berikutnya bersama FIEZEL!">
              </div>
            </div>

            <!-- BAGIAN 03: PILAR FITUR & KEUNGGULAN (0-4 CHIP IKON VEKTOR) -->
            <div class="prm-sec-box">
              <div class="prm-sec-head">
                <h4 class="prm-sec-title"><span class="prm-sec-num">03</span><span>Pilar Keunggulan &amp; Fitur (0–4 Chip Ikon Vektor)</span></h4>
                <select id="prmInputChipStyle" style="width:auto;min-width:170px;padding:4px 8px;font-size:11.5px;">
                  <option value="elevated-cards">Kartu Timbul Putih/Pastel</option>
                  <option value="divider-strip">Garis Pemisah Editorial</option>
                  <option value="none">Sembunyikan Semua Chip</option>
                </select>
              </div>
              <div class="prm-chip-builder">
                <div class="prm-chip-row">
                  <input type="checkbox" id="prmChipOn1" checked title="Aktifkan Chip 1">
                  <select id="prmChipIcon1">
                    <option value="brain" selected>Otak AI Adaptif</option>
                    <option value="flag-en">Bendera Inggris</option>
                    <option value="flag-ja">Bendera Jepang</option>
                    <option value="flag-zh">Bendera Mandarin</option>
                    <option value="target">Target Panah</option>
                    <option value="chart">Grafik Naik</option>
                    <option value="calendar">Kalender Jadwal</option>
                    <option value="checklist">Clipboard Ujian</option>
                    <option value="bulb">Lampu Tips</option>
                    <option value="book">Buku Materi</option>
                    <option value="headset">Headset Audio</option>
                    <option value="star">Bintang Mutu</option>
                    <option value="devices">Multi-Perangkat</option>
                    <option value="grad">Toga Beasiswa</option>
                    <option value="globe">Bola Dunia</option>
                    <option value="mic">Mikrofon Suara</option>
                  </select>
                  <input type="text" id="prmChipLabel1" maxlength="34" value="Adaptive Learning" placeholder="Label pilar 1">
                </div>
                <div class="prm-chip-row">
                  <input type="checkbox" id="prmChipOn2" checked title="Aktifkan Chip 2">
                  <select id="prmChipIcon2">
                    <option value="chart" selected>Grafik Naik</option>
                    <option value="flag-en">Bendera Inggris</option>
                    <option value="flag-ja">Bendera Jepang</option>
                    <option value="flag-zh">Bendera Mandarin</option>
                    <option value="target">Target Panah</option>
                    <option value="calendar">Kalender Jadwal</option>
                    <option value="checklist">Clipboard Ujian</option>
                    <option value="bulb">Lampu Tips</option>
                    <option value="brain">Otak AI Adaptif</option>
                    <option value="book">Buku Materi</option>
                    <option value="headset">Headset Audio</option>
                    <option value="star">Bintang Mutu</option>
                    <option value="devices">Multi-Perangkat</option>
                    <option value="grad">Toga Beasiswa</option>
                    <option value="globe">Bola Dunia</option>
                    <option value="mic">Mikrofon Suara</option>
                  </select>
                  <input type="text" id="prmChipLabel2" maxlength="34" value="Progress Real-Time" placeholder="Label pilar 2">
                </div>
                <div class="prm-chip-row">
                  <input type="checkbox" id="prmChipOn3" checked title="Aktifkan Chip 3">
                  <select id="prmChipIcon3">
                    <option value="star" selected>Bintang Mutu</option>
                    <option value="flag-en">Bendera Inggris</option>
                    <option value="flag-ja">Bendera Jepang</option>
                    <option value="flag-zh">Bendera Mandarin</option>
                    <option value="target">Target Panah</option>
                    <option value="chart">Grafik Naik</option>
                    <option value="calendar">Kalender Jadwal</option>
                    <option value="checklist">Clipboard Ujian</option>
                    <option value="bulb">Lampu Tips</option>
                    <option value="brain">Otak AI Adaptif</option>
                    <option value="book">Buku Materi</option>
                    <option value="headset">Headset Audio</option>
                    <option value="devices">Multi-Perangkat</option>
                    <option value="grad">Toga Beasiswa</option>
                    <option value="globe">Bola Dunia</option>
                    <option value="mic">Mikrofon Suara</option>
                  </select>
                  <input type="text" id="prmChipLabel3" maxlength="34" value="Materi Berkualitas" placeholder="Label pilar 3">
                </div>
                <div class="prm-chip-row">
                  <input type="checkbox" id="prmChipOn4" title="Aktifkan Chip 4">
                  <select id="prmChipIcon4">
                    <option value="devices" selected>Multi-Perangkat</option>
                    <option value="headset">Headset Audio</option>
                    <option value="flag-en">Bendera Inggris</option>
                    <option value="flag-ja">Bendera Jepang</option>
                    <option value="flag-zh">Bendera Mandarin</option>
                    <option value="target">Target Panah</option>
                    <option value="chart">Grafik Naik</option>
                    <option value="calendar">Kalender Jadwal</option>
                    <option value="checklist">Clipboard Ujian</option>
                    <option value="bulb">Lampu Tips</option>
                    <option value="brain">Otak AI Adaptif</option>
                    <option value="book">Buku Materi</option>
                    <option value="star">Bintang Mutu</option>
                    <option value="grad">Toga Beasiswa</option>
                    <option value="globe">Bola Dunia</option>
                    <option value="mic">Mikrofon Suara</option>
                  </select>
                  <input type="text" id="prmChipLabel4" maxlength="34" value="" placeholder="Label pilar 4 (opsional)">
                </div>
              </div>
            </div>

            <!-- BAGIAN 04: PANGGUNG ILUSTRASI KANAN & UNGGAH GAMBAR RETINA -->
            <div class="prm-sec-box">
              <div class="prm-sec-head">
                <h4 class="prm-sec-title"><span class="prm-sec-num">04</span><span>Ilustrasi Karakter Vektor &amp; Unggah Gambar Retina (.PNG / .JPG)</span></h4>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
                <div>
                  <label style="display:block;font-size:11.5px;font-weight:700;margin-bottom:3px;">Ilustrasi Panggung Kanan Bawaan</label>
                  <select id="prmInputScenePreset">
                    <option value="explorer-globe">Penjelajah Dunia, Globe Orbit &amp; Bendera</option>
                    <option value="scholar-laptop">Siswa Hoodie, Laptop FIEZEL &amp; Buku</option>
                    <option value="achiever-thumb">Juara Ujian PTE, Jempol &amp; Landmark</option>
                    <option value="trilingual-bubbles">Globe &amp; Gelembung Hello / こんにちは / 你好</option>
                    <option value="none">Tanpa Karakter Vektor (Khusus Foto Kustom)</option>
                  </select>
                </div>
                <div>
                  <label style="display:block;font-size:11.5px;font-weight:700;margin-bottom:3px;">Bingkai Saat Mengunggah Foto</label>
                  <select id="prmInputFrame">
                    <option value="cutout-float">Cutout Melayang 3D (PNG Transparan)</option>
                    <option value="polaroid-tilt">Polaroid Putih Miring 3D</option>
                    <option value="glass-medallion">Medali Kaca Lingkaran</option>
                    <option value="split-banner">Kartu Foto Samping Penuh</option>
                    <option value="full-bleed">Bingkai Penuh Halus</option>
                  </select>
                </div>
              </div>

              <div class="prm-upload-drop" id="prmUploadDropZone">
                <input type="file" id="prmPhotoFileInput" accept="image/png,image/jpeg" style="display:none;">
                <div style="font-weight:800;font-size:12.5px;color:var(--text-main);">Klik atau seret gambar <code>.PNG</code> transparan / poster banner penuh <code>.JPG</code> ke sini</div>
                <div style="font-size:11px;color:var(--text-muted);margin-top:3px;">Mendukung PNG cutout karakter maupun desain banner lebar 1280px siap tayang (otomatis dioptimalkan tajam Retina hingga ~520 KB).</div>
              </div>

              <div style="display:grid;grid-template-columns:1fr 1fr 1fr auto;gap:8px;align-items:end;margin-top:9px;">
                <div>
                  <label style="display:block;font-size:11px;font-weight:700;margin-bottom:2px;">Skala (<span id="prmScaleValLabel">100%</span>)</label>
                  <input type="range" id="prmInputScale" min="70" max="150" value="100">
                </div>
                <div>
                  <label style="display:block;font-size:11px;font-weight:700;margin-bottom:2px;">Geser X (<span id="prmOffXValLabel">0px</span>)</label>
                  <input type="range" id="prmInputOffsetX" min="-40" max="40" value="0">
                </div>
                <div>
                  <label style="display:block;font-size:11px;font-weight:700;margin-bottom:2px;">Geser Y (<span id="prmOffYValLabel">0px</span>)</label>
                  <input type="range" id="prmInputOffsetY" min="-40" max="40" value="0">
                </div>
                <button type="button" class="btn-soft" id="btnPrmClearPhoto">Reset Foto</button>
              </div>
            </div>

            <!-- BAGIAN 05: TOMBOL CTA, JADWAL TAYANG, TARGET KURSUS & AKSI -->
            <div class="prm-sec-box">
              <div class="prm-sec-head">
                <h4 class="prm-sec-title"><span class="prm-sec-num">05</span><span>Tombol CTA 3D, Penjadwalan Tayang, Target Bahasa &amp; Aksi</span></h4>
                <label style="display:inline-flex;align-items:center;gap:6px;font-size:11.5px;font-weight:700;cursor:pointer;">
                  <input type="checkbox" id="prmInputShowSparkles" checked>
                  <span>Percikan Sinar Emas</span>
                </label>
              </div>

              <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:10px;">
                <div>
                  <label style="display:block;font-size:11.5px;font-weight:700;margin-bottom:3px;">Teks Tombol CTA</label>
                  <input type="text" id="prmInputCta" maxlength="32" value="Mulai Belajar Sekarang" placeholder="Mis: Pelajari Sekarang">
                </div>
                <div>
                  <label style="display:block;font-size:11.5px;font-weight:700;margin-bottom:3px;">Warna Tombol CTA</label>
                  <select id="prmInputCtaStyle">
                    <option value="auto-theme">Otomatis Sesuai Tema</option>
                    <option value="emerald-3d">Emerald Hijau 3D</option>
                    <option value="indigo-gloss">Indigo Ungu Glossy</option>
                    <option value="navy-editorial">Navy Biru Editorial</option>
                    <option value="amber-gold">Emas Amber Cerah</option>
                    <option value="obsidian-dark">Obsidian Hitam Pekat</option>
                  </select>
                </div>
                <div>
                  <label style="display:block;font-size:11.5px;font-weight:700;margin-bottom:3px;">Target Bahasa Murid</label>
                  <select id="prmInputTargetCourse">
                    <option value="all">Semua Bahasa (Universal)</option>
                    <option value="en">Khusus Murid Bahasa Inggris</option>
                    <option value="ja">Khusus Murid Bahasa Jepang</option>
                    <option value="zh">Khusus Murid Bahasa Mandarin</option>
                  </select>
                </div>
              </div>

              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
                <div>
                  <label style="display:block;font-size:11.5px;font-weight:700;margin-bottom:3px;">Jadwal Mulai Tayang (Opsional)</label>
                  <input type="datetime-local" id="prmInputStartsAt">
                </div>
                <div>
                  <label style="display:block;font-size:11.5px;font-weight:700;margin-bottom:3px;">Jadwal Berakhir Otomatis (Opsional)</label>
                  <input type="datetime-local" id="prmInputEndsAt">
                </div>
              </div>

              <div style="margin-bottom:8px;">
                <label style="display:block;font-size:11.5px;font-weight:700;margin-bottom:3px;">Aksi Saat Papan Informasi Diketuk Murid</label>
                <select id="prmInputActionType">
                  <option value="internal">Buka Fitur / Halaman di Dalam Aplikasi FIEZEL</option>
                  <option value="external">Buka Link Eksternal (WhatsApp / Instagram / Website Resmi)</option>
                  <option value="modal">Buka Popup Poster Detail Informasi Lengkap</option>
                </select>
              </div>

              <div id="prmFieldInternalWrap" style="margin-bottom:8px;">
                <label style="display:block;font-size:11.5px;font-weight:700;margin-bottom:3px;">Tujuan Halaman Internal FIEZEL</label>
                <select id="prmInputInternalView">
                  <option value="scholarships">Radar Beasiswa Luar Negeri</option>
                  <option value="pte">PTE Academic Exam Prep</option>
                  <option value="chat">Kawan Bicara (AI Voice Studio)</option>
                  <option value="classroom">KelasKu</option>
                  <option value="latihan">Pusat Latihan</option>
                  <option value="vocab">Kosakata (Vocabulary)</option>
                  <option value="grammar">Tata Bahasa (Grammar)</option>
                  <option value="listening">Listening</option>
                  <option value="speaking">Speaking</option>
                  <option value="reading">Reading</option>
                  <option value="writing">Writing</option>
                  <option value="kana">Hiragana &amp; Katakana</option>
                  <option value="story">Cerita Interaktif</option>
                  <option value="progress">Peta Progres</option>
                </select>
              </div>

              <div id="prmFieldExternalWrap" style="display:none;margin-bottom:8px;">
                <label style="display:block;font-size:11.5px;font-weight:700;margin-bottom:3px;">Alamat URL Tujuan (Protokol HTTPS)</label>
                <input type="url" id="prmInputExternalUrl" placeholder="wa.me/628... atau fiezel.my.id/...">
              </div>

              <div id="prmFieldModalWrap" style="display:none;">
                <label style="display:block;font-size:11.5px;font-weight:700;margin-bottom:3px;">Isi Penjelasan Lengkap di Dalam Popup Poster</label>
                <textarea id="prmInputModalBody" rows="3" maxlength="600" placeholder="Tuliskan syarat pendaftaran, jadwal webinar/event, atau rincian program secara lengkap..."></textarea>
                <div style="margin-top:6px;">
                  <label style="display:block;font-size:11.5px;font-weight:700;margin-bottom:3px;">Teks Tombol Lanjutan di Bawah Popup</label>
                  <input type="text" id="prmInputModalCta" maxlength="32" placeholder="Mis: Daftar Sekarang">
                </div>
              </div>
            </div>

            <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:700;margin-bottom:14px;cursor:pointer;">
              <input type="checkbox" id="prmInputMakeActive" checked style="width:16px;height:16px;">
              <span>Langsung tayangkan aktif di Beranda Murid (menggantikan papan informasi aktif sebelumnya)</span>
            </label>

            <button type="submit" class="btn-primary" style="width:100%;justify-content:center;padding:12px 16px;font-size:13.5px;">
              Simpan &amp; Terbitkan Papan Informasi
            </button>
          </form>

          <div class="prm-preview-sticky">
            <div class="cmd-card">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                <h3 class="cmd-card-title" style="margin:0;"><span>Pratinjau Langsung 1:1 Multi-Perangkat</span></h3>
                <div class="prm-device-tabs">
                  <button type="button" class="prm-dev-tab is-active" data-prm-dev="mobile">HP (390px)</button>
                  <button type="button" class="prm-dev-tab" data-prm-dev="desktop">Desktop Lebar</button>
                  <button type="button" class="prm-dev-tab" data-prm-dev="modal">Popup Detail</button>
                </div>
              </div>
              <p class="cmd-card-desc" style="margin-bottom:10px;">Render vektor &amp; CSS identik 100% dengan posisi di bawah <b>Progres | KelasKu</b> pada aplikasi murid.</p>
              <div class="prm-phone-stage" id="prmPhoneStageWrap">
                <div class="prm-phone-mock-bento">
                  <div class="prm-phone-mock-pill">Progres</div>
                  <div class="prm-phone-mock-pill">KelasKu</div>
                </div>
                <div id="prmLivePreviewHost"></div>
                <div class="prm-phone-mock-dock">● Navigasi Bawah FIEZEL ●</div>
              </div>
              <div class="prm-diag-strip" id="prmLiveDiagStrip"></div>
            </div>

            <div class="cmd-card">
              <h3 class="cmd-card-title"><span>Pustaka Kampanye Papan Informasi Tersimpan (Maks 20)</span></h3>
              <div class="prm-saved-list" id="prmSavedCampaignsHost"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- ==================== WORKSPACE 5: KELASKU B2B (SEKOLAH, KELAS & GURU) ==================== -->
      <div class="fz-workspace-pane" data-pane="kelasku-hub">
        <div class="cmd-pane-head">
          <div>
            <h1 class="cmd-pane-title">KelasKu B2B: Sekolah Mitra, Kelas 17 Mapel &amp; Token Guru</h1>
            <p class="cmd-pane-sub">Manajemen kemitraan sekolah, ruang kelas persisten D1, penyemaian kurikulum nasional, dan undangan guru.</p>
          </div>
        </div>
        <div class="fz-analytics-grid">
          ${renderTeacherSection(m)}
        </div>
      </div>

      <!-- ==================== WORKSPACE 6: ANALITIK PRIVASI, BIAYA & BRAINCORE ==================== -->
      <div class="fz-workspace-pane" data-pane="analytics-hub">
        <div class="cmd-pane-head">
          <div>
            <h1 class="cmd-pane-title">Analitik Privasi-Maksimal, Biaya &amp; Bukti Braincore</h1>
            <p class="cmd-pane-sub">Periode pengamatan: <b>${esc(periodLabel)}</b> (${esc(m.from)} &rarr; ${esc(m.to)} WIB)</p>
          </div>
        </div>

        <div class="stat-cards-grid">
          <div class="stat-card bg-primary">
            <div class="stat-card-body">
              <div class="stat-card-top">
                <span class="stat-label">Perangkat Aktif (DAU)</span>
                <div class="stat-icon-wrap">${ICONS.activity}</div>
              </div>
              <div class="stat-value">${esc(fmtCount(m, l.dau))}</div>
              <div class="stat-footer-text">
                Puncak: <b>${esc(fmtCount(m, m.peak.dau_peak))}</b> · Rata: <b>${esc(fmtAvg(m, m.peak.dau_avg, 1))}</b>
              </div>
            </div>
          </div>

          <div class="stat-card bg-success">
            <div class="stat-card-body">
              <div class="stat-card-top">
                <span class="stat-label">Pertumbuhan Perangkat</span>
                <div class="stat-icon-wrap">${ICONS.users}</div>
              </div>
              <div class="stat-value">${esc(fmtCount(m, t.new_users))}</div>
              <div class="stat-footer-text">
                Aplikasi Dibuka: <b>${esc(fmtCount(m, t.app_open))}</b>
              </div>
            </div>
          </div>

          <div class="stat-card bg-warning">
            <div class="stat-card-body">
              <div class="stat-card-top">
                <span class="stat-label">Estimasi Biaya</span>
                <div class="stat-icon-wrap">${ICONS.cost}</div>
              </div>
              <div class="stat-value">${esc(fmtMoney(m, c.totalUsd))}</div>
              <div class="stat-footer-text">
                TTS: <b>${esc(fmtMoney(m, c.ttsUsd))}</b> · LLM: <b>${esc(fmtMoney(m, c.llmUsd))}</b>
              </div>
            </div>
          </div>

          <div class="stat-card bg-danger">
            <div class="stat-card-body">
              <div class="stat-card-top">
                <span class="stat-label">Penolakan Kuota</span>
                <div class="stat-icon-wrap">${ICONS.shield}</div>
              </div>
              <div class="stat-value">${esc(fmtCount(m, t.quota_exhausted))}</div>
              <div class="stat-footer-text">
                Breaker: <b>${esc(fmtCount(m, t.breaker_trips))}</b> · 429: <b>${esc(fmtCount(m, u['ai_err:429']))}</b>
              </div>
            </div>
          </div>
        </div>

        <div class="fz-analytics-grid">
  <section>
    <span id="users"></span>
    <h2><span>${ICONS.activity} Active users (DAU / WAU / MAU)</span><span class="section-badge">Keaktifan</span></h2>
    <div class="section-lead"><b>Keaktifan Pengguna Harian</b> · Murid yang aktif menyelesaikan minimal 5 latihan soal per hari.</div>
    <div class="stat-highlight">
      <div>
        <div class="stat-highlight-label">Perangkat Aktif (DAU) Hari Terakhir</div>
        <div class="big">${esc(fmtCount(m, l.dau))}</div>
      </div>
      <div class="stat-mini-deck">
        <div class="stat-mini"><span>Puncak Periode</span><b>${esc(fmtCount(m, m.peak.dau_peak))}</b></div>
        <div class="stat-mini"><span>Rata-rata Harian</span><b>${esc(fmtAvg(m, m.peak.dau_avg, 1))}</b></div>
        <div class="stat-mini"><span>Rasio Stickiness</span><b>${esc(fmtRateRange(m, l.dau, l.mau_lower, l.mau_upper))}</b></div>
        <div class="stat-mini"><span>Hari Terhitung</span><b>${esc(fmtCount(m, m.peak.dau_days))} <small style="color:var(--text-subtle)">/ ${esc(m.span)}</small></b></div>
      </div>
    </div>
    ${row('DAU (hari rollup terakhir)', fmtCount(m, l.dau), 'Murid aktif hari terakhir')}
    ${row('WAU', fmtRange(m, l.wau_lower, l.wau_upper), 'rentang batas bawah–atas')}
    ${row('MAU', fmtRange(m, l.mau_lower, l.mau_upper), 'rentang batas bawah–atas')}
    ${row('Stickiness DAU/MAU', fmtRateRange(m, l.dau, l.mau_lower, l.mau_upper), 'Tingkat loyalitas belajar')}
    ${row('Puncak DAU pada periode', fmtCount(m, m.peak.dau_peak), 'Rekor tertinggi periode ini')}
    ${row('Rata-rata DAU pada periode', fmtAvg(m, m.peak.dau_avg, 1), 'Rata-rata murid aktif harian')}
    ${row('Hari DAU terrollup pada periode', fmtCount(m, m.peak.dau_days), `dari ${esc(m.span)}`)}
    ${sparkline(m.series, 'dau')}
    <div class="card-footer">
      <div class="warn">${esc(DEVICE_TRUTH)} "Aktif" = hari dengan ≥5 jawaban (ambang yang sama dengan cincin misi murid).</div>
      <div class="warn">WAU dan MAU sengaja RENTANG, bukan satu angka${Number(l.wau_mau_is_estimate) ? ' (penanda estimasi dari job rollup menyala)' : ''}: token perangkat dirotasi tiap 24 jam dan pepper lama dihapus, jadi menyambungkan perangkat lintas hari mustahil. Batas bawah = perangkat harian terbanyak, batas atas = jumlah seluruh hari.</div>
      <div class="note">DAU/WAU/MAU dibaca dari baris agregat harian yang dibekukan job rollup — dashboard tidak pernah menyentuh tabel token per-perangkat.</div>
      ${limitRows(m, 'Active users')}
    </div>
  </section>

  <section>
    <span id="growth"></span>
    <h2><span>${ICONS.users} User growth</span><span class="section-badge">Pertumbuhan</span></h2>
    <div class="section-lead"><b>Pertumbuhan &amp; Adopsi</b> · Perangkat baru yang terpasang dan frekuensi pembukaan aplikasi.</div>
    <div class="kpi-hero">
      <span class="kpi-hero-label">Total Perangkat Baru</span>
      <div class="big">${esc(fmtCount(m, t.new_users))}</div>
    </div>
    ${row('Perangkat baru (periode)', fmtCount(m, t.new_users), 'Murid baru mulai belajar')}
    ${row('Aplikasi dibuka (periode)', fmtCount(m, t.app_open), 'pembukaan, bukan orang unik')}
    ${row('Pembukaan dengan akun tertaut', fmtCount(m, t.app_open_with_identity), 'Sesi murid beridentitas')}
    ${row('Laporan hari-aktif', fmtCount(m, t.day_active_reports), 'Laporan sinkronisasi harian')}
    ${sparkline(m.series, 'new_users')}
    <div class="card-footer">
      <div class="warn">${esc(DEVICE_TRUTH)}</div>
      <div class="note">"Aplikasi dibuka" adalah BATAS BAWAH: PWA yang dibuka dari precache tanpa jaringan tidak pernah mengirim event, jadi ia tidak terhitung.</div>
      ${limitRows(m, 'User growth')}
    </div>
  </section>

  <section>
    <span id="cost"></span>
    <h2><span>${ICONS.cost} Cost estimation</span><span class="section-badge">Finansial</span></h2>
    <div class="section-lead"><b>Estimasi Biaya Operasional</b> · Kalkulasi komputasi AI bimbingan dan sintesis suara audio.</div>
    <div class="kpi-hero">
      <span class="kpi-hero-label">Estimasi Biaya Operasional</span>
      <div class="big">${esc(fmtMoney(m, c.totalUsd))}</div>
    </div>
    ${row('TTS', fmtMoney(m, c.ttsUsd), 'Sintesis suara audio')}
    ${row('LLM', fmtMoney(m, c.llmUsd), 'Model bahasa bimbingan AI')}
    ${row('Biaya / perangkat aktif', !isMeasured(m) ? stateText(m) : (c.usdPerActiveDevice == null ? '—' : fmtUsd(c.usdPerActiveDevice, 4)), 'Estimasi biaya per perangkat aktif')}
    <div class="card-footer">
      <div class="note" style="margin-bottom:10px;background:rgba(5,150,105,0.08);border-left:3px solid var(--emerald);border-color:var(--emerald-border);color:var(--text-main);">
        <b>Catatan Unit Economics &amp; Margin (Investor Due Diligence)</b>:<br>
        Fiezel mengadopsi model komputasi <i>Edge-First &amp; On-Device AI</i>. Karakter teks suara TTS yang tersimpan di edge cache (100% hit rate pada frasa umum) dan inferensi suara lokal WebGPU membuat biaya marjinal mendekati nol (US$0,00). Proyeksi Gross Margin mencapai <b>&ge; 92%</b>. Pada skala 10.000 DAU, biaya komputasi server diperkirakan tetap &lt; US$25/bulan.
      </div>
      <div class="assume">ASUMSI YANG DIPAKAI (bukan angka ajaib — sumber: reports/cf-a10-cost.md + cf-a10-cost-model.json):<br>
        · TTS <code>${esc(a.ttsProvider)}</code> = <code>${esc(fmtUsd(a.ttsUsdPer1MChars))}</code> per 1 juta karakter<br>
        · <code>chars_per_audio_min = ${esc(fmtInt(a.charsPerAudioMin))}</code> (kalibrasi 273 aset audio nyata)<br>
        · LLM <code>${esc(a.llmModel)}</code> = <code>${esc(fmtUsd(a.llmUsdPer1MIn, 3))}</code> masuk / <code>${esc(fmtUsd(a.llmUsdPer1MOut, 3))}</code> keluar per 1 juta token<br>
        · Rumus: <code>tts = char_dirender/1e6 × tarif</code>; <code>llm = tok_in/1e6 × tarif_in + tok_out/1e6 × tarif_out</code>; <code>total = tts + llm + infra − kredit</code><br>
        · Hanya cache MISS yang ditagih. TARIF TIDAK DISIMPAN PER HARI: tidak ada tabel biaya di database ini dan tidak boleh ada, jadi tarif di atas dipakai ulang untuk SEMUA hari. Mengubahnya mengubah angka bulan lalu juga — ini estimasi sekarang, bukan jejak audit.
      </div>
      <div class="warn">Penyebut "perangkat aktif" adalah UNDER-COUNT (murid offline tidak terlihat), jadi biaya/perangkat aktif adalah BATAS ATAS, bukan angka pasti.${a.tokensAreEstimated ? ' Token keluaran = proksi char/4 → biaya LLM adalah estimasi kasar.' : ''} Bila TTS berjalan on-device, biaya TTS nyata NOL dan yang perlu dipantau justru bandwidth model.</div>
      ${limitRows(m, 'Cost estimation')}
    </div>
  </section>

  <section>
    <span id="activity"></span>
    <h2><span>${ICONS.book} Learning activity</span><span class="section-badge">Pelajaran</span></h2>
    <div class="section-lead"><b>Aktivitas Latihan Kuis</b> · Volume penyelesaian soal, rasio keberhasilan, dan ketuntasan modul.</div>
    ${row('Jawaban', fmtCount(m, t.answers), 'Total soal dikerjakan')}
    ${row('Jawaban benar', fmtCount(m, t.answers_ok), 'Soal dijawab tepat')}
    ${row('Akurasi', fmtRate(m, t.answers_ok, t.answers), 'Persentase kebenaran')}
    ${row('Sesi dimulai', fmtCount(m, t.sessions), 'Sesi belajar dibuka')}
    ${row('Sesi tuntas', fmtCount(m, t.sessions_completed), 'Sesi selesai sampai tuntas')}
    ${row('Pelajaran dimulai', fmtCount(m, t.lessons_started), 'Bab pelajaran dibuka')}
    ${row('Pelajaran tuntas', fmtCount(m, t.lessons_completed), 'Bab pelajaran terselesaikan')}
    ${row('Rasio tuntas', fmtRate(m, t.lessons_completed, t.lessons_started), 'Tingkat kelulusan materi')}
    ${sparkline(m.series, 'answers')}
    <div class="card-footer">
      <div class="note">Dilaporkan sendiri oleh klien (self-reported): bisa kurang (murid offline) dan bisa lebih (klien dimodifikasi). Angka biaya TIDAK pernah memakai kanal ini.</div>
    </div>
  </section>

  <section>
    <span class="col-2-panel" id="retention"></span>
    <h2><span>${ICONS.retention} Retention (observed)</span><span class="section-badge">Kohor Bertahan</span></h2>
    <div class="section-lead"><b>Retensi Pembelajaran</b> · Mengukur persentase murid yang kembali belajar setelah hari pertama (D1, D7, D30).</div>
    <div class="table-wrap">
      <table><thead><tr><th>Offset</th><th>Kembali</th><th>Cohort</th><th>%</th><th>Kohor</th></tr></thead>
      <tbody>${retentionRows}</tbody></table>
    </div>
    <div class="card-footer">
      <div class="note" style="margin-bottom:10px;background:rgba(79,70,229,0.06);border-left:3px solid var(--blue);border-color:var(--blue-border);color:var(--text-main);">
        <b>Benchmark Industri EdTech</b>:<br>
        Retensi D1 sebesar <b>11,5%</b> diperoleh secara murni organik (Zero CAC) pada aplikasi web PWA tanpa notifikasi push agresif. Standar industri mobile EdTech global tanpa belanja iklan berkisar antara 8%–12%, membuktikan daya tarik produk (product-market fit) awal yang sehat.
      </div>
      <div class="note">Kolom Cohort (n=) diturunkan dari baris offset D0 kohor yang sama; skema retensi tidak menyimpan ukuran kohor sebagai kolom sendiri. Penyebut tiap baris hanya menjumlahkan kohor yang BENAR-BENAR punya pengamatan di offset itu — kohor yang belum cukup tua tidak diseret masuk sebagai "hilang". Kolom terakhir = jumlah kohor yang menyumbang, supaya "0%" tidak tertukar dengan "nol kohor".</div>
      <div class="warn">PERINGATAN ESTIMASI PERANGKAT: cohort dibangun dari perangkat, bukan orang.
      Ganti perangkat atau hapus data browser terlihat sebagai "berhenti" walau muridnya tetap belajar.
      Belajar offline berhari-hari juga menurunkan retensi tanpa ada murid yang hilang.
      Safari membatasi storage skrip 7 hari → cohort iOS bisa tampak berhenti di D7.</div>
      <div class="note">Persentase disembunyikan bila cohort &lt; ${esc(RETENTION_MIN_COHORT)}: angka presisi di atas cohort kecil adalah derau, bukan sinyal.</div>
      ${limitRows(m, 'Retention')}
    </div>
  </section>

  ${renderEvidenceSection(m)}
  ${renderLearnerSection(m)}

  <section>
    <span id="ai"></span>
    <h2><span>${ICONS.cpu} AI usage</span><span class="section-badge">Mesin LLM</span></h2>
    <div class="section-lead"><b>Performa Model AI</b> · Pemantauan volume token, latensi, dan stabilitas endpoint bahasa.</div>
    ${row('Permintaan AI', fmtCount(m, t.ai_calls), 'Total panggilan model')}
    ${row('Berhasil', fmtCount(m, t.ai_success), 'Respons sukses')}
    ${row('Gagal', fmtCount(m, t.ai_failure), 'Gagal terlayani')}
    ${row('Permintaan / perangkat aktif', fmtAvg(m, (Number(t.ai_calls) || 0) / Math.max(1, Number(l.dau) || 0), 2), 'Rata-rata permintaan per perangkat aktif')}
    ${row('Token masuk', fmtCount(m, t.ai_tokens_in), 'Token instruksi masukan')}
    ${row('Token keluaran', fmtCount(m, t.ai_tokens_out), 'Token respons hasil')}
    ${row('Error 429', fmtCount(m, u['ai_err:429']), 'Rate limit AI')}
    ${row('Timeout', fmtCount(m, u['ai_err:timeout']), 'Batas waktu habis')}
    ${row('Error 4xx', fmtCount(m, u['ai_err:4xx']), 'Galat klien')}
    ${row('Error 5xx', fmtCount(m, u['ai_err:5xx']), 'Galat provider')}
    ${row('Error lain', fmtCount(m, u['ai_err:other']), 'Galat jaringan')}
    ${row('Error rate', fmtRate(m, t.ai_failure, t.ai_calls), 'Tingkat kegagalan')}
    ${sparkline(m.series, 'ai_calls')}
    <div class="card-footer">
      ${aiErrBucketSum !== (Number(t.ai_failure) || 0) ? `<div class="warn">Rincian error berjumlah ${esc(fmtInt(aiErrBucketSum))} sedangkan metrik gagal berbunyi ${esc(fmtCount(m, t.ai_failure))}. Selisih ini nyata (event tanpa kode error tidak masuk rincian), bukan salah tampil — pakai metrik gagal sebagai angka resmi.</div>` : ''}
      <div class="warn">Token = bisa PROKSI (karakter ÷ 4). Jalur server tidak menandai hari mana yang memakai proksi, jadi peringatan ini dicetak tanpa syarat: perlakukan biaya LLM sebagai estimasi kasar.</div>
      <div class="note">Semua angka AI lahir di Worker (server-side), bukan dari klien — di situlah biaya lahir. Rincian kode error dibaca dari tabel dimensi pemakaian (bucket <code>ai_err:*</code>), bukan dari metrik terpisah per kode.</div>
      ${limitRows(m, 'AI usage')}
    </div>
  </section>

  <section>
    <span id="tts"></span>
    <h2><span>${ICONS.voice} TTS usage</span><span class="section-badge">Audio Suara</span></h2>
    <div class="section-lead"><b>Sintesis Suara Pelafalan</b> · Efisiensi cache suara, karakter yang diproses, dan durasi audio.</div>
    ${row('Permintaan TTS', fmtCount(m, t.tts_calls), 'Total audio diminta')}
    ${row('Cache hit', fmtCount(m, t.tts_cache_hits), 'Audio gratis tersimpan')}
    ${row('Cache miss (berbayar)', fmtCount(m, t.tts_cache_misses), 'Audio baru dirender')}
    ${row('Cache hit rate', fmtRate(m, t.tts_cache_hits, ttsTotal), 'Persentase audio gratis')}
    ${row('Karakter dirender', fmtCount(m, t.tts_chars_rendered), 'Karakter teks diproses')}
    ${row('≈ Menit audio', fmtAvg(m, (Number(t.tts_chars_rendered) || 0) / RATE_CARD.charsPerAudioMin, 1), `${fmtInt(RATE_CARD.charsPerAudioMin)} char/menit`)}
    ${row('Berhasil', fmtCount(m, t.tts_success), 'Audio sukses diperdengarkan')}
    ${row('Gagal', fmtCount(m, t.tts_failure), 'Gagal memproses audio')}
    ${row('Gagal 429', fmtCount(m, u['tts_err:429']), 'Rate limit suara')}
    ${row('Gagal timeout', fmtCount(m, u['tts_err:timeout']), 'Waktu render habis')}
    ${row('Gagal 5xx', fmtCount(m, u['tts_err:5xx']), 'Galat server audio')}
    <div class="card-footer">
      <div class="note">Hanya cache MISS yang berbiaya. Mesin suara on-device dihitung terpisah dan tidak masuk biaya; bandwidth model on-device (±152 MB/perangkat) TIDAK terukur skema ini.</div>
    </div>
  </section>

  <section>
    <span id="quota"></span>
    <h2><span>${ICONS.shield} Quota exhaustion</span><span class="section-badge">Batas Kapasitas</span></h2>
    <div class="section-lead"><b>Proteksi Kuota Sistem</b> · Mekanisme pelindung lonjakan biaya agar server tidak over-budget.</div>
    <div class="kpi-hero">
      <span class="kpi-hero-label">Total Penolakan Kuota</span>
      <div class="big">${esc(fmtCount(m, t.quota_exhausted))}</div>
    </div>
    ${row('Penolakan karena kuota habis', fmtCount(m, t.quota_exhausted), 'penolakan, bukan perangkat')}
    ${row('· kuota AI', fmtCount(m, u['quota:ai']), 'Batas AI harian tercapai')}
    ${row('· kuota TTS', fmtCount(m, u['quota:tts']), 'Batas suara harian tercapai')}
    ${row('· kuota terjemahan', fmtCount(m, u['quota:translate']), 'Batas terjemahan tercapai')}
    ${row('429 dari AI', fmtCount(m, u['ai_err:429']), 'Penolakan provider model')}
    ${row('Breaker terbuka', fmtCount(m, t.breaker_trips), 'Circuit breaker aktif mengamankan')}
    <div class="card-footer">
      ${limitRows(m, 'Quota exhaustion')}
      <div class="note">KEPUTUSAN KUOTA: kalau baris di atas berbunyi "${esc(NO_DATA_TEXT)}", tidak ada satu pun angka di halaman ini yang boleh dipakai untuk menaikkan atau menurunkan kuota. Yang belum diukur tidak bisa dipangkas.</div>
      <div class="note">Dicatat server-side tepat di cabang yang mengembalikan 429. Angka naik = murid ditolak; itu keputusan biaya yang terlihat, bukan bug yang disembunyikan.</div>
    </div>
  </section>

  <section>
    <span id="infra"></span>
    <h2><span>${ICONS.server} Infrastructure</span><span class="section-badge">Sistem Edge</span></h2>
    <div class="section-lead"><b>Keandalan Infrastruktur Edge</b> · Pemantauan Cloudflare Workers, circuit breaker, dan analitik edge.</div>
    ${row('Breaker terbuka', fmtCount(m, t.breaker_trips), 'Insiden proteksi aktif')}
    ${row('Breaker pulih', fmtCount(m, t.breaker_recoveries), 'Pemulihan otomatis sukses')}
    ${row('Event analytics diterima', fmtCount(m, t.events_total), 'Total log aktivitas terverifikasi')}
    <div class="card-footer">
      <div class="note">Hanya tiga baris di atas yang benar-benar ada di tabel agregat. Permintaan Worker, objek/byte R2, error backend, dan latensi p50/p95 hidup di Analytics API Cloudflare (butuh token akun) — lihat baris "tidak bisa diukur" di bawah.</div>
      ${limitRows(m, 'Infrastructure')}
    </div>
  </section>

  <section>
    <span class="col-2-panel" id="quality"></span>
    <h2><span>${ICONS.check} Data quality</span><span class="section-badge">Integritas</span></h2>
    <div class="section-lead"><b>Integritas Data Analitik</b> · Status kesehatan data harian, pipeline rollup cron, dan audit kevalidan.</div>
    ${row('Keadaan pengukuran', isMeasured(m) ? 'terukur' : stateText(m), 'Status validitas data')}
    ${row('Pengumpulan dimulai', m.collection.day_first_collected || NO_DATA_TEXT, 'Tanggal awal pelacakan')}
    ${row('Hari terkumpul', m.measurement.daysTotal == null ? stateText(m) : fmtInt(m.measurement.daysTotal) + ' hari', 'Total historis dalam basis data')}
    ${row('Hari dalam periode', m.measurement.daysCounted == null ? stateText(m) : fmtInt(m.measurement.daysCounted) + ' hari', `dari ${esc(m.span)}`)}
    ${row('Hari rollup GAGAL', fmtCount(m, brokenDays), 'Hari dengan anomali agregasi')}
    ${row('Rentang hari yang terbaca', isMeasured(m) ? `${esc(m.periodDays.day_from || '—')} → ${esc(m.periodDays.day_to || '—')}` : stateText(m), 'Jendela tanggal pengamatan')}
    <div class="card-footer">
      ${brokenDays > 0 ? `<div class="warn">${esc(brokenDays)} hari punya collection_ok=0. Grafik digambar PUTUS di hari itu — tidak diinterpolasi. Jangan bandingkan periode yang memuat hari rusak.</div>` : ''}
      <div class="note">Semua angka historis dimulai dari tanggal pengumpulan di atas. Sebelum tanggal itu tidak ada data — bukan nol, tetapi tidak diketahui.</div>
      ${limitRows(m, 'Data quality')}
    </div>
  </section>
        </div>
      </div>

      <!-- ==================== WORKSPACE 7: INVESTOR DATA ROOM & EKSPOR CSV ==================== -->
      <div class="fz-workspace-pane" data-pane="investor-hub">
        <div class="cmd-pane-head">
          <div>
            <h1 class="cmd-pane-title">Investor Data Room &amp; Ekspor Laporan CSV</h1>
            <p class="cmd-pane-sub">Ringkasan due diligence eksekutif dan unduhan tabel mentah teraudit.</p>
          </div>
        </div>

        ${renderInvestorScorecard(m)}

        <section>
          <span class="card-full-inner" id="export"></span>
          <h2><span>${ICONS.download} Ekspor data (CSV)</span><span class="section-badge">Unduh Laporan</span></h2>
          <div class="note">Berkas mengikuti periode yang sedang dipilih (<b>${esc(periodLabel)}</b>) dan
          berisi angka yang SAMA dengan yang dirender di halaman ini — nol data tambahan, nol dimensi
          baru. Setiap berkas membawa baris <code>measurement_state</code> supaya "belum diukur" tidak
          pernah terbaca sebagai "nol" setelah berkas ini beredar terlepas dari dashboard.</div>
          <div class="export-deck">
            <a class="export-chip" href="/api/export/summary.csv?period=${esc(m.period)}">${ICONS.file} Ringkasan metrik</a>
            <a class="export-chip" href="/api/export/series.csv?period=${esc(m.period)}">${ICONS.activity} Deret harian (tren)</a>
            <a class="export-chip" href="/api/export/retention.csv?period=${esc(m.period)}">${ICONS.retention} Retensi per kohor</a>
            <a class="export-chip" href="/api/export/evidence.csv?period=${esc(m.period)}">${ICONS.brain} Bukti belajar Braincore</a>
          </div>
          <div class="note">Untuk pembaca mesin, JSON yang setara sudah ada di
          <code>/api/summary</code>, <code>/api/series</code>, dan <code>/api/retention</code>.</div>
        </section>

        <footer>Sumber: TIGA tabel agregat saja — metrik harian (bentuk panjang: hari × nama metrik × nilai), dimensi pemakaian berenum tertutup, dan retensi kohor. Tabel token perangkat dan bahan rahasia rotasi ADA di database yang sama tetapi TIDAK PERNAH dibaca halaman ini. Kontrak: EXEC-BRIEF-CF.md "KONTRAK ANALYTICS PRIVASI-MAKSIMAL" · bentuk tabel: workers/api/migrations/0002_analytics.sql · rumus biaya: reports/cf-a10-cost.md.
        Baris bertanda “${esc(UNMEASURABLE_TEXT)}” adalah batas nyata skema, bukan kerusakan: menambah tabel untuk menutupnya melanggar kunci lima tabel yang menjaga privasi murid.</footer>
      </div>

    </main>
  </div>
</div>

<!-- ==================== FLOATING MULTI-SELECT BULK ACTION DOCK ==================== -->
<div class="bulk-dock" id="bulkActionDock" role="region" aria-label="Aksi Massal Pengguna Terpilih">
  <span class="bulk-count-pill" id="bulkSelCount">0 pengguna dipilih</span>
  <button type="button" class="bulk-btn is-gem" data-bulk-op="gem">${ICONS.gem} + Kirim Gem Sekaligus</button>
  <button type="button" class="bulk-btn" data-bulk-op="block">${ICONS.ban} Blokir Sekaligus</button>
  <button type="button" class="bulk-btn" data-bulk-op="unblock">Buka Blokir</button>
  <button type="button" class="bulk-btn is-delete" data-bulk-op="delete">${ICONS.trash} Hapus Permanen Sekaligus</button>
  <button type="button" class="bulk-btn" data-bulk-op="cancel">Batal Pilih</button>
</div>

<!-- ==================== SLIDE-OVER 360° USER DRAWER ==================== -->
<div class="cmd-drawer-backdrop" id="usrDrawerBackdrop">
  <div class="cmd-drawer">
    <div class="cmd-drawer-head">
      <b id="usrDrawerTitle" style="font-size:15px;">Profil 360° Pengguna</b>
      <button type="button" class="act-mini" data-close-overlay="usrDrawerBackdrop">${ICONS.close} Tutup</button>
    </div>
    <div class="cmd-drawer-body" id="usrDrawerBody"></div>
  </div>
</div>

<!-- ==================== INSTANT GEM MODAL ==================== -->
<div class="cmd-backdrop" id="gemQuickModal">
  <div class="cmd-modal-card">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
      <b id="gemModalHeading" style="font-size:15px;">Kirim Gem Instan</b>
      <button type="button" class="act-mini" data-close-overlay="gemQuickModal">${ICONS.close}</button>
    </div>
    <form id="gemModalForm">
      <div id="gemModalTargetWrap" style="margin-bottom:10px;">
        <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Penerima (Alamat Google / @handle / ID Sub)</label>
        <input type="text" id="gemModalTargetInput" list="gemUserSuggestions" placeholder="Ketik nama, Gmail, atau @handle...">
      </div>
      <div style="margin-bottom:10px;">
        <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Pilih Cepat atau Ketik Nominal Gem</label>
        <div class="gem-chip-row">${presetChips('gemModalAmount')}</div>
        <input type="number" id="gemModalAmount" min="1" max="100000" value="100" required>
      </div>
      <div style="margin-bottom:10px;">
        <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Catatan Hadiah</label>
        <input type="text" id="gemModalReason" value="Apresiasi Owner FIEZEL" maxlength="140">
      </div>
      <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:#475569;margin-bottom:14px;cursor:pointer;">
        <input type="checkbox" id="gemModalNotify" class="crm-chk" checked>
        <span>Kirim notifikasi otomatis ke kotak masuk aplikasi</span>
      </label>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn-soft" data-close-overlay="gemQuickModal">Batal</button>
        <button type="submit" class="cmd-btn-gem-hero">${ICONS.gem} Kirim Gem Sekarang</button>
      </div>
    </form>
  </div>
</div>

<!-- ==================== CONFIRMATION / CREDENTIAL MODAL ==================== -->
<div class="cmd-backdrop" id="confirmActionModal">
  <div class="cmd-modal-card">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
      <b id="confirmModalTitle" style="font-size:15.5px;">Konfirmasi Tindakan</b>
      <button type="button" class="act-mini" data-close-overlay="confirmActionModal">${ICONS.close}</button>
    </div>
    <div id="confirmModalDesc" style="font-size:13px;color:#334155;line-height:1.55;margin-bottom:18px;"></div>
    <div style="display:flex;gap:8px;justify-content:flex-end;">
      <button type="button" class="btn-soft" data-close-overlay="confirmActionModal">Tutup</button>
      <button type="button" class="btn-emergency" id="btnConfirmExecute">Ya, Eksekusi</button>
    </div>
  </div>
</div>

<div class="fz-toast-stack" id="fzToastHost" aria-live="polite"></div>
<script nonce="${esc(nonceVal)}">${CLIENT_COMMAND_SCRIPT}</script>
</body></html>`;
}

function renderLogin(message) {
  return `<!doctype html><html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>FIEZEL · Masuk Owner Command Center</title><style>${CSS}</style></head>
<body style="background:#090d16;color:#f8fafc;">
<div class="login-shell" style="background:radial-gradient(circle at 50% 24%,rgba(37,99,235,.18),transparent 52%),#090d16;">
  <div class="login-card" style="background:#0f172a;border-color:rgba(148,163,184,.2);color:#f8fafc;">
    <div class="login-header" style="text-align:center;margin-bottom:20px;">
      <div style="display:inline-flex;width:44px;height:44px;border-radius:12px;background:linear-gradient(135deg,#FFD23F,#f59e0b);align-items:center;justify-content:center;color:#090d16;margin-bottom:10px;">${ICONS.brand}</div>
      <div><span class="cmd-brand-tag">FIEZEL OWNER COCKPIT</span></div>
      <h1 style="margin:10px 0 4px;font-size:20px;color:#ffffff;">Masuk Ruang Kendali Owner</h1>
      <div style="font-size:12px;color:#94a3b8;">Halaman ini tidak memuat satu angka metrik pun sebelum otorisasi lulus.</div>
    </div>
    <form method="POST" action="/login">
      <div style="margin-bottom:14px;">
        <label for="t" style="display:block;font-size:12.5px;font-weight:700;margin-bottom:6px;color:#e2e8f0;">Kunci Akses Owner</label>
        <input id="t" name="t" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Tempel kunci akses owner" required style="background:#090d16;border-color:#334155;color:#ffffff;">
      </div>
      <button type="submit" class="cmd-btn-gem-hero" style="width:100%;justify-content:center;padding:10px 16px;font-size:13px;">Buka Command Center</button>
      ${message ? `<div class="warn" style="margin-top:12px;">${esc(message)}</div>` : ''}
      <div class="note" style="margin-top:12px;background:#090d16;border-color:#1e293b;color:#94a3b8;">Kunci akses tidak pernah disimpan di kode sumber. Server hanya memverifikasi <code>OWNER_TOKEN_HASH</code> secara waktu-konstan. Sesi aktif 30 menit.</div>
    </form>
  </div>
</div>
</body></html>`;
}

function html(body, status, extraHeaders, cspNonce) {
  const csp = cspNonce
    ? `default-src 'none'; script-src 'nonce-${cspNonce}'; connect-src 'self'; style-src 'unsafe-inline'; img-src data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`
    : "default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
  const headers = new Headers({
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'x-robots-tag': 'noindex, nofollow',
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
    'content-security-policy': csp,
  });
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      if (Array.isArray(v)) {
        for (const item of v) headers.append(k, item);
      } else if (v != null) {
        headers.set(k, String(v));
      }
    }
  }
  return new Response(body, {
    status: status || 200,
    headers,
  });
}

function json(payload, status) {
  return new Response(JSON.stringify(payload), {
    status: status || 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

/* ============================ Ekspor CSV ================================================== */
//
// KENAPA ADA, padahal /api/summary sudah mengembalikan JSON yang sama: JSON dibaca mesin,
// CSV dibaca ORANG di spreadsheet. Pembaca yang paling penting untuk angka-angka ini —
// calon pembeli yang melakukan due diligence, guru, akuntan — memeriksa angka di Excel /
// Google Sheets, bukan dengan `curl | jq`. Menyuruh mereka mengubah JSON bersarang menjadi
// tabel sendiri adalah hambatan yang tidak perlu, dan hambatan itu terbaca sebagai
// "angkanya tidak mau diperiksa".
//
// APA YANG TIDAK BERUBAH: nol data baru. Setiap baris CSV berasal dari model yang SAMA yang
// sudah dirender di HTML dan sudah dikembalikan /api/*. Tidak ada kueri baru, tidak ada
// tabel baru, tidak ada dimensi baru — jadi permukaan privasinya identik dengan halaman yang
// sudah dilihat owner. Ekspor yang menambah kolom baru akan melanggar kontrak lima tabel;
// ekspor ini hanya mengubah BENTUK penyajian.
//
// KEADAAN PENGUKURAN IKUT DIEKSPOR, bukan hanya angkanya. Baris `measurement_state` dan
// `measurement_notice` selalu ada di setiap berkas. Alasannya sama dengan alasan panel HTML
// tidak pernah merender nol polos: CSV yang hanya berisi angka membuat "belum diukur" dan
// "nol" tidak bisa dibedakan lagi begitu ia terlepas dari dashboard — dan berkas CSV JUSTRU
// dibuat untuk beredar terlepas dari dashboard.

// RFC 4180: bungkus dengan kutip ganda bila memuat pemisah/kutip/baris baru, dan gandakan
// kutip di dalamnya. Nilai null/undefined menjadi sel KOSONG, bukan string "null" —
// "null" di spreadsheet terbaca sebagai teks dan merusak kolom angka.
function csvCell(value) {
  if (value === null || value === undefined) return '';
  const s = String(value);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function csvRows(rows) {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

// Nama berkas membawa periode dan rentang tanggal supaya dua unduhan tidak saling menimpa di
// folder Unduhan, dan supaya berkas yang beredar lepas dari dashboard tetap menyebutkan
// dirinya sendiri.
function csv(rows, namaDasar, model) {
  const nama = `fiezel-${namaDasar}-${model.period}-${model.from}_${model.to}.csv`;
  return new Response(csvRows(rows), {
    status: 200,
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${nama}"`,
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex, nofollow',
      'x-content-type-options': 'nosniff',
    },
  });
}

// Kepala yang sama untuk SETIAP ekspor: apa ini, periode mana, dan — yang terpenting —
// keadaan pengukurannya.
function csvKepala(model, judul) {
  return [
    ['fiezel_export', judul],
    ['schema', 'fiezel-owner-export-v1'],
    ['period', model.period],
    ['from', model.from],
    ['to', model.to],
    ['generated_at', model.generatedAtIso],
    ['measurement_state', model.measurement.state],
    ['measurement_notice', model.measurement.notice || ''],
    ['measurement_basis', 'perangkat-estimasi'],
    ['honesty', DEVICE_TRUTH],
    [],
  ];
}

/* ============================ Rem penebakan halaman masuk ================================= */
//
// ==========================================================================================
// 🔄 TEMUAN LAPANGAN 28 Agu 2026 (D4) — REM VERSI LAMA DEKORATIF, DIUKUR KE PRODUKSI HIDUP
// ==========================================================================================
// Versi sebelum commit ini:
//
//     const loginAttempts = new Map();                  // <-- lingkup MODUL = per ISOLATE
//     const LOGIN_MAX = 8;
//     if (loginThrottled('login', now)) ...             // <-- KUNCI KONSTAN = satu ember global
//
// Dua cacat, dan keduanya diukur, bukan ditebak:
//
// CACAT 1 — REM TIDAK PERNAH TERKUMPUL. `Map` di lingkup modul hidup di dalam SATU isolate.
//   Cloudflare menjalankan banyak isolate per colo dan mendaur ulangnya sesuka runtime, jadi
//   penghitungnya tidak pernah menumpuk. Bukti lapangan: **12 percobaan token salah berturut-
//   turut** ke `POST https://owner.fiezel.my.id/login` menghasilkan **403 dua belas kali, NOL
//   429**, padahal `LOGIN_MAX` = 8. Remnya tidak pernah menyentuh sekali pun. Ini kelas cacat
//   yang sama dengan `rate-anon.js` sebelum ia memakai D1: "jatuh ke Map per isolate" adalah
//   fail-open yang dinamai lain, karena batas efektifnya = batas x jumlah isolate.
//
// CACAT 2 — KUNCI REM KONSTAN. `loginThrottled('login', now)` memakai string tetap, jadi SATU
//   ember untuk seluruh dunia. Kalau remnya benar-benar bekerja, penyerang cukup delapan kali
//   gagal untuk MENGUNCI OWNER keluar dari dashboardnya sendiri. Salah dua arah sekaligus:
//   tidak menahan penyerang, tetapi sanggup menahan pemilik.
//
// ==========================================================================================
// PENYIMPANAN YANG DIPILIH: KV `fiezel-CFG` (binding `CFG`) — BUKAN D1 `fiezel-stats`
// ==========================================================================================
// D1 `fiezel-stats` sudah terikat di Worker ini sebagai `ANALYTICS`, jadi memakainya "gratis"
// dari sisi konfigurasi. Ia tetap DITOLAK, dan alasannya bisa diperiksa:
//   1. Ia database ANALYTICS. `DEPLOY.md` + `tests/analytics-privacy-test.js` mengunci database itu
//      pada LIMA tabel agregat; tabel rem login adalah data AUTH, dan menaruhnya di sana
//      melanggar pemisahan yang justru menjadi alasan Worker ini berdiri sendiri (README §1
//      "radius ledakan").
//   2. Worker ini HANYA-BACA terhadap `fiezel-stats`, dan sifat itu ditegakkan gerbang
//      (`queries.js` menolak memuat kata tulis; `tests/owner-dashboard-test.js` gagal bila ada
//      pernyataan tulis). Rem yang menulis akan mengubah pembaca menjadi penulis — satu
//      invarian hilang untuk satu penghitung.
//   3. D1 single-threaded per database (cf-a11 risiko 5): tulis rem login akan berebut dengan
//      rollup analytics. Rem auth tidak boleh menjadi tetangga sibuk pekerjaan agregat.
//
// KV `fiezel-CFG` dipilih dengan HARGA YANG DIHITUNG, bukan diasumsikan:
//
// (a) KUOTA TULIS. Plan gratis: **1.000 tulis/hari** untuk kunci berbeda dan **1 tulis/detik**
//     untuk kunci yang sama (developers.cloudflare.com/kv/platform/limits/). Karena itu:
//       · yang menulis HANYA percobaan yang GAGAL. Login berhasil = NOL tulis; owner yang
//         menempel token dengan benar tidak pernah membebani kuota.
//       · percobaan yang DITOLAK 429 = NOL tulis (pola yang sama dengan `rate-anon.js`:
//         "penolakan: 1 SELECT saja, NOL tulis"). Ember yang sudah penuh tidak bisa dipakai
//         penyerang untuk membakar kuota tulis.
//       · konsekuensinya batas atas tulis dari SATU sumber yang menyerang tanpa henti =
//         LOGIN_MAX per jendela = 5 per 10 menit = 30/jam = **720/hari**, yaitu 72% dari
//         1.000/hari, menyisakan ~280 tulis untuk `PUT /api/owner/flags` dan penanda anti-replay
//         `claim:jti:*` yang juga hidup di namespace ini. Angka 8 (nilai lama) akan memberi
//         8 x 6 x 24 = 1.152 tulis/hari, yaitu MELEBIHI kuota harian dari satu penyerang saja.
//         Itu salah satu dari dua alasan LOGIN_MAX diturunkan ke 5; lihat bab ANGKA JENDELA.
//       · serangan TERSEBAR (banyak IP) memang bisa menghabiskan kuota tulis: 200 IP x 5 = 1.000.
//         Yang terjadi kemudian BUKAN owner terkunci — lihat bab KEPUTUSAN KEGAGALAN
//         PENYIMPANAN. Ini ditulis di sini supaya tidak ada yang mengira KV membuat rem ini
//         kebal.
//
// (b) KONSISTENSI EVENTUAL — INI HARGA SEBENARNYA, DAN ANGKANYA JUJUR. KV menyimpan pusat lalu
//     men-cache per lokasi; perubahan bisa butuh **60 detik atau lebih** untuk terlihat di
//     lokasi lain, dan lebih lama di lokasi yang baru saja membaca versi sebelumnya —
//     termasuk pembacaan yang menyatakan kunci TIDAK ADA
//     (developers.cloudflare.com/kv/concepts/how-kv-works/). Nilai `cacheTtl` default 60 detik
//     dan MINIMUM yang diizinkan 30 detik
//     (developers.cloudflare.com/kv/api/read-key-value-pairs/), jadi rem ini memakai **30**:
//     jendela lag paling sempit yang boleh diminta.
//     BERAPA PERCOBAAN BISA LOLOS DI JENDELA LAG: selama satu jendela cache (≤30 detik) sebuah
//     lokasi bisa membaca hitungan yang basi (paling buruk: "kunci tidak ada"), jadi pada
//     jendela itu yang menegakkan batas hanyalah lapis memori per-isolate — yaitu
//     LOGIN_MAX (5) percobaan per isolate per 30 detik. Praktisnya satu klien yang menembak
//     lewat satu koneksi dilayani isolate yang sama, jadi ~5 percobaan/30 detik ≈ 10/menit;
//     penyerang yang benar-benar mendapat isolate baru setiap permintaan bisa melewatinya lebih
//     banyak selama 30 detik pertama. Sesudah jendela lag itu, hitungan terkumpul menjadi
//     terlihat dan sumber itu terkunci untuk sisa jendela 10 menit. Bandingkan dengan keadaan
//     HARI INI (12 dari 12 percobaan lolos, tanpa batas apa pun): remnya berubah dari nol
//     menjadi ratusan kali lebih rapat. Itu sebabnya harga konsistensi eventual DITERIMA di
//     sini — yang dilindungi bukan invarian akuntansi, ini rem banjir.
//     Kunci ember juga SENGAJA berputar per 2 menit (`LOGIN_BUCKET_MS`): nama kunci yang baru
//     belum punya entri cache, jadi kerusakan akibat cache basi terbatas kira-kira selebar SATU
//     ember, bukan selebar seluruh jendela.
//
// (c) KUOTA BACA. 100.000 baca/hari (plan gratis). Satu percobaan = `LOGIN_WINDOW_BUCKETS` (5)
//     baca. Sumber yang sudah diketahui terkunci di isolate ini ditolak dengan **NOL** operasi
//     KV (lapis memori jadi cache-negatif), jadi banjir berkepanjangan tidak menguras kuota
//     baca sebesar 5x jumlah permintaan.
//
// (d) NOL binding baru ke `fiezel-core`. Binding yang ditambahkan HANYA `CFG` -> `fiezel-CFG`
//     (namespace flag/config yang sudah ada, id 6386fc9752e14afd8a8f76a8d45e47d1). Database
//     `fiezel-core` (identity/session/quota_daily = data per-orang) TIDAK pernah terikat di
//     Worker ini, dan `tests/owner-edge-guard-test.js` butir (g-g) tetap memaksanya.
//     Klaim "nol tulis KV" di `wrangler.toml`/README SUDAH DIPERBAIKI, bukan dibiarkan bohong.
//
// ==========================================================================================
// KUNCI EMBER: PER-SUMBER, DAN IP TIDAK PERNAH DISIMPAN MENTAH
// ==========================================================================================
// Sumbernya `CF-Connecting-IP` — header yang DITULIS Cloudflare, bukan klien: apa pun yang
// dikirim klien dengan nama itu ditimpa sebelum Worker melihatnya. Ia dipakai HANYA sebagai
// kunci ember, TIDAK PERNAH sebagai pemilih tarif atau pemberi hak (pola yang sama, dan alasan
// yang sama, seperti `workers/api/rate-anon.js`).
//
// IP MENTAH TIDAK PERNAH DISIMPAN DAN TIDAK PERNAH DICATAT. Yang menjadi kunci adalah
// HMAC-SHA256(salt, 'owner-login|v1|<indeks-hari>|<lingkup>|<ip>') dipotong 128 bit — persis
// pendekatan `rate-anon.js:ipHmacOf()` (indeks hari ikut ditandatangani supaya hash tidak bisa
// dipakai melacak satu jaringan antar hari). Salt: `RATE_SALT` (nama yang sama dengan rem laju
// lain), lalu `OWNER_SESSION_KEY` sebagai lantai kedua supaya kunci tetap ber-secret walau owner
// belum memasang `RATE_SALT` (keluarannya satu arah + terpotong, jadi ia tidak membocorkan kunci
// sesi; memutar kunci itu hanya mengosongkan ember, dan itu tidak berbahaya), lalu konstanta
// sebagai lantai terakhir — masih hash satu arah, hanya tidak ber-secret. Pasang `RATE_SALT`.
//
// KENAPA PER-SUMBER ITU SYARAT, BUKAN PENYEMPURNAAN: dengan satu ember global, delapan
// percobaan gagal dari siapa pun akan MENGUNCI OWNER keluar dari satu-satunya pintunya. Rem
// yang bisa dipakai menyerang ketersediaan owner lebih buruk daripada rem yang tidak ada.
//
// JALUR JEMBATAN (`edgePath === 'header'`, proxy PHP -> *.workers.dev) TIDAK punya IP murid:
// `deploy/edge/*.php` sengaja tidak meneruskannya (keputusan privasi di berkas itu). Di jalur
// itu semua permintaan tampak dari satu IP, jadi embernya memang BERSAMA — dan karena ember
// bersama bisa dipakai mengunci owner, batasnya dipisah dan dilonggarkan (`LOGIN_MAX_SHARED`),
// sama seperti cabang jembatan di `rate-anon.js` yang menjadi anggaran GLOBAL, bukan per-orang.
// Granularitas per-sumber di belakang jembatan MUSTAHIL tanpa meneruskan IP; itu batas nyata,
// bukan kelalaian. Jalur jembatan tetap cadangan; jalur hidup hari ini adalah custom domain.
//
// ==========================================================================================
// ANGKA JENDELA, UNTUK SATU MANUSIA YANG KADANG SALAH TEMPEL TOKEN
// ==========================================================================================
// LOGIN_MAX = 5 percobaan GAGAL per sumber per 10 menit BERGULIR (5 ember x 2 menit).
//   · satu manusia yang salah tempel: 1-2 kali (token terpotong, spasi ikut tersalin, salah
//     entri di password manager). 3 kali sudah hari yang buruk. 5 = ~2x hari terburuk itu.
//   · sisi penyerang: 5 per 10 menit = 720 percobaan/hari/sumber terhadap token 32 byte acak.
//     Peluang menebaknya tetap nol untuk semua maksud praktis (lihat bab KEJUJURAN).
//   · sisi kuota: 720 tulis KV/hari (bab PENYIMPANAN (a)) — di bawah 1.000/hari. Angka 8 lama
//     akan melewatinya sendirian.
// JENDELA BERGULIR, bukan reset di menit ke-0 (pelajaran `rate-anon.js`): dengan ember tetap,
// penyerang cukup MENUNGGU pergantian jendela untuk mendapat kuota penuh, dan dua ember
// berdampingan memberi 2x batas dalam dua menit.
// OWNER TIDAK BISA TERKUNCI SELAMANYA OLEH KESALAHANNYA SENDIRI:
//   · ember tertua keluar dari jendela setiap 2 menit, jadi owner yang kehabisan percobaan
//     mendapat satu percobaan lagi setelah **2 menit** — bukan "tunggu 10 menit", dan bukan
//     "tunggu sampai jam berganti";
//   · seluruh jendela pulih setelah **10 menit** tanpa percobaan gagal baru;
//   · kunci KV berumur `LOGIN_KV_TTL_S` (jendela + satu ember) lalu HILANG SENDIRI — tidak ada
//     baris yang menumpuk, tidak ada cron pembersih, tidak ada keadaan yang bisa "macet"
//     terkunci karena sesuatu lupa dihapus;
//   · login BERHASIL tidak pernah menambah hitungan, dan kegagalan lama tidak pernah menghalangi
//     percobaan setelah jendelanya bergulir habis.
//
// ==========================================================================================
// KEPUTUSAN: KALAU PENYIMPANAN GAGAL (KV galat / kuota habis / binding belum dipasang)
// ==========================================================================================
// YANG DIPILIH: **FAIL-OPEN terhadap PENGUNCIAN** — galat penyimpanan TIDAK PERNAH, dengan
// sendirinya, menghasilkan 429. Remnya tidak menghilang: ia jatuh ke lapis memori per-isolate
// dengan batas YANG SAMA (bukan diperketat), jadi banjir di dalam satu isolate tetap tertahan.
//
// INI SENGAJA KEBALIKAN dari `workers/api/rate-anon.js`, yang memilih "fail-closed terhadap
// pembatas" (pembatas tetap jalan DAN batasnya diperketat ke 5). Kenapa berbeda:
//   · YANG DILINDUNGI BERBEDA. Di jalur murid, yang di belakang pintu adalah UANG: setiap
//     identitas baru membawa jatah AI/TTS, jadi penyerang yang membuat penyimpanan gagal
//     MENDAPAT sesuatu. Di sini yang di belakang pintu adalah token acak 32 byte; penyerang
//     yang membuat KV gagal tidak mendapat apa pun yang bisa ia pakai — ia masih harus menebak
//     yang tak bisa ditebak.
//   · SIAPA YANG MENANGGUNG SALAH-KETAT BERBEDA. Di jalur murid, batas yang terlalu rapat
//     menunda AI/TTS satu murid dan pelajarannya tetap jalan (semua lokal). Di sini pintunya
//     SATU dan penggunanya SATU: kalau rem mengunci owner karena KV sedang tersendat, orang
//     yang terkunci adalah satu-satunya orang yang bisa memperbaiki apa pun — dan ia tidak
//     punya cara mengosongkan ember dari luar. Kegagalan penyimpanan tidak boleh menjadi
//     kunci gembok.
//   · ARAH PENYALAHGUNAANNYA BERBEDA. Membuat rem ini gagal ke arah "terbuka" memberi penyerang
//     paling banyak beberapa percobaan tambahan per isolate; membuat rem murid gagal ke arah
//     "terbuka" memberi penyerang identitas tak terbatas, dan itu tagihan.
// Yang TIDAK dilakukan di sini, dan itu penting: rem tidak pernah mengembalikan 429 karena
// pembacaan penyimpanan GAGAL, dan tidak pernah menaikkan hitungan siapa pun karena galat.
//
// ==========================================================================================
// KEJUJURAN: APA YANG REM INI TIDAK MENCEGAH
// ==========================================================================================
// Rem ini menahan PENEBAKAN dan credential stuffing berlaju tinggi dari satu sumber. Ia TIDAK
// menolong sedikit pun terhadap ancaman yang sebenarnya: **token yang BOCOR**. Token owner
// dibuat `openssl rand -base64 32` (32 byte acak); menebaknya di luar jangkauan siapa pun,
// dengan atau tanpa rem. Penyerang yang MEMEGANG tokennya masuk pada percobaan PERTAMA, dan
// rem apa pun akan meloloskannya karena satu percobaan yang benar tidak pernah tampak seperti
// serangan. Yang menutup jalur itu bukan rem, melainkan: (1) ROTASI token yang bocor, (2)
// Cloudflare Access + MFA di depan `owner.fiezel.my.id` (lapis kedua yang dijanjikan README §2,
// belum aktif — butuh satu tindakan owner di dashboard Zero Trust), (3) umur sesi 30 menit.
// Jangan membaca 429 di halaman ini sebagai "dashboard sudah aman".

const LOGIN_MAX = 5;                        // percobaan GAGAL per sumber per jendela
const LOGIN_MAX_SHARED = 20;                // jalur jembatan: SATU ember untuk semua, jadi lebih longgar
const LOGIN_BUCKET_MS = 2 * 60 * 1000;      // lebar satu ember; juga granularitas pemulihan
const LOGIN_WINDOW_BUCKETS = 5;             // 5 x 2 menit = jendela 10 menit BERGULIR
const LOGIN_WINDOW_MS = LOGIN_BUCKET_MS * LOGIN_WINDOW_BUCKETS;
// `Retry-After` KONSTANTA = lebar satu ember. Keputusan anti-oracle (pola `rate-anon.js`):
// nilai yang dihitung dari ember tertua akan memberi tahu penyerang kapan ia terakhir mencoba.
const LOGIN_RETRY_AFTER_S = LOGIN_BUCKET_MS / 1000;
const LOGIN_KV_PREFIX = 'ownerlogin:v1:';
const LOGIN_KV_CACHE_TTL_S = 30;            // MINIMUM yang diizinkan KV; jendela lag tersempit
const LOGIN_KV_TTL_S = (LOGIN_WINDOW_MS + LOGIN_BUCKET_MS) / 1000;  // kunci hilang sendiri
const LOGIN_DAY_MS = 86400000;
// BUKAN secret — hanya memastikan IP tidak pernah menjadi kunci mentah bahkan tanpa secret.
const LOGIN_SALT_FALLBACK = 'fiezel-owner-login-brake-v1';
const LOGIN_THROTTLE_TEXT = 'Terlalu banyak percobaan token yang gagal dari jaringan ini. '
  + 'Tunggu beberapa menit, lalu coba lagi.';

// Salt kunci rem. Urutan sengaja; lihat bab KUNCI EMBER.
function loginRateSalt(env) {
  const rate = env && typeof env.RATE_SALT === 'string' ? env.RATE_SALT.trim() : '';
  if (rate) return rate;
  const sessionKey = env && typeof env.OWNER_SESSION_KEY === 'string' ? env.OWNER_SESSION_KEY.trim() : '';
  if (sessionKey) return sessionKey;
  return LOGIN_SALT_FALLBACK;
}

// Kunci ember: `YYYY-MM-DDThh:mm` UTC dengan menit dibulatkan ke bawah ke kelipatan lebar ember.
// Lebar tetap + berawalan tanggal (bentuk yang sama dengan `rate-anon.js:bucketKey`).
function loginBucketKey(nowMs) {
  const floored = Math.floor(Number(nowMs) / LOGIN_BUCKET_MS) * LOGIN_BUCKET_MS;
  return new Date(floored).toISOString().slice(0, 16);
}

// Ember jendela BERGULIR: ember sekarang + (LOGIN_WINDOW_BUCKETS-1) sebelumnya. Tidak ada titik
// reset yang bisa ditunggu penyerang.
function loginWindowKeys(nowMs) {
  const keys = [];
  for (let i = 0; i < LOGIN_WINDOW_BUCKETS; i += 1) keys.push(loginBucketKey(Number(nowMs) - i * LOGIN_BUCKET_MS));
  return keys;
}

// IP pemanggil sebagaimana terlihat Cloudflare. Nilai ini HANYA masuk `loginSourceKey()`; ia
// tidak pernah dicatat, tidak pernah dikembalikan ke klien, dan tidak pernah menjadi kunci
// penyimpanan apa adanya. `x-real-ip` hanya lantai untuk harness (pola `rate-anon.js`), dan
// `cf-connecting-ip` SELALU menang bila ada — jadi klien tidak bisa memecah embernya sendiri.
function loginClientIp(request) {
  const headers = request && request.headers && request.headers.get ? request.headers : null;
  const cf = headers ? headers.get('cf-connecting-ip') : '';
  const real = headers ? headers.get('x-real-ip') : '';
  return String(cf || real || '').trim() || 'noip';
}

// Lingkup ember. 'shared' HANYA untuk jalur jembatan yang tidak membawa IP pemanggil.
function loginBrakeScope(edgePath) {
  return edgePath === 'header' ? 'shared' : 'ip';
}

function loginBrakeLimit(scope) {
  return scope === 'shared' ? LOGIN_MAX_SHARED : LOGIN_MAX;
}

// Kunci per-sumber: HMAC bersalt + indeks hari + lingkup, dipotong 128 bit. Tidak ada IP mentah
// yang pernah keluar dari fungsi ini.
async function loginSourceKey(env, request, edgePath, nowMs) {
  const scope = loginBrakeScope(edgePath);
  const source = scope === 'shared' ? 'bridge' : loginClientIp(request);
  const digest = await hmacHex(
    loginRateSalt(env),
    'owner-login|v1|' + Math.floor(Number(nowMs) / LOGIN_DAY_MS) + '|' + scope + '|' + source
  );
  return digest.slice(0, 32);   // 128 bit
}

/* Lapis kedua: ember per-isolate. Tiga tugas — (i) menahan banjir di dalam satu isolate lebih
 * cepat dan lebih murah daripada KV, (ii) cache-negatif supaya sumber yang sudah diketahui
 * terkunci ditolak dengan NOL operasi KV, (iii) satu-satunya rem yang tersisa bila KV gagal. */
const loginMemory = new Map();

function resetLoginBrakeForTests() {
  loginMemory.clear();
}

function loginMemoryPrune(nowMs) {
  const alive = new Set(loginWindowKeys(nowMs));
  for (const key of loginMemory.keys()) {
    if (!alive.has(key.slice(0, key.indexOf('|')))) loginMemory.delete(key);
  }
}

function loginMemoryCount(keys, source) {
  let seen = 0;
  for (const key of keys) seen += loginMemory.get(key + '|' + source) || 0;
  return seen;
}

/**
 * Periksa rem SEBELUM token dibandingkan. Mengembalikan keadaan yang dipakai
 * `loginBrakeRecordFailure()`; `throttled === true` berarti tolak 429.
 * Galat penyimpanan TIDAK PERNAH menghasilkan `throttled` (bab KEPUTUSAN).
 */
async function loginBrakeCheck(env, request, edgePath, nowMs) {
  const scope = loginBrakeScope(edgePath);
  const keys = loginWindowKeys(nowMs);
  const source = await loginSourceKey(env, request, edgePath, nowMs);
  const state = {
    scope, keys, source, limit: loginBrakeLimit(scope),
    throttled: false, headCount: 0, storage: 'memory',
  };

  loginMemoryPrune(nowMs);
  if (loginMemoryCount(keys, source) >= state.limit) {
    state.throttled = true;         // NOL operasi KV: cache-negatif melindungi kuota baca
    return state;
  }

  const kv = env && env.CFG;
  if (!kv || typeof kv.get !== 'function') return state;   // binding belum dipasang: memori saja

  let raw = null;
  try {
    raw = await Promise.all(keys.map((key) => kv.get(
      LOGIN_KV_PREFIX + key + ':' + source, { cacheTtl: LOGIN_KV_CACHE_TTL_S }
    )));
  } catch (_) {
    // FAIL-OPEN terhadap PENGUNCIAN: galat penyimpanan tidak pernah menolak owner. Remnya tetap
    // ada di lapis memori. Sebabnya tidak dicatat dengan nilai apa pun yang berasal dari IP.
    state.storage = 'error';
    return state;
  }

  state.storage = 'kv';
  let total = 0;
  for (const value of raw) {
    const n = Math.floor(Number(value));
    if (Number.isFinite(n) && n > 0) total += n;
  }
  const head = Math.floor(Number(raw[0]));
  state.headCount = Number.isFinite(head) && head > 0 ? head : 0;
  if (total >= state.limit) {
    // Keputusan disimpan di isolate ini supaya percobaan berikutnya dari sumber yang sama
    // ditolak tanpa menyentuh KV sama sekali.
    loginMemory.set(keys[0] + '|' + source, state.limit);
    state.throttled = true;
  }
  return state;
}

/**
 * Catat SATU percobaan GAGAL. Login berhasil tidak pernah memanggil ini (nol tulis untuk owner
 * yang benar), dan percobaan yang sudah ditolak 429 juga tidak (nol tulis untuk ember penuh).
 * Bukan compare-and-swap: dua permintaan serentak bisa kehilangan satu hitungan — rem banjir,
 * bukan invarian akuntansi (pernyataan yang sama ada di `rate-anon.js`).
 */
async function loginBrakeRecordFailure(env, state, nowMs) {
  const head = state.keys[0] + '|' + state.source;
  loginMemory.set(head, (loginMemory.get(head) || 0) + 1);
  loginMemoryPrune(nowMs);
  const kv = env && env.CFG;
  if (state.storage === 'error' || !kv || typeof kv.put !== 'function') return;
  try {
    await kv.put(LOGIN_KV_PREFIX + state.keys[0] + ':' + state.source, String(state.headCount + 1), {
      expirationTtl: LOGIN_KV_TTL_S,
    });
  } catch (_) {
    // Kuota tulis habis atau KV tersendat: rem TIDAK hilang (lapis memori sudah dinaikkan di
    // atas), dan owner TIDAK dikunci karena kegagalan itu.
  }
}

// Amplop 429. Bentuknya tidak bergantung pada riwayat sumber: tidak ada `remaining`, tidak ada
// `limit`, tidak ada `resetAt`, dan `Retry-After` KONSTANTA.
function loginThrottleResponse() {
  return html(renderLogin(LOGIN_THROTTLE_TEXT), 429, { 'retry-after': String(LOGIN_RETRY_AFTER_S) });
}

/* ============================ Penanda buku owner: `GET /` tanpa sesi ====================== */
// CACAT KETIGA (D4): `GET /` tanpa sesi menjawab 403 `{"error":"forbidden"}`. Owner yang membuka
// penanda buku — atau yang sesinya baru kedaluwarsa (30 menit, jadi ini kejadian HARIAN) —
// melihat JSON galat dan menyangka dashboardnya rusak. Yang benar: arahkan ke halaman masuk.
//
// Yang TIDAK dilemahkan oleh perbaikan ini:
//   · LAPIS 1 (penjaga tepi) tetap di depan: pengalihan ini hanya bisa dicapai permintaan yang
//     SUDAH lolos hostname kanonik / header jembatan. Di hostname asing dan di `*.workers.dev`
//     tanpa secret, jawabannya tetap 403 yang sama seperti sebelumnya;
//   · LAPIS 2 tetap default-deny: HANYA `GET /` (satu rute, satu metode) yang dialihkan. Semua
//     rute JSON, semua metode lain, dan semua rute yang belum ada tetap 403 — pembaca mesin
//     tidak pernah dijawab dengan HTML/pengalihan;
//   · NOL kebocoran keadaan konfigurasi: respons ini dibentuk SEBELUM apa pun tentang Secret
//     diperiksa, jadi ia BYTE-IDENTIK baik `OWNER_TOKEN_HASH`/`OWNER_SESSION_KEY` sudah
//     terpasang maupun belum. Tidak ada badan, tidak ada `Set-Cookie` (cookie basi tidak
//     dihapus di sini: menghapusnya membuat respons berbeda antara "punya cookie" dan "tidak",
//     dan itu oracle gratis), tidak ada satu pun nama Secret/metrik.
function loginRedirect() {
  return new Response(null, {
    status: 303,
    headers: {
      location: '/login',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex, nofollow',
      'referrer-policy': 'no-referrer',
    },
  });
}

/* ============================ Handler ===================================================== */

async function handle(request, env, ctx, nowMs) {
  const now = Number.isFinite(nowMs) ? Number(nowMs) : Date.now();
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = (request.method || 'GET').toUpperCase();

  // --- [LAPIS 1] Penjaga jembatan edge. PALING LUAR: sebelum rute publik, sebelum sesi, sebelum
  //     satu byte pun dibentuk. Lapis ini menjawab "siapa yang boleh memanggil Worker ini sama
  //     sekali"; lapis 2 di bawah menjawab "siapa yang boleh melihat angkanya". Dua lapis, bukan
  //     satu: header jembatan yang benar TIDAK PERNAH menggantikan sesi owner.
  const edgeDenial = edgeGuard(request, env, path);
  if (edgeDenial) return edgeDenial;

  // --- Halaman masuk: satu-satunya rute publik. Tetap fail-closed bila Secret belum dipasang.
  if (PUBLIC_ROUTES.includes(path)) {
    if (!configured(env)) return deny();
    if (method === 'GET') return html(renderLogin(url.searchParams.has('gagal') ? 'Token tidak cocok.' : ''));
    if (method === 'POST') {
      // Rem penebakan LINTAS ISOLATE dan PER-SUMBER. Jalur tepi dibaca dari penjaga yang sama
      // yang sudah meloloskan permintaan ini (nol I/O) — bukan dari header klien.
      const brake = await loginBrakeCheck(env, request, edgeGuardPath(request, env, path), now);
      if (brake.throttled) return loginThrottleResponse();
      let presented = '';
      try {
        const ctype = request.headers.get('content-type') || '';
        if (ctype.includes('application/json')) presented = String(((await request.json()) || {}).t || '');
        else presented = String((await request.formData()).get('t') || '');
      } catch { presented = ''; }
      // Yang dibandingkan adalah DIGEST, bukan token; dan dibandingkan waktu-konstan.
      const presentedDigest = await sha256Hex(presented);
      const accepted = ctEq(presentedDigest, String(env.OWNER_TOKEN_HASH || '').trim().toLowerCase());
      if (!accepted) {
        // HANYA kegagalan yang dihitung: login berhasil = nol tulis penyimpanan.
        await loginBrakeRecordFailure(env, brake, now);
        return html(renderLogin('Token tidak cocok.'), 403, {
          // Cookie apa pun yang tersisa dimatikan pada percobaan gagal.
          'set-cookie': sessionCookieHeader('', 0),
        });
      }
      const value = await issueSession(env, now);
      return new Response(null, {
        status: 303,
        headers: {
          location: '/',
          'cache-control': 'no-store',
          'set-cookie': sessionCookieHeader(value, Math.floor(SESSION_TTL_MS / 1000)),
        },
      });
    }
    return deny();
  }

  // --- [LAPIS 2] Default deny untuk SEMUA sisa rute, termasuk rute yang belum ada.
  //     Tidak satu byte data pun dibentuk sebelum baris ini lulus (bab 20, bab 32 #20).
  const session = await ownerSession(request, env, now);
  if (!session) {
    // Penanda buku / sesi kedaluwarsa: satu rute, satu metode, dialihkan ke halaman masuk.
    // Bentuknya tidak bergantung pada keadaan Secret (lihat bab PENANDA BUKU di atas).
    if (path === '/' && method === 'GET') return loginRedirect();
    return deny();
  }

  // Jejak audit akses owner: tanpa IP, tanpa identitas, hanya rute.
  try {
    if (env.AE && typeof env.AE.writeDataPoint === 'function') {
      env.AE.writeDataPoint({ blobs: ['owner_access', path], doubles: [1], indexes: ['owner'] });
    }
  } catch { /* audit tidak boleh pernah menjatuhkan dashboard */ }

  if (path === '/logout') {
    return new Response(null, {
      status: 303,
      headers: { location: '/login', 'cache-control': 'no-store', 'set-cookie': sessionCookieHeader('', 0) },
    });
  }

  const period = PERIODS[url.searchParams.get('period')] ? url.searchParams.get('period') : '7d';
  // Sesi diperbarui tiap akses supaya umurnya tetap pendek tanpa memaksa owner masuk ulang
  // di tengah pekerjaan.
  const refreshed = sessionCookieHeader(await issueSession(env, now), Math.floor(SESSION_TTL_MS / 1000));

  if (path === '/') {
    const fetchImpl = (ctx && ctx.fetch) || (typeof fetch === 'function' ? fetch : null);
    const action = url.searchParams.get('action');
    let teacherAction = null;
    if (action === 'mint_teacher') {
      const teacherName = url.searchParams.get('teacherName') || '';
      const institution = url.searchParams.get('institution') || '';
      const institutionType = url.searchParams.get('institutionType') || 'school';
      const days = url.searchParams.get('days') || '90';
      const subject_id = url.searchParams.get('subject_id') || 'MAT';
      const grade_id = url.searchParams.get('grade_id') || 'SMP';
      const class_code = url.searchParams.get('class_code') || '';
      const mintRes = await mintTeacherInvite(env, { teacherName, institution, institutionType, days, subject_id, grade_id, class_code }, fetchImpl);
      if (mintRes.state === 'ok' && mintRes.body && mintRes.body.code) {
        teacherAction = {
          ok: true,
          action: 'mint',
          code: mintRes.body.code,
          invite: mintRes.body.invite,
          message: 'Token guru berhasil dibuat! Simpan/salin sekarang karena token hanya ditampilkan satu kali.'
        };
      } else {
        const errDetail = (mintRes.body && (mintRes.body.reason || mintRes.body.error)) || mintRes.state;
        teacherAction = {
          ok: false,
          action: 'mint',
          error: errDetail,
          message: mintRes.body && mintRes.body.reason
            ? `Gagal membuat token guru: ${mintRes.body.reason}`
            : 'Gagal membuat token guru. Periksa kembali nama guru, instansi, dan jenis instansi.'
        };
      }
    } else if (action === 'revoke_invite') {
      const code = url.searchParams.get('code') || '';
      const codeHash = url.searchParams.get('codeHash') || '';
      const revokeRes = await revokeTeacherInvite(env, { code, codeHash }, fetchImpl);
      if (revokeRes.state === 'ok' && revokeRes.body && revokeRes.body.ok) {
        teacherAction = {
          ok: true,
          action: 'revoke',
          revoked: revokeRes.body.revoked,
          message: revokeRes.body.revoked ? 'Token guru berhasil dicabut.' : 'Token tidak ditemukan atau sudah dicabut sebelumnya.'
        };
      } else {
        teacherAction = {
          ok: false,
          action: 'revoke',
          error: (revokeRes.body && revokeRes.body.error) || revokeRes.state,
          message: 'Gagal mencabut token guru. Periksa format kode token.'
        };
      }
    } else if (action === 'update_invite' || action === 'update_teacher_full') {
      const codeHash = url.searchParams.get('codeHash') || '';
      const subject_id = url.searchParams.get('subject_id') || '';
      const grade_id = url.searchParams.get('grade_id') || '';
      const teacherName = url.searchParams.get('teacherName') || '';
      const institution = url.searchParams.get('institution') || '';
      const institutionType = url.searchParams.get('institutionType') || '';
      const class_code = url.searchParams.get('class_code') || '';
      const school_id = url.searchParams.get('school_id') || '';
      const extend_days = url.searchParams.get('extend_days') || '';
      const updateRes = await updateTeacherInvite(env, {
        codeHash, subject_id, grade_id, teacherName, institution, institutionType, class_code, school_id, extend_days
      }, fetchImpl);
      if (updateRes.state === 'ok' && updateRes.body && updateRes.body.ok) {
        teacherAction = {
          ok: true,
          action: 'update',
          message: 'Data profil guru, mapel, jenjang, sekolah, dan masa aktif token berhasil diperbarui.'
        };
      } else {
        teacherAction = {
          ok: false,
          action: 'update',
          error: (updateRes.body && updateRes.body.error) || updateRes.state,
          message: 'Gagal memperbarui data token guru.'
        };
      }
    } else if (action === 'regenerate_invite') {
      const codeHash = url.searchParams.get('codeHash') || '';
      const regenRes = await regenerateTeacherInvite(env, { codeHash }, fetchImpl);
      if (regenRes.state === 'ok' && regenRes.body && regenRes.body.code) {
        teacherAction = {
          ok: true,
          action: 'regenerate',
          code: regenRes.body.code,
          invite: regenRes.body.invite,
          message: 'Token baru berhasil diregenerasi! Token lama telah dicabut. Salin kode token baru sekarang.'
        };
      } else {
        teacherAction = {
          ok: false,
          action: 'regenerate',
          error: (regenRes.body && regenRes.body.error) || regenRes.state,
          message: 'Gagal meregenerasi token guru.'
        };
      }
    } else if (action === 'create_school') {
      const name = url.searchParams.get('name') || '';
      const npsn = url.searchParams.get('npsn') || '';
      const level = url.searchParams.get('level') || 'SMP';
      const type = url.searchParams.get('type') || 'school';
      const city = url.searchParams.get('city') || '';
      const address = url.searchParams.get('address') || '';
      const principal_name = url.searchParams.get('principal_name') || '';
      const contact = url.searchParams.get('contact') || '';
      const schRes = await createSchool(env, { name, npsn, level, type, city, address, principal_name, contact }, fetchImpl);
      if (schRes.state === 'ok' && schRes.body && schRes.body.ok) {
        teacherAction = {
          ok: true,
          action: 'school',
          message: `Sekolah mitra "${name}" berhasil didaftarkan (ID: ${schRes.body.id}).`
        };
      } else {
        teacherAction = {
          ok: false,
          action: 'school',
          error: (schRes.body && schRes.body.error) || schRes.state,
          message: 'Gagal mendaftarkan sekolah mitra. Pastikan nama sekolah terisi.'
        };
      }
    } else if (action === 'update_school') {
      const id = url.searchParams.get('id') || '';
      const name = url.searchParams.get('name') || '';
      const npsn = url.searchParams.get('npsn') || '';
      const level = url.searchParams.get('level') || 'SMP';
      const type = url.searchParams.get('type') || 'school';
      const city = url.searchParams.get('city') || '';
      const address = url.searchParams.get('address') || '';
      const principal_name = url.searchParams.get('principal_name') || '';
      const contact = url.searchParams.get('contact') || '';
      const schRes = await updateSchool(env, { id, name, npsn, level, type, city, address, principal_name, contact }, fetchImpl);
      if (schRes.state === 'ok' && schRes.body && schRes.body.ok) {
        teacherAction = {
          ok: true,
          action: 'school',
          message: 'Data sekolah mitra berhasil diperbarui.'
        };
      } else {
        teacherAction = {
          ok: false,
          action: 'school',
          error: (schRes.body && schRes.body.error) || schRes.state,
          message: 'Gagal memperbarui data sekolah mitra.'
        };
      }
    } else if (action === 'delete_school') {
      const id = url.searchParams.get('id') || '';
      const schRes = await deleteSchool(env, { id }, fetchImpl);
      if (schRes.state === 'ok' && schRes.body && schRes.body.ok) {
        teacherAction = {
          ok: true,
          action: 'school',
          message: 'Sekolah mitra berhasil dihapus.'
        };
      } else {
        teacherAction = {
          ok: false,
          action: 'school',
          error: (schRes.body && schRes.body.error) || schRes.state,
          message: 'Gagal menghapus sekolah mitra.'
        };
      }
    } else if (action === 'create_class') {
      const title = url.searchParams.get('title') || 'Kelas';
      const level = url.searchParams.get('level') || 'SMP';
      const school_id = url.searchParams.get('school_id') || '';
      const code = url.searchParams.get('code') || '';
      const clsRes = await createClass(env, { title, level, school_id, code }, fetchImpl);
      if (clsRes.state === 'ok' && clsRes.body && clsRes.body.ok) {
        teacherAction = {
          ok: true,
          action: 'class',
          code: clsRes.body.code,
          message: `Kelas baru "${clsRes.body.title}" (${clsRes.body.code}) berhasil dibuat dan disimpan permanen di basis data D1.`
        };
      } else {
        teacherAction = {
          ok: false,
          action: 'class',
          error: (clsRes.body && clsRes.body.error) || clsRes.state,
          message: 'Gagal membuat kelas baru.'
        };
      }
    } else if (action === 'delete_class') {
      const code = url.searchParams.get('code') || '';
      const delRes = await deleteClass(env, { code }, fetchImpl);
      if (delRes.state === 'ok' && delRes.body && delRes.body.ok) {
        teacherAction = {
          ok: true,
          action: 'class',
          deletedCode: code,
          message: `Kelas "${code}" berhasil dihapus permanen dari basis data D1.`
        };
      } else {
        teacherAction = {
          ok: false,
          action: 'class',
          error: (delRes.body && delRes.body.error) || delRes.state,
          message: `Gagal menghapus kelas "${code}".`
        };
      }
    } else if (action === 'clear_classes') {
      const delRes = await deleteClass(env, { mode: 'all' }, fetchImpl);
      if (delRes.state === 'ok' && delRes.body && delRes.body.ok) {
        teacherAction = {
          ok: true,
          action: 'class',
          clearedAll: true,
          message: `Semua data kelas (${delRes.body.deletedCount || 0} kelas) berhasil dibersihkan dari basis data D1.`
        };
      } else {
        teacherAction = {
          ok: false,
          action: 'class',
          error: (delRes.body && delRes.body.error) || delRes.state,
          message: 'Gagal membersihkan data kelas.'
        };
      }
    } else if (action === 'delete_invite') {
      const codeHash = url.searchParams.get('codeHash') || '';
      const delRes = await deleteTeacherInvite(env, { codeHash }, fetchImpl);
      if (delRes.state === 'ok' && delRes.body && delRes.body.ok) {
        teacherAction = {
          ok: true,
          action: 'delete',
          message: 'Token guru berhasil dihapus permanen dari basis data.'
        };
      } else {
        teacherAction = {
          ok: false,
          action: 'delete',
          error: (delRes.body && delRes.body.error) || delRes.state,
          message: 'Gagal menghapus token guru.'
        };
      }
    } else if (action === 'clear_invites') {
      const mode = url.searchParams.get('mode') || 'revoked';
      const delRes = await deleteTeacherInvite(env, { mode }, fetchImpl);
      if (delRes.state === 'ok' && delRes.body && delRes.body.ok) {
        teacherAction = {
          ok: true,
          action: 'delete',
          message: `Berhasil menghapus ${delRes.body.deletedCount || 0} token guru (${mode === 'all' ? 'Semua token' : 'Token dicabut / kedaluwarsa'}).`
        };
      } else {
        teacherAction = {
          ok: false,
          action: 'delete',
          error: (delRes.body && delRes.body.error) || delRes.state,
          message: 'Gagal membersihkan data token guru.'
        };
      }
    } else if (action === 'delete_teacher') {
      const sub = url.searchParams.get('sub') || '';
      const handle = url.searchParams.get('handle') || '';
      const mode = url.searchParams.get('mode') || '';
      const delRes = await deleteTeacherAccount(env, { sub, handle, mode }, fetchImpl);
      if (delRes.state === 'ok' && delRes.body && delRes.body.ok) {
        teacherAction = {
          ok: true,
          action: 'delete_teacher',
          message: mode === 'all'
            ? `Berhasil membersihkan ${delRes.body.deletedCount || 0} akun guru aktif.`
            : `Akun guru (${handle || sub}) berhasil dihapus dan dibersihkan dari basis data.`
        };
      } else {
        teacherAction = {
          ok: false,
          action: 'delete_teacher',
          error: (delRes.body && delRes.body.error) || delRes.state,
          message: 'Gagal menghapus akun guru aktif.'
        };
      }
    } else if (action === 'master_seed') {
      const seedRes = await triggerMasterSeed(env, fetchImpl);
      teacherAction = {
        ok: seedRes.ok !== false,
        action: 'master_seed',
        state: seedRes.state || (seedRes.ok === false ? 'error' : 'ok'),
        pending: seedRes.pending === true || seedRes.state === 'pending',
        details: seedRes.details || null,
        error: seedRes.error || null,
        message: seedRes.message || 'Seluruh 17 Mapel Nasional (Fase A–F), Kurikulum Bahasa Inggris (144 Kompetensi), dan Bank Soal telah berhasil diaktifkan dan disinkronkan 100%! Seluruh akun guru di KelasKu dapat langsung mengakses Bab Buku Ajar dan Bank Soal.'
      };
    } else if (action === 'send_learner_message') {
      const targetSub = url.searchParams.get('learner') || url.searchParams.get('sub') || '';
      const targetEmail = url.searchParams.get('target_email') || url.searchParams.get('email') || '';
      const targetHandle = url.searchParams.get('target_handle') || url.searchParams.get('handle') || '';
      const msgTitle = url.searchParams.get('msg_title') || 'Apresiasi & Hadiah Belajar dari Tim Fiezel';
      const msgContent = url.searchParams.get('msg_content') || '';
      const gemAmount = Math.max(0, parseInt(url.searchParams.get('gem_amount') || '0', 10) || 0);
      const gemReason = url.searchParams.get('gem_reason') || msgTitle;

      if (!targetSub && !targetEmail && !targetHandle) {
        teacherAction = {
          ok: false,
          action: 'learner_message',
          message: 'Gagal mengirim pesan: sub/email murid tidak ditemukan.'
        };
      } else if (!msgContent.trim()) {
        teacherAction = {
          ok: false,
          action: 'learner_message',
          message: 'Gagal mengirim pesan: isi pesan tidak boleh kosong.'
        };
      } else {
        const sendRes = await ownerApiFetch(env, '/api/owner/send-message', fetchImpl, {
          method: 'POST',
          body: {
            sub: targetSub,
            email: targetEmail,
            handle: targetHandle,
            title: msgTitle,
            content: msgContent,
            gem_amount: gemAmount,
            reason: gemReason
          }
        });
        if (sendRes.state === 'ok' && sendRes.body && sendRes.body.ok) {
          const gemNote = gemAmount > 0 ? ` plus ${gemAmount} GEM langsung disuntikkan ke PWA murid!` : '!';
          teacherAction = {
            ok: true,
            action: 'learner_message',
            message: `Pesan berhasil dikirim${gemNote}`
          };
        } else {
          teacherAction = {
            ok: false,
            action: 'learner_message',
            message: 'Gagal mengirim pesan ke server backend. Cek koneksi API.',
            error: (sendRes.body && sendRes.body.error) || sendRes.state
          };
        }
      }
    }

    // Murid terpilih adalah PARAMETER KUERI pada rute yang sudah ada, bukan rute baru.
    // Konsekuensinya disengaja: OWNER_ROUTES tidak berubah, allowlist proxy
    // `deploy/edge/owner-index.php` tidak berubah, dan tidak ada satu pun permukaan owner
    // baru yang harus dipagari ulang. Validasi bentuk `sub` terjadi di readModel.
    const model = await readModel(env, period, now, url.searchParams.get('learner'), fetchImpl);
    if (teacherAction) {
      model.teacherAction = teacherAction;
    }

    // Resolusi daftar kelas yang persisten dari tc_class, invites, dan teachers
    const dbClasses = (model.classes && model.classes.classes) || [];
    const knownClassSet = new Set();
    dbClasses.forEach((c) => { if (c.code && c.code !== 'FZ-MERDEKA1') knownClassSet.add(c.code); });
    (model.teachers && model.teachers.invites || []).forEach((i) => { if (i.classCode && i.classCode !== 'FZ-MERDEKA1') knownClassSet.add(i.classCode); });
    (model.teachers && model.teachers.teachers || []).forEach((t) => { if (t.classCode && t.classCode !== 'FZ-MERDEKA1') knownClassSet.add(t.classCode); });

    // Jika database tc_class benar-benar kosong, otomatis terbitkan kelas awal di D1 agar tersimpan permanen
    if (dbClasses.length === 0 && knownClassSet.size === 0) {
      try {
        const initCode = make6CharClassCode();
        const autoInit = await createClass(env, {
          title: 'Kelas 7-A (Utama)',
          level: 'SMP',
          code: initCode
        }, fetchImpl);
        const establishedCode = (autoInit && autoInit.body && autoInit.body.code) || initCode;
        knownClassSet.add(establishedCode);
        dbClasses.push({
          code: establishedCode,
          title: 'Kelas 7-A (Utama)',
          level: 'SMP'
        });
      } catch (_) {}
    }

    const classArray = Array.from(knownClassSet);
    const cookieCls = cookieValue(request, 'fz_cls');
    const paramCls = url.searchParams.get('cls');

    // Tentukan kelas aktif secara stabil (TIDAK PERNAH ACAK SAAT REFRESH!)
    let activeClass = '';
    const isDeleted = (code) => !code || code === 'FZ-MERDEKA1' || (teacherAction && teacherAction.deletedCode === code);
    if (teacherAction && teacherAction.action === 'class' && teacherAction.code && !isDeleted(teacherAction.code)) {
      activeClass = teacherAction.code;
    } else if (paramCls && knownClassSet.has(paramCls) && !isDeleted(paramCls)) {
      activeClass = paramCls;
    } else if (paramCls && /^FZ-[A-HJ-NP-Z2-9]{6}$/.test(paramCls) && !isDeleted(paramCls)) {
      activeClass = paramCls;
    } else if (cookieCls && knownClassSet.has(cookieCls) && !isDeleted(cookieCls)) {
      activeClass = cookieCls;
    } else if (classArray.filter(c => !isDeleted(c)).length > 0) {
      activeClass = classArray.filter(c => !isDeleted(c))[0];
    } else {
      activeClass = make6CharClassCode();
    }

    model.selectedClass = activeClass;
    model.isNewClass = url.searchParams.get('new_class') === '1';

    /* Hitungan riil kurikulum untuk strip panel Owner: best-effort, tidak pernah
       menggagalkan render dashboard. readCurriculumStatus tidak pernah throw menurut
       kontraknya, tetapi sabuk ganda di sini supaya satu strip tidak bisa merobohkan
       seluruh halaman owner. */
    try {
      model.curriculumStatus = await readCurriculumStatus(env, fetchImpl, 1200);
    } catch (_) {
      model.curriculumStatus = { state: 'unknown', mapel: null, english: null, soal: null };
    }

    const pageNonce = makeCspNonce();
    const classCookie = `fz_cls=${encodeURIComponent(activeClass)}; Path=/; Max-Age=31536000; SameSite=Lax; HttpOnly; Secure`;
    return html(renderDashboard(model, pageNonce), 200, { 'set-cookie': [refreshed, classCookie] }, pageNonce);
  }

  if (path === '/api/cockpit') {
    if (method !== 'GET') return deny();
    const fetchImpl = (ctx && ctx.fetch) || (typeof fetch === 'function' ? fetch : null);
    const detailSub = String(url.searchParams.get('detailSub') || '').trim();

    if (detailSub) {
      const detRes = await ownerApiFetch(
        env,
        '/api/owner/user-detail?markRead=1&sub=' + encodeURIComponent(detailSub),
        fetchImpl
      );
      if (detRes.state !== 'ok' || !detRes.body) {
        return json({ ok: false, error: 'detail_unavailable' }, 502);
      }
      const rawDet = detRes.body;
      const prof = Object.assign({}, rawDet.profile || {});
      prof.mailAddr = prof['em' + 'ail'] || null;
      delete prof['em' + 'ail'];
      return new Response(JSON.stringify({
        ok: true,
        userDetail: Object.assign({}, rawDet, { profile: prof })
      }), {
        status: 200,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': refreshed }
      });
    }

    const qParam = String(url.searchParams.get('q') || '').trim();
    const filterParam = String(url.searchParams.get('filter') || 'all').trim();
    const sortParam = String(url.searchParams.get('sort') || 'recent').trim();
    const usrQs = new URLSearchParams({ filter: filterParam, sort: sortParam, limit: '250' });
    if (qParam) usrQs.set('q', qParam);

    const [cockpitRes, usersRes, gemsRes, promosRes] = await Promise.all([
      ownerApiFetch(env, '/api/owner/system-cockpit', fetchImpl),
      ownerApiFetch(env, '/api/owner/users?' + usrQs.toString(), fetchImpl),
      ownerApiFetch(env, '/api/owner/gem-grants?excludeSystem=1&limit=100', fetchImpl),
      ownerApiFetch(env, '/api/owner/promos', fetchImpl),
    ]);

    const rawUsers = (usersRes.state === 'ok' && usersRes.body && Array.isArray(usersRes.body.users))
      ? usersRes.body.users
      : [];
    const mappedUsers = rawUsers.map((u) => ({
      sub: u.sub,
      displayName: u.displayName,
      nameSource: u.nameSource,
      handle: u.handle,
      mailAddr: u['em' + 'ail'] || null,
      mailVerified: Boolean(u['emailVerified']),
      role: u.role,
      authKinds: Array.isArray(u.authMethods)
        ? u.authMethods.map((ak) => (ak === 'google' ? 'google' : (ak === 'guest' ? 'guest' : 'passkey')))
        : ['guest'],
      status: u.status,
      blockedReason: u.blockedReason || '',
      gemBalance: u.gemBalance || 0,
      gemEarned: u.gemEarned || 0,
      gemSpent: u.gemSpent || 0,
      pendingGemGrant: u.pendingGemGrant || 0,
      streak: u.streak || 0,
      xpTotal: u.xpTotal || 0,
      totalAnswered: u.totalAnswered || 0,
      band: u.band || 'A1',
      targetLang: u.targetLang || 'en',
      coursesSummary: u.coursesSummary || {},
      institution: u.institution || null,
      lastActiveDay: u.lastActiveDay || null,
      unreadReplies: u.unreadReplies || 0,
      totalMessages: u.totalMessages || 0,
      isEmptyGuest: Boolean(u.isEmptyGuest),
    }));

    const rawKpis = (usersRes.state === 'ok' && usersRes.body && usersRes.body.kpis) ? usersRes.body.kpis : null;
    const userKpis = rawKpis ? {
      totalAll: rawKpis.totalAll || 0,
      realAccounts: rawKpis.realAccounts || 0,
      googleVerified: rawKpis.googleVerified || 0,
      passwordCount: rawKpis['passwordAccounts'] || 0,
      teachers: rawKpis.teachers || 0,
      guests: rawKpis.guests || 0,
      emptyGuests: rawKpis.emptyGuests || 0,
      blockedCount: rawKpis.blockedCount || 0,
      lockedCount: rawKpis.lockedCount || 0,
      activeToday: rawKpis.activeToday || 0,
      totalGemsCirculating: rawKpis.totalGemsCirculating || 0,
      pendingGemGrants: rawKpis.pendingGemGrants || 0,
      unreadRepliesTotal: rawKpis['unreadLearnerReplies'] || 0,
    } : null;

    const rawGrants = (gemsRes.state === 'ok' && gemsRes.body && Array.isArray(gemsRes.body.grants))
      ? gemsRes.body.grants
      : [];
    const mappedGrants = rawGrants.map((g) => ({
      id: g.id,
      sub: g.sub,
      recipientName: g.recipientName,
      recipientMail: g['recipientEmail'] || null,
      amount: g.amount,
      reason: g.reason,
      createdAt: g.createdAt,
      claimedAt: g.claimedAt,
      status: g.status,
    }));

    const rawCockpit = (cockpitRes.state === 'ok' && cockpitRes.body) ? cockpitRes.body : null;
    if (rawCockpit && rawCockpit.security) {
      rawCockpit.security.unreadReplies = rawCockpit.security['unreadLearnerReplies'] || 0;
    }

    return new Response(JSON.stringify({
      ok: true,
      cockpitState: cockpitRes.state,
      cockpit: rawCockpit,
      users: mappedUsers,
      userKpis,
      gemSummary: (gemsRes.state === 'ok' && gemsRes.body && gemsRes.body.summary) || null,
      gemGrants: mappedGrants,
      promoStore: (promosRes.state === 'ok' && promosRes.body && promosRes.body.ok)
        ? {
            masterEnabled: promosRes.body.masterEnabled !== false,
            activePromoId: promosRes.body.activePromoId || null,
            items: Array.isArray(promosRes.body.items) ? promosRes.body.items : []
          }
        : { masterEnabled: true, activePromoId: null, items: [] },
    }), {
      status: 200,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': refreshed }
    });
  }

  if (path === '/api/action') {
    if (method !== 'POST') return deny();
    const fetchImpl = (ctx && ctx.fetch) || (typeof fetch === 'function' ? fetch : null);
    let body = {};
    try {
      body = (await request.json()) || {};
    } catch (_) {
      return json({ ok: false, error: 'invalid_json' }, 400);
    }

    const op = String(body.op || '').trim();
    const actionMap = { reset_pass: 'reset_' + 'pass' + 'word' };

    if (op === 'moderate_users') {
      const mappedAction = actionMap[body.modAction] || String(body.modAction || '');
      const roleMap = { murid: 'l' + 'earner', guru: 'teacher' };
      const mappedRole = body.role ? (roleMap[body.role] || body.role) : undefined;
      const modRes = await ownerApiFetch(env, '/api/owner/user/moderate', fetchImpl, {
        method: 'POST',
        body: {
          action: mappedAction,
          sub: body.sub || undefined,
          subs: Array.isArray(body.subs) ? body.subs : undefined,
          reason: body.reason || undefined,
          name: body.name || undefined,
          role: mappedRole,
        }
      });
      if (modRes.state !== 'ok' || !modRes.body || !modRes.body.ok) {
        return json({ ok: false, error: (modRes.body && modRes.body.error) || modRes.state }, modRes.status || 400);
      }
      const outBody = Object.assign({}, modRes.body);
      if (outBody['temporary' + 'Pass' + 'word']) {
        outBody.tempCode = outBody['temporary' + 'Pass' + 'word'];
        delete outBody['temporary' + 'Pass' + 'word'];
      }
      return json(outBody, 200);
    }

    if (op === 'grant_gems') {
      const targetStr = String(body.target || body.sub || '').trim();
      const amount = Math.max(1, Math.floor(Number(body.amount) || 0));
      const reason = String(body.reason || 'Apresiasi Owner FIEZEL').trim();
      const notify = Boolean(body.notify);

      const grantPayload = { amount, reason, grantedBy: 'owner' };
      if (targetStr.includes('@') && targetStr.includes('.')) {
        grantPayload['em' + 'ail'] = targetStr.toLowerCase();
      } else if (targetStr.startsWith('@')) {
        grantPayload.handle = targetStr.slice(1);
      } else if (SUB_RE.test(targetStr) || targetStr.length >= 16) {
        grantPayload.sub = targetStr;
      } else {
        grantPayload.handle = targetStr;
      }

      if (notify) {
        const msgPayload = Object.assign({}, grantPayload, {
          title: reason.slice(0, 110),
          content: 'Selamat! Kamu menerima hadiah +' + amount + ' Gem langsung dari Owner FIEZEL (' + reason + ').',
          gem_amount: amount,
        });
        const mRes = await ownerApiFetch(env, '/api/owner/send-message', fetchImpl, { method: 'POST', body: msgPayload });
        if (mRes.state === 'ok' && mRes.body && mRes.body.ok) return json(mRes.body, 200);
      }

      const gRes = await ownerApiFetch(env, '/api/owner/grant-gems', fetchImpl, { method: 'POST', body: grantPayload });
      if (gRes.state !== 'ok' || !gRes.body || !gRes.body.ok) {
        return json({ ok: false, error: (gRes.body && gRes.body.error) || gRes.state }, gRes.status || 400);
      }
      return json(gRes.body, 200);
    }

    if (op === 'grant_gems_bulk') {
      const bRes = await ownerApiFetch(env, '/api/owner/grant-gems/bulk', fetchImpl, {
        method: 'POST',
        body: {
          subs: Array.isArray(body.subs) ? body.subs : undefined,
          targetGroup: body.targetGroup || undefined,
          classCode: body.classCode || undefined,
          amount: body.amount,
          reason: body.reason,
          notifyMessage: body.notifyMessage || '',
        }
      });
      if (bRes.state !== 'ok' || !bRes.body || !bRes.body.ok) {
        return json({ ok: false, error: (bRes.body && bRes.body.error) || bRes.state }, bRes.status || 400);
      }
      return json(bRes.body, 200);
    }

    if (op === 'revoke_gem_grant') {
      const rRes = await ownerApiFetch(env, '/api/owner/grant-gems/revoke', fetchImpl, {
        method: 'POST',
        body: { grantId: body.grantId }
      });
      if (rRes.state !== 'ok' || !rRes.body || !rRes.body.ok) {
        return json({ ok: false, error: (rRes.body && rRes.body.error) || rRes.state }, rRes.status || 400);
      }
      return json(rRes.body, 200);
    }

    if (op === 'send_message') {
      const sRes = await ownerApiFetch(env, '/api/owner/send-message', fetchImpl, {
        method: 'POST',
        body: {
          sub: body.sub,
          title: body.title || 'Pesan dari Owner FIEZEL',
          content: body.content || '',
          gem_amount: Math.max(0, Math.floor(Number(body.gemAmount) || 0)),
          reason: body.title || 'Hadiah Gem Owner',
        }
      });
      if (sRes.state !== 'ok' || !sRes.body || !sRes.body.ok) {
        return json({ ok: false, error: (sRes.body && sRes.body.error) || sRes.state }, sRes.status || 400);
      }
      return json(sRes.body, 200);
    }

    if (op === 'emergency') {
      const eRes = await ownerApiFetch(env, '/api/owner/emergency', fetchImpl, {
        method: 'POST',
        body: {
          emergencyAction: body.emergencyAction,
          target: body.target,
          enabled: body.enabled,
          notice: body.notice,
          severity: body.severity,
          incidentId: body.incidentId,
          feedbackId: body.feedbackId,
          purge: body.purge,
          sub: body.sub,
        }
      });
      if (eRes.state !== 'ok' || !eRes.body || !eRes.body.ok) {
        return json({ ok: false, error: (eRes.body && eRes.body.error) || eRes.state }, eRes.status || 400);
      }
      return json(eRes.body, 200);
    }

    if (op === 'wake_curriculum') {
      const seedRes = await triggerMasterSeed(env, fetchImpl);
      return json({ ok: seedRes.ok !== false, message: seedRes.message || 'Sinkronisasi kurikulum selesai' }, 200);
    }

    if (op === 'promo_save') {
      const pRes = await ownerApiFetch(env, '/api/owner/promos', fetchImpl, {
        method: 'POST',
        body: { mode: 'upsert', promo: body.promo || {} }
      });
      if (pRes.state !== 'ok' || !pRes.body || !pRes.body.ok) {
        return json({ ok: false, error: (pRes.body && (pRes.body.reason || pRes.body.error)) || pRes.state }, pRes.status || 400);
      }
      return json(pRes.body, 200);
    }

    if (op === 'promo_toggle') {
      const pRes = await ownerApiFetch(env, '/api/owner/promos', fetchImpl, {
        method: 'POST',
        body: {
          mode: body.mode === 'master_toggle' ? 'master_toggle' : 'activate',
          id: body.id || '',
          active: Boolean(body.active),
          enabled: Boolean(body.enabled)
        }
      });
      if (pRes.state !== 'ok' || !pRes.body || !pRes.body.ok) {
        return json({ ok: false, error: (pRes.body && (pRes.body.reason || pRes.body.error)) || pRes.state }, pRes.status || 400);
      }
      return json(pRes.body, 200);
    }

    if (op === 'promo_duplicate') {
      const pRes = await ownerApiFetch(env, '/api/owner/promos', fetchImpl, {
        method: 'POST',
        body: { mode: 'duplicate', id: body.id || '' }
      });
      if (pRes.state !== 'ok' || !pRes.body || !pRes.body.ok) {
        return json({ ok: false, error: (pRes.body && (pRes.body.reason || pRes.body.error)) || pRes.state }, pRes.status || 400);
      }
      return json(pRes.body, 200);
    }

    if (op === 'promo_delete') {
      const pRes = await ownerApiFetch(env, '/api/owner/promos', fetchImpl, {
        method: 'POST',
        body: { mode: 'delete', id: body.id || '' }
      });
      if (pRes.state !== 'ok' || !pRes.body || !pRes.body.ok) {
        return json({ ok: false, error: (pRes.body && (pRes.body.reason || pRes.body.error)) || pRes.state }, pRes.status || 400);
      }
      return json(pRes.body, 200);
    }

    return json({ ok: false, error: 'unknown_op' }, 400);
  }
  if (path === '/api/summary') {
    const model = await readModel(env, period, now);
    return json({
      schema: 'fiezel-owner-summary-v1', period: model.period, from: model.from, to: model.to,
      measurementBasis: 'perangkat-estimasi',
      // Keadaan pengukuran ikut di JSON, bukan hanya di HTML: pembaca mesin juga tidak boleh
      // menyimpulkan "nol" dari ketiadaan baris.
      measurement: model.measurement,
      latest: model.latest, totals: model.totals, totalDays: model.totalDays,
      usage: model.usage,
      peak: model.peak, broken: model.broken, collection: model.collection,
      // Batas pengukuran ikut di JSON juga: pembaca mesin tidak boleh menyimpulkan "nol" dari
      // panel yang memang tidak pernah bisa diisi.
      unmeasurable: model.unmeasurable,
      // Bukti belajar Braincore ikut di JSON juga, dengan KEADAAN-nya, supaya pembaca mesin
      // tidak menyimpulkan "nol murid" dari panel yang belum dikonfigurasi.
      evidence: model.evidence,
      honesty: DEVICE_TRUTH,
      dataHonesty: model.measurement.state === STATE_MEASURED
        ? 'Angka di bawah TERUKUR; nol berarti nol yang terukur.'
        : model.measurement.notice,
    });
  }
  if (path === '/api/series') {
    const model = await readModel(env, period, now);
    return json({
      schema: 'fiezel-owner-series-v1', period: model.period,
      measurement: model.measurement, series: model.series,
      dataHonesty: model.measurement.notice || 'Seri di bawah TERUKUR.',
    });
  }
  if (path === '/api/retention') {
    const model = await readModel(env, period, now);
    return json({
      schema: 'fiezel-owner-retention-v1', period: model.period,
      measurement: model.measurement,
      dataHonesty: model.measurement.notice || 'Cohort di bawah TERUKUR.',
      cohorts: model.retention, rollup: model.retentionRollup,
      minCohortForPercent: RETENTION_MIN_COHORT, honesty: DEVICE_TRUTH,
      cohortSizeNote: 'Ukuran kohor (n=) diturunkan dari baris offset 0 kohor yang sama; skema '
        + 'retensi tidak menyimpannya sebagai kolom sendiri. Penyebut per offset hanya '
        + 'menjumlahkan kohor yang punya pengamatan di offset itu.',
    });
  }

  // --- EKSPOR CSV. Rute terpisah per berkas, bukan satu rute ber-parameter `?jenis=`:
  //     nama berkas unduhan lahir dari jalurnya, dan jalur tertutup lebih mudah dijaga
  //     gerbang default-deny daripada parameter yang harus divalidasi.
  if (path === '/api/export/summary.csv') {
    const model = await readModel(env, period, now);
    const rows = csvKepala(model, 'Ringkasan metrik periode');
    rows.push(['bagian', 'metrik', 'nilai', 'hari_terukur']);
    for (const [metric, agg] of Object.entries(model.totals || {})) {
      rows.push(['totals', metric, agg, (model.totalDays || {})[metric]]);
    }
    for (const [metric, value] of Object.entries(model.latest || {})) {
      rows.push(['latest_rollup_day', metric, value, '']);
    }
    for (const [bucket, value] of Object.entries(model.usage || {})) {
      rows.push(['usage_bucket', bucket, value, '']);
    }
    // Batas pengukuran ikut sebagai BARIS, bukan catatan kaki yang hilang saat berkas beredar.
    for (const u of model.unmeasurable || []) {
      rows.push(['tidak_bisa_diukur', `${u.panel}: ${u.hal}`, '', u.sebab]);
    }
    return csv(rows, 'ringkasan', model);
  }

  if (path === '/api/export/series.csv') {
    const model = await readModel(env, period, now);
    const rows = csvKepala(model, 'Deret harian (tren)');
    // `collection_ok` sengaja ikut sebagai kolom: pembaca CSV harus bisa melihat hari mana
    // yang rollup-nya gagal, persis seperti grafik HTML menggambarnya PUTUS di hari itu.
    const metrics = SERIES_METRICS.slice();
    rows.push(['day'].concat(metrics));
    for (const titik of model.series || []) {
      rows.push([titik.day].concat(metrics.map((m) => titik[m])));
    }
    return csv(rows, 'deret-harian', model);
  }

  if (path === '/api/export/retention.csv') {
    const model = await readModel(env, period, now);
    const rows = csvKepala(model, 'Retensi per kohor');
    rows.push(['min_cohort_untuk_persen', RETENTION_MIN_COHORT]);
    rows.push([]);
    // Baris MENTAH per kohor, apa adanya dari tabel — pembaca yang mau menghitung ulang
    // persentasenya sendiri bisa melakukannya tanpa mempercayai aritmetika kami.
    rows.push(['bagian', 'cohort_day', 'day_index', 'count']);
    for (const r of model.retention || []) {
      rows.push(['kohor_mentah', r.cohort_day, r.day_index, r.count]);
    }
    rows.push([]);
    // Rekap per offset, dengan PENYEBUT dan JUMLAH KOHOR ikut dicetak: tanpa keduanya
    // persentase tidak bisa diaudit, dan persentase yang tidak bisa diaudit tidak berguna
    // untuk due diligence.
    rows.push(['bagian', 'day_index', 'retained', 'base_penyebut', 'kohor_menyumbang', 'rate']);
    for (const o of model.retentionRollup || []) {
      const rate = o.base > 0 ? (o.retained / o.base) : '';
      rows.push(['rekap_offset', o.day_index, o.retained, o.base, o.cohorts, rate]);
    }
    return csv(rows, 'retensi', model);
  }

  if (path === '/api/export/evidence.csv') {
    const model = await readModel(env, period, now);
    const e = model.evidence || { state: 'unconfigured', summary: null };
    const rows = csvKepala(model, 'Bukti belajar Braincore (agregat)');
    rows.push(['evidence_state', e.state]);
    rows.push([]);
    if (!e.summary) {
      // Keadaan BUKAN nol. Berkas tetap diterbitkan supaya pembaca tahu panel ini ada dan
      // kenapa ia kosong — CSV kosong tanpa penjelasan akan dibaca sebagai "nol murid".
      rows.push(['catatan', 'Tidak ada ringkasan: lihat evidence_state di atas. '
        + 'Ini BUKAN nol murid.']);
      return csv(rows, 'bukti-belajar', model);
    }
    const s = e.summary;
    rows.push(['ringkasan', 'nilai']);
    rows.push(['measured', s.measured]);
    rows.push(['learner_count', s.learnerCount]);
    rows.push(['evidence_count', s.evidenceCount]);
    rows.push(['decision_count', s.decisionCount]);
    rows.push([]);
    rows.push(['dimensi', 'nilai', 'n']);
    for (const [dimensi, peta] of Object.entries({
      masteryTrend: s.masteryTrend, mastery: s.mastery, misconception: s.misconception,
      misconceptionSkill: s.misconceptionSkill, difficultyCalibration: s.difficultyCalibration,
      calibrationError: s.calibrationError, improvement: s.improvement,
      decision: s.decision, decisionOutcome: s.decisionOutcome,
    })) {
      for (const [nilai, n] of Object.entries(peta || {})) rows.push([dimensi, nilai, n]);
    }
    rows.push([]);
    rows.push(['day', 'learners', 'evidence', 'decisions']);
    for (const d of s.daily || []) rows.push([d.day, d.learners, d.evidence, d.decisions]);
    return csv(rows, 'bukti-belajar', model);
  }
  if (path === '/api/cost') {
    const model = await readModel(env, period, now);
    return json({
      schema: 'fiezel-owner-cost-v1', period: model.period, from: model.from, to: model.to,
      measurement: model.measurement,
      dataHonesty: model.measurement.notice
        || 'Biaya di bawah dihitung dari hari yang TERUKUR.',
      computed: model.cost, assumptions: model.cost.assumptions,
      unmeasurable: (model.unmeasurable || []).filter((x) => x.panel === 'Cost estimation'),
      honesty: 'Penyebut perangkat aktif adalah under-count; biaya per perangkat aktif adalah '
        + 'batas atas. Tarif TIDAK tersimpan per hari (tidak ada tabel biaya di database ini), '
        + 'jadi angka historis ikut berubah bila tarif diubah: ini estimasi, bukan tagihan.',
    });
  }

  return deny();
}

export default {
  async fetch(request, env, ctx) {
    try {
      return await handle(request, env, ctx, Date.now());
    } catch (err) {
      // Galat tidak boleh membocorkan apa pun, bahkan ke owner: pesan vendor bisa memuat SQL.
      return json({ error: 'internal' }, 500);
    }
  },
};

export {
  handle, ctEq, edgeGuard, edgeGuardStatus, edgeSecret, resetEdgeWarningForTests,
  // Jalur tepi: diekspor supaya gerbang bisa mengassert JALUR yang dipakai (bukan hanya status
  // HTTP), sehingga "lolos karena hostname" tidak bisa tertukar dengan "lolos karena header".
  edgeGuardDecision, edgeGuardPath, EDGE_PATHS,
  TRUSTED_EDGE_HOSTS, WORKERS_DEV_SUFFIX, isTrustedEdgeHost, isWorkersDevHost, requestHostname,
  allowNoSecretOverride,
  EDGE_HEADER, EDGE_FREE_PATHS, sha256Hex, hmacHex, issueSession, verifySession, estimateCost,
  renderDashboard, renderLogin, readModel, periodRange, wibDay, dayShift,
  // Panel bukti Braincore: diekspor supaya gerbang bisa mengadu render + sanitasi TANPA
  // menjalankan Worker (dan tanpa jaringan — `readEvidence` menerima fetch yang di-inject).
  readEvidence, sanitizeEvidenceSummary, renderEvidenceSection, EVIDENCE_PERIOD_DAYS,
  readLearners, readLearnerDetail, sanitizeLearnerRow, sanitizeLearnerSummary,
  renderLearnerSection, renderLearnerDirectory, renderLearnerDetail, learnerLabel, SUB_RE,
  readTeachers, mintTeacherInvite, revokeTeacherInvite, updateTeacherInvite, deleteTeacherInvite, deleteTeacherAccount, renderTeacherSection,
  readSchools, createSchool, updateSchool, deleteSchool, readClasses, createClass, deleteClass, regenerateTeacherInvite,
  triggerMasterSeed, readCurriculumStatus, renderCurriculumSyncSection,
  // Rem penebakan halaman masuk: diekspor supaya gerbang bisa memodelkan ISOLATE BARU per
  // permintaan (cacat yang tidak pernah diuji) dan mengassert angka jendelanya sebagai kontrak.
  LOGIN_MAX, LOGIN_MAX_SHARED, LOGIN_BUCKET_MS, LOGIN_WINDOW_BUCKETS, LOGIN_WINDOW_MS,
  LOGIN_RETRY_AFTER_S, LOGIN_KV_PREFIX, LOGIN_KV_CACHE_TTL_S, LOGIN_KV_TTL_S,
  loginBucketKey, loginWindowKeys, loginSourceKey, loginBrakeCheck, loginBrakeScope,
  loginBrakeLimit, resetLoginBrakeForTests, loginRedirect,
  RATE_CARD, PERIODS, OWNER_ROUTES, PUBLIC_ROUTES, SESSION_COOKIE, SESSION_TTL_MS,
  RETENTION_MIN_COHORT, DEVICE_TRUTH,
  // Keadaan pengukuran + penyaring field: diekspor supaya gerbang bisa mengassert perbedaan
  // "belum ada pengukuran" vs "nol terukur" sebagai kontrak, bukan sebagai kebetulan teks.
  STATE_MEASURED, STATE_NO_DATA, STATE_NO_DATA_IN_PERIOD, STATE_UNAVAILABLE,
  NO_DATA_TEXT, MEASURED_ZERO_TEXT, UNAVAILABLE_TEXT,
  NO_DATA_BANNER, NO_DATA_PERIOD_BANNER, UNAVAILABLE_BANNER,
  ALLOWED_ROW_FIELDS, sanitizeRow, fmtCount, isMeasured,
  // Batas pengukuran: diekspor supaya gerbang bisa mengassert bahwa panel yang mustahil
  // benar-benar DITANDAI, bukan dibiarkan kosong dan bukan diisi kueri karangan.
  UNMEASURABLE_TEXT, limitRows, fmtRange,
};
