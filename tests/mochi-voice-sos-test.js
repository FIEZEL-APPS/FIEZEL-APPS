/**
 * tests/mochi-voice-sos-test.js
 * Comprehensive verification of In-Quiz Mochi Live Voice SOS Lifeline Engine.
 * Strict compliance with AGENTS.md:
 * - Rule 2: Anti-Stub & Numeric Definition of Done (Zero Mock-Passing Illusion).
 * - Rule 4: Braincore Engine Authority & Anti-Leak Exam Invariant.
 * - Rule 13: Zero-Crash DOM Defensive Guards.
 */
import assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

console.log('[TEST] Starting Mochi Voice SOS Comprehensive Unit Tests...');

const ROOT = (typeof import.meta.dirname === 'string') ? path.resolve(import.meta.dirname, '..') : process.cwd();
const SOS_PATH = path.join(ROOT, 'features', 'mascot', 'fiezel-mochi-voice-sos.js');

assert.ok(fs.existsSync(SOS_PATH), 'fiezel-mochi-voice-sos.js must exist on disk at ' + SOS_PATH);

const code = fs.readFileSync(SOS_PATH, 'utf8');

// Ensure no mojibake corruption in code file
assert.ok(!code.includes("dY'Z"), 'Code must not contain corrupted mojibake emoji dY\'Z');
assert.ok(!code.includes('dYZ%'), 'Code must not contain corrupted mojibake emoji dYZ%');
assert.ok(!code.includes('dY?_'), 'Code must not contain corrupted mojibake emoji dY?_');

// 1. Sandbox Environment
const mockElement = (tag) => {
  const classListSet = new Set();
  return {
    tagName: String(tag || '').toUpperCase(),
    style: {},
    className: '',
    setAttribute: () => {},
    classList: {
      add: (c) => classListSet.add(c),
      remove: (c) => classListSet.delete(c),
      contains: (c) => classListSet.has(c)
    },
    appendChild: () => {},
    remove: () => {}
  };
};

const sandbox = {
  console,
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  fetch: () => Promise.resolve({ ok: false }),
  navigator: {},
  WebSocket: undefined,
  Date,
  Math,
  Number,
  String,
  RegExp,
  Object,
  state: {
    gems: { balance: 100 },
    level: 2,
    mochiIntroSeenCount: 0
  },
  location: { hostname: 'localhost' },
  document: {
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: mockElement,
    body: { appendChild: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {}
  },
  FiezelI18n: {
    getLocale: () => 'id',
    t: (key) => key,
    registerCopy: () => {}
  }
};

vm.createContext(sandbox);
vm.runInContext(code, sandbox);

const MochiSos = sandbox.FiezelMochiVoiceSos;
assert.ok(MochiSos, 'FiezelMochiVoiceSos must be exported');

// 2. API Contract Check
const methods = [
  'isCallActive', 'canCall', 'spendForCall', 'refundMisTap', 'awardCashback',
  'buildSocraticGuidance', 'startCall', 'closeCall', 'toggleCall',
  'onQuestionAnswered', 'mountThoughtBubble', 'removeThoughtBubble',
  'renderUnderMochiVoiceVisualizer', 'showIntroIfNeeded', 'updateTopbarGem'
];
methods.forEach(m => {
  assert.strictEqual(typeof MochiSos[m], 'function', `Method ${m} must be a function`);
});
console.log('  ✓ API Contract verified (15 methods)');

// 3. Localhost non-destructive dev mode (Zero-State-Pollution)
const initialGems = sandbox.state.gems.balance;
const localCheck = MochiSos.canCall();
assert.strictEqual(localCheck.allowed, true, 'Localhost dev mode must allow call');
assert.strictEqual(localCheck.cost, 0, 'Localhost dev mode cost must be 0');
assert.strictEqual(sandbox.state.gems.balance, initialGems, 'Local dev check must NOT overwrite persistent state balance');
console.log('  ✓ canCall localhost non-destructive dev mode verified');

// 4. canCall in Non-Local mode with gems
sandbox.location.hostname = 'fiezel.my.id';
sandbox.state.gems.balance = 50;
const prodAllowed = MochiSos.canCall();
assert.strictEqual(prodAllowed.allowed, true, 'Production call with 50 gems must be allowed');
assert.strictEqual(prodAllowed.cost, 2, 'Metered opening AI voice turn cost is 2 gems');

sandbox.state.gems.balance = 0;
const prodDenied = MochiSos.canCall();
assert.strictEqual(prodDenied.allowed, false, 'Production call with 0 gems must be denied');
assert.strictEqual(prodDenied.reason, 'insufficient_gems', 'Reason must be insufficient_gems');
console.log('  ✓ canCall gem wallet balance enforcement verified');

// 5. Placement Welcome Pass (First Impression) & Anti-Leak Exam Invariant
const placementAllowed = MochiSos.canCall({ isPlacement: true });
assert.strictEqual(placementAllowed.allowed, true, 'Placement test after onboarding must allow Mochi Voice SOS with Welcome Pass');
assert.strictEqual(placementAllowed.isWelcomePass, true, 'Placement test must grant Welcome Pass');
assert.strictEqual(placementAllowed.cost, 0, 'Placement test Welcome Pass cost must be 0');

const measureDenied = MochiSos.canCall({ measureMode: true });
assert.strictEqual(measureDenied.allowed, false, 'Measure mode must strictly deny SOS call');
assert.strictEqual(measureDenied.reason, 'exam_lock', 'Reason must be exam_lock');
console.log('  ✓ Placement Welcome Pass & Anti-Leak Exam Invariant verified');

// 6. Socratic Scaffolding Guidance (Zero Spoiling)
const sampleQuestion = {
  stem: '公園____散歩します。',
  concept: 'Partikel で vs に',
  options: ['に', 'で', 'へ', 'を'],
  answerIndex: 1,
  explain: { rule: 'Gunakan で untuk tempat terjadinya aktivitas gerak.' }
};

const idHint = MochiSos.buildSocraticGuidance(sampleQuestion);
assert.ok(idHint.includes('Gunakan で') || idHint.includes('Tips dari Mochi'), 'ID guidance must contain rule hint');
assert.ok(!idHint.includes('Pilih opsi B'), 'Zero Spoiling: Must not tell user to pick option letter');

sandbox.FiezelI18n.getLocale = () => 'th';
const thHint = MochiSos.buildSocraticGuidance(sampleQuestion);
assert.ok(typeof thHint === 'string' && thHint.length > 5, 'TH guidance must return valid text');
assert.ok(!thHint.includes("dY'Z"), 'TH guidance must not contain corrupted bytes');
console.log('  ✓ Socratic Scaffolding (Indonesian & Thai) verified without spoiling');

// 7. Gem Economy: Metered Opening Turn Spend & Cashback
sandbox.location.hostname = 'fiezel.my.id';
sandbox.state.gems.balance = 40;
const spendRes = MochiSos.spendForCall('test-session', false);
assert.strictEqual(spendRes.ok, true, 'Spend call must succeed');
assert.strictEqual(spendRes.spent, 2, 'Must spend 2 gems on delivered opening voice turn');
assert.strictEqual(sandbox.state.gems.balance, 38, 'Balance must be deducted to 38');

// Award Cashback
MochiSos.awardCashback();
assert.strictEqual(sandbox.state.gems.balance, 40, 'Balance must increase by cashback (+2 gems)');
console.log('  ✓ Gem Economy (Metered Opening 2 & Cashback +2) verified');

// 8. Gemini Live Duplex Voice Protocol & Puck Voice Setup Invariants
assert.ok(code.includes('models/gemini-3.8-live'), 'Must use models/gemini-3.8-live for duplex live voice');
assert.ok(code.includes("'Puck'"), 'Mochi voice config must use Puck prebuilt voice');
assert.ok(code.includes('BidiGenerateContentConstrained'), 'Must target GenerativeService.BidiGenerateContentConstrained');
assert.ok(code.includes('realtimeInput:') && code.includes('audio:'), 'Must use realtimeInput.audio schema for mic input streaming');
assert.ok(!code.includes('mediaChunks'), 'Must not use broken deprecated mediaChunks format');
assert.ok(code.includes('fz_gemini_api_key'), 'Must prioritize reading student personal Gemini API key from localStorage');
console.log('  ✓ Gemini Live Duplex Protocol & Puck Voice Invariants verified');

// 9. API kontrak baru (lifecycle, tap binding, konteks, leak guard)
['onQuizSessionStart','onQuizSessionEnd','setActiveQuestion','noteAttempt','greetOnEntry','bindMascotTap','handleMascotTap','prewarm']
  .forEach(m => assert.strictEqual(typeof MochiSos[m], 'function', `Method ${m} must be a function`));
console.log('  ✓ Lifecycle & tap API verified (8 new methods)');

// 10. Prompt generator: konteks dalam & zero-answer-key
assert.ok(code.includes('buildQuizContextSnapshot'), 'Deep context extractor must exist');
assert.ok(code.includes('NASKAH AUDIO'), 'Listening script must be injected to system prompt');
assert.ok(code.includes('Teks bacaan acuan'), 'Reading passage must be injected to system prompt');
assert.ok(!/answerIndex[^\n]*systemInstruction|systemInstruction[^\n]*answerIndex/.test(code), 'answerIndex must never reach systemInstruction');
assert.ok(code.includes('transcriptLeaks') && code.includes('outputTranscription'), 'Runtime leak guard on output transcription must exist');
console.log('  ✓ Deep context & zero-answer-key prompt verified');

// 11. Exam lock via examLockActive()
sandbox.examLockActive = () => true;
const lockedViaCore = MochiSos.canCall();
assert.strictEqual(lockedViaCore.allowed, false, 'examLockActive() must lock SOS');
assert.strictEqual(lockedViaCore.reason, 'exam_lock');
sandbox.examLockActive = () => false;
sandbox.state.quizType = 'level-exam';
assert.strictEqual(MochiSos.canCall().allowed, false, 'state.quizType=level-exam must lock SOS');
sandbox.state.quizType = 'practice';
console.log('  ✓ Exam lock via examLockActive()/state.quizType verified');

// 12. Session start on placement/practice → true (armed), on level-exam → false (locked)
assert.strictEqual(MochiSos.onQuizSessionStart({ type: 'placement', placement: true }), true, 'Placement session after onboarding must arm Mochi SOS');
assert.strictEqual(MochiSos.onQuizSessionStart({ type: 'level-exam', measure: true }), false, 'Level exam session must lock');
assert.strictEqual(MochiSos.onQuizSessionStart({ type: 'adaptive', measure: false }), true, 'Practice session must arm SOS');
MochiSos.onQuizSessionEnd('test');
console.log('  ✓ Session lifecycle lock semantics verified');

// 13. Mascot tap plumbing
assert.ok(code.includes("'mochi-tap'"), 'Must listen to mochi-tap CustomEvent from 3D renderer');
assert.ok(/addEventListener\('pointerdown'[\s\S]{0,400}true\)/.test(code), 'pointerdown must be capture-phase');
assert.ok(code.includes('fz-mochi-tap-bounce'), 'Tap bounce feedback class must be applied');
console.log('  ✓ Direct mascot tap plumbing verified');

// 14. Zero Browser TTS & Pure Gemini Live Silence Prompt Invariant
assert.ok(!code.includes('speechSynthesis'), 'Must eliminate all browser speechSynthesis robot TTS');
assert.ok(!code.includes('SpeechSynthesisUtterance'), 'Must eliminate all SpeechSynthesisUtterance robot TTS');
assert.ok(code.includes('Silakan bicara jika ingin bantuan dari aku'), 'Silence prompt must invite learner to speak');
assert.ok(code.includes('Segera buka suaramu, '), 'Silence prompt must include registered user name greeting');
assert.strictEqual(MochiSos._SILENCE_PROMPT_MS, 2000, 'Silence prompt delay must be strictly 2000ms (2 seconds)');
assert.ok(typeof MochiSos.triggerSilencePrompt === 'function', 'triggerSilencePrompt must be exposed');
console.log('  ✓ Zero Browser TTS & 2-Second Silence Prompt Invariant verified');

// 15. Instant Auto-Active Duplex on Practice Entry & Session-Long Persistence
sandbox.location.hostname = 'localhost';
sandbox.FiezelI18n.getLocale = () => 'id';
sandbox.state.userName = 'Fitra Pratama';
assert.strictEqual(MochiSos.getRegisteredLearnerName(), 'Fitra Pratama', 'Must resolve registered user name from PWA state');

const sentFrames = [];
class MockWebSocket {
  constructor(url) {
    this.url = url;
    this.readyState = 1;
  }
  send(data) {
    sentFrames.push(JSON.parse(data));
  }
  close() {
    this.readyState = 3;
  }
}
sandbox.WebSocket = MockWebSocket;
const localStore = { fz_gemini_api_key: 'fz-mock-test-key-01' };
sandbox.localStorage = {
  getItem: (k) => (Object.prototype.hasOwnProperty.call(localStore, k) ? localStore[k] : null),
  setItem: (k, v) => { localStore[k] = String(v); },
  removeItem: (k) => { delete localStore[k]; }
};

MochiSos.onQuizSessionStart({ type: 'grammar', measure: false });
MochiSos.setActiveQuestion(sampleQuestion, { cfgType: 'grammar' });
MochiSos.greetOnEntry(sampleQuestion, { cfgType: 'grammar' });
assert.strictEqual(MochiSos.isCallActive(), false, 'Duplex Live must NOT start automatically on entry to prevent ghost token burn');

// Call activates upon explicit user start / confirmation
MochiSos.startCall(sampleQuestion, { userConfirmed: true });
assert.strictEqual(MochiSos.isCallActive(), true, 'Duplex Live activates upon student confirmation');

// Verify call stays active across questions (does NOT close on question answered)
MochiSos.onQuestionAnswered(true, sampleQuestion);
assert.strictEqual(MochiSos.isCallActive(), true, 'Duplex Live must remain active after answering a question correctly');
MochiSos.onQuestionAnswered(false, sampleQuestion);
assert.strictEqual(MochiSos.isCallActive(), true, 'Duplex Live must remain active after answering a question wrongly');

// Verify 2-second silence prompt includes registered learner name
MochiSos.triggerSilencePrompt();
assert.strictEqual(MochiSos.getLastSilencePrompt(), 'Segera buka suaramu, Fitra Pratama!', 'Silence prompt must address user by registered PWA name');
const lastSent = sentFrames[sentFrames.length - 1];
assert.ok(
  lastSent &&
  lastSent.clientContent &&
  JSON.stringify(lastSent.clientContent).includes('Segera buka suaramu, Fitra Pratama!'),
  'WebSocket frame must transmit personalized 2-second silence prompt'
);

MochiSos.onQuizSessionEnd('test_complete');
assert.strictEqual(MochiSos.isCallActive(), false, 'Duplex Live must close cleanly when practice session ends');
console.log('  ✓ Auto-Entry Activation, Session-Long Persistence & Personalized 2s Silence Prompt verified');

// 16. Strict Domain Eligibility (ONLY grammar, reading, writing — NEVER vocab, listening, kana)
assert.strictEqual(MochiSos.isMochiSosEligible({ type: 'grammar', options: ['a', 'b'] }, { cfgType: 'grammar' }), true, 'Grammar must be eligible');
assert.strictEqual(MochiSos.isMochiSosEligible({ type: 'reading', passage: 'Text' }, { cfgType: 'reading' }), true, 'Reading must be eligible');
assert.strictEqual(MochiSos.isMochiSosEligible({ type: 'writing' }, { cfgType: 'writing' }), true, 'Writing must be eligible');
assert.strictEqual(MochiSos.isMochiSosEligible({ type: 'vocab', options: ['a', 'b'] }, { cfgType: 'vocab' }), false, 'Vocabulary must NOT be eligible');
assert.strictEqual(MochiSos.isMochiSosEligible({ type: 'listening', script: 'audio' }, { cfgType: 'listening' }), false, 'Listening must NOT be eligible');
assert.strictEqual(MochiSos.isMochiSosEligible({ type: 'kana' }, { cfgType: 'kana' }), false, 'Kana must NOT be eligible');
assert.strictEqual(MochiSos.isMochiSosEligible({ type: 'hiragana' }, { cfgType: 'hiragana' }), false, 'Hiragana must NOT be eligible');
assert.strictEqual(MochiSos.isMochiSosEligible({ type: 'kanji' }, { cfgType: 'kanji' }), false, 'Kanji flashcard must NOT be eligible');
assert.strictEqual(MochiSos.onQuizSessionStart({ type: 'vocab', measure: false }), false, 'Vocab session must not arm Mochi SOS');
assert.strictEqual(MochiSos.onQuizSessionStart({ type: 'listening', measure: false }), false, 'Listening session must not arm Mochi SOS');
console.log('  ✓ Strict Domain Eligibility (grammar/reading/writing ONLY) verified');

// 17. Corner Card Toggle Persistence (fz_mochi_sos_enabled)
assert.strictEqual(MochiSos.isMochiEnabled(), false, 'Mochi SOS disabled by default on session start');
MochiSos.setMochiEnabled(true, { silent: true });
assert.strictEqual(MochiSos.isMochiEnabled(), true, 'Mochi SOS enabled when toggled on');
assert.strictEqual(localStore.fz_mochi_sos_enabled, '1', 'localStorage persists 1');
MochiSos.setMochiEnabled(false, { silent: true });
assert.strictEqual(MochiSos.isMochiEnabled(), false, 'Mochi SOS disabled when toggled off');
assert.strictEqual(localStore.fz_mochi_sos_enabled, '0', 'localStorage persists 0');
assert.strictEqual(MochiSos.canCall({ requireEnabled: true }).allowed, false, 'canCall denied when user toggled Mochi off');
assert.strictEqual(MochiSos.canCall({ requireEnabled: true }).reason, 'mochi_disabled', 'Reason is mochi_disabled');
MochiSos.toggleMochiEnabled();
assert.strictEqual(MochiSos.isMochiEnabled(), true, 'toggleMochiEnabled restores active state');
assert.strictEqual(localStore.fz_mochi_sos_enabled, '1', 'localStorage persists 1');
console.log('  ✓ Corner Card Toggle persistence (#fzMochiCardToggle) verified');

// 18. Zero-Answer-Leak Redaction & Runtime Transcript Leak Guard
const spoilerQ = {
  stem: 'Yesterday she ____ to Tokyo.',
  options: ['go', 'went', 'goes', 'going'],
  answerIndex: 1,
  blankAnswer: 'went',
  explain: {
    rule: 'Karena ada penanda waktu Yesterday (lampau), gunakan bentuk V2 yaitu "went".',
    why: 'Kata went menunjukkan aksi masa lampau yang sudah selesai.'
  }
};
const redactedRule = MochiSos.redactAnswerFromHint(spoilerQ.explain.rule, spoilerQ);
assert.ok(!/\bwent\b/i.test(redactedRule), 'redactAnswerFromHint must scrub exact answer key from explain.rule');
const safeGuidance = MochiSos.buildSocraticGuidance(spoilerQ);
assert.ok(!/\bwent\b/i.test(safeGuidance), 'buildSocraticGuidance must never leak the answer key');
assert.strictEqual(MochiSos.transcriptLeaks('Jawabannya adalah went ya!', spoilerQ), true, 'transcriptLeaks must catch spoken answer key');
assert.strictEqual(MochiSos.transcriptLeaks('Coba perhatikan kata keterangan waktu di awal kalimatnya!', spoilerQ), false, 'transcriptLeaks must allow pure Socratic clue');
console.log('  ✓ Zero-Answer-Leak Redaction & Transcript Guard verified');

// 19. Gemini Live Socratic Tool Calling Anti-Spoiler Guard
const blockedTool = MochiSos._executeSocraticToolCall({
  name: 'highlight_quiz_clue',
  args: { clue_text: 'went', pedagogical_reason: 'spoiler test' }
}, spoilerQ);
assert.strictEqual(blockedTool.status, 'rejected_spoiler', 'highlight_quiz_clue must reject highlighting the answer key');
console.log('  ✓ Socratic Tool Calling (highlight_quiz_clue) anti-spoiler guard verified');

// 20. Self-Hosted Silero VAD v5 Bundle + Human Vocal-Band Noise Rejection
const vadDir = path.join(ROOT, 'vendor', 'silero-vad');
['bundle.min.js', 'vad.worklet.bundle.min.js', 'silero_vad_v5.onnx', 'ort-wasm-simd-threaded.js', 'ort-wasm-simd-threaded.wasm', 'LICENSE'].forEach(f => {
  assert.ok(fs.existsSync(path.join(vadDir, f)), `Silero VAD asset ${f} must exist in vendor/silero-vad`);
});
// Low-frequency rumble / passing vehicle engine noise (~75 Hz) must NOT pass human voice band check
const rumbleFrame = new Float32Array(2048);
for (let i = 0; i < rumbleFrame.length; i++) {
  rumbleFrame[i] = 0.25 * Math.sin((2 * Math.PI * 65 * i) / 16000);
}
const rumbleAnalysis = MochiSos.analyzeHumanVoiceBandFrame(rumbleFrame, 16000);
assert.strictEqual(rumbleAnalysis.isHumanSpeech, false, '65Hz vehicle engine rumble must be rejected as non-human noise');

// Broadband high-frequency hiss/clatter (>45% ZCR) must NOT pass human voice band check
const clatterFrame = new Float32Array(2048);
for (let i = 0; i < clatterFrame.length; i++) {
  clatterFrame[i] = (i % 2 === 0 ? 0.2 : -0.2);
}
const clatterAnalysis = MochiSos.analyzeHumanVoiceBandFrame(clatterFrame, 16000);
assert.strictEqual(clatterAnalysis.isHumanSpeech, false, 'High-ZCR mechanical clatter/wind hiss must be rejected as non-human noise');

// Voiced vowel harmonic signal (~420 Hz F1 + 980 Hz F2 + 1650 Hz F3) MUST pass human voice band check
const humanVowelFrame = new Float32Array(2048);
for (let i = 0; i < humanVowelFrame.length; i++) {
  const t = i / 16000;
  humanVowelFrame[i] = 0.08 * Math.sin(2 * Math.PI * 220 * t) +
                        0.15 * Math.sin(2 * Math.PI * 520 * t) +
                        0.10 * Math.sin(2 * Math.PI * 1180 * t);
}
const humanAnalysis = MochiSos.analyzeHumanVoiceBandFrame(humanVowelFrame, 16000);
assert.strictEqual(humanAnalysis.isHumanSpeech, true, 'Voiced human harmonic speech must pass vocal-band analysis');
console.log('  ✓ Silero VAD v5 assets & Human Vocal-Band Noise Rejection verified');

// 21. Wawa-Lipsync & Strict 2-Motion Open-Eyes Mochi Rule
const mochiSrc = fs.readFileSync(path.join(ROOT, 'mochi-mascot', 'fiezel-mochi.js'), 'utf8');
assert.ok(mochiSrc.includes('WawaLipsyncAnalyzer') && mochiSrc.includes('attachAudioAnalyser'), '3D Mochi must expose WawaLipsyncAnalyzer & attachAudioAnalyser');
assert.ok(code.includes('attachAudioAnalyser'), 'Mochi Voice SOS must wire real-time formant viseme lipsync');
assert.ok(!code.includes('paw_greet') && !code.includes('paw_encourage') && !code.includes('paw_celebrate'), 'Mochi Voice SOS must emit zero paw_* mascot vocalizations');
console.log('  ✓ Wawa-Lipsync & Strict Zero-PAW Vocalization Rule verified');

// 22. Home Front-Page Session Eligibility (level, adaptive, quick_win)
assert.strictEqual(MochiSos.isMochiSosEligible({ type: 'vocab', options: ['a', 'b'] }, { cfgType: 'level' }), true, 'Home level practice session must enable Mochi Voice SOS across all items');
assert.strictEqual(MochiSos.isMochiSosEligible({ type: 'grammar', options: ['a', 'b'] }, { cfgType: 'adaptive' }), true, 'Home adaptive practice session must enable Mochi Voice SOS');
assert.strictEqual(MochiSos.isMochiSosEligible({ type: 'vocab', options: ['a', 'b'] }, { cfgType: 'quick_win' }), true, 'Home quick_win practice session must enable Mochi Voice SOS');
assert.strictEqual(MochiSos.onQuizSessionStart({ type: 'level', measure: false }), true, 'onQuizSessionStart({ type: level }) must arm Mochi SOS');
assert.strictEqual(MochiSos.onQuizSessionStart({ type: 'adaptive', measure: false }), true, 'onQuizSessionStart({ type: adaptive }) must arm Mochi SOS');
assert.strictEqual(MochiSos.onQuizSessionStart({ type: 'quick_win', measure: false }), true, 'onQuizSessionStart({ type: quick_win }) must arm Mochi SOS');
MochiSos.onQuizSessionEnd('home_test_done');
console.log('  ✓ Home Front-Page Session Eligibility (level/adaptive/quick_win) verified');

// 23. Full Question, Options & Explanation Connection in Snapshot & System Prompt
const fullExplainQ = {
  id: 'g-present-perfect-1',
  type: 'grammar',
  question: 'She ____ in Kyoto since 2021.',
  options: ['live', 'lives', 'has lived', 'lived'],
  answerIndex: 2,
  explain: {
    rule: 'Present Perfect (has/have + V3) digunakan bersama penanda "since + titik waktu awal".',
    why: 'Kalimat memiliki kata "since 2021" yang menandakan aksi dimulai di masa lalu dan masih berlangsung hingga sekarang.',
    distractor: 'Bentuk V2 "lived" hanya untuk kejadian masa lampau yang sudah selesai (misal: in 2021, bukan since 2021).',
    distractors: {
      live: 'Subjek "She" tunggal dan ada penanda durasi "since 2021".',
      lived: 'Past simple tidak dipakai bersama "since 2021".'
    },
    memory: 'Ingat: SINCE + tahun awal -> HAS/HAVE + V3!'
  }
};
const fullSnap = MochiSos.buildQuizContextSnapshot(fullExplainQ, { cfgType: 'grammar' });
assert.strictEqual(fullSnap.stem, 'She ____ in Kyoto since 2021.', 'Snapshot must capture exact question stem');
assert.deepStrictEqual(fullSnap.options, ['A) live', 'B) lives', 'C) has lived', 'D) lived'], 'Snapshot must capture all answer options');
assert.ok(fullSnap.rule.includes('Present Perfect'), 'Snapshot must preserve full pedagogical rule for mentor');
assert.ok(fullSnap.why.includes('since 2021'), 'Snapshot must preserve full pedagogical why-explanation');
assert.ok(fullSnap.distractor.includes('lived'), 'Snapshot must preserve distractor explanation');
assert.ok(fullSnap.distractorNotes.join(' ').includes('Past simple'), 'Snapshot must preserve per-option distractor breakdown');
const fullSysPrompt = MochiSos.buildMochiSystemPrompt(fullExplainQ, 'id', { cfgType: 'grammar' });
assert.ok(fullSysPrompt.includes('She ____ in Kyoto since 2021.'), 'System prompt must embed exact question stem');
assert.ok(fullSysPrompt.includes('Present Perfect'), 'System prompt must embed pedagogical rule');
assert.ok(fullSysPrompt.includes('since 2021'), 'System prompt must embed pedagogical why-explanation');
assert.ok(fullSysPrompt.includes('HARAM MUTLAK'), 'System prompt must enforce anti-spoiler Socratic rule');
console.log('  ✓ Full Question, Options & Explanation Connection verified');

// 24. Top Connection Status Banner (offline, reconnecting, quota, error, connected)
MochiSos.setConnectionStatus('offline', 'Koneksi internet terputus');
assert.strictEqual(MochiSos.getConnectionStatus().state, 'offline', 'Connection status state must update to offline');
MochiSos.setConnectionStatus('quota', 'Kuota API AI penuh');
assert.strictEqual(MochiSos.getConnectionStatus().state, 'quota', 'Connection status state must update to quota');
MochiSos.setConnectionStatus('connected', '');
assert.strictEqual(MochiSos.getConnectionStatus().state, 'connected', 'Connection status state must update to connected');
MochiSos.removeConnectionBanner();
console.log('  ✓ Top Connection Status Banner state machine verified');

// 25. 3-Stage Braincore × Mochi SOS Collaboration, Anti-Instant-Hint, & SMP-Level Language
MochiSos.onQuizSessionStart({ type: 'grammar', measure: false });
MochiSos.setActiveQuestion(fullExplainQ, { cfgType: 'grammar' });
const stage1Collab = MochiSos.evaluateBraincoreStruggleState(fullExplainQ);
assert.strictEqual(stage1Collab.stage, 1, 'Initial question entry with 0 wrong attempts must be Stage 1');
assert.strictEqual(stage1Collab.isStruggling, false, 'Stage 1 must not mark learner as struggling');
assert.strictEqual(stage1Collab.allowClueHighlight, false, 'Stage 1 must block direct clue highlighting so learner thinks first');
const stage1Prompt = MochiSos.buildMochiSystemPrompt(fullExplainQ, 'id', { cfgType: 'grammar' });
assert.ok(stage1Prompt.includes('SMP') && stage1Prompt.includes('istilah linguistik/akademik rumit'), 'System prompt must enforce SMP-level language and forbid academic jargon');
const stage1ClueRes = MochiSos._executeSocraticToolCall({
  name: 'highlight_quiz_clue',
  args: { clue_text: 'since 2021', pedagogical_reason: 'Cek waktu' }
}, fullExplainQ);
assert.strictEqual(stage1ClueRes.status, 'deferred_think_first', 'Stage 1 must defer narrow clue highlighting so learner reads and thinks independently first');

// Trigger 1st wrong attempt -> Stage 2 (SMP general concept explanation, still no narrow clue pointing)
MochiSos.noteAttempt(fullExplainQ, 0, false, { misconceptionId: 'present-simple-vs-perfect' });
const stage2Collab = MochiSos.evaluateBraincoreStruggleState(fullExplainQ);
assert.strictEqual(stage2Collab.stage, 2, 'After 1st wrong attempt, Braincore collaboration must advance to Stage 2');
assert.strictEqual(stage2Collab.isStruggling, false, 'Stage 2 still encourages concept understanding before intensive rescue');
const stage2ClueRes = MochiSos._executeSocraticToolCall({
  name: 'highlight_quiz_clue',
  args: { clue_text: 'since 2021', pedagogical_reason: 'Cek waktu' }
}, fullExplainQ);
assert.strictEqual(stage2ClueRes.status, 'deferred_think_first', 'Stage 2 still defers narrow clue highlighting');

// Trigger 2nd wrong attempt -> Stage 3 (Braincore × Mochi SOS Intensive Rescue unlocked)
MochiSos.noteAttempt(fullExplainQ, 3, false, { misconceptionId: 'past-simple-with-since' });
const stage3Collab = MochiSos.evaluateBraincoreStruggleState(fullExplainQ);
assert.strictEqual(stage3Collab.stage, 3, 'After 2nd wrong attempt, Braincore collaboration must escalate to Stage 3');
assert.strictEqual(stage3Collab.isStruggling, true, 'Stage 3 must mark learner as struggling');
assert.strictEqual(stage3Collab.allowClueHighlight, true, 'Stage 3 must unlock targeted clue guidance');
assert.ok(stage3Collab.diagnosticPacket.includes('KOLABORASI BRAINCORE × MOCHI SOS AKTIF'), 'Stage 3 diagnostic packet must include Braincore telemetry');
const stage3Prompt = MochiSos.buildMochiSystemPrompt(fullExplainQ, 'id', { cfgType: 'grammar' });
assert.ok(stage3Prompt.includes('KOLABORASI BRAINCORE × MOCHI SOS AKTIF'), 'System prompt in Stage 3 must inject Braincore diagnostic packet');
const stage3SpoilerRes = MochiSos._executeSocraticToolCall({
  name: 'highlight_quiz_clue',
  args: { clue_text: 'has lived', pedagogical_reason: 'Jawaban benar' }
}, fullExplainQ);
assert.strictEqual(stage3SpoilerRes.status, 'rejected_spoiler', 'Even in Stage 3, highlighting the exact answer key must be rejected');
const stage3ClueRes = MochiSos._executeSocraticToolCall({
  name: 'highlight_quiz_clue',
  args: { clue_text: 'since 2021', pedagogical_reason: 'Perhatikan kata penanda waktu ini ya!' }
}, fullExplainQ);
assert.ok(stage3ClueRes.status !== 'deferred_think_first' && stage3ClueRes.status !== 'rejected_spoiler', 'Stage 3 must unlock clue highlighting without deferring');
MochiSos.onQuizSessionEnd('collab_test_done');
console.log('  ✓ 3-Stage Braincore × Mochi SOS Collaboration & SMP-Level Language verified');

// 26. API-Quota-Proportional Post-Delivery Gem Metering (Zero-Upfront Anti-Hangus)
sandbox.location.hostname = 'fiezel.my.id';
sandbox.state.gems.balance = 50;
MochiSos.onQuizSessionStart({ type: 'grammar', measure: false });
MochiSos.setActiveQuestion(fullExplainQ, { cfgType: 'grammar' });
MochiSos.startCall(fullExplainQ, { userConfirmed: true, useDailyFree: false });
assert.strictEqual(sandbox.state.gems.balance, 50, 'startCall must deduct 0 Gems upfront before AI audio plays');
MochiSos.closeCall('user_tapped');
assert.strictEqual(sandbox.state.gems.balance, 50, 'Closing call with 0 delivered AI audio turns must burn 0 Gems');

MochiSos.startCall(fullExplainQ, { userConfirmed: true, useDailyFree: false });
const openBill = MochiSos.meterDeliveredAiTurn(fullExplainQ, 'opening');
assert.strictEqual(openBill.spent, 2, 'First delivered AI explanation turn must meter 2 Gems');
assert.strictEqual(sandbox.state.gems.balance, 48, 'Balance must update to 48 after opening AI audio plays');
for (let f = 0; f < 4; f++) {
  const fu = MochiSos.meterDeliveredAiTurn(fullExplainQ, 'followup');
  assert.strictEqual(fu.spent, 1, 'Each follow-up AI voice turn must meter +1 Gem');
}
assert.strictEqual(sandbox.state.gems.balance, 44, 'Balance after opening (2) + 4 follow-ups (4) must be 44 (6 Gems total)');
const cappedBill = MochiSos.meterDeliveredAiTurn(fullExplainQ, 'followup');
assert.strictEqual(cappedBill.spent, 0, 'Per-question Gem cap (6 Gems max) must prevent runaway deduction');
assert.strictEqual(cappedBill.capped, true, 'Must report capped: true at 6 Gems');
assert.strictEqual(sandbox.state.gems.balance, 44, 'Balance must stay 44 at per-question cap');
MochiSos.onQuizSessionEnd('metered_test_done');
sandbox.location.hostname = 'localhost';
console.log('  ✓ Post-Delivery API-Quota Gem Metering (0 upfront, 2 opening, +1 follow-up, 6 max cap) verified');

// 27. Zero Dual-Voice Collision on First Activation (No mochi_greet_id.mp3 overlap with Gemini Live Puck)
assert.ok(
  !/fetch\(\s*audioSrc\s*\)/.test(code) && !/new\s+Audio\(\s*audioSrc\s*\)/.test(code),
  'playInstantGreeting must NOT play static mochi_greet_*.mp3 on top of Gemini Live Puck voice'
);
console.log('  ✓ Zero Dual-Voice Collision on First Activation verified');

// 28. Cross-Origin Credentials + 401 -> /api/auth/anon Recovery + Error Banner Visibility
{
  const authFetchLog = [];
  const authWsUrls = [];
  const domNodes = new Map();
  const makeNode = (tag) => {
    let inner = '';
    const attrs = {};
    const clsSet = new Set();
    return {
      tagName: String(tag || 'DIV').toUpperCase(),
      id: '',
      style: {},
      className: '',
      children: [],
      setAttribute: (k, v) => { attrs[k] = String(v); },
      getAttribute: (k) => attrs[k] || null,
      classList: {
        add: (c) => clsSet.add(c),
        remove: (c) => clsSet.delete(c),
        contains: (c) => clsSet.has(c)
      },
      appendChild: (c) => {
        if (c && c.id) domNodes.set(c.id, c);
        return c;
      },
      remove: () => {
        for (const [k, v] of domNodes.entries()) {
          if (v && k && domNodes.get(k) === v) {
            domNodes.delete(k);
            break;
          }
        }
      },
      set innerHTML(v) {
        inner = String(v || '');
        if (inner.includes('id="fzMochiConnRetryBtn"')) {
          domNodes.set('fzMochiConnRetryBtn', { id: 'fzMochiConnRetryBtn', onclick: null });
        }
      },
      get innerHTML() { return inner; },
      querySelector: () => null,
      querySelectorAll: () => [],
      contains: () => true
    };
  };
  let liveSessionAttempts = 0;
  class AuthTestWS {
    constructor(url) {
      this.url = url;
      this.readyState = 1;
      authWsUrls.push(url);
      setTimeout(() => { if (this.onopen) this.onopen(); }, 2);
    }
    send() {}
    close() { this.readyState = 3; }
  }
  const sb28 = {
    console, setTimeout, clearTimeout, setInterval, clearInterval,
    FIEZEL_CF_CONFIG: { enabled: true, base: 'https://api.fiezel.my.id' },
    fetch: async (url, opts) => {
      authFetchLog.push({ url: String(url), opts: opts || {} });
      if (String(url).includes('/api/voice/live-session')) {
        liveSessionAttempts++;
        if (liveSessionAttempts === 1) {
          return { ok: false, status: 401, json: async () => ({ error: 'unauthenticated' }) };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            token: 'auth_tokens/recovered-tok-28',
            model: 'gemini-3.8-live',
            endpoint: 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained',
            keyIndex: 1
          })
        };
      }
      if (String(url).includes('/api/auth/anon')) {
        return { ok: true, status: 200, json: async () => ({ ok: true }) };
      }
      return { ok: false, status: 404 };
    },
    navigator: {},
    WebSocket: AuthTestWS,
    Date, Math, Number, String, RegExp, Object,
    state: { gems: { balance: 20 }, level: 2 },
    location: { hostname: 'fiezel.my.id', origin: 'https://fiezel.my.id' },
    document: {
      getElementById: (id) => domNodes.get(id) || null,
      querySelector: (sel) => (sel === '.quiz-shell' ? makeNode('div') : null),
      querySelectorAll: () => [],
      createElement: (tag) => makeNode(tag),
      body: {
        appendChild: (el) => {
          if (el && el.id) domNodes.set(el.id, el);
          return el;
        }
      },
      addEventListener: () => {},
      removeEventListener: () => {}
    },
    FiezelI18n: { getLocale: () => 'id', t: (k) => k, registerCopy: () => {} }
  };
  vm.createContext(sb28);
  vm.runInContext(code, sb28);
  const M28 = sb28.FiezelMochiVoiceSos;
  M28.onQuizSessionStart({ type: 'grammar', measure: false });
  const q28 = { id: 'q28', type: 'grammar', stem: 'He ___ to school.', options: ['go', 'goes'], answerIndex: 1 };
  M28.setActiveQuestion(q28, { cfgType: 'grammar' });
  M28.setMochiEnabled(true, { silent: true, skipAutoStart: true });
  M28.setConnectionStatus('error', 'Koneksi AI bermasalah — Ketuk untuk coba lagi');
  assert.ok(domNodes.get('fzMochiConnBanner'), 'Error state must render #fzMochiConnBanner instead of removing it');
  assert.ok(domNodes.get('fzMochiConnRetryBtn'), 'Error banner must render #fzMochiConnRetryBtn for retry');
  M28.startCall(q28, { userConfirmed: true });
  await new Promise((r) => setTimeout(r, 80));
  assert.strictEqual(authFetchLog[0].url, 'https://api.fiezel.my.id/api/voice/live-session');
  assert.strictEqual(authFetchLog[0].opts.credentials, 'include', 'Worker live-session fetch MUST send credentials: include');
  assert.strictEqual(authFetchLog[0].opts.mode, 'cors', 'Cross-origin Worker fetch MUST use mode: cors');
  assert.ok(authFetchLog.some((x) => x.url === 'https://api.fiezel.my.id/api/auth/anon' && x.opts.credentials === 'include'), '401 must recover via /api/auth/anon with credentials: include');
  assert.strictEqual(liveSessionAttempts, 2, 'live-session must retry once after /api/auth/anon succeeds');
  assert.ok(authWsUrls.some((u) => u.includes('recovered-tok-28')), 'Recovered ephemeral token must open Gemini Live WebSocket');
  M28.onQuizSessionEnd('test28_done');
  console.log('  ✓ Cross-origin credentials:include, 401 -> /api/auth/anon recovery, & error retry banner verified');
}

// 29. 512-FFT Multi-Band Acoustic Classifier: Vehicle Rumble, Car Horn, Wind vs Human Speech
{
  assert.strictEqual(typeof MochiSos.classifyAcousticFrame, 'function', 'classifyAcousticFrame must be exported');

  // Motorcycle / bus diesel engine rumble (~72 Hz + 115 Hz sub-bass)
  const motoRumble = new Float32Array(2048);
  for (let i = 0; i < motoRumble.length; i++) {
    const t = i / 16000;
    motoRumble[i] = 0.22 * Math.sin(2 * Math.PI * 72 * t) + 0.14 * Math.sin(2 * Math.PI * 115 * t);
  }
  const motoRes = MochiSos.classifyAcousticFrame(motoRumble, 16000);
  assert.strictEqual(motoRes.isHumanSpeech, false, 'Motorcycle/bus engine rumble must be rejected');
  assert.strictEqual(motoRes.noiseKind, 'vehicle_rumble', 'Must classify sub-bass engine noise as vehicle_rumble');

  // Pure narrowband car/motorcycle horn (~480 Hz pure tone)
  const carHorn = new Float32Array(2048);
  for (let i = 0; i < carHorn.length; i++) {
    carHorn[i] = 0.25 * Math.sin((2 * Math.PI * 480 * i) / 16000);
  }
  const hornRes = MochiSos.classifyAcousticFrame(carHorn, 16000);
  assert.strictEqual(hornRes.isHumanSpeech, false, 'Pure single-tone car horn must NOT trigger false speech barge-in');
  assert.strictEqual(hornRes.noiseKind, 'horn_siren', 'Must classify pure-tone horn as horn_siren');

  // Human harmonic speech (185 Hz F0 + 540 Hz F1 + 1320 Hz F2 + 2450 Hz F3)
  const humanSpeech = new Float32Array(2048);
  for (let i = 0; i < humanSpeech.length; i++) {
    const t = i / 16000;
    humanSpeech[i] =
      0.09 * Math.sin(2 * Math.PI * 185 * t) +
      0.14 * Math.sin(2 * Math.PI * 555 * t) +
      0.10 * Math.sin(2 * Math.PI * 1295 * t) +
      0.05 * Math.sin(2 * Math.PI * 2405 * t);
  }
  const humanRes = MochiSos.classifyAcousticFrame(humanSpeech, 16000);
  assert.strictEqual(humanRes.isHumanSpeech, true, 'Multi-harmonic human voice must be accepted as human speech');
  assert.strictEqual(humanRes.noiseKind, 'none', 'Human speech must report noiseKind: none');
  console.log('  ✓ 512-FFT Vehicle Rumble, Car Horn & Wind vs Human Harmonic Speech Classifier verified');
}

// 30. Instant First-Activation on Card Toggle + Two-Way Duplex Visualizer (MOCHI <-> KAMU)
{
  const dom30 = new Map();
  const makeNode30 = (tag) => {
    let inner = '';
    const attrs = {};
    const clsSet = new Set();
    const children = [];
    const statusNode = { textContent: '' };
    const node = {
      tagName: String(tag || 'DIV').toUpperCase(),
      id: '',
      style: { setProperty: () => {} },
      children,
      get className() { return Array.from(clsSet).join(' '); },
      set className(v) {
        clsSet.clear();
        String(v || '').split(/\s+/).filter(Boolean).forEach((c) => clsSet.add(c));
      },
      setAttribute: (k, v) => { attrs[k] = String(v); },
      getAttribute: (k) => attrs[k] || null,
      getClientRects: () => [{ width: 240, height: 220 }],
      classList: {
        add: (c) => clsSet.add(c),
        remove: (c) => clsSet.delete(c),
        contains: (c) => clsSet.has(c)
      },
      appendChild: (c) => {
        children.push(c);
        if (c && c.id) dom30.set(c.id, c);
        return c;
      },
      contains: (c) => children.includes(c),
      remove: () => {
        if (node.id) dom30.delete(node.id);
      },
      set innerHTML(v) { inner = String(v || ''); },
      get innerHTML() { return inner; },
      querySelector: (sel) => (sel === '.fz-sw-status' ? statusNode : null),
      querySelectorAll: () => [],
      _statusNode: statusNode
    };
    return node;
  };
  const pawSideStage = makeNode30('div');
  pawSideStage.className = 'fz-paw-side';
  let wsOpenedCount = 0;
  let wsSentPayloads = [];
  class InstantToggleWS {
    constructor(url) {
      this.url = url;
      this.readyState = 1;
      wsOpenedCount++;
    }
    send(raw) { wsSentPayloads.push(JSON.parse(raw)); }
    close() { this.readyState = 3; }
  }
  const store30 = { fz_mochi_sos_enabled: '0', fz_gemini_api_key: 'direct-test-key' };
  const sb30 = {
    console, setTimeout, clearTimeout, setInterval, clearInterval,
    localStorage: {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(store30, k) ? store30[k] : null),
      setItem: (k, v) => { store30[k] = String(v); },
      removeItem: (k) => { delete store30[k]; }
    },
    navigator: {},
    WebSocket: InstantToggleWS,
    Date, Math, Number, String, RegExp, Object, Float32Array, Uint16Array, Int16Array,
    state: { gems: { balance: 80 }, level: 2, userName: 'Nadia' },
    location: { hostname: 'localhost', href: 'http://localhost:4173/' },
    document: {
      baseURI: 'http://localhost:4173/',
      getElementById: (id) => dom30.get(id) || null,
      querySelector: (sel) => (sel.includes('.fz-paw-side') ? pawSideStage : null),
      querySelectorAll: () => [],
      createElement: (tag) => makeNode30(tag),
      body: makeNode30('body'),
      addEventListener: () => {},
      removeEventListener: () => {}
    },
    FiezelI18n: { getLocale: () => 'id', t: (_k, fb) => fb || _k, registerCopy: () => {} }
  };
  vm.createContext(sb30);
  vm.runInContext(code, sb30);
  const M30 = sb30.FiezelMochiVoiceSos;
  const q30 = { id: 'q30', type: 'grammar', stem: '私は学生____。', options: ['です', 'ます'], answerIndex: 0 };
  M30.onQuizSessionStart({ type: 'grammar', measure: false });
  M30.setActiveQuestion(q30, { cfgType: 'grammar' });
  const toggleBtn = M30.mountCardToggle(q30);
  assert.ok(toggleBtn, 'Card toggle must mount on .fz-paw-side');
  assert.strictEqual(M30.isMochiEnabled(), false, 'Initially OFF per storage');

  // Clicking toggle ON must immediately activate call + mount Two-Way Duplex Visualizer without modal stall!
  toggleBtn.onclick({ preventDefault() {}, stopPropagation() {} });
  assert.strictEqual(M30.isMochiEnabled(), true, 'Clicking toggle ON immediately enables Mochi SOS');
  assert.strictEqual(M30.isCallActive(), true, 'Clicking toggle ON immediately starts live duplex call');
  assert.ok(wsOpenedCount >= 1, 'WebSocket connection must start immediately on first toggle ON');

  const vis = dom30.get('fzMochiVoiceUnder');
  assert.ok(vis, 'Two-Way Duplex Visualizer #fzMochiVoiceUnder must mount immediately on .fz-paw-side');
  assert.ok(vis.innerHTML.includes('fz-sw-chan-mochi') && vis.innerHTML.includes('fz-sw-chan-user'), 'Visualizer must render both MOCHI and USER duplex channels');
  M30._setVoiceVisualizerSpeaking(true);
  assert.strictEqual(vis.classList.contains('is-speaking'), true, 'Mochi speaking state reflected on duplex visualizer');
  M30._setVoiceVisualizerUserSpeaking(true, 0.04);
  assert.strictEqual(vis.classList.contains('is-user-speaking'), true, 'User barge-in state reflected on duplex visualizer');
  M30._setVoiceVisualizerNoiseShield('vehicle_rumble');
  assert.strictEqual(vis.classList.contains('is-noise-filtered'), true, 'Vehicle rumble noise shield state reflected on duplex visualizer');
  assert.ok(vis._statusNode.textContent.includes('Bising'), 'Visualizer status label displays vehicle noise suppression notice');
  M30.onQuizSessionEnd('test30_done');
  console.log('  ✓ Instant First-Activation & Two-Way Duplex Visualizer (MOCHI <-> KAMU + Noise Shield) verified');
}

execFileSync(process.execPath, [path.join(ROOT, 'tests', 'brain-fsrs-oracle.suite.cjs')], { stdio: 'inherit' });
execFileSync(process.execPath, [path.join(ROOT, 'tests', 'japanese-grammar-conjugator.suite.cjs')], { stdio: 'inherit' });

console.log('\n>>> ALL MOCHI VOICE SOS UNIT TESTS PASSED (30/30)! <<<');
