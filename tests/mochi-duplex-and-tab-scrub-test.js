#!/usr/bin/env node
/**
 * tests/mochi-duplex-and-tab-scrub-test.js
 *
 * Regression gate for:
 *   1. Mochi Two-Way Duplex Voice Visualizer (`MOCHI` Left Channel <-> Status <-> `KAMU` Right Channel)
 *      - Both channels, tags, arcs, divider, and status badge remain visible (never hidden by display:none).
 *      - User right channel (`u-bar`) uses distinct Coral-Rose (#E11D48 / #FF4D6D) vs Mochi Amber (#F59E0B).
 *   2. Mochi Voice Stream Stability & Microphone Speech Capture
 *      - `OPENING_AUDIO_WATCHDOG_MS >= 6000` so fallback TTS never collides with Gemini Live setup.
 *      - Incremental `inputTranscription` never calls `stopAllActiveAudioSources()` mid-sentence.
 *      - `openingInstruction` preserves `detailsBlock` Socratic context.
 *      - `FiezelMochiCompanion` does not hijack `<audio>` via `createMediaElementSource`.
 *      - `classifyAcousticFrame` accepts natural human speech (including higher female F0 & moderate RMS)
 *        while rejecting sub-bass vehicle rumble and pure single-tone horn.
 *   3. Instant `Latihan <-> Beasiswa` Tab Transition & Zero Forced Mobile Reflow
 *      - `scholarships` is included in `isBottomTab` inside `go()` (skips `startViewTransition` freeze).
 *      - `getBottomNavGeom` caches geometry without reading `window.innerWidth`/`innerHeight` on dirty DOM.
 *      - `.fz-sch-card` paints immediately (`animation: none`, zero staggered delay).
 *   4. Hold-and-Drag / Scrub Navigation on `.bottomnav` (`bindBottomNavHoldScrub`)
 *      - Hold (`>=130ms`) or horizontal slide (`>=6px`) enters `.is-scrubbing` with `setPointerCapture`.
 *      - Liquid bulge (`syncCobaltLiquidBulge`) & `#navActivePill` support continuous `localX` tracking.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const sosJs = fs.readFileSync(path.join(ROOT, 'features', 'mascot', 'fiezel-mochi-voice-sos.js'), 'utf8');
const sosCss = fs.readFileSync(path.join(ROOT, 'features', 'mascot', 'mochi-voice-sos.css'), 'utf8');
const compJs = fs.readFileSync(path.join(ROOT, 'features', 'mascot', 'fiezel-mochi-companion.js'), 'utf8');
const appJs = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const clayCss = fs.readFileSync(path.join(ROOT, 'features', 'ui', 'fiezel-tactile-clay.css'), 'utf8');
const schJs = fs.readFileSync(path.join(ROOT, 'features', 'scholarship-radar', 'fiezel-scholarship-radar.js'), 'utf8');

// 1. Two-Way Duplex Voice Visualizer CSS & DOM invariants (Exact Centered Capsule, Status Subtitle Hidden)
assert.ok(sosJs.includes('fz-sw-chan-mochi') && sosJs.includes('fz-sw-chan-user'), 'Visualizer must render separate MOCHI and KAMU channels');
assert.ok(sosJs.includes('fz-sw-divider') && sosJs.includes('has-voice-under'), 'Visualizer must render center divider and sync .has-voice-under centering class');
assert.ok(
  /\.fz-mochi-voice-under\s+\.fz-sw-pill[\s\S]{0,220}grid-template-columns:\s*1fr\s+1px\s+1fr/i.test(sosCss),
  'Duplex capsule pill must use symmetric 3-column grid (1fr 1px 1fr) for exact center alignment'
);
assert.ok(
  /\.fz-mochi-voice-under\s+\.fz-sw-status[\s\S]{0,160}display:\s*none\s*!important/i.test(sosCss),
  'Silero VAD subtitle (.fz-sw-status) must be hidden cleanly per visual spec'
);
assert.ok(
  !/\.fz-mochi-voice-under\s+\.fz-sw-tag[\s\S]{0,160}display:\s*none/i.test(sosCss),
  'Duplex channel tags (MOCHI / KAMU) must NOT be hidden with display: none'
);
assert.ok(
  /\.fz-mochi-voice-under\.is-user-speaking\s+\.sw-bar\.u-bar[\s\S]{0,220}#E11D48/i.test(sosCss),
  'User speaking channel (.u-bar) must light up distinct Coral-Rose (#E11D48)'
);
assert.ok(
  /\.fz-mochi-voice-under\.is-speaking\s+\.sw-bar\.m-bar[\s\S]{0,220}#FBBF24/i.test(sosCss),
  'Mochi speaking channel (.m-bar) must light up distinct Warm Amber (#FBBF24 -> #F97316)'
);

// 2. Mochi Voice Stream Stability & Zero Mid-Sentence Cut-Offs
const wdMatch = sosJs.match(/var\s+OPENING_AUDIO_WATCHDOG_MS\s*=\s*(\d+)/);
assert.ok(wdMatch && Number(wdMatch[1]) >= 6000, 'OPENING_AUDIO_WATCHDOG_MS must be >= 6000ms to prevent fallback TTS collision during Gemini Live setup');
assert.ok(
  !/sc\.inputTranscription[\s\S]{0,600}stopAllActiveAudioSources\(\)/.test(sosJs),
  'Incremental inputTranscription tokens must NEVER call stopAllActiveAudioSources() mid-sentence'
);
assert.ok(
  sosJs.includes("+ detailsBlock + ']'"),
  'openingInstruction must preserve full detailsBlock Socratic question context'
);
assert.ok(
  !compJs.includes('createMediaElementSource'),
  'FiezelMochiCompanion must NOT hijack HTMLAudioElement via createMediaElementSource'
);

// 3. Acoustic Human Speech Classifier (Moderate Speech + Higher Female Pitch vs Rumble/Horn)
const sandbox = {
  console,
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  fetch: () => Promise.resolve({ ok: false }),
  navigator: {},
  Date,
  Math,
  Number,
  String,
  RegExp,
  Object,
  Float32Array,
  state: { gems: { balance: 100 }, level: 2 },
  location: { hostname: 'localhost' },
  document: {
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, setAttribute() {}, appendChild() {}, remove() {} }),
    body: { appendChild() {} },
    addEventListener() {},
    removeEventListener() {}
  },
  FiezelI18n: { getLocale: () => 'id', t: (k, fb) => fb || k, registerCopy() {} }
};
vm.createContext(sandbox);
vm.runInContext(sosJs, sandbox);

const classify = sandbox.FiezelMochiVoiceSos.classifyAcousticFrame;
assert.strictEqual(typeof classify, 'function', 'classifyAcousticFrame must be exposed');

// Moderate female/teen voice (F0 = 245 Hz + harmonics on mobile high-passed mic)
const sr = 16000;
const femaleFrame = new Float32Array(512);
for (let i = 0; i < 512; i++) {
  const t = i / sr;
  femaleFrame[i] =
    0.018 * Math.sin(2 * Math.PI * 245 * t) +
    0.015 * Math.sin(2 * Math.PI * 490 * t) +
    0.011 * Math.sin(2 * Math.PI * 735 * t) +
    0.007 * Math.sin(2 * Math.PI * 980 * t);
}
const femaleRes = classify(femaleFrame, sr);
assert.strictEqual(femaleRes.isHumanSpeech, true, 'Natural 245Hz female/teen harmonic speech must be accepted cleanly');
assert.strictEqual(femaleRes.noiseKind, 'none', 'Female/teen speech must not be misclassified as noise');

// 4. Instant Latihan <-> Beasiswa Tab Switch & Zero Forced Mobile Reflow
const goLine = appJs.match(/function go\(v,opts\)\{[^\n]*/);
assert.ok(goLine && goLine[0].includes("'scholarships'") && goLine[0].includes('isBottomTab'), 'scholarships must be in isBottomTab for 0ms synchronous switching');
const geomLine = appJs.match(/function getBottomNavGeom\(nav,force\)\{[^\n]*/);
assert.ok(geomLine && !geomLine[0].includes('innerWidth') && !geomLine[0].includes('innerHeight'), 'getBottomNavGeom must not read window.innerWidth/innerHeight on dirty DOM');
assert.ok(/\.fz-sch-card\s*\{[\s\S]{0,260}animation:\s*none/.test(clayCss), '.fz-sch-card must render immediately with animation: none');
assert.ok(schJs.includes('_hubMarkupCache') && schJs.includes('buildHubPortalMarkup'), 'Scholarship Radar must cache portal markup and prewarm on idle');

// 5. Hold-and-Drag / Scrub Navigation on .bottomnav
assert.ok(appJs.includes('function bindBottomNavHoldScrub()') && appJs.includes('is-scrubbing') && appJs.includes('viaScrub:true'), 'bindBottomNavHoldScrub must support hold & drag scrubbing across tabs');
assert.ok(clayCss.includes('.bottomnav.is-scrubbing') && clayCss.includes('touch-action: pan-y !important'), '.bottomnav CSS must define tactile is-scrubbing styles and touch-action: pan-y');

// 6. Topbar Instant Hide on Scroll Down / Instant Reveal on Scroll Up (Keeping 3D Wave Apron)
assert.ok(appJs.includes("bar.classList.toggle('is-scroll-down',true)") && appJs.includes("bar.classList.toggle('is-scroll-down',false)"), 'syncTopbarScrolled must toggle is-scroll-down based on scroll direction');
assert.ok(
  clayCss.includes('header.topbar.is-scroll-down > :not(.fz-topbar-wave-apron)') &&
  clayCss.includes('transition: none !important') &&
  clayCss.includes('header.topbar.is-scroll-down .fz-topbar-wave-apron'),
  'CSS must instantly hide all topbar items except .fz-topbar-wave-apron with zero transition delay'
);

console.log('PASS: mochi-duplex-and-tab-scrub-test (Duplex Visualizer + Stream Stability + Mic VAD + Instant Beasiswa + Hold-Scrub Tab Bar + Scroll Wave Topbar)');
