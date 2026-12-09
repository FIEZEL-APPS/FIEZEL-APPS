#!/usr/bin/env node
/**
 * tests/unique-username-and-instant-tabs-test.js
 *
 * Verifies:
 *   1. Gmail-style unique username check + 4 available suggestions + hard 409 rejection on duplicates.
 *   2. Renaming atomically frees old username/handle for other learners.
 *   3. Reserved/synthetic names (Pelajar Fiezel, Pengguna Uji, Budi Pratama, budi_fiezel, Admin, Fiezel)
 *      are blocked from claiming and purged from Universal Leaderboard.
 *   4. Universal Leaderboard deduplicates multi-session duplicates (keeping highest XP) and locks
 *      one-time backfill metadata in D1 so repeat requests skip full-table scans.
 *   5. Social & Leaderboard tab switching uses synchronous SWR cache + instant skeleton + parallel warmup.
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..');

function createInMemoryCoreDb() {
  const registry = new Map(); // norm_handle -> row
  const lb = new Map();       // sub -> row
  const meta = new Map();     // meta_key -> row
  let backfillScans = 0;

  return {
    registry,
    lb,
    meta,
    getBackfillScans: () => backfillScans,
    prepare(sql) {
      let bound = [];
      const stmt = {
        bind(...args) {
          bound = args;
          return stmt;
        },
        async run() {
          if (/CREATE TABLE|CREATE INDEX/i.test(sql)) return { success: true };
          if (/DELETE FROM username_registry WHERE sub = \?1/i.test(sql)) {
            const sub = String(bound[0]);
            for (const [k, v] of registry.entries()) {
              if (v.sub === sub) registry.delete(k);
            }
            return { success: true };
          }
          if (/INSERT INTO username_registry/i.test(sql)) {
            const [nh, nd, sub, handle, display_name, updated_at] = bound;
            for (const v of registry.values()) {
              if (v.norm_handle === nh || v.norm_display === nd || v.sub === sub) {
                throw new Error('UNIQUE constraint failed');
              }
            }
            registry.set(nh, { norm_handle: nh, norm_display: nd, sub, handle, display_name, updated_at });
            return { success: true };
          }
          if (/INSERT OR IGNORE INTO username_registry/i.test(sql)) {
            const [nh, nd, sub, handle, display_name, updated_at] = bound;
            const conflict = [...registry.values()].some(
              (v) => v.norm_handle === nh || v.norm_display === nd || v.sub === sub
            );
            if (!conflict) {
              registry.set(nh, { norm_handle: nh, norm_display: nd, sub, handle, display_name, updated_at });
            }
            return { success: true };
          }
          if (/INSERT INTO universal_leaderboard_meta/i.test(sql)) {
            meta.set(String(bound[0]), { meta_key: String(bound[0]), meta_val: String(bound[1]), updated_at: Number(bound[2]) });
            return { success: true };
          }
          if (/DELETE FROM universal_leaderboard WHERE sub = \?1/i.test(sql)) {
            lb.delete(String(bound[0]));
            return { success: true };
          }
          if (/UPDATE universal_leaderboard SET handle = \?1/i.test(sql)) {
            const [h, d, u, sub] = bound;
            const cur = lb.get(String(sub));
            if (cur) lb.set(String(sub), { ...cur, handle: h, display_name: d, updated_at: u });
            return { success: true };
          }
          if (/INSERT OR REPLACE INTO universal_leaderboard\b/i.test(sql)) {
            const [sub, handle, display_name, avatar_data, band, xp_total, daily_xp, daily_day, streak_days, total_answered, total_correct, updated_at] = bound;
            lb.set(String(sub), { sub: String(sub), handle, display_name, avatar_data, band, xp_total, daily_xp, daily_day, streak_days, total_answered, total_correct, updated_at });
            return { success: true };
          }
          return { success: true };
        },
        async first() {
          if (/FROM universal_leaderboard_meta WHERE meta_key = \?1/i.test(sql)) {
            return meta.get(String(bound[0])) || null;
          }
          if (/FROM username_registry WHERE sub = \?1/i.test(sql)) {
            return [...registry.values()].find((v) => v.sub === String(bound[0])) || null;
          }
          if (/SELECT COUNT\(\*\) AS cnt FROM universal_leaderboard$/i.test(sql.trim())) {
            return { cnt: lb.size };
          }
          if (/FROM universal_leaderboard WHERE sub = \?1/i.test(sql)) {
            return lb.get(String(bound[0])) || null;
          }
          return null;
        },
        async all() {
          if (/FROM account_cloud_state ORDER BY/i.test(sql)) {
            backfillScans += 1;
            return { results: [] };
          }
          if (/FROM username_registry WHERE norm_handle = \?1 OR norm_display = \?2/i.test(sql)) {
            const [nh, nd] = bound;
            return { results: [...registry.values()].filter((v) => v.norm_handle === nh || v.norm_display === nd) };
          }
          if (/FROM username_registry WHERE norm_handle IN/i.test(sql)) {
            const set = new Set(bound.map((x) => String(x).toLowerCase()));
            return { results: [...registry.values()].filter((v) => set.has(v.norm_handle)) };
          }
          if (/FROM universal_leaderboard WHERE LOWER\(handle\) = \?1/i.test(sql)) {
            const [nh, nd] = bound;
            return {
              results: [...lb.values()].filter(
                (v) => String(v.handle).toLowerCase() === nh || String(v.display_name).trim().toLowerCase() === nd
              )
            };
          }
          if (/FROM universal_leaderboard WHERE LOWER\(handle\) IN/i.test(sql)) {
            const set = new Set(bound.map((x) => String(x).toLowerCase()));
            return {
              results: [...lb.values()]
                .filter((v) => set.has(String(v.handle).toLowerCase()))
                .map((v) => ({ h: String(v.handle).toLowerCase(), sub: v.sub }))
            };
          }
          if (/FROM universal_leaderboard\s+ORDER BY/i.test(sql)) {
            const today = String(bound[0] || '2026-11-30');
            const sorted = [...lb.values()].sort((a, b) => {
              if (b.xp_total !== a.xp_total) return b.xp_total - a.xp_total;
              const ad = a.daily_day === today ? a.daily_xp : 0;
              const bd = b.daily_day === today ? b.daily_xp : 0;
              if (bd !== ad) return bd - ad;
              if (b.streak_days !== a.streak_days) return b.streak_days - a.streak_days;
              return a.updated_at - b.updated_at;
            });
            return { results: sorted.slice(0, 100) };
          }
          return { results: [] };
        }
      };
      return stmt;
    }
  };
}

(async () => {
  const unameMod = await import(pathToFileURL(path.join(ROOT, 'workers/api/route-username.js')).href);
  const lbMod = await import(pathToFileURL(path.join(ROOT, 'workers/api/route-leaderboard.js')).href);

  const db = createInMemoryCoreDb();
  const now = Date.parse('2026-11-30T02:00:00Z');

  // Seed dirty duplicate rows matching real production incident
  const dirtySeeds = [
    ['sub-budi-1', 'budi_pratama', 'Budi Pratama', 2350],
    ['sub-budi-2', 'budi_pratama', 'Budi Pratama', 2350],
    ['sub-uji-1', 'pengguna_uji', 'Pengguna Uji', 720],
    ['sub-pf-1', 'pelajar_fiezel', 'Pelajar Fiezel', 5745],
    ['sub-bf-1', 'budi_fiezel', 'budi_fiezel', 500],
    ['sub-sakata-1', 'kaka', 'sakata', 3170],
    ['sub-sakata-2', 'sakata', 'sakata', 3170],
    ['sub-sakata-3', 'sakata', 'sakata', 2150],
    ['sub-daus-1', 'daus', 'Daus', 2090],
    ['sub-daus-2', 'daus', 'Daus', 2090],
    ['sub-radit', 'radit', 'Radit', 3305]
  ];
  for (const [sub, handle, display_name, xp_total] of dirtySeeds) {
    db.lb.set(sub, {
      sub, handle, display_name, avatar_data: '', band: 'A1',
      xp_total, daily_xp: 0, daily_day: '2026-11-30', streak_days: 1,
      total_answered: 20, total_correct: 15, updated_at: now
    });
  }

  // 1. Leaderboard purges synthetic bots & deduplicates duplicate names/handles
  const lbRes1 = await lbMod.routeUniversalLeaderboardGet({
    env: { CORE_DB: db },
    identity: { verified: false, sub: '' },
    now,
    corsHeaders: {}
  });
  const lbData1 = await lbRes1.json();
  assert.strictEqual(lbData1.ok, true);
  assert.strictEqual(lbData1.top100.length, 3, 'Only 3 real unique learners (Radit, sakata, Daus) remain');
  assert.deepStrictEqual(
    lbData1.top100.map((r) => r.displayName),
    ['Radit', 'sakata', 'Daus'],
    'Duplicates and synthetic test accounts are completely eliminated'
  );
  assert.strictEqual(db.getBackfillScans(), 1, 'Backfill ran once');

  // Repeat request uses D1 meta fast-path without rescanning
  await lbMod.routeUniversalLeaderboardGet({
    env: { CORE_DB: db },
    identity: { verified: false, sub: '' },
    now: now + 1000,
    corsHeaders: {}
  });
  assert.strictEqual(db.getBackfillScans(), 1, 'Subsequent leaderboard GETs hit 0-scan fast path');

  // 2. Gmail-style username check rejects duplicates & returns 4 available suggestions
  const chkTaken = await unameMod.checkUsernameAvailability(db, 'Sakata', 'sub-new-user', now);
  assert.strictEqual(chkTaken.available, false, 'Case-insensitive duplicate "Sakata" is rejected');
  assert.strictEqual(chkTaken.reason, 'name_taken');
  assert.strictEqual(chkTaken.suggestions.length, 4, 'Returns 4 available Gmail-style suggestions');
  assert.ok(chkTaken.suggestions.every((s) => s.startsWith('sakata') && s !== 'sakata'));

  // 3. Hard 409 rejection on POST /api/username/claim when taken by another user
  const claimTakenRes = await unameMod.routeUsernameClaim({
    env: { CORE_DB: db },
    identity: { verified: true, sub: 'sub-new-user' },
    bodyText: JSON.stringify({ name: 'Radit' }),
    now,
    corsHeaders: {}
  });
  assert.strictEqual(claimTakenRes.status, 409, 'Claiming taken name returns HTTP 409');
  const claimTakenBody = await claimTakenRes.json();
  assert.strictEqual(claimTakenBody.error, 'handle_taken');
  assert.ok(Array.isArray(claimTakenBody.suggestions) && claimTakenBody.suggestions.length > 0);

  // 4. Reserved / synthetic names are blocked
  for (const bad of ['Pelajar Fiezel', 'Pengguna Uji', 'Budi Pratama', 'budi_fiezel', 'Fiezel Admin']) {
    const chkBad = await unameMod.checkUsernameAvailability(db, bad, 'sub-new-user', now);
    assert.strictEqual(chkBad.available, false, `Reserved/synthetic name "${bad}" must be blocked`);
  }

  // 5. Claiming suggestion succeeds, and renaming frees old name for others
  const chosenSuggestion = chkTaken.suggestions[0];
  const claimOk = await unameMod.claimUsernameAtomically(db, chosenSuggestion, 'sub-new-user', now);
  assert.strictEqual(claimOk.ok, true);
  assert.strictEqual(claimOk.handle, chosenSuggestion);

  const renameOk = await unameMod.claimUsernameAtomically(db, 'Kirana Putri', 'sub-new-user', now + 2000);
  assert.strictEqual(renameOk.ok, true);
  const freedCheck = await unameMod.checkUsernameAvailability(db, chosenSuggestion, 'sub-third-user', now + 3000);
  assert.strictEqual(freedCheck.available, true, 'Old username is freed after rename');

  // 6. Frontend contracts: instant SWR tab switching & live username checker
  const appSrc = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8') + '\n' + fs.readFileSync(path.join(ROOT, 'features/social/fiezel-social-ui.js'), 'utf8');
  assert.ok(appSrc.includes('getCachedSocialPapanSyncMarkup()'), 'switchOnlineBoard paints cached board synchronously');
  assert.ok(appSrc.includes('warmOnlineTabsInBackground()'), 'parallel background warmup is wired');
  assert.ok(appSrc.includes("base+'/api/username/check'"), 'live username check endpoint is wired');
  assert.ok(appSrc.includes("base+'/api/username/claim'"), 'atomic username claim endpoint is wired');

  const obSrc = fs.readFileSync(path.join(ROOT, 'features/onboarding/fiezel-onboarding.js'), 'utf8');
  assert.ok(obSrc.includes('data-ob-name-suggestions'), 'Onboarding renders clickable username suggestion chips');
  assert.ok(obSrc.includes('opts.checkNameLive'), 'Onboarding supports debounced live username checking');

  const claySrc = fs.readFileSync(path.join(ROOT, 'features/ui/fiezel-tactile-clay.css'), 'utf8');
  assert.ok(/@media\s*\(min-width:\s*1120px\)\s*\{\s*\.fz-univ-lb-podium/.test(claySrc),
    'Leaderboard podium switches to 3 columns only >= 1120px so tablet names never truncate');

  console.log('PASS: Unique Username Registry, Gmail Suggestions, Leaderboard Dedup, & Instant Tabs verified.');
})();
