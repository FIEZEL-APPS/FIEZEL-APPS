# FIEZEL Release Handoff Dossier — `m025-822`

**Cakupan Rilis**: Perbaikan Responsivitas Kartu Podium Top-3 Papan Peringkat Universal pada Layar Tablet (`768px–1119px`).

## 1. Temuan Audit Empiris Live Produksi (`m025-821`)
- Saat verifikasi visual langsung di situs produksi `https://fiezel.my.id/app/` pada resolusi **Tablet (`820×1180`)**, kueri `@media (min-width: 640px)` pada `.fz-univ-lb-podium` memaksakan 3 kartu podium horizontal berdampingan di ruang konten selebar `~684px` (setelah dikurangi rail navigasi `88px`).
- Akibatnya, nama peringkat `#1 Karaga`, `#2 Radit`, dan `#3 sakata` terpotong menjadi `K...`, `R...`, dan `s...` pada perangkat Tablet.

## 2. Perbaikan yang Diterapkan
- Menaikkan ambang batas 3 kolom `.fz-univ-lb-podium` di `features/ui/fiezel-tactile-clay.css` dari `@media (min-width: 640px)` menjadi `@media (min-width: 1120px)`.
- Pada Mobile (`< 768px`) dan Tablet (`768px–1119px`), kartu podium `#1–#3` tampil utuh 1 kolom penuh tanpa pemotongan nama maupun pembungkusan vertikal sempit, sementara pada Desktop lebar (`>= 1120px`) tetap tampil 3 kolom podium berdampingan.
- Menambahkan pengujian regresi pada `tests/unique-username-and-instant-tabs-test.js`.

## 3. Daftar Berkas yang Disentuh
- `features/ui/fiezel-tactile-clay.css`
- `tests/unique-username-and-instant-tabs-test.js`
- Berkas sinkronisasi versi via `tools/bump-build.mjs`
