# FIEZEL M025-832 — Kawan Bicara Full-Stack UI/UX, Duplex Visualizer & Single-Owner Audio Overhaul Handoff

## 1. Ringkasan Temuan Audit & Alasan Perubahan
Berdasarkan audit forensik kode dan pengujian empiris Chromium Playwright multi-viewport (`360×740`, `390×844`, `1280×800`), ditemukan 10 biang kerok struktural pada Kawan Bicara (`call.html` / `features/voice-studio`):
1. Tabrakan fisik antar-kartu di mobile saat laci `Ide Bicara` dibuka (`mitra-kaiwa-bottom-dock` membengkak hingga `282px` / 33% layar).
2. Di layar Android ringkas `360×740`, nama mentor terpotong `"Co..."` dan tombol *Putar Ulang* + kecepatan bicara terbelah dua.
3. Empat indikator mikrofon kembar tanpa visualizer gelombang suara dua arah (`MOCHI | KAMU`) serta teks teknis `"Silero Aktif"`.
4. Mode tab Riwayat (`💬`) menyembunyikan panggung Mochi, timer, dan tombol *Tutup* panggilan saat telepon masih aktif.
5. Animasi skala langsung pada `<button id="fzKawanModalPhone">` + child ring membuat tombol modal gagal uji stabilitas klik (`element is not stable`) dan rawan tabrakan modal ganda saat Gem habis.
6. Tabrakan audio lintas-realm: `call.html` tetap mengunduh `17.2 MB` Silero WASM+ONNX di atas `ScriptProcessor(2048)` milik `window.parent`.
7. Efek "mic tuli `2.4 detik`" akibat `livePlaybackSafetyTimerRef` (`+2400ms`), verifikasi barge-in HTTP `1800ms`, serta pemotongan jeda napas `448ms–520ms`.
8. `activateTurnByTurnLiveFallback()` lupa menyetel `isLiveConnectedRef.current = true`.
9. Kedipan terjemahan hilang-muncul saat `turnComplete` dan duplikasi request `/api/voice/copilot-assist`.
10. Pemborosan 2× token `uses: 1` (`prewarmGeminiLiveSessionToken`) dan race timeout `8000ms` klien vs `8000ms` per-kunci Worker.

## 2. Bukti Pengujian Empiris (Playwright Headless)
* **Sebelum vs Sesudah (`verify-kawan-bicara-overhaul-probe.mjs`)**:
  * `390×844`: `centerDeltaPx = 0.0px` untuk visualizer `MOCHI | KAMU`, `dockHeightPxWhenExpanded = 121px` (turun dari `282px`, *floating popover* `0px` tabrakan), `sileroWasmRequestsCount = 0` di mode parent-bridge, klik modal lulus standar tanpa `force: true`, dan *Sticky Active Call Bar* tetap tampil di tab Riwayat.
  * `360×740`: `personaTruncated = false` (`"Coach Alex"` utuh), `ctaInsideCard = true`, `zeroCardOverlap = true`, `replayFullyVisibleInHud = true`, `rateFullyVisibleInHud = true`.
  * Seluruh 7 tes kontrak lokal (`voice-duplex-fullphone-contract-test.js`, `voice-studio-ui-architecture-test.js`, `voice-call-studio-integration-test.js`, `voice-kawan-bicara-sync-test.js`, `multi-device-comfort-test.js`, `braincore-nervous-system-wiring-test.js`, `th-ui-leak-test.js`) lulus 100% hijau.

## 3. Daftar Berkas yang Disentuh
* `features/voice-studio/src/App.tsx`
* `features/voice-studio/src/components/BeginnerAnswerAssistant.tsx`
* `features/voice-studio/src/lib/sileroVadGate.ts`
* `features/voice-studio/src/lib/liveTransport.ts`
* `features/voice-studio/dist/voice-studio.js` & `features/voice-studio/dist/voice-studio.css`
* `workers/api/voice/route-voice-live.js`
* `app.js` & `features/ui/fiezel-tactile-clay.css`
* Sinkronisasi build `m025-832`: `coordination/BUILD-VERSION.json`, `sw.js`, `core-config.js`, `features/neural-voice/fiezel-diag-panel.js`, `index.html`, `call.html`, `features/voice-studio/call.html`, `kurikulum.html`, `misi.html`, `asset-hashes.js`.

## 4. Status Gerbang Mutu Lokal & Utang Teknis
* `node tools/bump-build.mjs --check`: **Selaras (6/6 Hexa-Sync)** (`m025-832`).
* Gerbang mutu lokal (`id-golden-snapshot-test.js`, `th-ui-leak-test.js`, `curriculum-cache-version-test.js`, `gate-registry-test.js`) dijalankan dan diverifikasi hijau sebelum PR.
* Tidak ada utang teknis baru; tidak menyentuh permukaan terproteksi (`auth`, `onboarding`, `manifest.json`, `website/**`).
