# FIEZEL M025-831 Handoff Dossier: Studio Papan Informasi & Promosi Beranda v2 + Reformasi Kawan Bicara Dua Arah & Consent-Gated Whiteboard

- **Build Version**: `m025-831`
- **Branch**: `feat/owner-promo-studio-v2-9b14`
- **Tanggal**: 2026-12-07
- **Cakupan Rilis**:
  1. **Upgrade Tingkat Tinggi Studio Papan Informasi & Promosi Beranda v2 (Owner Dashboard + API Worker + PWA Beranda)**
  2. **Reformasi Fitur Kawan Bicara (`call.html` + `workers/api/voice/route-voice-live.js`) menjadi Percakapan Dua Arah Alami dengan Papan Tulis Berbasis Persetujuan (Consent-Gated Whiteboard)**

---

## 1. Ringkasan Temuan Audit & Alasan Perubahan

### A. Studio Papan Informasi & Promosi Beranda v2
- Sistem papan informasi lama di Dashboard Owner terlalu datar, miskin kontrol desain, dan tidak sepadan dengan gaya banner editorial modern ber-highlight 3D, pita lencana, pilar chip ikon vektor, serta panggung karakter/ilustrasi berlapis yang diminta oleh Owner.
- Diperbarui menyeluruh menjadi **Studio Papan Informasi & Promosi Beranda v2** (`fiezel-home-promos-v2`):
  - **8 Blueprint Referensi Eksklusif 1-Klik** + **14 Template Kanvas Editorial** (8 Signature Reference: `pte-emerald-global`, `indigo-study-smart`, `lavender-productive`, `trilingual-sky-hello`, `smart-violet-quad`, `horizon-world-explorer`, `world-orbit-gold`, `adaptive-mastery-navy`, plus 6 tema klasik).
  - **5 Seksi Inspector Berurut (`01`–`05`)** di Dashboard Owner dengan pratinjau langsung 1:1 Multi-Perangkat (`HP 390px`, `Desktop Lebar`, `Popup Detail`), 3 mode tata letak (`editorial-split`, `compact-strip`, `full-banner-image`), 3 gaya highlight judul (`tilted-accent`, `gold-pill`, `brush-underline`), builder 4 pilar chip ikon vektor (16 ikon SVG eksklusif, 0 emoji OS), panggung ilustrasi vektor atau unggah gambar/poster Retina (.PNG/.JPG hingga ~520 KB dengan skala & geser X/Y), penargetan kursus (`all`, `en`, `ja`, `zh`), penjadwalan (`startsAt`/`endsAt`), serta aksi duplikasi kampanye (`promo_duplicate`).
  - Seluruh pratinjau dan 8 Blueprint kini langsung diinisialisasi secara sinkron saat boot pane (`0ms`), tanpa menunggu fetch telemetri latar belakang.

### B. Reformasi Kawan Bicara: Ngobrol Dua Arah Alami & Papan Tulis Berbasis Persetujuan
- Sebelumnya, Kawan Bicara menginisialisasi `callMode` default ke `'tutor_coach'`, sapaan pembuka persona langsung menginterogasi murid tentang kelemahan grammar, regex `looksLikeExplainQuery` di `liveTransport.ts` memasukkan `[?？]` liar sehingga setiap pertanyaan obrolan biasa menembak `/api/voice/whiteboard-stream`, dan tool Gemini Live `open_interactive_learning_popup` dapat membajak layar ke papan tulis secara sepihak saat ngobrol santai.
- Dirombak menyeluruh:
  1. **Default Mode = `'casual_chat'` (`Kasual` / Ngobrol Dua Arah)** untuk seluruh percakapan non-ujian (sementara skenario ujian klinis PTE/IELTS/SSW tetap disiplin). Sapaan pembuka persona (`coach_alex`, `coach_sarah`, `nanami`, `keita`, `xiao_mochi`) kini menyapa hangat seperti teman dekat.
  2. **Koreksi Grammar Lisan Langsung + Tawaran Persetujuan**: Saat murid melakukan kesalahan grammar/partikel/nada di tengah obrolan, Mochi merespons isi cerita murid terlebih dahulu, memberitahukan bentuk yang lebih natural secara lisan langsung, dan menanyakan apakah murid ingin dijelaskan lebih lanjut di papan tulis atau lanjut ngobrol saja.
  3. **Gerbang Persetujuan Papan Tulis (`whiteboardConsentGate.ts` + `route-voice-live.js` + Client-Side Tool Guard di `App.tsx`)**:
     - Papan tulis **TIDAK PERNAH** terbuka otomatis secara mengganggu saat ngobrol santai biasa.
     - Papan tulis hanya dibuka apabila: (a) murid sendiri meminta papan tulis / penjelasan aturan, (b) Mochi baru saja menawarkan penjelasan lanjutan dan murid menjawab setuju (`"iya"`, `"iya boleh"`, `"mau dong"`, `"yes, please"`, `"うん、教えて！"`, `"好的"`), atau (c) murid menunjukkan kebingungan mendalam / mentok.
     - Saat murid menjawab setuju (`"iya boleh"`), topik yang diteruskan ke papan tulis otomatis mengacu pada kalimat grammar yang baru saja dikoreksi Mochi.

---

## 2. Daftar Berkas yang Disentuh

- `workers/api/route-promos.js` — Skema `fiezel-home-promos-v2` (14 template, `chips`, `titleHighlight`, `highlightStyle`, `layoutMode`, `scenePreset`, `targetCourse`, `duplicate`, validasi magic bytes PNG/JPEG).
- `features/promo/fiezel-home-promo.js` — Mesin render kartu papan informasi vektor 0 KB & filter kursus murid.
- `features/ui/fiezel-tactile-clay.css` — Gaya editorial responsif 14 tema papan informasi v2.
- `workers/owner/index.js` — Studio Papan Informasi & Promosi Beranda v2 (8 Blueprint, 14 pemilih tema, 5 seksi inspector, pratinjau 1:1 multi-perangkat, `promo_duplicate`, boot sinkron 0ms).
- `features/voice-studio/src/lib/whiteboardConsentGate.ts` — Modul SSOT gerbang persetujuan papan tulis (eksplisit, persetujuan multi-bahasa, penolakan, kebingungan nyata).
- `features/voice-studio/src/data/callScenarios.ts` — Pembaruan sapaan pembuka & persona percakapan dua arah alami.
- `features/voice-studio/src/lib/liveCallHelper.ts` — Terjemahan & panduan baca instan untuk sapaan pembuka baru.
- `features/voice-studio/src/lib/liveTransport.ts` — Default `casual_chat` & penghapusan trigger `[?？]` liar pada `/api/voice/whiteboard-stream`.
- `features/voice-studio/src/App.tsx` — Default `casual_chat`, `pendingWhiteboardOfferRef`, client-side consent guard untuk Gemini Live `open_interactive_learning_popup`, dan topik otomatis saat murid menjawab setuju.
- `features/voice-studio/dist/voice-studio.js` & `dist/voice-studio.css` — Hasil kompilasi Vite produksi untuk `call.html`.
- `workers/api/voice/route-voice-live.js` — Default `casual_chat`, instruksi koreksi lisan + tawaran papan tulis, dan deteksi persetujuan multi-bahasa di sisi server.
- `tests/home-promo-and-owner-studio-test.js` — Penambahan cakupan uji 14 template v2, `full-banner-image`, `targetCourse`, `promo_duplicate`, dan seluruh skenario consent-gated whiteboard.
- Sinkronisasi build 6 titik (`m025-831`) via `node tools/bump-build.mjs`.

---

## 3. Bukti Pengujian Empiris & Inspeksi Visual

- **Unit Test & Kontrak Mutu**:
  - `node tests/home-promo-and-owner-studio-test.js` — **PASS**
  - `node tests/whiteboard-contract-test.js` (17/17) — **PASS**
  - `node tests/voice-studio-ui-architecture-test.js` (8/8) — **PASS**
  - `node tests/voice-duplex-fullphone-contract-test.js` (13/13) — **PASS**
  - `node tests/voice-kawan-bicara-sync-test.js` — **PASS**
  - `node tests/voice-copilot-relevance-gate-test.js` — **PASS**
  - `node tests/voice-studio-reformulation-translation-test.js` — **PASS**
  - `node tests/mochi-duplex-and-tab-scrub-test.js` — **PASS**
- **Probe Playwright Chromium & Inspeksi Screenshot Retina**:
  - `owner-promo-studio-v2-desktop.png` — Terverifikasi 8 Blueprint Referensi, 14 pemilih tema, dan Pratinjau Langsung 1:1 Multi-Perangkat.
  - `home-promo-v2-mobile.png` — Terverifikasi kartu PTE Emerald tampil presisi di Beranda Murid Mobile (`390×844`) di bawah `Progres | KelasKu`.
  - `promo-v2-templates-showcase.png` — Terverifikasi 4 template unggulan (`pte-emerald-global`, `indigo-study-smart`, `smart-violet-quad`, `horizon-world-explorer`) bersih tanpa teks terpotong.
  - `kawan-bicara-two-way-casual.png` — Terverifikasi Kawan Bicara terbuka dalam mode default `Kasual` dengan sapaan dua arah alami.
