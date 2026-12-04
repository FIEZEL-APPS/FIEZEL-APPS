# FIEZEL m025-828 — Audit & Upgrade Sesi Latihan Harian Adaptif Braincore (10/15/20 Soal, Multi-Format Anti-Monoton, & 0% Pengulangan Hari Sama)

## 1. Temuan Audit Empiris (Playwright Headless Chromium — Sebelum Perbaikan)
Melalui skrip probe empiris Playwright pada `view=home` → klik `#btnStartSession` (`Yuk Latihan →`), ditemukan 4 akar masalah nyata:
1. **Bypass Braincore pada `< 24` Riwayat (`!state.adaptiveReady`)**:
   - Murid kursus Jepang (`ja`), Mandarin (`zh`), maupun murid baru pasca-placement diarahkan ke `startLevelPractice('A1')`, **bukan** ke pipeline Braincore.
   - Hanya menghasilkan 2 format monoton (`vocab` "Arti" & `grammar:apply_form` "Lengkapi kalimat") dengan **40%–50% pengulangan soal persis sama** saat masuk lagi di hari yang sama (`4/10` di JA, `5/10` di ZH).
2. **Pemangkasan Paksa 6 Soal (`sessionSize = 6`) & Kolam Soal Kering di `buildAdaptivePool()`**:
   - Pada mode `recovery` / `fatigued` (termasuk di kartu `#fzRitual`: *"6 soal utama"*), ukuran sesi terpangkas menjadi **6 soal**, dan batas atas `startAdaptive()` terkunci di `16` (tidak mendukung 20 soal).
   - `buildAdaptivePool()` mengabaikan 100% kosakata baru (`if (!b?.total) continue`) dan 100% materi grammar baru (`Object.entries(state.grammar)`), sehingga ketika 2–3 skill awal mencapai `mastery >= 80`, kolam soal menyempit ke ±6 soal yang sama terus-menerus.
3. **`FiezelQuestionMemory` & `FiezelQuestionAllocator` Belum Tersambung ke `app.js`**:
   - Modul resmi Braincore `features/brain/fiezel-question-memory.js` dan `features/brain/fiezel-question-allocator.js` sudah dimuat di `index.html`, tetapi belum pernah dipanggil oleh `record()` maupun pembangun sesi harian di `app.js`.
4. **Ketiadaan Popup Target Jumlah Soal (10 / 15 / 20 Soal)**:
   - Tombol `Yuk Latihan →` langsung membuka kuis tanpa memberi pilihan 10, 15, atau 20 soal.

## 2. Solusi Arsitektur yang Diterapkan
1. **Popup Eksklusif Target Latihan Harian (`openDailyAdaptiveModal()` / `#fzDailyAdaptiveSheet`)**:
   - Menyediakan pilihan **10 Soal** (*Ringkas · ±5 mnt*), **15 Soal** (*Optimal · ±8 mnt*), dan **20 Soal** (*Intensif · ±11 mnt*) lengkap dengan lencana **Saran Braincore** berdasarkan kondisi momentum/kelelahan murid, indikator **Fokus Braincore**, serta deteksi sesi lanjutan di hari yang sama (9 bahasa native: `id`, `en`, `th`, `ja`, `ms`, `fil`, `vi`, `km`, `ru`).
   - Tersinkronisasi dengan `startFromRitual()` dan `todaySessionShape()` sehingga tidak ada lagi pemangkasan diam-diam ke 6 soal.
2. **Integrasi Penuh Braincore (`buildDailyBraincorePool` + `braincoreRecordDailyMemory`)**:
   - Menghubungkan **Core Brain IRT (`exactDifficulty`)**, **BKT (`FiezelMasteryBKT`)**, **OLM Dispute Probe (`olmProbeNextSkill`)**, **Misconception Ledger (`misconceptionLedgerActive`)**, **FSRS (`forgettingProbability` + `retentionProbe`)**, **`FiezelQuestionMemory`**, dan **`FiezelQuestionAllocator` (`conceptCap: 2`)**.
   - Setiap jawaban di `record()` langsung dicatat ke `sideStateKey('fiezel-qmem-v1')` dan ledger harian `sideStateKey('fiezel-daily-session-v1')` (terisolasi per bahasa `en`, `@ja`, `@zh`).
3. **Interleaving 8 Variasi Format Soal (Anti-Monoton)**:
   - Menyelang-selingkan `grammar:contrast_distractor_1` (*Bandingkan*), `grammar:repair_distractor_1` (*Perbaiki kalimat*), `grammar:complete_sentence`, `grammar:apply_form`, `token-order` (*Susun Kata* interaktif EN/JA/ZH), `vocab` (*Konteks kalimat, sinonim, & arti*), `listening` (*Dialog audio asli EN/JA/ZH*), `reading` ringkas, dan `cloze`.

## 3. Bukti Empiris Sesudah Perbaikan (Playwright Headless Chromium)
- **JA (N5 — Sesi 1: 15 Soal → Sesi 2 Hari Sama: 20 Soal)**:
  - Format: `["grammar:contrast_distractor_1", "vocab", "token-order", "listening", "grammar:complete_sentence", "reading", "grammar:apply_form"]`
  - Pengulangan soal di hari yang sama: **`0/21` (`0%`)**
- **EN (A1 — Sesi 1: 10 Soal → Sesi 2 Hari Sama: 15 Soal)**:
  - Format: `["grammar:contrast_distractor_1", "vocab", "token-order", "listening", "grammar:complete_sentence", "reading", "grammar:repair_distractor_1"]`
  - Pengulangan soal di hari yang sama: **`0/18` (`0%`)**
- **ZH (HSK 1 — Sesi 1: 15 Soal → Sesi 2 Hari Sama: 15 Soal)**:
  - Format: `["grammar:complete_sentence", "vocab", "token-order", "listening", "grammar:repair_distractor_1", "reading", "grammar:contrast_distractor_1", "grammar:apply_form"]`
  - Pengulangan soal di hari yang sama: **`0/16` (`0%`)**
- **Telemetri Braincore Nyata**: `qmemTrackedItems`, `dailySeenIdsToday`, `predicted`, dan `kappa` terbukti tertulis di `localStorage` dan `state.history`.

## 4. Daftar Berkas yang Disentuh
- `app.js`, `features/ui/fiezel-tactile-clay.css`
- `features/i18n/copy-id-student.js`, `features/i18n/copy-th-student.js`, `features/i18n/locales/{en,fil,id,ja,km,ms,ru,th,vi}/ui.json`
- `id-golden-baseline.json`, `tests/home-kawan-bicara-card-test.js`
- Sinkronisasi build `m025-828`: `sw.js`, `core-config.js`, `features/neural-voice/fiezel-diag-panel.js`, `kurikulum.html`, `misi.html`, `call.html`, `features/voice-studio/call.html`, `index.html`, `coordination/BUILD-VERSION.json`, `asset-hashes.js`
- `docs/handoffs/FIEZEL-M025828-BRAINCORE-DAILY-ADAPTIVE-SESSION-HANDOFF.md`
