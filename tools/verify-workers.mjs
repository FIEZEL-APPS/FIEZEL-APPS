#!/usr/bin/env node
/**
 * tools/verify-workers.mjs — Unified Cloudflare Workers Preflight & Live Health Gate
 *
 * Modes:
 *   node tools/verify-workers.mjs --preflight [--target=all|api|owner|audio|sentinel] [--json]
 *   node tools/verify-workers.mjs --live      [--target=all|api|owner|audio|sentinel] [--json]
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = {
    preflight: argv.includes('--preflight') || !argv.includes('--live'),
    live: argv.includes('--live'),
    json: argv.includes('--json'),
    target: 'all'
  };
  const targetFlag = argv.find(a => a.startsWith('--target='));
  if (targetFlag) args.target = targetFlag.split('=')[1].trim().toLowerCase();
  if (argv.includes('--live') && !argv.includes('--preflight')) args.preflight = false;
  return args;
}

function walkFiles(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === '.wrangler') continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(p, exts, out);
    else if (exts.some(ext => ent.name.endsWith(ext))) out.push(p);
  }
  return out.sort();
}

function stripTomlComments(src) {
  return String(src || '')
    .split(/\r?\n/)
    .map(l => {
      let inStr = false, q = '';
      for (let i = 0; i < l.length; i++) {
        const ch = l[i];
        if (!inStr && (ch === '"' || ch === "'")) { inStr = true; q = ch; }
        else if (inStr && ch === '\\') { i++; }
        else if (inStr && ch === q) { inStr = false; }
        else if (!inStr && ch === '#') return l.slice(0, i);
      }
      return l;
    })
    .join('\n');
}

function stripJsComments(src) {
  return String(src || '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function checkEsmSyntax(filePath) {
  const src = fs.readFileSync(filePath, 'utf8');
  if (typeof vm.SourceTextModule === 'function') {
    new vm.SourceTextModule(src, { identifier: path.relative(ROOT, filePath) });
    return true;
  }
  const clean = src
    .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?/gm, '')
    .replace(/^\s*import\s+['"][^'"]+['"];?/gm, '')
    .replace(/\bimport\.meta\b/g, '({ url: "" })')
    .replace(/^\s*export\s+default\s+/gm, 'const __defaultExport = ')
    .replace(/^\s*export\s+(?:async\s+)?function\s+/gm, (m) => m.replace(/export\s+/, ''))
    .replace(/^\s*export\s+(?:const|let|var|class)\s+/gm, (m) => m.replace(/export\s+/, ''))
    .replace(/^\s*export\s*\{[^}]*\};?/gm, '');
  new vm.Script(clean, { filename: path.relative(ROOT, filePath) });
  return true;
}

const SECRET_VALUE_RE = /(?:sk_live|AIza[0-9A-Za-z_-]{20,}|-----BEGIN\s+[A-Z ]*PRIVATE KEY-----|cloudflare_api_token\s*=\s*"[^"<])/i;

function verifyApiPreflight(report) {
  const apiDir = path.join(ROOT, 'workers', 'api');
  const tomlPath = path.join(apiDir, 'wrangler.toml');
  const indexPath = path.join(apiDir, 'index.js');
  const checks = [];
  const push = (name, ok, detail = '') => checks.push({ name, ok: Boolean(ok), detail });

  push('api:files-exist', fs.existsSync(tomlPath) && fs.existsSync(indexPath));
  const toml = stripTomlComments(fs.existsSync(tomlPath) ? fs.readFileSync(tomlPath, 'utf8') : '');
  push('api:name-fiezel-api', /name\s*=\s*"fiezel-api"/.test(toml));
  push('api:workers-dev-disabled', /workers_dev\s*=\s*false/.test(toml));
  push('api:custom-domain-api', /api\.fiezel\.my\.id/.test(toml));
  push('api:protocol-1.7', /PROTOCOL_VERSION\s*=\s*"1\.7"/.test(toml));
  push('api:required-bindings', ['CORE_DB', 'STATS_DB', 'CFG'].every(b => new RegExp(`binding\\s*=\\s*"${b}"`).test(toml)));
  push('api:no-secret-leak-in-toml', !SECRET_VALUE_RE.test(toml));

  const migDir = path.join(apiDir, 'migrations');
  const migFiles = fs.existsSync(migDir) ? fs.readdirSync(migDir).filter(f => /^\d{4}_.*\.sql$/.test(f)).sort() : [];
  const nonEmptyMigs = migFiles.every(f => fs.statSync(path.join(migDir, f)).size > 0);
  push('api:migrations-present', migFiles.length >= 20 && nonEmptyMigs, `count=${migFiles.length}`);

  const jsFiles = walkFiles(apiDir, ['.js', '.mjs']);
  let syntaxErrors = [];
  for (const f of jsFiles) {
    try { checkEsmSyntax(f); } catch (e) { syntaxErrors.push(`${path.relative(ROOT, f)}: ${e.message}`); }
  }
  push('api:js-syntax-valid', syntaxErrors.length === 0, syntaxErrors.join('; ') || `checked=${jsFiles.length}`);

  const indexSrc = fs.existsSync(indexPath) ? fs.readFileSync(indexPath, 'utf8') : '';
  push('api:health-route-defined', indexSrc.includes("'/health'") || indexSrc.includes('"/health"') || fs.existsSync(path.join(apiDir, 'route-health.js')));

  report.targets.api = { passed: checks.every(c => c.ok), checks };
}

function verifyOwnerPreflight(report) {
  const ownerDir = path.join(ROOT, 'workers', 'owner');
  const tomlPath = path.join(ownerDir, 'wrangler.toml');
  const indexPath = path.join(ownerDir, 'index.js');
  const queriesPath = path.join(ownerDir, 'queries.js');
  const checks = [];
  const push = (name, ok, detail = '') => checks.push({ name, ok: Boolean(ok), detail });

  push('owner:files-exist', fs.existsSync(tomlPath) && fs.existsSync(indexPath) && fs.existsSync(queriesPath));
  const toml = stripTomlComments(fs.existsSync(tomlPath) ? fs.readFileSync(tomlPath, 'utf8') : '');
  push('owner:name-fiezel-owner', /name\s*=\s*"fiezel-owner"/.test(toml));
  push('owner:workers-dev-disabled', /workers_dev\s*=\s*false/.test(toml));
  push('owner:custom-domain-owner', /owner\.fiezel\.my\.id/.test(toml));
  push('owner:analytics-binding-stats', /binding\s*=\s*"ANALYTICS"/.test(toml) && /database_name\s*=\s*"fiezel-stats"/.test(toml));
  push('owner:isolated-from-core-db', !/fiezel-core/.test(toml) && !/binding\s*=\s*"CORE_DB"/.test(toml));
  push('owner:no-secret-leak-in-toml', !SECRET_VALUE_RE.test(toml));

  const queriesSrc = fs.existsSync(queriesPath) ? fs.readFileSync(queriesPath, 'utf8') : '';
  const hasDml = /\b(?:INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|DROP\s+TABLE|ALTER\s+TABLE)\b/i.test(queriesSrc);
  push('owner:queries-read-only', !hasDml);

  const jsFiles = walkFiles(ownerDir, ['.js', '.mjs']);
  let syntaxErrors = [];
  for (const f of jsFiles) {
    try { checkEsmSyntax(f); } catch (e) { syntaxErrors.push(`${path.relative(ROOT, f)}: ${e.message}`); }
  }
  push('owner:js-syntax-valid', syntaxErrors.length === 0, syntaxErrors.join('; ') || `checked=${jsFiles.length}`);

  report.targets.owner = { passed: checks.every(c => c.ok), checks };
}

function verifyAudioPreflight(report) {
  const tomlPath = path.join(ROOT, 'workers', 'wrangler.toml');
  const workerPath = path.join(ROOT, 'workers', 'fiezel-audio-worker.js');
  const checks = [];
  const push = (name, ok, detail = '') => checks.push({ name, ok: Boolean(ok), detail });

  push('audio:files-exist', fs.existsSync(tomlPath) && fs.existsSync(workerPath));
  const toml = stripTomlComments(fs.existsSync(tomlPath) ? fs.readFileSync(tomlPath, 'utf8') : '');
  const workerSrc = stripJsComments(fs.existsSync(workerPath) ? fs.readFileSync(workerPath, 'utf8') : '');
  push('audio:name-fiezel-audio', /name\s*=\s*"fiezel-audio"/.test(toml));
  push('audio:r2-binding', /binding\s*=\s*"AUDIO"/.test(toml));
  push('audio:read-only-no-tts-keys', !/elevenlabs|xi-api-key|ELEVEN/i.test(toml + '\n' + workerSrc));

  let synOk = true, synErr = '';
  try { checkEsmSyntax(workerPath); } catch (e) { synOk = false; synErr = e.message; }
  push('audio:js-syntax-valid', synOk, synErr);

  report.targets.audio = { passed: checks.every(c => c.ok), checks };
}

function verifySentinelPreflight(report) {
  const sDir = path.join(ROOT, 'workers', 'sentinel');
  const tomlPath = path.join(sDir, 'wrangler.toml');
  const indexPath = path.join(sDir, 'index.mjs');
  const checks = [];
  const push = (name, ok, detail = '') => checks.push({ name, ok: Boolean(ok), detail });

  push('sentinel:files-exist', fs.existsSync(tomlPath) && fs.existsSync(indexPath));
  const toml = stripTomlComments(fs.existsSync(tomlPath) ? fs.readFileSync(tomlPath, 'utf8') : '');
  push('sentinel:name-fiezel-sentinel', /name\s*=\s*"fiezel-sentinel"/.test(toml));
  push('sentinel:workers-dev-disabled', /workers_dev\s*=\s*false/.test(toml));
  push('sentinel:kv-binding', /binding\s*=\s*"SENTINEL_KV"/.test(toml));
  push('sentinel:no-secret-leak-in-toml', !SECRET_VALUE_RE.test(toml));

  let synOk = true, synErr = '';
  try { checkEsmSyntax(indexPath); } catch (e) { synOk = false; synErr = e.message; }
  push('sentinel:js-syntax-valid', synOk, synErr);

  report.targets.sentinel = { passed: checks.every(c => c.ok), checks };
}

async function verifyLiveTarget(name, url, validateFn) {
  const start = Date.now();
  try {
    const res = await fetch(url, { method: 'GET', redirect: 'manual' });
    const text = await res.text();
    const latencyMs = Date.now() - start;
    const verdict = validateFn(res, text);
    return { name, url, status: res.status, latencyMs, ...verdict };
  } catch (err) {
    return { name, url, status: 0, latencyMs: Date.now() - start, ok: false, detail: err.message };
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const validTargets = new Set(['all', 'api', 'owner', 'audio', 'sentinel']);
  if (!validTargets.has(args.target)) {
    console.error(`Unknown --target=${args.target}`);
    process.exit(1);
  }
  const want = t => args.target === 'all' || args.target === t;

  const report = {
    schema: 'fiezel-worker-verify-v1',
    mode: args.live ? (args.preflight ? 'preflight+live' : 'live') : 'preflight',
    target: args.target,
    targets: {},
    live: {}
  };

  if (args.preflight) {
    if (want('api')) verifyApiPreflight(report);
    if (want('owner')) verifyOwnerPreflight(report);
    if (want('audio')) verifyAudioPreflight(report);
    if (want('sentinel')) verifySentinelPreflight(report);
  }

  if (args.live) {
    if (want('api')) {
      report.live.api = await verifyLiveTarget('api', 'https://api.fiezel.my.id/health', (res, text) => {
        let json = {};
        try { json = JSON.parse(text); } catch (_) {}
        const ok = res.status === 200 && (json.ok === true || json.status === 'ok') && json.protocol === '1.7' && json.service === 'fiezel-api';
        return { ok, detail: `protocol=${json.protocol || '?'}, service=${json.service || '?'}` };
      });
    }
    if (want('owner')) {
      report.live.owner = await verifyLiveTarget('owner', 'https://owner.fiezel.my.id/', (res) => {
        // Cloudflare Access returns 302/401/403 or Worker returns 200/401; 5xx or 0 indicates outage
        const ok = res.status >= 200 && res.status < 500;
        return { ok, detail: `http=${res.status}` };
      });
    }
    if (want('sentinel')) {
      report.live.sentinel = await verifyLiveTarget('sentinel', 'https://sentinel.fiezel.my.id/', (res) => {
        const ok = res.status >= 200 && res.status < 500;
        return { ok, detail: `http=${res.status}` };
      });
    }
  }

  const preflightOk = Object.values(report.targets).every(t => t.passed);
  const liveOk = Object.values(report.live).every(l => l.ok);
  report.ok = preflightOk && liveOk;

  if (args.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    for (const [tName, tRes] of Object.entries(report.targets)) {
      console.log(`[worker-preflight:${tName}] ${tRes.passed ? 'PASS' : 'FAIL'}`);
      for (const c of tRes.checks) {
        if (!c.ok) console.log(`  FAIL ${c.name}: ${c.detail}`);
      }
    }
    for (const [lName, lRes] of Object.entries(report.live)) {
      console.log(`[worker-live:${lName}] ${lRes.ok ? 'PASS' : 'FAIL'} (${lRes.status}, ${lRes.latencyMs}ms, ${lRes.detail})`);
    }
    console.log(`worker-verification: ${report.ok ? 'PASS' : 'FAIL'}`);
  }

  if (!report.ok) process.exit(1);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
