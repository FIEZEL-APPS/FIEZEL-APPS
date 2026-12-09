#!/usr/bin/env node
/**
 * tests/universal-leaderboard-test.js
 *
 * Verifies:
 *   1. Universal Leaderboard auto-enrolls all registered/active Fiezel users from
 *      `account_cloud_state`, `social_profile`, and `auth_account` in D1.
 *   2. Scores update daily (WIB date key) and return accurate Top 1–100 + `me.inTop100`.
 *   3. Topbar notification badge (`#fzNotifBadge`) displays numeric unread counts (`1`, `2`, ...)
 *      with legible font-size (not collapsed 0px dot) and clears to `hidden` once opened/read.
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..');

function createMockLbDb() {
  const cloudState = new Map([
    ['sub-alpha', {
      snapshot_json: JSON.stringify({
        userName: 'Alya Pratama',
        level: 3,
        streak: 7,
        totalAnswered: 80,
        totalCorrect: 70,
        daily: { date: '2026-11-29', attempts: 12 },
        preferences: { activeLevel: 'B1' }
      }),
      updated_at: 1700000001000
    }],
    ['sub-beta', {
      snapshot_json: JSON.stringify({
        userName: 'Bima Saputra',
        level: 2,
        streak: 3,
        totalAnswered: 30,
        totalCorrect: 22,
        daily: { date: '2026-11-29', attempts: 4 },
        preferences: { activeLevel: 'A2' }
      }),
      updated_at: 1700000002000
    }]
  ]);
  const authAccounts = [
    { sub: 'sub-gamma', handle: 'citra_dewi', role: 'learner', created_at: 1700000003000 }
  ];
  const lb = new Map();

  const sortRows = (todayWib) => {
    return [...lb.values()].sort((a, b) => {
      if (b.xp_total !== a.xp_total) return b.xp_total - a.xp_total;
      const ad = a.daily_day === todayWib ? a.daily_xp : 0;
      const bd = b.daily_day === todayWib ? b.daily_xp : 0;
      if (bd !== ad) return bd - ad;
      if (b.streak_days !== a.streak_days) return b.streak_days - a.streak_days;
      return a.updated_at - b.updated_at;
    });
  };

  return {
    lb,
    prepare(sql) {
      let bound = [];
      const stmt = {
        bind(...args) {
          bound = args;
          return stmt;
        },
        async run() {
          if (/CREATE TABLE|CREATE INDEX/i.test(sql)) return { success: true };
          if (/INSERT OR IGNORE INTO universal_leaderboard/i.test(sql)) {
            const sub = String(bound[0]);
            if (!lb.has(sub)) {
              if (bound.length === 12) {
                lb.set(sub, {
                  sub, handle: bound[1], display_name: bound[2], avatar_data: bound[3],
                  band: bound[4], xp_total: bound[5], daily_xp: bound[6], daily_day: bound[7],
                  streak_days: bound[8], total_answered: bound[9], total_correct: bound[10], updated_at: bound[11]
                });
              } else if (bound.length === 8) {
                lb.set(sub, {
                  sub, handle: bound[1], display_name: bound[2], avatar_data: '',
                  band: bound[3], xp_total: bound[4], daily_xp: 0, daily_day: bound[5],
                  streak_days: bound[6], total_answered: 0, total_correct: 0, updated_at: bound[7]
                });
              } else if (bound.length === 5) {
                lb.set(sub, {
                  sub, handle: bound[1], display_name: bound[2], avatar_data: '',
                  band: 'A1', xp_total: 90, daily_xp: 0, daily_day: bound[3],
                  streak_days: 0, total_answered: 0, total_correct: 0, updated_at: bound[4]
                });
              }
            }
            return { success: true };
          }
          if (/INSERT OR REPLACE INTO universal_leaderboard/i.test(sql)) {
            const sub = String(bound[0]);
            lb.set(sub, {
              sub, handle: bound[1], display_name: bound[2], avatar_data: bound[3],
              band: bound[4], xp_total: bound[5], daily_xp: bound[6], daily_day: bound[7],
              streak_days: bound[8], total_answered: bound[9], total_correct: bound[10], updated_at: bound[11]
            });
            return { success: true };
          }
          return { success: true };
        },
        async first() {
          if (/SELECT COUNT\(\*\) AS cnt FROM universal_leaderboard$/i.test(sql.trim())) {
            return { cnt: lb.size };
          }
          if (/FROM universal_leaderboard WHERE sub = \?1/i.test(sql)) {
            return lb.get(String(bound[0])) || null;
          }
          if (/FROM account_cloud_state WHERE sub = \?1/i.test(sql)) {
            return cloudState.get(String(bound[0])) || null;
          }
          if (/SELECT COUNT\(\*\) AS cnt FROM universal_leaderboard WHERE/i.test(sql)) {
            const [myXp, todayWib, myDaily, myStreak, myUpd] = bound;
            let cnt = 0;
            for (const r of lb.values()) {
              const rd = r.daily_day === todayWib ? r.daily_xp : 0;
              if (
                r.xp_total > myXp ||
                (r.xp_total === myXp && rd > myDaily) ||
                (r.xp_total === myXp && rd === myDaily && r.streak_days > myStreak) ||
                (r.xp_total === myXp && rd === myDaily && r.streak_days === myStreak && r.updated_at < myUpd)
              ) cnt++;
            }
            return { cnt };
          }
          return null;
        },
        async all() {
          if (/FROM account_cloud_state/i.test(sql)) {
            return { results: [...cloudState.entries()].map(([sub, v]) => ({ sub, ...v })) };
          }
          if (/FROM social_profile/i.test(sql)) {
            return { results: [] };
          }
          if (/FROM auth_account/i.test(sql)) {
            return { results: authAccounts };
          }
          if (/FROM universal_leaderboard\s+ORDER BY/i.test(sql)) {
            return { results: sortRows(String(bound[0] || '')).slice(0, 100) };
          }
          return { results: [] };
        }
      };
      return stmt;
    }
  };
}

(async () => {
  const lbMod = await import(pathToFileURL(path.join(ROOT, 'workers/api/route-leaderboard.js')).href);
  const db = createMockLbDb();
  const nowDay1 = Date.parse('2026-11-29T05:00:00Z'); // 2026-11-29 WIB

  // 1. Existing registered users auto-enrolled on first GET
  const res1 = await lbMod.routeUniversalLeaderboardGet({
    env: { CORE_DB: db },
    identity: { verified: true, sub: 'sub-newbie' },
    now: nowDay1,
    corsHeaders: {}
  });
  assert.strictEqual(res1.status, 200);
  const data1 = await res1.json();
  assert.strictEqual(data1.ok, true);
  assert.strictEqual(data1.day, '2026-11-29');
  assert.strictEqual(data1.totalParticipants, 4, '3 existing users + 1 caller must all be auto-enrolled');
  assert.strictEqual(data1.top100[0].displayName, 'Alya Pratama');
  assert.ok(data1.me && data1.me.inTop100 === true && data1.me.rank === 4);

  // 2. Sync updates caller score & rank in real time + resets dailyXp on next WIB day
  const res2 = await lbMod.routeUniversalLeaderboardSync({
    env: { CORE_DB: db },
    identity: { verified: true, sub: 'sub-newbie' },
    now: nowDay1 + 5000,
    bodyText: JSON.stringify({
      displayName: 'Nadia Putri',
      handle: 'nadia_putri',
      level: 4,
      band: 'B2',
      streak: 10,
      totalAnswered: 120,
      totalCorrect: 110,
      dailyAttempts: 20
    }),
    corsHeaders: {}
  });
  const data2 = await res2.json();
  assert.strictEqual(data2.ok, true);
  assert.strictEqual(data2.me.rank, 1, 'High-scoring synced learner becomes #1');
  assert.strictEqual(data2.me.displayName, 'Nadia Putri');
  assert.ok(data2.me.dailyXp > 0);

  const nowDay2 = Date.parse('2026-11-30T05:00:00Z'); // Next WIB day
  const res3 = await lbMod.routeUniversalLeaderboardGet({
    env: { CORE_DB: db },
    identity: { verified: true, sub: 'sub-newbie' },
    now: nowDay2,
    corsHeaders: {}
  });
  const data3 = await res3.json();
  assert.strictEqual(data3.day, '2026-11-30', 'Leaderboard date updates daily');
  assert.strictEqual(data3.me.dailyXp, 0, 'Prior day dailyXp resets cleanly on new WIB day while xpTotal persists');
  assert.ok(data3.me.xpTotal >= data2.me.xpTotal);

  // 3. CSS & app.js contracts for numbered notification badge + read-clearing
  const clayCss = fs.readFileSync(path.join(ROOT, 'features/ui/fiezel-tactile-clay.css'), 'utf8');
  const badgeRuleMatch = clayCss.match(/\.topbar\s+\.notif-badge:not\(\.hidden\)\s*\{([^}]*)\}/);
  assert.ok(badgeRuleMatch, '.topbar .notif-badge:not(.hidden) rule must exist');
  assert.ok(!/font-size:\s*0\b/.test(badgeRuleMatch[1]), 'notif-badge must NOT hide numbers with font-size: 0');
  assert.ok(/min-width:\s*18px/.test(badgeRuleMatch[1]), 'notif-badge must render numeric pill >= 18px');

  const appSrc = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8') + '\n' + fs.readFileSync(path.join(ROOT, 'features/social/fiezel-social-ui.js'), 'utf8');
  assert.ok(appSrc.includes('universalRankUnreadCount()'), 'notifUnreadTotal must include universalRankUnreadCount()');
  assert.ok(appSrc.includes('markUniversalRankNotifsRead()'), 'openNotifications/notifMarkAllRead must clear universal rank unread badge');

  console.log('PASS: Universal Leaderboard Top 100, Daily Auto-Update, & Numbered Notification Badge verified.');
})();
