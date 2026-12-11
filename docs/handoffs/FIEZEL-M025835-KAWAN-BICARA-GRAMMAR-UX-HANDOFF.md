# FIEZEL Handoff Dossier — Grammar UX & Kawan Bicara Overhaul (`m025-835`)

- **Authority**: OWNER / MASTER approved preview before release (`m025-835`)
- **Status**: Verified locally (13/13 regression suites PASS, 3-turn live Playwright probe PASS), siap PR & deploy produksi.

## 1. Ringkasan Audit & Perubahan

### A. Grammar UX (Worktree: `fix/grammar-first-wrong-teachers-note`)
- Mengembalikan popup *Teacher's Note* + langkah bertahap (*step-by-step*) pada kesalahan pertama agar murid langsung mendapat bimbingan terstruktur tanpa terasa seperti tembok teks artikel.
- Menghapus tombol keluar (`#quizSheetExit`) di sheet umpan balik dan memusatkan tombol `#quizSheetExplain` (`Buka Pembahasan`) agar simetris di mobile & desktop.
- Mengganti istilah `"Konsep Inti"` menjadi `"Rumus & Contoh"` agar jauh lebih dipahami siswa SMP/SMA (`app.js`, `style.css`, `features/ui/fiezel-tactile-clay.css`, `features/i18n/copy-id-app-d.js`, `features/i18n/locales/{id,en}/grammar.json`).

### B. Kawan Bicara / AI Voice Studio (`features/voice-studio/**` & `workers/api/voice/route-voice-live.js`)
1. **Pembalikan Hierarki Dialog (`live-translation-hud`)**:
   - Pada mode latihan (`!isMeasureMode`), **Terjemahan** (`[data-testid="live-hud-ai-translation"]`) ditempatkan di **atas** sebagai lapisan baca utama.
   - Teks **Bahasa Kursus** (`[data-testid="live-hud-ai-text"]`, termasuk Furigana/Pinyin/Romaji) dipindahkan ke **bawah** dan **disembunyikan secara default** di balik tombol `[data-testid="toggle-course-transcript-btn"]` (`"Lihat teks asli"` / `"Sembunyikan teks asli"`).
   - Mode ujian (`isMeasureMode`) tetap menjaga kemurnian bahasa target tanpa terjemahan.
2. **Hedged Dual-Lane Translation & Circuit Breaker**:
   - Mempercepat `fetchLiveTranslation` (`liveCallHelper.ts`) dengan balapan NMT cepat (`2200ms`) vs Worker `/api/voice/translate` (`3200ms`), `peekCachedLiveTranslation`, `cacheLiveTranslation`, serta hidrasi reaktif untuk giliran AI maupun ucapan murid.
   - Menghilangkan teks `"Sedang memuat terjemahan..."` yang menggantung; diganti shimmer ringkas sementara dan pemutus sirkuit 45 detik untuk HTTP `429`/`503` pada `/api/voice/translate`, `/api/voice/partner-turn`, dan `/api/voice/copilot-assist`.
   - Menghapus jebakan pencocokan substring longgar pada `approximateEnglishToIndonesian` (`coffee`/`latte`/`went to`/`weekend`) yang sempat menimpa terjemahan nyata menjadi kalimat pemesanan kopi statis.
   - Memperluas `executePartnerTurnCore` di `workers/api/voice/route-voice-live.js` agar mengembalikan `userTranslation` secara atomik bersama `aiReplyTranslation`, dengan batas `2200ms` di `routeVoiceTranslate`.
3. **Tips Grammar Presisi Berbasis Pembedahan Kata (*Surgical Diff*)**:
   - Menambahkan `computeGrammarTokenDiffs`, `isValidSurgicalCorrection`, dan infleksi klausa jamak/lampau di `liveTransport.ts` sehingga koreksi selalu memakai kata asli murid (contoh: `Yesterday I go... drink...` -> `[go → went]`, `[drink → drank]`, `Lebih alami: Yesterday I went to a coffee shop with my best friend and we drank iced latte together.`) tanpa menyuntikkan kalimat tak terkait seperti `"Bandung"`.
   - Menjaga `applyNeuralDiagnosisReconciliation` & `normalizedDiagnosis` di Worker agar hanya menerima koreksi yang terjangkar ke ucapan asli murid.
4. **Ide Bicara Anti-Tertimpa & Pembersihan Deteksi Konteks**:
   - Menambahkan `committedCopilotTurnKeyRef`, `peekCachedCopilotAssist`, dan `warmCacheOnly` agar saran `Ide Bicara` dikomit satu kali per giliran tanpa tertimpa di tengah pembacaan user.
   - Memperbaiki deteksi `wh_whats_new`, penjagaan opsi pilihan `choice`, penyaringan kata kontraksi/sifat pada `extractedTopic`, dan penambahan `casual_reaction` agar kalimat reaksi atau pembuka percakapan tidak jatuh ke `"Yes, I do."` maupun `"The first option, please."`.

---

## 2. Daftar Berkas yang Disentuh
- `app.js`, `style.css`, `features/ui/fiezel-tactile-clay.css`
- `features/i18n/copy-id-app-d.js`, `features/i18n/locales/en/grammar.json`, `features/i18n/locales/id/grammar.json`
- `features/voice-studio/src/App.tsx`
- `features/voice-studio/src/components/BeginnerAnswerAssistant.tsx`
- `features/voice-studio/src/lib/i18n.ts`
- `features/voice-studio/src/lib/liveCallHelper.ts`
- `features/voice-studio/src/lib/liveTransport.ts`
- `features/voice-studio/src/types/voiceCall.ts`
- `features/voice-studio/dist/voice-studio.js`, `features/voice-studio/dist/voice-studio.css`
- `workers/api/voice/route-voice-live.js`
- `id-golden-baseline.json`, `reports/th-ui-leak-report.json`

---

## 3. Verifikasi Empiris & Mutu Lokal
- **Unit & Kontrak (13/13 PASS)**:
  `voice-copilot-relevance-gate-test.js`, `voice-studio-reformulation-translation-test.js`, `voice-studio-ui-architecture-test.js`, `voice-kawan-bicara-sync-test.js`, `kawan-bicara-lock-in-gate-test.js`, `kawan-bicara-hardening-test.js`, `whiteboard-contract-test.js`, `braincore-nervous-system-wiring-test.js`, `id-golden-snapshot-test.js`, `th-ui-leak-test.js`, `i18n-leak-guard-test.js`, `secret-scan-test.js`, `grammar-feedback-regression-test.js`.
- **Playwright Live 3-Turn Verification**:
  Terverifikasi terhadap `api.fiezel.my.id` (`200 OK` pada `/api/voice/partner-turn`, `/api/voice/translate`, `/api/voice/copilot-assist`, `/api/voice/gemini-tts`) dengan `copilotOverwrittenMidRead: false` di seluruh giliran dan hierarki terbalik aktif (`transTopY < toggleBoxY`, `courseHiddenByDefault: true`, `courseRevealedAfterToggle: true`).

## 4. Roadmap & Langkah Berikutnya
1. Bump build `m025-835` via `node tools/bump-build.mjs` dengan verifikasi Hexa-Sync.
2. Buat Pull Request ke `main`, pantau seluruh gerbang CI GitHub Actions sampai 100% hijau, lalu merge untuk deploy otomatis PWA dan Worker Cloudflare.
