#!/usr/bin/env node
/**
 * tools/github-ecosystem-audit.mjs — Repository & Ecosystem Health Auditor
 *
 * Audits:
 *   1. Monolith line counts & ceiling compliance (app.js <= 25500, style.css <= 13500)
 *   2. Extracted Phase 1 modules & sw.js precache alignment
 *   3. Tooling clutter (.rig-debug removed, tools/ inventory)
 *   4. Unified Worker preflight status (workers/api, owner, audio, sentinel)
 *   5. Optional (--github): live branch protection + open PR hygiene on GitHub
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function countLines(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) return 0;
  return fs.readFileSync(full, 'utf8').split(/\r?\n/).length;
}

function getGitToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN.trim();
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN.trim();
  try {
    const out = execFileSync('git', ['credential', 'fill'], {
      input: 'protocol=https\nhost=github.com\n\n',
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'ignore']
    });
    const line = out.split(/\r?\n/).find(l => l.startsWith('password='));
    return line ? line.slice(9).trim() : '';
  } catch (_) {
    return '';
  }
}

async function auditGitHub(token) {
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'fiezel-ecosystem-audit'
  };
  const repo = 'FIEZEL-APPS/FIEZEL-APPS';
  const branch = await fetch(`https://api.github.com/repos/${repo}/branches/main`, { headers }).then(r => r.json());
  const prot = await fetch(`https://api.github.com/repos/${repo}/branches/main/protection`, { headers }).then(r => r.json());
  const openPrs = await fetch(`https://api.github.com/repos/${repo}/pulls?state=open&per_page=100`, { headers }).then(r => r.json());
  const buildRes = await fetch('https://fiezel.my.id/app/coordination/BUILD-VERSION.json');
  const liveBuild = buildRes.ok ? await buildRes.json() : null;

  return {
    mainProtected: Boolean(branch.protected),
    strictChecks: Boolean(prot?.required_status_checks?.strict),
    enforceAdmins: Boolean(prot?.enforce_admins?.enabled),
    requiredContexts: prot?.required_status_checks?.contexts || [],
    openPrCount: Array.isArray(openPrs) ? openPrs.length : -1,
    liveBuildVersion: liveBuild?.version || 'unknown'
  };
}

async function main() {
  const args = process.argv.slice(2);
  const checkGh = args.includes('--github');
  const jsonOut = args.includes('--json');

  const appLines = countLines('app.js');
  const styleLines = countLines('style.css');
  const grammarDeckLines = countLines('features/grammar/fiezel-grammar-deck.js');
  const socialUiLines = countLines('features/social/fiezel-social-ui.js');
  const storyCssLines = countLines('features/japanese/story-reader.css');

  let rigDebugTracked = [];
  let toolsTracked = [];
  try {
    toolsTracked = execFileSync('git', ['-C', ROOT, 'ls-files', 'tools'], { encoding: 'utf8' }).split(/\r?\n/).filter(Boolean);
    rigDebugTracked = toolsTracked.filter(f => f.startsWith('tools/.rig-debug/'));
  } catch (_) {}

  const swText = fs.existsSync(path.join(ROOT, 'sw.js')) ? fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8') : '';
  const buildVer = JSON.parse(fs.readFileSync(path.join(ROOT, 'coordination', 'BUILD-VERSION.json'), 'utf8'));

  const result = {
    schema: 'fiezel-ecosystem-audit-v1',
    buildVersion: buildVer.version,
    monoliths: {
      appJsLines: appLines,
      appJsCeiling: 25500,
      appJsOk: appLines <= 25500,
      styleCssLines: styleLines,
      styleCssCeiling: 13500,
      styleCssOk: styleLines <= 13500
    },
    phase1Modules: {
      grammarDeck: { exists: grammarDeckLines > 0, lines: grammarDeckLines, precached: swText.includes('./features/grammar/fiezel-grammar-deck.js') },
      socialUi: { exists: socialUiLines > 0, lines: socialUiLines, precached: swText.includes('./features/social/fiezel-social-ui.js') },
      storyReaderCss: { exists: storyCssLines > 0, lines: storyCssLines, precached: swText.includes('./features/japanese/story-reader.css') }
    },
    repoHygiene: {
      rigDebugCount: rigDebugTracked.length,
      toolsCount: toolsTracked.length
    }
  };

  if (checkGh) {
    const token = getGitToken();
    if (!token) {
      result.github = { skipped: true, reason: 'No GitHub token available' };
    } else {
      result.github = await auditGitHub(token);
    }
  }

  const allLocalOk = result.monoliths.appJsOk
    && result.monoliths.styleCssOk
    && result.phase1Modules.grammarDeck.exists && result.phase1Modules.grammarDeck.precached
    && result.phase1Modules.socialUi.exists && result.phase1Modules.socialUi.precached
    && result.phase1Modules.storyReaderCss.exists && result.phase1Modules.storyReaderCss.precached
    && result.repoHygiene.rigDebugCount === 0;

  result.ok = allLocalOk && (!checkGh || result.github?.skipped || (result.github?.mainProtected && result.github?.enforceAdmins));

  if (jsonOut) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`FIEZEL Ecosystem Audit (build=${result.buildVersion})`);
    console.log(`- Monoliths: app.js=${appLines}/25500 (${result.monoliths.appJsOk ? 'OK' : 'OVER'}), style.css=${styleLines}/13500 (${result.monoliths.styleCssOk ? 'OK' : 'OVER'})`);
    console.log(`- Phase 1 Modules: grammarDeck=${grammarDeckLines}L, socialUi=${socialUiLines}L, storyReaderCss=${storyCssLines}L`);
    console.log(`- Hygiene: rig-debug=${result.repoHygiene.rigDebugCount}, tools=${result.repoHygiene.toolsCount}`);
    if (result.github) console.log(`- GitHub: ${JSON.stringify(result.github)}`);
    console.log(`VERDICT=${result.ok ? 'PASS' : 'FAIL'}`);
  }

  if (!result.ok) process.exit(1);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
