/**
 * tests/modular-architecture-guard-test.js
 *
 * Enforces anti-monolith-bloat line ceilings on app.js / style.css,
 * verifies Phase 1 extracted modules + self.__fzAppBridge + index.html/sw.js wiring,
 * checks continuity playbooks, and blocks reintroduction of tools/.rig-debug clutter.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

function countLines(relPath) {
  const txt = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  return txt.split(/\r?\n/).length;
}

function run() {
  const APP_CEILING = 25500;
  const CSS_CEILING = 13500;

  const appLines = countLines('app.js');
  const cssLines = countLines('style.css');
  assert.ok(appLines <= APP_CEILING, `app.js bloat guard: ${appLines} > ${APP_CEILING} lines`);
  assert.ok(cssLines <= CSS_CEILING, `style.css bloat guard: ${cssLines} > ${CSS_CEILING} lines`);

  const requiredFiles = [
    'features/grammar/fiezel-grammar-deck.js',
    'features/social/fiezel-social-ui.js',
    'features/japanese/story-reader.css',
    'docs/architecture/MODULARIZATION-BLUEPRINT.md',
    'docs/architecture/AI-AGENT-CONTINUITY-PLAYBOOK.md',
    'tools/verify-workers.mjs',
    'tools/github-ecosystem-audit.mjs'
  ];
  for (const rel of requiredFiles) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `berkas arsitektur wajib ada: ${rel}`);
  }

  const appSrc = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  assert.ok(appSrc.includes('self.__fzAppBridge='), 'app.js menyediakan kontrak jembatan self.__fzAppBridge');

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const wiredAssets = [
    './features/grammar/fiezel-grammar-deck.js',
    './features/social/fiezel-social-ui.js',
    './features/japanese/story-reader.css'
  ];
  for (const asset of wiredAssets) {
    assert.ok(html.includes(asset), `index.html memuat modul terekstrak: ${asset}`);
    assert.ok(sw.includes(`'${asset}'`), `sw.js mem-precache modul terekstrak: ${asset}`);
  }

  // Ensure app.js loads AFTER grammar deck and BEFORE social UI
  assert.ok(
    html.indexOf('./features/grammar/fiezel-grammar-deck.js') < html.indexOf('./app.js'),
    'fiezel-grammar-deck.js dimuat sebelum app.js'
  );
  assert.ok(
    html.indexOf('./app.js') < html.indexOf('./features/social/fiezel-social-ui.js'),
    'fiezel-social-ui.js dimuat sesudah app.js (__fzAppBridge tersedia)'
  );

  // Dead binary debug dump guard
  assert.ok(
    !fs.existsSync(path.join(ROOT, 'tools', '.rig-debug')),
    'tools/.rig-debug tidak boleh hidup kembali di repo'
  );

  console.log(`modular-architecture-guard-test: PASS (app.js=${appLines}/${APP_CEILING}, style.css=${cssLines}/${CSS_CEILING})`);
}

run();
