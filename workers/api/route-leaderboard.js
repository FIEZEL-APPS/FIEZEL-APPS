/**
 * workers/api/route-leaderboard.js — SLOT 18: PAPAN PERINGKAT UNIVERSAL FIEZEL (TOP 100 HARIAN)
 *
 * Mandat produk:
 *   1. Seluruh pengguna nyata yang sudah mendaftar dan memakai FIEZEL otomatis masuk ke Papan Peringkat Universal
 *      (tanpa perlu tambah teman manual dan tanpa bergantung pada flag FEATURE_SOCIAL).
 *   2. Bebas 100% dari nama pengguna / handle duplikat serta akun bot uji otomatis (`Pengguna Uji`, `Budi Pratama`,
 *      `budi_fiezel`, `Pelajar Fiezel`, `Probe Live`).
 *   3. Latensi sub-50ms: proses backfill + deduplikasi dikunci satu kali di D1 (`universal_leaderboard_meta`)
 *      sehingga permintaan reguler hanya menjalankan kueri terindeks berkecepatan tinggi.
 */

import { jsonResponse, jsonError, unauthenticated, ERR } from './errors.js';
import { studyDayWib } from './schema.js';
import {
  cleanRawDisplayName,
  normalizeDisplayKey,
  deriveCanonicalHandle,
  isSyntheticOrReservedName,
  ensureUsernameRegistrySchema,
  isHandleOrNameTakenByOther,
  recordUsernameOwnershipBestEffort
} from './route-username.js';

export const UNIVERSAL_LEADERBOARD_GET_PATH = '/api/leaderboard/universal';
export const UNIVERSAL_LEADERBOARD_SYNC_PATH = '/api/leaderboard/sync';

const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const DEDUP_META_KEY = 'v2_dedup_clean_done';

const SCHEMA_ENSURED = new WeakSet();
const BACKFILL_ENSURED = new WeakSet();
let isolateBackfillVerified = false;

function getCoreDb(env) {
  return (env && (env.CORE_DB || env.DB)) || null;
}

function provisionalTagFromSub(sub) {
  const alnum = String(sub || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const suffix = (alnum.slice(-4) || alnum.slice(0, 4) || '0001').padStart(4, '0');
  return {
    displayName: `Pelajar #${suffix}`,
    handle: `pelajar_${suffix.toLowerCase()}`
  };
}

function isProvisionalLabel(text) {
  const s = String(text || '').trim().toLowerCase();
  return /^pelajar\s*#[a-z0-9]+$/.test(s) || /^pelajar_[a-z0-9]{3,8}$/.test(s);
}

function sanitizeDisplayName(raw, fallbackHandle = '', sub = '') {
  const clean = cleanRawDisplayName(raw);
  if (clean && clean.length >= 3 && !isSyntheticOrReservedName(clean)) {
    return clean;
  }
  const hRaw = String(fallbackHandle || '').replace(/^@+/, '').replace(/_/g, ' ').trim();
  const hClean = cleanRawDisplayName(hRaw);
  if (hClean && hClean.length >= 3 && !isSyntheticOrReservedName(hClean)) {
    return hClean.replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 24);
  }
  return sub ? provisionalTagFromSub(sub).displayName : '';
}

function sanitizeHandle(raw, displayName = '', sub = '') {
  const fromRaw = deriveCanonicalHandle(raw);
  if (fromRaw && fromRaw.length >= 3 && !isSyntheticOrReservedName(fromRaw)) {
    return fromRaw;
  }
  const fromDisp = deriveCanonicalHandle(displayName);
  if (fromDisp && fromDisp.length >= 3 && !isSyntheticOrReservedName(fromDisp) && !isProvisionalLabel(displayName)) {
    return fromDisp;
  }
  return sub ? provisionalTagFromSub(sub).handle : '';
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
      if (c.mastery && typeof c.mastery === 'object') {
        for (const v of Object.values(c.mastery)) {
          const score = typeof v === 'number' ? v : Number(v?.p || v?.mastery || v?.score || 0);
          if (score >= 0.75) masteredItems += 1;
        }
      }
    }
  } else {
    totalAnswered = Math.max(0, Math.floor(Number(snap.totalAnswered) || 0));
    totalCorrect = Math.max(0, Math.floor(Number(snap.totalCorrect) || 0));
    if (snap.mastery && typeof snap.mastery === 'object') {
      for (const v of Object.values(snap.mastery)) {
        const score = typeof v === 'number' ? v : Number(v?.p || v?.mastery || v?.score || 0);
        if (score >= 0.75) masteredItems += 1;
      }
    }
  }

  const streakDays = Math.max(0, Math.min(3650, Math.floor(Number(snap.streak) || 0)));
  const studyGems = Math.max(0, Math.min(500, Math.floor(Number(snap.studyGemsEarned) || 0)));
  let dailyAttempts = 0;
  if (snap.daily && typeof snap.daily === 'object' && String(snap.daily.date || '') === todayWib) {
    dailyAttempts = Math.max(0, Math.min(300, Math.floor(Number(snap.daily.attempts) || 0)));
  } else if (courses) {
    for (const lang of ['en', 'ja', 'zh']) {
      const d = courses[lang]?.daily;
      if (d && String(d.date || '') === todayWib) {
        dailyAttempts += Math.max(0, Math.min(200, Math.floor(Number(d.attempts) || 0)));
      }
    }
  }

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
  await ensureUsernameRegistrySchema(db).catch(() => {});
  SCHEMA_ENSURED.add(db);
  return true;
}

async function runBatchedStatements(db, stmts, chunkSize = 40) {
  for (let i = 0; i < stmts.length; i += chunkSize) {
    const chunk = stmts.slice(i, i + chunkSize);
    if (typeof db.batch === 'function') {
      await db.batch(chunk).catch(() => {});
    } else {
      for (const st of chunk) {
        await st.run().catch(() => {});
      }
    }
  }
}

/**
 * Backfill satu kali + pembersihan menyeluruh akun bot/duplikat pada D1.
 * Dikunci lewat `universal_leaderboard_meta` (`v2_dedup_clean_done = '1'`) agar permintaan
 * normal berikutnya berjalan sub-50ms tanpa mengulang ratusan kueri.
 */
export async function ensureUniversalLeaderboardBackfilled(db, nowMs = Date.now()) {
  if (!db || BACKFILL_ENSURED.has(db)) return;
  await ensureUniversalLeaderboardSchema(db);

  // Fast-path lintas-request di produksi: periksa penanda persisten D1
  if (isolateBackfillVerified) {
    // Tetap pastikan unit test dengan mock DB baru (lb kosong) ter-backfill
    try {
      const meta = await db.prepare(
        'SELECT meta_val FROM universal_leaderboard_meta WHERE meta_key = ?1 LIMIT 1'
      ).bind(DEDUP_META_KEY).first();
      if (meta && meta.meta_val === '1') {
        BACKFILL_ENSURED.add(db);
        return;
      }
    } catch (_) {}
  } else {
    try {
      const meta = await db.prepare(
        'SELECT meta_val FROM universal_leaderboard_meta WHERE meta_key = ?1 LIMIT 1'
      ).bind(DEDUP_META_KEY).first();
      if (meta && meta.meta_val === '1') {
        isolateBackfillVerified = true;
        BACKFILL_ENSURED.add(db);
        return;
      }
    } catch (_) {}
  }

  const todayWib = studyDayWib(nowMs);
  const insertStmts = [];
  const seenHandles = new Set();
  const seenDisplays = new Set();

  const canClaimInBatch = (disp, hdl) => {
    if (!disp || !hdl) return false;
    if (isSyntheticOrReservedName(disp) || isSyntheticOrReservedName(hdl) || isProvisionalLabel(disp)) {
      return false;
    }
    const nd = normalizeDisplayKey(disp);
    const nh = deriveCanonicalHandle(hdl);
    if (!nd || !nh || seenDisplays.has(nd) || seenHandles.has(nh)) return false;
    seenDisplays.add(nd);
    seenHandles.add(nh);
    return true;
  };

  // 1. Backfill dari account_cloud_state (hanya pengguna bernilai unik, lewati bot/placeholder)
  try {
    const cloudRows = await db.prepare(
      'SELECT sub, snapshot_json, updated_at FROM account_cloud_state ORDER BY updated_at DESC LIMIT 400'
    ).all();
    for (const r of (cloudRows?.results || [])) {
      if (!r || !r.sub || !r.snapshot_json) continue;
      let snap = null;
      try { snap = JSON.parse(r.snapshot_json); } catch (_) { snap = null; }
      if (!snap) continue;
      const disp = sanitizeDisplayName(snap.userName, snap.handle || '', '');
      const hdl = sanitizeHandle(snap.handle || '', disp, '');
      if (!canClaimInBatch(disp, hdl)) continue;
      const sc = computeUniversalScoreFromSnapshot(snap, todayWib);
      const av = sanitizeAvatar(snap.profileAvatar);
      insertStmts.push(
        db.prepare(
          'INSERT OR IGNORE INTO universal_leaderboard (sub, handle, display_name, avatar_data, band, xp_total, daily_xp, daily_day, streak_days, total_answered, total_correct, updated_at) ' +
          'VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)'
        ).bind(
          String(r.sub), hdl, disp, av, sc.band, sc.xpTotal, sc.dailyXp,
          todayWib, sc.streakDays, sc.totalAnswered, sc.totalCorrect, Number(r.updated_at) || nowMs
        )
      );
    }
  } catch (_) {}

  // 2. Backfill dari social_profile
  try {
    const socialRows = await db.prepare(
      'SELECT sub, handle, display_name, band, streak_days FROM social_profile LIMIT 400'
    ).all();
    for (const r of (socialRows?.results || [])) {
      if (!r || !r.sub) continue;
      const disp = sanitizeDisplayName(r.display_name, r.handle, '');
      const hdl = sanitizeHandle(r.handle, disp, '');
      if (!canClaimInBatch(disp, hdl)) continue;
      const streak = Math.max(0, Number(r.streak_days) || 0);
      const band = sanitizeBand(r.band, 1);
      const xp = 90 + streak * 25;
      insertStmts.push(
        db.prepare(
          'INSERT OR IGNORE INTO universal_leaderboard (sub, handle, display_name, avatar_data, band, xp_total, daily_xp, daily_day, streak_days, total_answered, total_correct, updated_at) ' +
          'VALUES (?1, ?2, ?3, "", ?4, ?5, 0, ?6, ?7, 0, 0, ?8)'
        ).bind(String(r.sub), hdl, disp, band, xp, todayWib, streak, nowMs)
      );
    }
  } catch (_) {}

  // 3. Backfill dari auth_account (mendukung kolom login_handle maupun alias handle di unit test)
  try {
    let authRows = null;
    try {
      authRows = await db.prepare(
        'SELECT sub, login_handle AS handle, role, created_at FROM auth_account WHERE role != "teacher" LIMIT 400'
      ).all();
    } catch (_) {
      authRows = await db.prepare(
        'SELECT sub, handle, role, created_at FROM auth_account WHERE role != "teacher" LIMIT 400'
      ).all();
    }
    for (const r of (authRows?.results || [])) {
      if (!r || !r.sub) continue;
      const rawH = r.handle || r.login_handle || '';
      const disp = sanitizeDisplayName('', rawH, '');
      const hdl = sanitizeHandle(rawH, disp, '');
      if (!canClaimInBatch(disp, hdl)) continue;
      insertStmts.push(
        db.prepare(
          'INSERT OR IGNORE INTO universal_leaderboard (sub, handle, display_name, avatar_data, band, xp_total, daily_xp, daily_day, streak_days, total_answered, total_correct, updated_at) ' +
          'VALUES (?1, ?2, ?3, "", "A1", 90, 0, ?4, 0, 0, 0, ?5)'
        ).bind(String(r.sub), hdl, disp, todayWib, Number(r.created_at) || nowMs)
      );
    }
  } catch (_) {}

  if (insertStmts.length > 0) {
    await runBatchedStatements(db, insertStmts, 40);
  }

  // 4. Deduplikasi & pembersihan menyeluruh atas baris yang sudah ada di universal_leaderboard
  try {
    const allRowsRes = await db.prepare(
      'SELECT sub, handle, display_name, xp_total, daily_xp, daily_day, streak_days, updated_at ' +
      'FROM universal_leaderboard ' +
      'ORDER BY xp_total DESC, daily_xp DESC, streak_days DESC, updated_at ASC ' +
      'LIMIT 1000'
    ).all();
    const keptHandles = new Set();
    const keptDisplays = new Set();
    const cleanupStmts = [];

    for (const r of (allRowsRes?.results || [])) {
      if (!r || !r.sub) continue;
      const disp = String(r.display_name || '').trim();
      const hdl = String(r.handle || '').trim();
      const nd = normalizeDisplayKey(disp);
      const nh = deriveCanonicalHandle(hdl || disp);
      const isBad = !nd || !nh || isSyntheticOrReservedName(disp) || isSyntheticOrReservedName(hdl);

      if (isBad || keptHandles.has(nh) || keptDisplays.has(nd)) {
        cleanupStmts.push(
          db.prepare('DELETE FROM universal_leaderboard WHERE sub = ?1').bind(String(r.sub))
        );
      } else {
        keptHandles.add(nh);
        keptDisplays.add(nd);
        cleanupStmts.push(
          db.prepare(
            'INSERT OR IGNORE INTO username_registry (norm_handle, norm_display, sub, handle, display_name, updated_at) ' +
            'VALUES (?1, ?2, ?3, ?4, ?5, ?6)'
          ).bind(nh, nd, String(r.sub), nh, cleanRawDisplayName(disp), Number(r.updated_at) || nowMs)
        );
      }
    }
    if (cleanupStmts.length > 0) {
      await runBatchedStatements(db, cleanupStmts, 40);
    }
  } catch (_) {}

  // 5. Kunci penanda selesai di D1 agar request berikutnya langsung lewat dalam ~3ms
  try {
    await db.prepare(
      'INSERT INTO universal_leaderboard_meta (meta_key, meta_val, updated_at) VALUES (?1, ?2, ?3) ' +
      'ON CONFLICT(meta_key) DO UPDATE SET meta_val = excluded.meta_val, updated_at = excluded.updated_at'
    ).bind(DEDUP_META_KEY, '1', nowMs).run();
    isolateBackfillVerified = true;
  } catch (_) {}

  BACKFILL_ENSURED.add(db);
}

async function lookupOwnedIdentityLabels(db, sub) {
  if (!db || !sub) return null;
  try {
    const reg = await db.prepare(
      'SELECT handle, display_name FROM username_registry WHERE sub = ?1 LIMIT 1'
    ).bind(sub).first();
    if (reg?.handle && reg?.display_name) {
      return { handle: String(reg.handle), displayName: String(reg.display_name) };
    }
  } catch (_) {}

  try {
    const sp = await db.prepare(
      'SELECT handle, display_name FROM social_profile WHERE sub = ?1 LIMIT 1'
    ).bind(sub).first();
    if (sp?.handle) {
      const disp = sanitizeDisplayName(sp.display_name, sp.handle, '');
      if (disp) return { handle: String(sp.handle).toLowerCase(), displayName: disp };
    }
  } catch (_) {}

  try {
    const ln = await db.prepare(
      'SELECT name FROM learner_name WHERE sub = ?1 LIMIT 1'
    ).bind(sub).first();
    if (ln?.name && !isSyntheticOrReservedName(ln.name)) {
      const disp = sanitizeDisplayName(ln.name, '', '');
      const hdl = sanitizeHandle('', disp, '');
      if (disp && hdl) return { handle: hdl, displayName: disp };
    }
  } catch (_) {}

  return null;
}

export async function syncUniversalLeaderboardFromSnapshot(db, sub, snap, nowMs = Date.now()) {
  if (!db || !sub || !snap || typeof snap !== 'object') return false;
  await ensureUniversalLeaderboardSchema(db);
  const todayWib = studyDayWib(nowMs);
  const sc = computeUniversalScoreFromSnapshot(snap, todayWib);

  const existing = await db.prepare(
    'SELECT display_name, handle, avatar_data, xp_total, daily_xp, daily_day, streak_days, total_answered, total_correct FROM universal_leaderboard WHERE sub = ?1 LIMIT 1'
  ).bind(sub).first();

  const rawWantedName = String(snap.userName || '').trim();
  const rawWantedHandle = String(snap.handle || '').trim();
  const wantedIsSynthetic = (rawWantedName && isSyntheticOrReservedName(rawWantedName)) ||
    (rawWantedHandle && isSyntheticOrReservedName(rawWantedHandle));

  let candidateDisp = !wantedIsSynthetic ? sanitizeDisplayName(rawWantedName, rawWantedHandle, '') : '';
  let candidateHandle = !wantedIsSynthetic ? sanitizeHandle(rawWantedHandle, candidateDisp, '') : '';

  // Jangan izinkan sinkronisasi menimpa / menduplikasi nama yang sudah dimiliki pengguna lain
  if (candidateDisp && candidateHandle) {
    const takenByOther = await isHandleOrNameTakenByOther(db, candidateHandle, candidateDisp, sub);
    if (takenByOther) {
      candidateDisp = '';
      candidateHandle = '';
    }
  }

  let finalDisp = candidateDisp;
  let finalHandle = candidateHandle;

  if (!finalDisp || !finalHandle) {
    const owned = await lookupOwnedIdentityLabels(db, sub);
    if (owned) {
      finalDisp = owned.displayName;
      finalHandle = owned.handle;
    } else if (existing?.display_name && existing?.handle && !isSyntheticOrReservedName(existing.display_name)) {
      finalDisp = String(existing.display_name);
      finalHandle = String(existing.handle);
    } else if (wantedIsSynthetic && snap.__allowProvisional !== true) {
      // Abaikan sinkronisasi dari skrip probe / nama uji sintetis tanpa identitas sah
      return false;
    } else {
      const prov = provisionalTagFromSub(sub);
      finalDisp = prov.displayName;
      finalHandle = prov.handle;
    }
  } else {
    await recordUsernameOwnershipBestEffort(db, sub, finalHandle, finalDisp, nowMs);
  }

  const av = sanitizeAvatar(snap.profileAvatar);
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
  const rawTotalCount = Math.max(0, Number(countRow?.cnt) || 0);

  // Kueri terindeks sesuai kontrak migrasi 0021_universal_leaderboard.sql
  const topRowsRes = await db.prepare(
    'SELECT sub, handle, display_name, avatar_data, band, xp_total, daily_xp, daily_day, streak_days, updated_at ' +
    'FROM universal_leaderboard ' +
    'ORDER BY xp_total DESC, CASE WHEN daily_day = ?1 THEN daily_xp ELSE 0 END DESC, streak_days DESC, updated_at ASC ' +
    'LIMIT 100'
  ).bind(todayWib).all();

  const rawRows = topRowsRes?.results || [];
  const seenHandles = new Set();
  const seenDisplays = new Set();
  const dedupedRows = [];
  let droppedDuplicates = 0;

  for (const r of rawRows) {
    if (!r) continue;
    const isCaller = Boolean(callerSub && r.sub === callerSub);
    const disp = String(r.display_name || '').trim();
    const hdl = String(r.handle || '').trim();
    if (!isCaller && (isSyntheticOrReservedName(disp) || isSyntheticOrReservedName(hdl))) {
      droppedDuplicates += 1;
      continue;
    }
    const nd = normalizeDisplayKey(disp);
    const nh = deriveCanonicalHandle(hdl || disp) || hdl.toLowerCase();
    if (seenDisplays.has(nd) || seenHandles.has(nh)) {
      if (isCaller) {
        const match = dedupedRows.find(
          (x) => normalizeDisplayKey(x.display_name) === nd || (deriveCanonicalHandle(x.handle) || x.handle.toLowerCase()) === nh
        );
        if (match) match.__mergedCaller = true;
      }
      droppedDuplicates += 1;
      continue;
    }
    seenDisplays.add(nd);
    seenHandles.add(nh);
    dedupedRows.push(r);
  }

  let meEntry = null;
  const top100 = dedupedRows.slice(0, 100).map((r, idx) => {
    const rank = idx + 1;
    const isMe = Boolean((callerSub && r.sub === callerSub) || r.__mergedCaller === true);
    const dailyXpToday = r.daily_day === todayWib ? Math.max(0, Number(r.daily_xp) || 0) : 0;
    const prov = provisionalTagFromSub(r.sub);
    const item = {
      rank,
      handle: String(r.handle || prov.handle),
      displayName: String(r.display_name || prov.displayName),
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
      const prov = provisionalTagFromSub(callerSub);
      meEntry = {
        rank,
        inTop100: rank >= 1 && rank <= 100,
        handle: String(myRow.handle || prov.handle),
        displayName: String(myRow.display_name || prov.displayName),
        avatarData: String(myRow.avatar_data || ''),
        band: sanitizeBand(myRow.band, 1),
        xpTotal: myXp,
        dailyXp: myDaily,
        streakDays: myStreak,
        isMe: true
      };
    }
  }

  const cleanTotal = Math.max(top100.length, rawTotalCount - droppedDuplicates);

  return {
    ok: true,
    day: todayWib,
    updatedAt: nowMs,
    totalParticipants: cleanTotal,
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
    await ensureUniversalLeaderboardBackfilled(db, nowMs);
    if (callerSub) {
      const exists = await db.prepare('SELECT sub FROM universal_leaderboard WHERE sub = ?1 LIMIT 1').bind(callerSub).first();
      if (!exists) {
        const cloud = await db.prepare('SELECT snapshot_json FROM account_cloud_state WHERE sub = ?1 LIMIT 1').bind(callerSub).first().catch(() => null);
        let snap = { level: 1, __allowProvisional: true };
        if (cloud?.snapshot_json) {
          try {
            const parsed = JSON.parse(cloud.snapshot_json);
            if (parsed && typeof parsed === 'object') snap = { ...parsed, __allowProvisional: true };
          } catch (_) {}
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
    await ensureUniversalLeaderboardBackfilled(db, nowMs);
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
