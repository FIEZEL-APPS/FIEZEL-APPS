/**
 * tests/universal-session-stability-test.js
 * Permanent invariant gate ensuring ZERO force-close / background render() wipe
 * during active practice/quiz/lesson sessions across ALL courses (en, ja, zh).
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const appSrc = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const bootTailSrc = fs.readFileSync(path.join(ROOT, 'features/ui/fiezel-boot-tail.js'), 'utf8');
const mandarinUiSrc = fs.readFileSync(path.join(ROOT, 'features/mandarin/mandarin-ui.js'), 'utf8');

let pass = 0;
function check(name, ok) {
  assert.ok(ok, `[universal-session-stability] FAIL: ${name}`);
  pass++;
  console.log('ok - ' + name);
}

// 1. Canonical interactive session guard exists & includes grammar-lesson
check(
  'isInteractivePracticeActive() dideklarasikan dan diekspor lewat FiezelStage.isInteractiveActive',
  appSrc.includes('function isInteractivePracticeActive()') &&
    appSrc.includes('isInteractiveActive:isInteractivePracticeActive')
);

check(
  'LESSON_STAGE_KINDS menyertakan grammar-lesson agar Bunpo/Grammar terlindungi penuh',
  /LESSON_STAGE_KINDS\s*=\s*new Set\(\[[^\]]*['"]grammar-lesson['"]/.test(appSrc)
);

check(
  'repaintQuietly() berkonsultasi pada isInteractivePracticeActive()',
  /function repaintQuietly\(\)\{if\(isInteractivePracticeActive\(\)/.test(appSrc)
);

// 2. activateAccountState & activateAccountStateFromPuter preserve active view & quiz state
const actStart = appSrc.indexOf('function activateAccountState(');
const actEnd = appSrc.indexOf('function deactivateAccountState(');
const actChunk = appSrc.slice(actStart, actEnd);
check(
  'activateAccountState mempertahankan state.view & state.quizActive serta memakai repaintQuietly()',
  actStart > 0 &&
    actEnd > actStart &&
    actChunk.includes('_prevOpenView') &&
    actChunk.includes('_prevQuizActive') &&
    actChunk.includes('repaintQuietly()') &&
    !actChunk.includes('if(appOpened)render()')
);

// 3. applyAccountCloudSnapshot preserves target course, quizActive, and never calls raw render() mid-practice
const snapStart = appSrc.indexOf('function applyAccountCloudSnapshot(');
const snapEnd = appSrc.indexOf('let accountCloudSyncInflight=');
const snapChunk = appSrc.slice(snapStart, snapEnd);
check(
  'applyAccountCloudSnapshot tidak membajak kursus ja/zh kembali ke en dan tidak memanggil render() saat sesi aktif',
  snapStart > 0 &&
    snapChunk.includes('explicitNonDefaultCourse') &&
    snapChunk.includes('prevQuizActive') &&
    snapChunk.includes('!isInteractivePracticeActive()') &&
    !snapChunk.includes('try{render()}catch(_){}')
);

// 4. renderInner recursive i18n guard (_inRenderInner)
check(
  'render() memasang penjaga reentransi _inRenderInner agar setCourse("ja") tidak memicu render ganda',
  appSrc.includes('let _inRenderInner=false;') &&
    appSrc.includes('_inRenderInner=true;') &&
    appSrc.includes('!_inRenderInner')
);

// 5. Service Worker split-brain healer in fiezel-boot-tail.js respects active quiz/lesson DOM & FiezelStage.isInteractiveActive
check(
  'fiezel-boot-tail.js menahan reload split-brain selama sesi kuis/Bunpo/latihan aktif',
  bootTailSrc.includes('stage.isInteractiveActive') &&
    bootTailSrc.includes('.quiz-shell') &&
    bootTailSrc.includes('.grammar-lesson-page')
);

// 6. Mandarin togglePinyin respects active interactive stages
check(
  'mandarin-ui.js togglePinyin tidak menimpa #app saat stage interaktif berjalan',
  mandarinUiSrc.includes('FiezelStage.isInteractiveActive')
);

console.log(`\nFIEZEL universal session stability gate: PASS (${pass} checks)`);
