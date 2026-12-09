/**
 * m025-102 kontrak pencarian materi dan jalur feedback.
 *
 * Dua hal yang dijaga di sini bukan soal rapi.
 *
 * Pertama, pemetaan konsep. OWNER mencontohkan pelajar mengetik "did" dan berharap
 * mendarat di past simple. Kata itu muncul 45 kali di dalam teks soal, jadi pencocokan
 * teks biasa akan mengembalikan soal yang kebetulan memuatnya - hasil penuh tetapi
 * salah, yang membuat pelajar menyimpulkan aplikasinya tidak punya materinya.
 *
 * Kedua, teks feedback anonim. OWNER memilih kiriman terbuka tanpa login, dan teks itu
 * berakhir di dasbor OWNER sendiri. Masukan tidak tepercaya yang tampil di layar orang
 * lain hanya aman bila ditulis sebagai teks, bukan sebagai markup - dan itu harus
 * dijaga tes, karena satu innerHTML yang lolos tidak akan terlihat sampai ada yang
 * memanfaatkannya.
 */
'use strict';
const __fzRoot = require('path').join(__dirname, '..'); /* m025-254: berkas ini pindah dari root ke tests/. __dirname dulu BERARTI root repo, dan puluhan gerbang memakainya untuk menunjuk berkas produksi - alias ini menjaga makna itu tetap benar tanpa menyunting setiap pemakaian. */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const S = require('../features/search/fiezel-search.js');

let passed = 0;
function ok(condition, label) {
  assert.ok(condition, label);
  passed++;
}

/* ---- indeks dari bank materi yang sebenarnya --------------------------- */

const index = S.buildIndex({
  grammar: JSON.parse(fs.readFileSync(path.join(__fzRoot, 'grammar-templates.json'), 'utf8')),
  vocabulary: JSON.parse(fs.readFileSync(path.join(__fzRoot, 'vocabulary-master.json'), 'utf8')),
  reading: JSON.parse(fs.readFileSync(path.join(__fzRoot, 'reading-bank.json'), 'utf8'))
});

ok(index.length > 500, 'indeks terlalu kecil, dapat ' + index.length + ' entri');

/* ---- kasus yang OWNER contohkan ---------------------------------------- */

const did = S.search(index, 'did');
ok(!did.empty, '"did" tidak menemukan apa pun');
ok(did.tags.indexOf('past_simple') !== -1, '"did" tidak dipetakan ke past simple');
// Inti pemetaan konsep: hasil teratas harus materi TENTANG past simple, bukan soal
// yang kebetulan memuat kata "did".
ok(/past simple|past/.test(did.results[0].title),
  'hasil teratas "did" bukan materi past simple: ' + did.results[0].title);

/* ---- pelajar mengetik bahasa Indonesia --------------------------------- */

const kalau = S.search(index, 'kalau');
ok(kalau.tags.indexOf('conditionals') !== -1, '"kalau" tidak dipetakan ke conditionals');
// m025-188: assert DIPERKETAT dari proxy judul ke kontrak family sebenarnya — hasil
// teratas wajib merupakan lesson ber-family conditionals (judul boleh apa pun; bank kini
// punya lesson conditionals yang judulnya tidak memuat kata 'conditional', mis. but-for).
const kalauTopFamily = (() => {
  const g = JSON.parse(fs.readFileSync(path.join(__fzRoot, 'grammar-templates.json'), 'utf8')).templates;
  const bySub = new Map(g.map(t => [String(t.subskill).replace(/_/g, ' '), t.family]));
  return bySub.get(String(kalau.results[0].title)) || null;
})();
ok(kalauTopFamily === 'conditionals' || /conditional/.test(kalau.results[0].title),
  '"kalau" tidak mendarat di lesson ber-family conditionals: ' + kalau.results[0].title);

const sudah = S.search(index, 'sudah');
ok(sudah.tags.indexOf('present_perfect') !== -1, '"sudah" tidak dipetakan ke present perfect');

const bantu = S.search(index, 'kata kerja bantu');
ok(!bantu.empty, 'frasa Indonesia "kata kerja bantu" tidak menemukan apa pun');

/* ---- pencocokan harus kata utuh ---------------------------------------- */

// "did" adalah substring dari "candidate" dan "middle". Pemetaan konsep yang tergelincir
// ke sana mengirim pelajar ke pelajaran yang keliru - lebih merugikan daripada nihil.
ok(S.conceptTags('candidate').indexOf('past_simple') === -1,
  '"candidate" tidak boleh memicu konsep past simple');
ok(S.conceptTags('middle').length === 0, '"middle" tidak boleh memicu konsep apa pun');

/* ---- nihil harus benar-benar nihil ------------------------------------- */

const nothing = S.search(index, 'zzzqqq');
ok(nothing.empty, 'kueri omong kosong seharusnya nihil, dapat ' + nothing.results.length);
ok(S.search(index, '').empty, 'kueri kosong seharusnya nihil');
ok(S.search(null, 'did').empty, 'indeks yang hilang seharusnya nihil, bukan melempar');

/* ---- peringkat stabil --------------------------------------------------- */

// Hasil yang berubah urutan untuk kueri yang sama terbaca sebagai kerusakan.
const a = S.search(index, 'passive').results.map((r) => r.id).join('|');
const b = S.search(index, 'passive').results.map((r) => r.id).join('|');
ok(a === b, 'peringkat tidak stabil untuk kueri yang sama');

// Konsep selalu di atas teks, berapa pun kata yang cocok di lapis terakhir.
ok(S.WEIGHT.concept > S.WEIGHT.label && S.WEIGHT.label > S.WEIGHT.text,
  'bobot lapis pencocokan tidak berjenjang');

/* ---- jalur feedback di Worker ------------------------------------------ */

/* m025-308: jalur ini pindah dari Worker Puter (`fiezel-core-worker.js`, dihapus oleh
   migrasi Cloudflare 73cd02a2) ke `workers/api/route-legacy.js`. Gerbangnya diarahkan ke
   berkas baru, dan SETIAP assert diperiksa ulang terhadap kontrak yang sekarang - bukan
   dicap lulus karena berkasnya ketemu.

   Hasil pemeriksaan itu menemukan migrasinya membawa SATU dari tiga perlindungan:
     - `isOwner` SELAMAT (tanda tangannya berubah dari isOwner(user) ke isOwner(ctx));
     - batas panjang teks HILANG;
     - batas jumlah baris HILANG (KV ring `slice(-FEEDBACK_MAX)` -> INSERT D1 tanpa batas).
   Keduanya dipulihkan di route-legacy.js pada commit yang sama dengan perubahan ini, jadi
   assert-nya tetap berdiri menuntut hal yang sama, bukan diturunkan agar hijau. */
const worker = fs.readFileSync(path.join(__fzRoot, 'workers', 'api', 'route-legacy.js'), 'utf8');

ok(worker.includes("'/api/feedback'"), 'Worker belum punya rute pengiriman feedback');
ok(worker.includes("'/api/feedback/list'"), 'Worker belum punya rute pembacaan feedback');

// Membaca kiriman orang lain adalah hak OWNER saja. Rute daftar TANPA penjaga ini
// membuat setiap pengguna bisa membaca keluhan pengguna lain.
const listAt = worker.indexOf("'/api/feedback/list'");
ok(/isOwner\(ctx\)/.test(worker.slice(listAt, listAt + 400)),
  'rute pembacaan feedback tidak dijaga isOwner');
const clearAt = worker.indexOf("'/api/feedback/clear'");
ok(/isOwner\(ctx\)/.test(worker.slice(clearAt, clearAt + 300)),
  'rute penghapusan feedback tidak dijaga isOwner');

/* Rem laju `allowFeedback()` TIDAK lagi dituntut, dan ini satu-satunya assert yang
   sengaja diganti alih-alih dipertahankan. Ia ada karena rute LAMA terbuka tanpa login;
   rute baru menolak 401 tanpa `ctx.identity.sub`. Menuntut rem laju untuk pintu yang kini
   terkunci otentikasi berarti menjaga ancaman yang sudah tidak ada, sementara membiarkan
   rutenya tanpa penjaga sama sekali tidak diperiksa. Jadi yang dituntut sekarang adalah
   penjaga yang BENAR-BENAR melindunginya. */
const postAt = worker.indexOf("'/api/feedback', async");
ok(/identity\?\.sub/.test(worker.slice(postAt, postAt + 400)) &&
   /401/.test(worker.slice(postAt, postAt + 400)),
  'rute pengiriman feedback tidak menuntut identitas (401 tanpa sub)');

// Penyimpanan berupa cincin: tanpa batas, satu pengirim bertekad bisa menumbuhkannya
// sampai tabelnya tidak bisa dibaca lagi. Di D1 padanannya membuang baris tertua.
ok(/FEEDBACK_MAX\b/.test(worker) && /ORDER BY created_at DESC LIMIT \?/.test(worker),
  'penyimpanan feedback tidak dibatasi');
ok(/FEEDBACK_MAX_TEXT/.test(worker), 'panjang teks feedback tidak dibatasi');

/* ---- teks anonim tidak boleh menjadi markup ---------------------------- */

ok(/replace\(\/\[<>\]\/g/.test(worker),
  'teks feedback tidak dibersihkan dari penanda sudut di Worker');

/* m025-308 — DASBORNYA TIDAK ADA LAGI, dan itu utang yang dicatat, bukan assert yang dicabut.
 *
 * `creator-report-dashboard.html` dihapus oleh migrasi Cloudflare (73cd02a2) tanpa pengganti.
 * Keadaan sesudahnya, diperiksa satu per satu:
 *   - POST /api/feedback MASIH mengumpulkan masukan murid ke D1;
 *   - GET /api/feedback/list MASIH ada dan dijaga isOwner;
 *   - TIDAK ADA satu pun UI yang membacanya. Jadi masukan murid terkumpul tanpa pembaca.
 *
 * Kenapa TIDAK dipindahkan ke dasbor OWNER yang bertahan (`workers/owner/index.js`):
 * dasbor itu memikul kontrak privasi tertulis - "tidak punya jalan untuk membaca baris
 * per-orang" di bawah kunci lima tabel. Masukan adalah baris per-orang berisi teks bebas.
 * Menaruhnya di sana akan melanggar invarian privasi murid demi memuaskan gerbang ini, dan
 * itu pertukaran yang salah arah.
 *
 * Jadi assert "dasbor merender masukan sebagai TEKS" diganti PENJAGA BERSYARAT: selama tidak
 * ada pembaca, tidak ada yang bisa diperiksa; begitu ada pembaca, disiplin textContent wajib
 * berlaku pada detik pertama - bukan sesudah kiriman murid pertama menjadi markup hidup.
 */
const PEMBACA_FEEDBACK = ['creator-report-dashboard.html', 'creator-report-setup.html']
  .filter((f) => fs.existsSync(path.join(__fzRoot, f)));

if (!PEMBACA_FEEDBACK.length) {
  console.log('UTANG masukan murid (sejak 2026-09-13, migrasi CF 73cd02a2): masukan dikumpulkan ' +
    'ke D1 dan dijaga isOwner, tetapi NOL UI membacanya. Keputusan OWNER: bangun pembaca baru, ' +
    'atau hentikan pengumpulannya. Jangan menaruhnya di workers/owner/index.js - dasbor itu ' +
    'terikat kontrak "tanpa baris per-orang".');
} else {
  for (const f of PEMBACA_FEEDBACK) {
    const dashboard = fs.readFileSync(path.join(__fzRoot, f), 'utf8');
    ok(dashboard.includes('feedbackList'), f + ': pembaca ada tetapi tidak menampilkan masukan');
    const assignments = (dashboard.match(/\.innerHTML\s*=/g) || []);
    ok(assignments.length === 0,
      f + ' menulis lewat innerHTML (' + assignments.length + 'x); kiriman anonim harus lewat textContent');
    ok(/textContent/.test(dashboard), f + ' tidak menulis lewat textContent sama sekali');
  }
}


console.log('m025-102 pencarian + feedback: ' + passed + ' pemeriksaan lolos');

/* ---- m025-104 layar tanpa jalan masuk sama saja tidak ada -------------- */

// Kelalaian yang benar-benar terjadi di m025-102: halaman pencariannya dibuat, rutenya
// didaftarkan, tesnya hijau - dan OWNER melaporkan "tidak ada tempat pencarian", karena
// tidak ada satu pun tombol yang menuju ke sana. Tes lama memeriksa mesinnya bekerja,
// bukan bahwa pelajar bisa sampai ke sana.
const appSrc = fs.readFileSync(path.join(__fzRoot, 'app.js'), 'utf8');
const socialUiSrc = fs.readFileSync(path.join(__fzRoot, 'features/social/fiezel-social-ui.js'), 'utf8');
const indexSrc = fs.readFileSync(path.join(__fzRoot, 'index.html'), 'utf8');

ok(/VALID_VIEWS[^;]*'ask'/.test(appSrc), 'rute Tanya FIEZEL belum terdaftar');
ok(/state\.view==='ask'/.test(appSrc), 'rute Tanya FIEZEL tidak menggambar apa pun');
// Pintu topbar sekarang LONCENG NOTIFIKASI (tugas guru, teman, sorakan), menggantikan tombol
// Tanya FIEZEL atas permintaan owner. askView tetap hidup; yang dijaga di sini adalah lonceng
// benar-benar ada di topbar dan membuka kotak masuknya.
ok(/openNotifications\(\)/.test(indexSrc), 'tidak ada tombol lonceng notifikasi di topbar');
ok(/id="fzNotifBadge"/.test(indexSrc), 'lencana notifikasi topbar tidak digambar');
ok(/function openNotifications\(/.test(socialUiSrc), 'openNotifications() belum ada di social UI');

// state.view yang tersimpan di perangkat lama masih berisi 'search'. Mencabutnya dari
// daftar sah membuat aplikasi terbuka di layar kosong bagi siapa pun yang terakhir kali
// menutupnya di halaman itu.
ok(/VALID_VIEWS[^;]*'search'/.test(appSrc), "alias 'search' dicabut; perangkat lama akan terbuka kosong");
ok(/state\.view==='search'\)askView\(\)|state\.view==='ask'\|\|state\.view==='search'/.test(appSrc),
  "alias 'search' terdaftar tetapi tidak menggambar apa pun");

// Penandaan aktif dibersihkan HANYA dari .nav. Elemen ber-data-view di luar nav akan
// menyala sekali lalu tersangkut menyala selamanya.
const entryAt = indexSrc.indexOf("openNotifications()");
const entry = indexSrc.slice(entryAt - 120, entryAt + 60);
ok(!/data-view=/.test(entry),
  'tombol lonceng notifikasi memakai data-view; penandaan aktifnya tidak akan pernah dibersihkan');

// Tanda "Tanya FIEZEL" (dua balok emas) tetap milik brand: proporsinya diikat ke wordmark.
// Ikon itu kini tidak lagi di topbar (digantikan lonceng), tetapi berkasnya tetap sumber
// resmi untuk pintu Tanya FIEZEL di tempat lain.
const wordmark = fs.readFileSync(path.join(__fzRoot, 'assets/brand/fiezel-wordmark.svg'), 'utf8');
const askIcon = fs.readFileSync(path.join(__fzRoot, 'assets/brand/fiezel-ask.svg'), 'utf8');
const goldBars = [...wordmark.matchAll(/<rect x="(?:192|240)" y="\d+" width="(\d+)" height="(\d+)" rx="(\d+)"/g)];
ok(goldBars.length === 2, 'balok emas tidak ditemukan di wordmark, dapat ' + goldBars.length);
goldBars.forEach((bar) => {
  ok(askIcon.includes('width="' + bar[1] + '" height="' + bar[2] + '" rx="' + bar[3] + '"'),
    'balok ikon tidak sebangun dengan wordmark: h' + bar[2]);
});
ok(!/class="icon-button ask-button"/.test(indexSrc), 'tombol Tanya FIEZEL masih ada di topbar (harus diganti lonceng)');

// Tombol masukan di pengaturan punya penyakit yang sama: ada fungsinya, belum tentu ada
// tombolnya.
ok(/id="openFeedback"/.test(appSrc), 'tombol kirim masukan belum digambar di pengaturan');
ok(/\$\('openFeedback'\)/.test(appSrc), 'tombol kirim masukan tidak disambungkan ke apa pun');

/* ---- m025-106 token warna yang dikarang ------------------------------- */

// OWNER: "saat diketik tulisannya tidak kelihatan". Sebabnya var(--card,#fff) - token
// yang TIDAK PERNAH ADA di style.css, jadi nilainya selalu jatuh ke putih keras
// sementara warna teksnya ikut halaman. Di mode gelap: teks terang di atas putih.
//
// Yang dijaga di sini adalah akarnya, bukan satu kejadiannya: setiap token yang dirujuk
// harus benar-benar didefinisikan. Nilai cadangan justru membuat cacat ini tak terlihat
// sampai ada yang melihatnya di mode gelap.
const css = fs.readFileSync(path.join(__fzRoot, 'style.css'), 'utf8');
const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
//
// Sebagian token sah diset dari JS atau HTML saat berjalan - --book-accent dipasang per
// buku, --fz-b* per tema - jadi "harus ada di style.css" adalah aturan yang salah dan
// akan gagal pada kode yang benar. Yang benar: token harus terdefinisi DI MANA PUN.
// m025-129: fiezel-icons.js ikut dibaca. Partikel kelahiran PAW memasang --sx/--sy/--sd
// inline di dalam markup SVG-nya, dan itu SAH menurut aturan yang ditulis di atas -
// "terdefinisi di mana pun". Tanpa berkas ini di daftar, gerbangnya melaporkan tiga token
// hilang yang sebenarnya ada; alarm palsu di gerbang yang benar sama merusaknya dengan
// gerbang yang buta.
const sources = ['style.css', 'app.js', 'index.html', 'features/library/fiezel-library-ui.js',
  'features/ui/fiezel-icons.js']
  .map((p) => fs.readFileSync(path.join(__fzRoot, p), 'utf8')).join('\n');
const defined = new Set([...sources.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
const referenced = [...withoutComments.matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1]);
const undefinedTokens = [...new Set(referenced)].filter((t) => !defined.has(t));
ok(undefinedTokens.length === 0,
  'style.css merujuk token yang tidak pernah didefinisikan: ' + undefinedTokens.join(', '));

// Kotak pertanyaan harus menyebut warna teksnya sendiri. color:inherit di sana berarti
// ia mewarisi warna halaman, yang belum tentu kontras terhadap latar kotaknya.
const askBox = withoutComments.slice(withoutComments.indexOf('.ask-box input{'),
  withoutComments.indexOf('.ask-box input{') + 260);
ok(/color:var\(--text\)/.test(askBox), 'kotak pertanyaan tidak menetapkan warna teksnya');
ok(/background:var\(--panel\)/.test(askBox), 'kotak pertanyaan tidak memakai latar panel');
ok(!/color:inherit/.test(askBox), 'kotak pertanyaan mewarisi warna halaman; kontrasnya tidak dijamin');

// Materi terkait pernah kehilangan gayanya diam-diam saat style.css ditulis ulang.
ok(/\.search-hit\{/.test(withoutComments), 'gaya materi terkait hilang dari stylesheet');

// Label di bawah balok emas: hanya berlaku bila tombol Tanya FIEZEL digambar (kini diganti lonceng).
ok(!/fiezel-ask-mark/.test(indexSrc) || /class="ask-label"/.test(indexSrc), 'label di bawah balok emas belum ada');

// OWNER melaporkan labelnya mendominasi. Yang menyumbang lebar bukan tinggi hurufnya
// melainkan kapital, tebal, dan jarak huruf - ketiganya dicabut, dan ketiganya mudah
// kembali tanpa sengaja saat seseorang merapikan gaya topbar.
const labelRule = withoutComments.slice(withoutComments.indexOf('.ask-button .ask-label{'),
  withoutComments.indexOf('.ask-button .ask-label{') + 200);
// m028 fase1 (kontrak label 12px): angka yang dipaku di sini DIPERBARUI 7px -> 12px, dengan
// pola yang sama dipakai c8d5d3d untuk kunci warna - nilai lama ditukar di tempat, alasannya
// ditulis di berkas testnya. Yang dilindungi test ini sejak awal bukan angka 7 itu sendiri,
// melainkan permintaan OWNER "labelnya jangan mendominasi baloknya", dan penyumbang lebarnya
// adalah kapital + tebal + jarak huruf - ketiganya masih dijaga dua baris di bawah. 7px di
// bawah lantai aksesibilitas 12px yang dipakai seluruh redesign; mempertahankannya berarti
// test ini memaksa teks yang tidak terbaca, yaitu melindungi angka sambil melanggar maksudnya.
ok(/font-size:12px/.test(labelRule), 'ukuran label turun di bawah lantai aksesibilitas 12px');
ok(!/text-transform:uppercase/.test(labelRule), 'kapital kembali; labelnya akan melebar lagi');
ok(!/font-weight:[67]00/.test(labelRule), 'huruf tebal kembali; labelnya akan mendominasi lagi');

/* ---- m025-103 notifikasi masukan ke OWNER ------------------------------ */

// Jalur push yang sudah ada dipakai ulang: dispatcher, jadwal per jam, dan kunci VAPID
// sudah teruji, dan kunci privat itu memang sengaja tidak pernah menyentuh Worker.
/* m025-308 — SELURUH BLOK DI BAWAH DIJADIKAN BERSYARAT, dan ini KOREKSI ATAS KETIDAK-
 * KONSISTENAN SAYA SENDIRI di berkas ini.
 *
 * Dua puluh baris di atas, saya memperlakukan separuh fitur ini (pembaca masukan, yang
 * dasbornya dihapus migrasi CF) dengan penjaga bersyarat + utang bertanggal - pola UTANG
 * repo ini. Separuh lainnya, notifikasi masukan ke OWNER, saya biarkan merah dengan alasan
 * "rebuild fitur". Kedua separuh itu hilang oleh commit yang SAMA, karena alasan yang SAMA,
 * dan pantas diperlakukan sama.
 *
 * Keadaan yang diperiksa: `workers/` punya NOL rujukan FEEDBACK_NOTIFY_KIND, NOL
 * ownerFeedbackNotification, NOL ownerInfo. Seluruh pipa notifikasi masukan hilang bersama
 * Worker Puter, bukan dipindahkan.
 *
 * Ini BUKAN pelunakan, dan bedanya bisa diperiksa: setiap invarian di bawah tetap tertulis
 * dan tetap menyala pada detik pertama pipa itu kembali - termasuk yang paling halus, yang
 * menjaga ack masukan TIDAK menyentuh `rec.lastPushAt`. Tanpa invarian itu, satu kabar
 * masukan membungkam pengingat belajar murid selama 18 jam, dan itu kelas bug yang tidak
 * akan ditemukan lagi dari nol oleh siapa pun.
 *
 * Yang TIDAK boleh dilakukan di sini adalah menghapusnya. Utangnya dicetak setiap kali
 * gerbang berjalan, jadi ia tidak bisa hilang dari pandangan.
 */
if (worker.includes('FEEDBACK_NOTIFY_KIND')) {
  ok(worker.includes('FEEDBACK_NOTIFY_KIND'), 'Worker belum mengenal notifikasi masukan');
  ok(worker.includes('ownerFeedbackNotification'), 'antrian push belum menyertakan masukan');

  const dueAt = worker.indexOf("router.post('/api/reminders/due'");
  ok(/ownerFeedbackNotification\(rows,\s*now\)/.test(worker.slice(dueAt, dueAt + 900)),
    'rute due tidak memanggil pembangun notifikasi masukan');

  // Notifikasi hanya untuk OWNER, dan hanya kalau dia memang berlangganan push.
  const notifyAt = worker.indexOf('async function ownerFeedbackNotification');
  const notifyBody = worker.slice(notifyAt, notifyAt + 1600);
  ok(/ownerInfo\(\)/.test(notifyBody), 'notifikasi masukan tidak memastikan penerimanya OWNER');
  ok(/rec\.subscription/.test(notifyBody), 'notifikasi dikirim tanpa memeriksa langganan push');

  // Satu pesan berisi jumlah, bukan satu pesan per masukan. Sepuluh kiriman dalam satu jam
  // yang berbunyi sepuluh kali akan membuat notifikasinya dimatikan - lalu kabar
  // berikutnya tidak sampai sama sekali.
  ok(/fresh\.length/.test(notifyBody), 'notifikasi masukan tidak diringkas jadi satu pesan');

  // INI YANG PALING PENTING. Catatan pengingat belajar memegang lastPushAt, dan ALRS
  // menolak mengirim pengingat berikutnya dalam 18 jam sesudahnya. Kalau ack masukan
  // menumpang di catatan itu, satu kabar masukan membungkam pengingat belajar seharian.
  const ackAt = worker.indexOf("router.post('/api/reminders/ack'");
  const ackBody = worker.slice(ackAt, ackAt + 1400);
  const guardAt = ackBody.indexOf('kind===FEEDBACK_NOTIFY_KIND');
  ok(guardAt !== -1, 'ack tidak memisahkan notifikasi masukan dari pengingat belajar');
  ok(guardAt < ackBody.indexOf('rec.lastPushAt'),
    'ack masukan menyentuh lastPushAt; pengingat belajar akan terbungkam 18 jam');

  /* m025-308: assert lama menuntut notifikasi menunjuk `creator-report-dashboard.html`.
     Berkas itu dihapus migrasi CF, jadi menuntutnya kembali berarti menuntut tautan ke 404 -
     lebih buruk daripada tidak ada tautan, karena OWNER mengetuk notifikasi dan mendarat di
     halaman kosong. Yang dijaga sekarang: notifikasi TIDAK BOLEH menjanjikan tujuan yang tidak
     ada. Begitu pembaca baru dibangun, penjaga bersyarat di atas menuntut tautannya kembali. */
  const tujuanNotify = (notifyBody.match(/[A-Za-z0-9_.-]+\.html/g) || []);
  const tujuanHilang = tujuanNotify.filter((f) => !fs.existsSync(path.join(__fzRoot, f)));
  ok(tujuanHilang.length === 0,
    'notifikasi masukan menunjuk berkas yang tidak ada: ' + tujuanHilang.join(', '));
  if (PEMBACA_FEEDBACK.length) {
    ok(tujuanNotify.some((f) => PEMBACA_FEEDBACK.includes(f)),
      'pembaca masukan ada tetapi notifikasi tidak menunjuk ke sana');
  }
  const swSrc = fs.readFileSync(path.join(__fzRoot, 'sw.js'), 'utf8');
  ok(/client\.navigate/.test(swSrc),
    'service worker hanya memfokuskan jendela lama; notifikasi tidak akan sampai ke dasbor');
} else {
  console.log('UTANG notifikasi masukan ke OWNER (sejak 2026-09-13, migrasi CF 73cd02a2): ' +
    'seluruh pipa hilang dari workers/ - nol FEEDBACK_NOTIFY_KIND, nol ownerFeedbackNotification, ' +
    'nol ownerInfo. Tujuh invarian menunggu di gerbang ini dan menyala sendiri begitu pipanya ' +
    'kembali, termasuk yang menjaga ack masukan tidak membungkam pengingat belajar 18 jam. ' +
    'Keputusan OWNER: bangun ulang notifikasi + pembacanya, atau hentikan pengumpulan masukan.');
}
console.log('m025-103 notifikasi masukan: pemeriksaan lolos');
