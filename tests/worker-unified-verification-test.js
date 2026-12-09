/**
 * tests/worker-unified-verification-test.js
 *
 * Enforces that unified Worker preflight verification passes across all 4 workers
 * (api, owner, audio, sentinel) and that CI deploy workflows invoke tools/verify-workers.mjs.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');

function run() {
  const verifyScript = path.join(ROOT, 'tools', 'verify-workers.mjs');
  assert.ok(fs.existsSync(verifyScript), 'tools/verify-workers.mjs harus ada');

  const out = execFileSync(process.execPath, [verifyScript, '--preflight', '--target=all', '--json'], {
    cwd: ROOT,
    encoding: 'utf8'
  });
  const report = JSON.parse(out);
  assert.strictEqual(report.schema, 'fiezel-worker-verify-v1', 'schema laporan verify-workers valid');
  assert.strictEqual(report.ok, true, 'seluruh pemeriksaan preflight worker lulus');
  for (const t of ['api', 'owner', 'audio', 'sentinel']) {
    assert.ok(report.targets[t], `target ${t} diperiksa`);
    assert.strictEqual(report.targets[t].passed, true, `preflight worker ${t} hijau`);
  }

  const apiWf = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'deploy-api-worker.yml'), 'utf8');
  const ownerWf = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'deploy-owner-worker.yml'), 'utf8');
  assert.ok(apiWf.includes('tools/verify-workers.mjs --preflight --target=api'), 'deploy-api-worker.yml menjalankan preflight terpadu');
  assert.ok(apiWf.includes('tools/verify-workers.mjs --live --target=api'), 'deploy-api-worker.yml menjalankan health-check pasca-deploy terpadu');
  assert.ok(ownerWf.includes('tools/verify-workers.mjs --preflight --target=owner'), 'deploy-owner-worker.yml menjalankan preflight owner terpadu');
  assert.ok(ownerWf.includes('tools/verify-workers.mjs --live --target=owner'), 'deploy-owner-worker.yml menjalankan health-check owner pasca-deploy');

  console.log('worker-unified-verification-test: PASS (4 worker targets + workflow wiring)');
}

run();
