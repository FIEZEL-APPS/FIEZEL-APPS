/**
 * workers/api/route-leaderboard.js — SLOT 18: PAPAN PERINGKAT UNIVERSAL FIEZEL (TOP 100 HARIAN)
 *
 * Mandat produk:
 *   1. Seluruh pengguna yang sudah mendaftar dan memakai FIEZEL otomatis masuk ke Papan Peringkat Universal
 *      (tanpa perlu tambah teman manual dan tanpa bergantung pada flag FEATURE_SOCIAL).
 *   2. Diperbarui secara otomatis setiap hari (zona waktu WIB / UTC+7) dan setiap kali progres murid
 *      tersinkronisasi.
 *   3. Mengembalikan daftar Juara 1–100 + posisi presisi pemanggil (`me.rank`, `me.inTop100`) agar PWA
 *      masing-masing pengguna Juara 1–100 dapat menampilkan notifikasi harian berangka.
 */

import { jsonResponse, jsonError, unauthenticated, ERR } from './errors.js';
import { studyDayWib } from './schema.js';

export const UNIVERSAL_LEADERBOARD_GET_PATH = '/api/leaderboard/universal';
export const UNIVERSAL_LEADERBOARD_SYNC_PATH = '/api/leaderboard/sync';

const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const PLACEHOLDER_NAMES = new Set(['', 'murid', 'pelajar', 'learner', 'student', 'guest', 'pengunjung', 'sobat']);

const SCHEMA_ENSURED = new WeakSet();
const BACKFILL_ENSURED = new WeakSet();

function getCoreDb(env) {
  return (env && (env.CORE_DB || env.DB)) || null;
}

function sanitizeDisplayName(raw, fallbackHandle = '') {
  const s = String(raw || '').replace(/[\u0000-\u001F<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 36);
  if (s && !PLACEHOLDER_NAMES.has(s.toLowerCase())) return s;
  const h = String(fallbackHandle || '').replace(/^@+/, '').replace(/_/g, ' ').trim();
  if (h && !PLACEHOLDER_NAMES.has(h.toLowerCase())) {
    return h.replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 36);
  }
  return 'Pelajar Fiezel';
}

function sanitizeHandle(raw, displayName = '', sub = '') {
  const base = String(raw || displayName || '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 20);
  if (base.length >= 3 && !PLACEHOLDER_NAMES.has(base)) return base;
  const shortSub = String(sub || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 6) || 'fz';
  return ('pelajar_' + shortSub).slice(0, 20);
}

function sanitizeBand(raw, levelNum = 1) {
  const s = String(raw || '').trim().toUpperCase();
  if (CEFR_LEVELS.includes(s)) return s;
  const idx = Math.max(1, Math.min(6, Math.floor(Number(levelNum) || 1))) - 1;
  return CEFR_LEVELS[idx] || 'A1';
}

function sanitizeAvatar(raw) {
  const s = String(raw || '').trim();
  if (!s || s.length > 98304) return '';
  if (/^data:image\/(?:webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$/i.test(s)) return s;
  return '';
}

export function computeUniversalScoreFromSnapshot(snap, todayWib) {
  if (!snap || typeof snap !== 'object') {
    return { xpTotal: 0, dailyXp: 0, streakDays: 0, totalAnswered: 0, totalCorrect: 0, band: 'A1' };
  }
  let totalAnswered = 0;
  let totalCorrect = 0;
  let masteredItems = 0;
  let highestLevel = Math.max(1, Math.min(6, Math.floor(Number(snap.level) || 1)));

  const courses = snap.courses && typeof snap.courses === 'object' ? snap.courses : null;
  if (courses) {
    for (const lang of ['en', 'ja', 'zh']) {
      const c = courses[lang];
      if (!c || typeof c !== 'object') continue;
      totalAnswered += Math.max(0, Math.floor(Number(c.totalAnswered) || 0));
      totalCorrect += Math.max(0, Math.floor(Number(c.totalCorrect) || 0));
      highestLevel = Math.max(highestLevel, Math.max(1, Math.min(6, Math.floor(Number(c.level) || 1))));
      for (const bucket of ['vocab', 'grammar', 'reading', 'listening', 'speaking']) {
        const b = c[bucket];
        if (b && typeof b === 'object') {
          for (const v of Object.values(b)) {
            if (v && Number(v.mastery) >= 75) masteredItems += 1;
          }
        }
      }
    }
  } else {
    totalAnswered = Math.max(0, Math.floor(Number(snap.totalAnswered) || 0));
    totalCorrect = Math.max(0, Math.floor(Number(snap.totalCorrect) || 0));
  }

  const streakDays = Math.max(0, Math.min(3650, Math.floor(Number(snap.streak) || 0)));
  const dailyObj = snap.daily && typeof snap.daily === 'object' ? snap.daily : {};
  const dailyAttempts = String(dailyObj.date || '') === todayWib
    ? Math.max(0, Math.min(500, Math.floor(Number(dailyObj.attempts || dailyObj.count) || 0)))
    : 0;

  let studyGems = 0;
  if (snap.gems && Array.isArray(snap.gems.ledger)) {
    for (const e of snap.gems.ledger) {
      const sid = String(e?.sessionId || '');
      const d = Math.floor(Number(e?.delta) || 0);
      if (d > 0 && !sid.startsWith('grant-welcome1000') && !sid.startsWith('grant-loyalty3000')) {
        studyGems += d;
      }
    }
  }

  // Rumus skor universal deterministik & adil berbasis aktivitas nyata (anti inflasi bonus awal)
  const baseRegistrationXp = 50;
  const xpTotal = Math.min(
    2000000,
    baseRegistrationXp +
      totalCorrect * 15 +
      totalAnswered * 5 +
      streakDays * 25 +
      masteredItems * 30 +
      highestLevel * 40 +
      Math.min(2000, studyGems * 2)
  );
  const dailyXp = Math.min(50000, dailyAttempts * 20 + (streakDays > 0 && dailyAttempts > 0 ? 25 : 0));
  const band = sanitizeBand(snap.preferences?.activeLevel || '', highestLevel);

  return { xpTotal, dailyXp, streakDays, totalAnswered, totalCorrect, band };
}

export async function ensureUniversalLeaderboardSchema(db) {
  if (!db || typeof db.prepare !== 'function') return false;
  if (SCHEMA_ENSURED.has(db)) return true;
  await db.prepare(
    'CREATE TABLE IF NOT EXISTS universal_leaderboard (' +
      ' sub TEXT PRIMARY KEY,' +
      ' handle TEXT NOT NULL DEFAULT "",' +
      ' display_name TEXT NOT NULL DEFAULT "Pelajar Fiezel",' +
      ' avatar_data TEXT NOT NULL DEFAULT "",' +
      ' band TEXT NOT NULL DEFAULT "A1",' +
      ' xp_total INTEGER NOT NULL DEFAULT 50,' +
      ' daily_xp INTEGER NOT NULL DEFAULT 0,' +
      ' daily_day TEXT NOT NULL DEFAULT "",' +
      ' streak_days INTEGER NOT NULL DEFAULT 0,' +
      ' total_answered INTEGER NOT NULL DEFAULT 0,' +
      ' total_correct INTEGER NOT NULL DEFAULT 0,' +
      ' updated_at INTEGER NOT NULL DEFAULT 0' +
    ' )'
  ).run();
  await db.prepare(
    'CREATE INDEX IF NOT EXISTS idx_univ_lb_rank ON universal_leaderboard (xp_total DESC, daily_xp DESC, streak_days DESC, updated_at ASC)'
  ).run();
  SCHEMA_ENSURED.add(db);
  return true;
}

/**
 * Backfill otomatis seluruh akun terdaftar & state awan yang sudah ada di D1 agar setiap pengguna
 * yang pernah daftar/pakai FIEZEL otomatis masuk Papan Peringkat Universal.
 */
export async function ensureUniversalLeaderboardBackfilled(db, nowMs = Date.now()) {
  if (!db || BACKFILL_ENSURED.has(db)) return;
  await ensureUniversalLeaderboardSchema(db);
  const todayWib = studyDayWib(nowMs);

  // 1. Backfill dari account_cloud_state (pengguna aktif lintas perangkat)
  try {
    const cloudRows = await db.prepare(
      'SELECT sub, snapshot_json, updated_at FROM account_cloud_state ORDER BY updated_at DESC LIMIT 400'
    ).all();
    for (const r of (cloudRows?.results || [])) {
      if (!r || !r.sub || !r.snapshot_json) continue;
      let snap = null;
      try { snap = JSON.parse(r.snapshot_json); } catch (_) { snap = null; }
      if (!snap) continue;
      const sc = computeUniversalScoreFromSnapshot(snap, todayWib);
      const disp = sanitizeDisplayName(snap.userName, '');
      const hdl = sanitizeHandle('', disp, r.sub);
      const av = sanitizeAvatar(snap.profileAvatar);
      await db.prepare(
        'INSERT OR IGNORE INTO universal_leaderboard (sub, handle, display_name, avatar_data, band, xp_total, daily_xp, daily_day, streak_days, total_answered, total_correct, updated_at) ' +
        'VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)'
      ).bind(
        String(r.sub),
        hdl,
        disp,
        av,
        sc.band,
        sc.xpTotal,
        sc.dailyXp,
        todayWib,
        sc.streakDays,
        sc.totalAnswered,
        sc.totalCorrect,
        Number(r.updated_at) || nowMs
      ).run();
    }
  } catch (_) {}

  // 2. Backfill dari social_profile (pengguna yang sudah punya profil sosial)
  try {
    const socialRows = await db.prepare(
      'SELECT sub, handle, display_name, band, streak_days FROM social_profile LIMIT 400'
    ).all();
    for (const r of (socialRows?.results || [])) {
      if (!r || !r.sub) continue;
      const disp = sanitizeDisplayName(r.display_name, r.handle);
      const hdl = sanitizeHandle(r.handle, disp, r.sub);
      const streak = Math.max(0, Number(r.streak_days) || 0);
      const band = sanitizeBand(r.band, 1);
      const xp = 90 + streak * 25;
      await db.prepare(
        'INSERT OR IGNORE INTO universal_leaderboard (sub, handle, display_name, avatar_data, band, xp_total, daily_xp, daily_day, streak_days, total_answered, total_correct, updated_at) ' +
        'VALUES (?1, ?2, ?3, "", ?4, ?5, 0, ?6, ?7, 0, 0, ?8)'
      ).bind(String(r.sub), hdl, disp, band, xp, todayWib, streak, nowMs).run();
    }
  } catch (_) {}

  // 3. Backfill dari auth_account (seluruh akun terdaftar murid)
  try {
    const authRows = await db.prepare(
      'SELECT sub, handle, role, created_at FROM auth_account WHERE role != "teacher" LIMIT 400'
    ).all();
    for (const r of (authRows?.results || [])) {
      if (!r || !r.sub) continue;
      const disp = sanitizeDisplayName('', r.handle);
      const hdl = sanitizeHandle(r.handle, disp, r.sub);
      await db.prepare(
        'INSERT OR IGNORE INTO universal_leaderboard (sub, handle, display_name, avatar_data, band, xp_total, daily_xp, daily_day, streak_days, total_answered, total_correct, updated_at) ' +
        'VALUES (?1, ?2, ?3, "", "A1", 90, 0, ?4, 0, 0, 0, ?5)'
      ).bind(String(r.sub), hdl, disp, todayWib, Number(r.created_at) || nowMs).run();
    }
  } catch (_) {}

  BACKFILL_ENSURED.add(db);
}

export async function syncUniversalLeaderboardFromSnapshot(db, sub, snap, nowMs = Date.now()) {
  if (!db || !sub || !snap || typeof snap !== 'object') return false;
  await ensureUniversalLeaderboardSchema(db);
  const todayWib = studyDayWib(nowMs);
  const sc = computeUniversalScoreFromSnapshot(snap, todayWib);
  const disp = sanitizeDisplayName(snap.userName, snap.handle || '');
  const hdl = sanitizeHandle(snap.handle, disp, sub);
  const av = sanitizeAvatar(snap.profileAvatar);

  const existing = await db.prepare(
    'SELECT display_name, handle, avatar_data, xp_total, daily_xp, daily_day, streak_days, total_answered, total_correct FROM universal_leaderboard WHERE sub = ?1 LIMIT 1'
  ).bind(sub).first();

  const finalDisp = (!PLACEHOLDER_NAMES.has(disp.toLowerCase()) && disp !== 'Pelajar Fiezel')
    ? disp
    : (existing?.display_name || disp);
  const finalHandle = (hdl && !hdl.startsWith('pelajar_'))
    ? hdl
    : (existing?.handle || hdl);
  const finalAvatar = av || existing?.avatar_data || '';
  const finalXp = Math.max(Number(existing?.xp_total) || 50, sc.xpTotal);
  const finalDailyXp = existing?.daily_day === todayWib
    ? Math.max(Number(existing?.daily_xp) || 0, sc.dailyXp)
    : sc.dailyXp;
  const finalStreak = Math.max(Number(existing?.streak_days) || 0, sc.streakDays);
  const finalAns = Math.max(Number(existing?.total_answered) || 0, sc.totalAnswered);
  const finalCor = Math.max(Number(existing?.total_correct) || 0, sc.totalCorrect);

  await db.prepare(
    'INSERT OR REPLACE INTO universal_leaderboard ' +
      '(sub, handle, display_name, avatar_data, band, xp_total, daily_xp, daily_day, streak_days, total_answered, total_correct, updated_at) ' +
    'VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)'
  ).bind(
    sub,
    finalHandle,
    finalDisp,
    finalAvatar,
    sc.band,
    finalXp,
    finalDailyXp,
    todayWib,
    finalStreak,
    finalAns,
    finalCor,
    nowMs
  ).run();
  return true;
}

async function buildUniversalLeaderboardResponse(db, callerSub, nowMs) {
  const todayWib = studyDayWib(nowMs);
  await ensureUniversalLeaderboardBackfilled(db, nowMs);

  const countRow = await db.prepare('SELECT COUNT(*) AS cnt FROM universal_leaderboard').first();
  const totalParticipants = Math.max(0, Number(countRow?.cnt) || 0);

  const topRowsRes = await db.prepare(
    'SELECT sub, handle, display_name, avatar_data, band, xp_total, daily_xp, daily_day, streak_days, updated_at ' +
    'FROM universal_leaderboard ' +
    'ORDER BY xp_total DESC, CASE WHEN daily_day = ?1 THEN daily_xp ELSE 0 END DESC, streak_days DESC, updated_at ASC ' +
    'LIMIT 100'
  ).bind(todayWib).all();

  const rawRows = topRowsRes?.results || [];
  let meEntry = null;
  const top100 = rawRows.map((r, idx) => {
    const rank = idx + 1;
    const isMe = Boolean(callerSub && r.sub === callerSub);
    const dailyXpToday = r.daily_day === todayWib ? Math.max(0, Number(r.daily_xp) || 0) : 0;
    const item = {
      rank,
      handle: String(r.handle || 'pelajar'),
      displayName: String(r.display_name || 'Pelajar Fiezel'),
      avatarData: String(r.avatar_data || ''),
      band: sanitizeBand(r.band, 1),
      xpTotal: Math.max(0, Number(r.xp_total) || 0),
      dailyXp: dailyXpToday,
      streakDays: Math.max(0, Number(r.streak_days) || 0),
      isMe
    };
    if (isMe) {
      meEntry = { ...item, inTop100: true };
    }
    return item;
  });

  if (callerSub && !meEntry) {
    const myRow = await db.prepare(
      'SELECT sub, handle, display_name, avatar_data, band, xp_total, daily_xp, daily_day, streak_days, updated_at FROM universal_leaderboard WHERE sub = ?1 LIMIT 1'
    ).bind(callerSub).first();
    if (myRow) {
      const myDaily = myRow.daily_day === todayWib ? Math.max(0, Number(myRow.daily_xp) || 0) : 0;
      const myXp = Math.max(0, Number(myRow.xp_total) || 0);
      const myStreak = Math.max(0, Number(myRow.streak_days) || 0);
      const myUpd = Number(myRow.updated_at) || 0;
      const aheadRow = await db.prepare(
        'SELECT COUNT(*) AS cnt FROM universal_leaderboard WHERE ' +
        '(xp_total > ?1) OR ' +
        '(xp_total = ?1 AND (CASE WHEN daily_day = ?2 THEN daily_xp ELSE 0 END) > ?3) OR ' +
        '(xp_total = ?1 AND (CASE WHEN daily_day = ?2 THEN daily_xp ELSE 0 END) = ?3 AND streak_days > ?4) OR ' +
        '(xp_total = ?1 AND (CASE WHEN daily_day = ?2 THEN daily_xp ELSE 0 END) = ?3 AND streak_days = ?4 AND updated_at < ?5)'
      ).bind(myXp, todayWib, myDaily, myStreak, myUpd).first();
      const rank = Math.max(1, (Number(aheadRow?.cnt) || 0) + 1);
      meEntry = {
        rank,
        inTop100: rank >= 1 && rank <= 100,
        handle: String(myRow.handle || 'pelajar'),
        displayName: String(myRow.display_name || 'Pelajar Fiezel'),
        avatarData: String(myRow.avatar_data || ''),
        band: sanitizeBand(myRow.band, 1),
        xpTotal: myXp,
        dailyXp: myDaily,
        streakDays: myStreak,
        isMe: true
      };
    }
  }

  return {
    ok: true,
    day: todayWib,
    updatedAt: nowMs,
    totalParticipants: Math.max(totalParticipants, top100.length),
    top100,
    me: meEntry
  };
}

export async function routeUniversalLeaderboardGet(ctx) {
  const opt = { headers: ctx.corsHeaders || {} };
  const db = getCoreDb(ctx.env);
  if (!db) return jsonError(503, ERR.UNAVAILABLE, {}, opt);
  const nowMs = Number(ctx.now) || Date.now();
  const callerSub = ctx.identity?.verified && ctx.identity?.sub ? String(ctx.identity.sub) : '';

  try {
    // Jika pemanggil terotentikasi namun belum masuk tabel, daftarkan otomatis pada kunjungan pertama
    if (callerSub) {
      await ensureUniversalLeaderboardSchema(db);
      const exists = await db.prepare('SELECT sub FROM universal_leaderboard WHERE sub = ?1 LIMIT 1').bind(callerSub).first();
      if (!exists) {
        const cloud = await db.prepare('SELECT snapshot_json FROM account_cloud_state WHERE sub = ?1 LIMIT 1').bind(callerSub).first().catch(() => null);
        let snap = { userName: 'Pelajar Fiezel', level: 1 };
        if (cloud?.snapshot_json) {
          try { snap = JSON.parse(cloud.snapshot_json); } catch (_) {}
        }
        await syncUniversalLeaderboardFromSnapshot(db, callerSub, snap, nowMs);
      }
    }
    const payload = await buildUniversalLeaderboardResponse(db, callerSub, nowMs);
    return jsonResponse(payload, opt);
  } catch (_) {
    return jsonError(503, ERR.UNAVAILABLE, {}, opt);
  }
}

export async function routeUniversalLeaderboardSync(ctx) {
  const opt = { headers: ctx.corsHeaders || {} };
  if (!ctx.identity || !ctx.identity.verified || !ctx.identity.sub) {
    return unauthenticated(opt);
  }
  const db = getCoreDb(ctx.env);
  if (!db) return jsonError(503, ERR.UNAVAILABLE, {}, opt);
  const nowMs = Number(ctx.now) || Date.now();
  const sub = String(ctx.identity.sub);

  let body = {};
  if (ctx.bodyText !== undefined) {
    try { body = JSON.parse(ctx.bodyText) || {}; } catch (_) { body = {}; }
  } else {
    try { body = (await ctx.request.json()) || {}; } catch (_) { body = {}; }
  }

  try {
    const snap = {
      userName: String(body.displayName || body.userName || '').slice(0, 48),
      handle: String(body.handle || '').slice(0, 24),
      profileAvatar: sanitizeAvatar(body.profileAvatar || ''),
      level: Math.max(1, Math.min(6, Math.floor(Number(body.level) || 1))),
      streak: Math.max(0, Math.min(3650, Math.floor(Number(body.streak) || 0))),
      totalAnswered: Math.max(0, Math.min(500000, Math.floor(Number(body.totalAnswered) || 0))),
      totalCorrect: Math.max(0, Math.min(500000, Math.floor(Number(body.totalCorrect) || 0))),
      daily: {
        date: studyDayWib(nowMs),
        attempts: Math.max(0, Math.min(500, Math.floor(Number(body.dailyAttempts) || 0)))
      },
      preferences: {
        activeLevel: String(body.band || '').slice(0, 8)
      }
    };
    await syncUniversalLeaderboardFromSnapshot(db, sub, snap, nowMs);
    const payload = await buildUniversalLeaderboardResponse(db, sub, nowMs);
    return jsonResponse(payload, opt);
  } catch (_) {
    return jsonError(503, ERR.UNAVAILABLE, {}, opt);
  }
}

export const ROUTES = [
  ['GET', UNIVERSAL_LEADERBOARD_GET_PATH, routeUniversalLeaderboardGet],
  ['POST', UNIVERSAL_LEADERBOARD_SYNC_PATH, routeUniversalLeaderboardSync]
];
