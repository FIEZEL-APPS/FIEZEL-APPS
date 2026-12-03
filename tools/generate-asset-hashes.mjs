#!/usr/bin/env node
/**
 * tools/generate-asset-hashes.mjs
 *
 * Generates `asset-hashes.js` containing deterministic SHA-256 content digests (16 hex chars)
 * for every entry in `sw.js` `ASSETS`.
 *
 * Why this exists:
 * `ASSETS` precaches ~370 files (~48.2 MB). During active FIEZEL development (`m025-XXX` releases),
 * typically only 3-10 files (~0.5-2.5 MB) change per release while ~360 files (~45+ MB of voice
 * studio bundles, 3D WebGL mascot engines, audio/question banks, and i18n maps) are byte-identical.
 *
 * With `asset-hashes.js`:
 *  1. `sw.js` `installShell()` reuses 100% of unchanged `ASSETS` directly from the previous
 *     `fiezel-shell-*` cache on device in <50ms with ZERO network transfer.
 *  2. Every modified or newly added file has a new SHA-256 digest and is fetched fresh with
 *     `cache: 'reload'`, guaranteeing 100% generational coherence and zero stale assets.
 *  3. Carries a rolling window of the last 3 build baselines (plus `DELTA_META_CACHE` in SW
 *     for arbitrary multi-release jumps) so mobile devices upgrading from recent builds never
 *     suffer 48 MB re-downloads or 30s+ mobile install timeouts.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const DEFAULT_ROOT = path.resolve(__dirname, '..');

const TEXT_EXT_RE = /\.(?:html|htm|css|js|mjs|cjs|json|svg|webmanifest|txt|xml)$/i;
const MAX_BASELINES = 3;

export function extractSwAssetsAndBuild(swSource) {
  const revMatch = String(swSource).match(/const SW_REV='(m025-\d+)/);
  const build = revMatch ? revMatch[1] : '';
  const assetsMatch = /const ASSETS\s*=\s*\[([\s\S]*?)\];/.exec(String(swSource));
  if (!assetsMatch) {
    throw new Error('Could not parse const ASSETS = [...] in sw.js');
  }
  const cleanBody = assetsMatch[1]
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  const assets = [...cleanBody.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  return { build, assets };
}

export function resolveAssetRelPath(asset) {
  const clean = String(asset || '').replace(/^\.\//, '').replace(/^\/+/, '');
  return clean === '' ? 'index.html' : clean;
}

export function computeBufferDigest(buf, relPath) {
  let payload = buf;
  if (TEXT_EXT_RE.test(relPath)) {
    const normalized = buf.toString('utf8').replace(/\r\n/g, '\n');
    payload = Buffer.from(normalized, 'utf8');
  }
  return crypto.createHash('sha256').update(payload).digest('hex').slice(0, 16);
}

export function computeWorkingTreeHashes(rootDir, assets) {
  const files = {};
  for (const asset of assets) {
    const relPath = resolveAssetRelPath(asset);
    const fullPath = path.join(rootDir, relPath);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Missing precache asset on disk: ${asset} (${relPath})`);
    }
    const raw = fs.readFileSync(fullPath);
    files[asset] = computeBufferDigest(raw, relPath);
  }
  return files;
}

function readExistingHashManifest(outPath) {
  if (!fs.existsSync(outPath)) return null;
  try {
    const src = fs.readFileSync(outPath, 'utf8');
    const sandbox = { self: {} };
    vm.createContext(sandbox);
    vm.runInContext(src, sandbox, { timeout: 2000 });
    return sandbox.self.FIEZEL_ASSET_HASHES || null;
  } catch {
    return null;
  }
}

function computeGitCommitBaseline(rootDir, gitRef) {
  try {
    const swOld = execFileSync('git', ['show', `${gitRef}:sw.js`], {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    });
    const { build: oldBuild, assets: oldAssets } = extractSwAssetsAndBuild(swOld);
    if (!oldBuild || !oldAssets.length) return null;

    const relPaths = oldAssets.map(resolveAssetRelPath);
    const uniqueRels = [...new Set(relPaths)];
    const batchInput = uniqueRels.map((r) => `${gitRef}:${r}`).join('\n') + '\n';
    const rawBatch = execFileSync('git', ['cat-file', '--batch'], {
      cwd: rootDir,
      input: batchInput,
      maxBuffer: 128 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'ignore']
    });

    const digestByRel = new Map();
    let offset = 0;
    for (const rel of uniqueRels) {
      const nl = rawBatch.indexOf(0x0a, offset);
      if (nl === -1) break;
      const header = rawBatch.subarray(offset, nl).toString('utf8').trim();
      offset = nl + 1;
      if (header.endsWith(' missing')) continue;
      const parts = header.split(' ');
      const size = Number(parts[2] || 0);
      const contentBuf = rawBatch.subarray(offset, offset + size);
      offset += size + 1; // trailing LF
      digestByRel.set(rel, computeBufferDigest(contentBuf, rel));
    }

    const files = {};
    for (const asset of oldAssets) {
      const rel = resolveAssetRelPath(asset);
      const d = digestByRel.get(rel);
      if (d) files[asset] = d;
    }
    return { build: oldBuild, files };
  } catch {
    return null;
  }
}

function parseBuildNum(v) {
  const m = String(v || '').match(/^m(\d+)-(\d+)$/);
  return m ? Number(m[1]) * 100000 + Number(m[2]) : 0;
}

export function generateAssetHashes(rootDir = DEFAULT_ROOT, explicitBuild = '') {
  const swPath = path.join(rootDir, 'sw.js');
  const outPath = path.join(rootDir, 'asset-hashes.js');
  const swSource = fs.readFileSync(swPath, 'utf8');
  const { build: swBuild, assets } = extractSwAssetsAndBuild(swSource);
  const activeBuild = explicitBuild || swBuild;

  const currentFiles = computeWorkingTreeHashes(rootDir, assets);
  const existing = readExistingHashManifest(outPath);

  const baselinesMap = new Map();
  if (existing && existing.baselines && typeof existing.baselines === 'object') {
    for (const [b, map] of Object.entries(existing.baselines)) {
      if (b && b !== activeBuild && map && typeof map === 'object') {
        baselinesMap.set(b, map);
      }
    }
  }
  if (existing && existing.build && existing.build !== activeBuild && existing.files) {
    baselinesMap.set(existing.build, existing.files);
  }

  // Ensure origin/main baseline (e.g. m025-822) is present if available in git
  const originBaseline = computeGitCommitBaseline(rootDir, 'origin/main') || computeGitCommitBaseline(rootDir, 'HEAD');
  if (originBaseline && originBaseline.build && originBaseline.build !== activeBuild && !baselinesMap.has(originBaseline.build)) {
    baselinesMap.set(originBaseline.build, originBaseline.files);
  }

  // Keep only the highest MAX_BASELINES previous builds to bound file size
  const sortedBaselineEntries = [...baselinesMap.entries()]
    .sort((a, b) => parseBuildNum(b[0]) - parseBuildNum(a[0]))
    .slice(0, MAX_BASELINES);

  const baselines = {};
  for (const [b, map] of sortedBaselineEntries) {
    baselines[b] = map;
  }

  const payload = {
    schema: 'fiezel-asset-hashes-v1',
    build: activeBuild,
    assetCount: assets.length,
    files: currentFiles,
    baselines
  };

  const banner =
    '/* Auto-generated by tools/generate-asset-hashes.mjs — DO NOT EDIT MANUALLY */\n' +
    'self.FIEZEL_ASSET_HASHES=' + JSON.stringify(payload) + ';\n';

  fs.writeFileSync(outPath, banner, 'utf8');
  return {
    outPath,
    build: activeBuild,
    assetCount: assets.length,
    baselineBuilds: Object.keys(baselines)
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const checkOnly = process.argv.includes('--check');
  const swSource = fs.readFileSync(path.join(DEFAULT_ROOT, 'sw.js'), 'utf8');
  const { build, assets } = extractSwAssetsAndBuild(swSource);
  if (checkOnly) {
    const outPath = path.join(DEFAULT_ROOT, 'asset-hashes.js');
    const existing = readExistingHashManifest(outPath);
    if (!existing || existing.build !== build) {
      console.error(`asset-hashes.js build mismatch: expected ${build}, got ${existing?.build || 'missing'}`);
      process.exit(1);
    }
    const expected = computeWorkingTreeHashes(DEFAULT_ROOT, assets);
    const diffs = assets.filter((a) => existing.files?.[a] !== expected[a]);
    if (diffs.length > 0) {
      console.error(`asset-hashes.js out of sync for ${diffs.length} file(s): ${diffs.slice(0, 8).join(', ')}`);
      process.exit(1);
    }
    console.log(`asset-hashes.js OK (${build}, ${assets.length} assets, baselines: ${Object.keys(existing.baselines || {}).join(', ') || 'none'})`);
    process.exit(0);
  }
  const res = generateAssetHashes(DEFAULT_ROOT);
  console.log(`asset-hashes.js: ${res.build} (${res.assetCount} assets, baselines: ${res.baselineBuilds.join(', ') || 'none'})`);
}
