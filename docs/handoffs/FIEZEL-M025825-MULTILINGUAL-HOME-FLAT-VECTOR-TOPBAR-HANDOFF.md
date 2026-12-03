# FIEZEL Handoff Dossier — `m025-825`
- **Topik**: Sistem Desain Beranda Multibahasa (`JA` / `EN` / `ZH`), Siluet *Minimal Flat-Vector Corner-Bleeding* di Seluruh 9 Kartu, Penyelarasan Lebar Mobile & Posisi `BottomNav`, serta Redesign *Tactile Keycap Topbar*
- **Tanggal**: 3 Desember 2026
- **Versi Rilis**: `m025-825`
- **Otoritas Persetujuan**: Disetujui langsung oleh **OWNER** (`MASTER` release authority)
- **Status**: `READY FOR MERGE & PRODUCTION DEPLOY`

---

## 1. Ringkasan Temuan Audit Visual & Alasan Perubahan

Berdasarkan audit visual empiris peramban *headless* pada Beranda (`view=home`) lintas tiga kursus utama FIEZEL (**Bahasa Jepang**, **Bahasa Inggris**, dan **Bahasa Mandarin**), ditemukan enam masalah utama pada tampilan sebelumnya (`m025-822`–`m025-824`):

1. **Kepadatan Teks Berlebih (*Article-Like Clutter*) & Angka Indeks Redundan**:
   - Kartu Beranda memuat subjudul panjang (`Pola kalimat & rumus`, `Bacaan bergradasi`, `Audio pendek`, `Suara 2 arah real-time`, `Jawab langsung lewat suara · koreksi otomatis`, `± 10 menit · Level N5 · 10`, `0 / 10 target...`, `Tugas & ruang...`) serta angka awalan `02`, `03`, `04` dan kotak ikon ganda yang membebani pemindaian visual cepat.
2. **Penguncian Istilah Jepang & Divergensi Warna Antarkursus**:
   - Label keterampilan dan fokus Beranda perlu beradaptasi dinamis terhadap kursus aktif (`Kotoba`, `Bunpō`, `Dokkai`, `Dengar` pada Jepang; `Vocabulary`, `Grammar`, `Reading`, `Listening` pada Inggris & Mandarin) di atas **satu identitas visual FIEZEL yang seragam** (*Warm Ivory*, *Soft Butter Yellow*, *Pastel Emerald*, *Deep Burgundy*, *Charcoal Black*), tanpa *override* merah-crimson terpisah pada `mandarin.css` atau aksen biru terang pada chip permata.
3. **Void Kosong Kiri-Kanan pada Mobile & Posisi `BottomNav` Terlalu Tinggi**:
   - *Padding* horizontal ganda pada `.home-today` (`12px`) + `.today-home-cockpit` (`14px`) menyisakan ruang kosong `26px` di kiri-kanan layar ponsel, sementara `.bottomnav` melayang terlalu jauh dari tepi bawah layar iPhone/Android.
4. **Sisa Bar Pantulan Abu-abu Semu pada Tombol Hitam `Lanjut →`**:
   - Pseudo-elemen `button.hero-cta-btn::before` menyisakan garis kapsul putih-abu di bagian atas tombol hitam `#btnStartSession`.
5. **Permukaan Kartu & `Topbar` Terlihat Polos**:
   - Setelah teks deskriptif dipangkas, area kanan kartu terlihat kosong dan `header.topbar` beserta keempat tombol kontrolnya tampil datar tanpa kedalaman taktil maupun karakter grafis khas FIEZEL.

---

## 2. Solusi yang Diterapkan (`ONE BRAND. ONE DESIGN SYSTEM. THREE LANGUAGE COURSES`)

1. **Sistem Konten Dinamis Multibahasa & Tipografi Ringkas (`app.js`, `features/mandarin/mandarin.css`)**:
   - Menyelaraskan label kartu keterampilan, chip `FOKUS`, serta persona & kalimat pemantik `Kawan Bicara` secara dinamis untuk kursus `ja` (`Sensei Nanami`), `en` (`Coach Alex`), dan `zh` (`Xiao Mochi`).
   - Menghapus angka `02`/`03`/`04`, seluruh kalimat deskripsi panjang, serta 6 kotak ikon kecil yang redundan di sisi kiri kartu `Kotoba`/`Vocabulary`, `Bunpō`/`Grammar`, `Dokkai`/`Reading`, `Dengar`/`Listening`, `Progres`, dan `KelasKu`.
   - Menyeragamkan aksen navigasi dan tombol utama kursus Mandarin ke palet kesatuan FIEZEL.

2. **Sistem Ikon Universal & Siluet *Solid Flat-Vector Corner-Bleeding* di Seluruh 9 Kartu (`app.js`, `features/ui/fiezel-icons.js`, `features/ui/fiezel-tactile-clay.css`)**:
   - Memperbarui ikon vektor `vocab` (kartu kata universal tanpa huruf Latin `[A]`), `listening` (*headphones* bersih), dan `progress` (*ascending bars*) di `features/ui/fiezel-icons.js` tanpa menyentuh `ICONS.paw`.
   - Menambahkan ilustrasi siluet *solid flat-vector* miring berukuran tegas dengan *negative-space cutout* yang memotong sudut kartu (`overflow: clip`) pada kesembilan kartu Beranda:
     1. Kartu Sapaan (`Selamat pagi/siang/sore/malam` + Mochi 3D)
     2. Kartu Sesi (`Lanjutkan sesi` / `Tes Level`, sekaligus membersihkan `::before` bar abu-abu pada tombol hitam)
     3. Kartu `Kawan Bicara` (siluet balon gelombang suara + *audio visualizer* `.fz-kawan-eq` + garis gelombang akustik halus di panel hitam OLED)
     4. Kartu `Kotoba` / `Vocabulary` (tumpukan *flashcards* miring)
     5. Kartu `Bunpō` / `Grammar` (balon struktur klausa berlapis)
     6. Kartu `Dokkai` / `Reading` (buku terbuka dengan pita penanda halaman emerald lembut)
     7. Kartu `Dengar` / `Listening` (*studio headphones* dengan bar gelombang suara)
     8. Kartu `Progres` (grafik batang menanjak)
     9. Kartu `KelasKu` (papan kelas *emerald* lembut)

3. **Redesign Eksklusif `Topbar` (*12px Tactile Keycap System*) & Tata Letak Mobile (`features/ui/fiezel-tactile-clay.css`, `app.js`)**:
   - Merombak `header.topbar` menjadi permukaan porselen hangat dengan pita geometris *flat-vector* halus dan garis batas bawah dua-nada (*champagne-gold* & *emerald*).
   - Meredesain seluruh tombol `topbar` (`#fzCourseSwitchBtn` dengan medali bendera bundar di dudukan khusus + *chip* panah `▾`, `#fzTopProgressBtn` berlapis hangat, `#fzNotifBtn` dengan lonceng *duotone* emas-burgundy, serta `#fzTopAvatarBtn` berbingkai *obsidian-gold*) menggunakan arsitektur *12px tactile keycap*.
   - Melebarkan kartu Beranda mobile ke tepi layar (`padding` samping `8px`) dan menurunkan `.bottomnav` mendekati sisi bawah layar (`bottom: max(3px, calc(env(safe-area-inset-bottom, 0px) * 0.35))`, tinggi ramping `56px`).

---

## 3. Bukti Pengujian Empiris & Kelulusan Gerbang Mutu Lokal

- **Probe & Tangkapan Layar Empiris Playwright Chromium**:
  - Diuji dan diinspeksi secara visual pada viewport Mobile Retina (`390x844 @2x`) untuk ketiga kursus (`ja`, `en`, `zh`) dan Desktop (`1280x800 @2x`) dengan pemeriksaan piksel langsung: nol teks terpotong, nol tumpang tindih siluet terhadap judul kartu, nol *horizontal overflow*, dan kontras tipografi `#3D1A24` / `#26151B` terjaga tajam.
- **Status Gerbang Invarian Lokal**:
  - `node tests/home-kawan-bicara-card-test.js` (`5/5 PASS`)
  - `node tests/multi-device-comfort-test.js` (`8/8 PASS`)
  - `node tests/anti-flicker-uiux-invariant-test.js` (`14/14 PASS`)
  - `node tests/ui-structure-test.js` (`PASS`)
  - `node tests/paw-mascot-test.js` (`35/35 PASS`)
  - `node tests/pawprint-geometry-gate-test.js` (`5/5 PASS`)
  - `node tests/course-persistence-and-jlpt-mobile-test.js` (`PASS`)
  - `node tests/id-golden-snapshot-test.js`, `node tests/th-ui-leak-test.js`, `node tests/curriculum-cache-version-test.js`, `node tests/gate-registry-test.js` (`PASS`)

---

## 4. Daftar Berkas yang Disentuh & Catatan Utang Teknis

- `app.js`
- `features/ui/fiezel-tactile-clay.css`
- `features/ui/fiezel-icons.js`
- `features/mandarin/mandarin.css`
- `coordination/BUILD-VERSION.json`, `sw.js`, `core-config.js`, `features/neural-voice/fiezel-diag-panel.js`, `index.html`, `call.html`, `features/voice-studio/call.html`, `kurikulum.html`, `misi.html`, `asset-hashes.js` (otomatis via `tools/bump-build.mjs`)
- `docs/handoffs/FIEZEL-M025825-MULTILINGUAL-HOME-FLAT-VECTOR-TOPBAR-HANDOFF.md`
- **Utang Teknis**: Tidak ada permukaan terproteksi (`auth`, `onboarding`, `website`, `manifest.json`, maupun runtime `sw.js` di luar `SW_REV`/`asset-hashes.js`) yang disentuh.
- **Langkah Berikutnya (Next Steps)**: Pantau metrik keterlibatan sesi Beranda lintas kursus (`ja`, `en`, `zh`) pasca-deploy `m025-825` di `https://fiezel.my.id/app/`.
