/**
 * workers/api/route-owner-users.js — Unified User CRM, 360° Detail, & Multi-Select Bulk Moderation.
 *
 * Rute (seluruhnya dijaga ketat dengan `ownerGate` + `roleGate` Owner):
 *   GET  /api/owner/users          — Direktori user gabungan semua tabel + live search + filter + KPI
 *   GET  /api/owner/user-detail    — Profil 360° satu user (progres EN/JA/ZH, ledger Gem, grant, pesan, Braincore)
 *   POST /api/owner/user/moderate  — Aksi moderasi instan tunggal (`sub`) maupun massal (`subs[]` 1-klik):
 *                                    `block`, `unblock`, `delete`, `reset_password`, `rename`,
 *                                    `revoke_sessions`, `set_role`
 */

import { jsonResponse, jsonError, ERR } from './errors.js';
import { readJsonFromCtx } from './mw-guard.js';
import { studyDayWib } from './schema.js';
import { roleGate } from './auth/gate.js';
import { hashPassword, checkPasswordPolicy } from './auth/password-core.js';
import { ensureAuthSchema } from './auth-schema.js';
import { ownerGate } from './cron-status.js';
import { normalizeLearnerName } from './evidence/learner-evidence-core.js';

export const OWNER_USERS_PATH = '/api/owner/users';
export const OWNER_USER_DETAIL_PATH = '/api/owner/user-detail';
export const OWNER_USER_MODERATE_PATH = '/api/owner/user/moderate';

const _schemaReadyDbs = new WeakSet();

export async function ensureOwnerCommandSchema(db) {
  if (!db || typeof db.prepare !== 'function' || _schemaReadyDbs.has(db)) return;
  const statements = [
    "CREATE TABLE IF NOT EXISTS account_moderation (sub TEXT PRIMARY KEY, status TEXT NOT NULL DEFAULT 'active', reason TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL DEFAULT 'owner')",
    'CREATE INDEX IF NOT EXISTS ix_account_moderation_status ON account_moderation (status, updated_at)',
    "CREATE TABLE IF NOT EXISTS system_incident_log (id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, source TEXT NOT NULL, severity TEXT NOT NULL, code TEXT NOT NULL, route TEXT NOT NULL DEFAULT '', build TEXT NOT NULL DEFAULT '', message TEXT NOT NULL, occurrences INTEGER NOT NULL DEFAULT 1, first_at INTEGER NOT NULL, last_at INTEGER NOT NULL, resolved_at INTEGER)",
    'CREATE UNIQUE INDEX IF NOT EXISTS ux_system_incident_fp ON system_incident_log (fingerprint)',
    'CREATE INDEX IF NOT EXISTS ix_system_incident_open ON system_incident_log (resolved_at, last_at DESC)'
  ];
  for (const sql of statements) {
    try {
      await db.prepare(sql).run();
    } catch (_) {}
  }
  _schemaReadyDbs.add(db);
}

export async function countBlockedModeratedUsers(db) {
  if (!db) return 0;
  try {
    const row = await db
      .prepare('SELECT COUNT(*) AS c FROM account_moderation WHERE status = ?1')
      .bind('blocked')
      .first();
    return (row && Number(row.c)) || 0;
  } catch (_) {
    return 0;
  }
}

function getCoreDb(env) {
  return (env && (env.CORE_DB || env.DB)) || null;
}

async function authorizeOwner(ctx) {
  const secretGate = await ownerGate(ctx);
  if (!secretGate) return null;
  const gate = await roleGate(ctx);
  if (gate && gate.ok && gate.role === 'owner') return null;
  return secretGate;
}

async function safeAll(db, sql, binds = []) {
  try {
    const stmt = db.prepare(sql);
    const res = binds.length ? await stmt.bind(...binds).all() : await stmt.all();
    return (res && Array.isArray(res.results)) ? res.results : [];
  } catch (_) {
    return [];
  }
}

async function safeFirst(db, sql, binds = []) {
  try {
    const stmt = db.prepare(sql);
    return binds.length ? await stmt.bind(...binds).first() : await stmt.first();
  } catch (_) {
    return null;
  }
}

function prettyEmailName(email) {
  if (!email || typeof email !== 'string') return '';
  const local = email.split('@')[0] || '';
  const cleaned = local
    .replace(/[._+-]+/g, ' ')
    .replace(/\d{3,}$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : ''))
    .join(' ')
    .slice(0, 28);
}

function summarizeCloudSnapshot(rawJson) {
  if (!rawJson || typeof rawJson !== 'string') return null;
  let snap = null;
  try {
    snap = JSON.parse(rawJson);
  } catch (_) {
    return null;
  }
  if (!snap || typeof snap !== 'object') return null;
  const gems = snap.gems && typeof snap.gems === 'object' ? snap.gems : {};
  const prefs = snap.preferences && typeof snap.preferences === 'object' ? snap.preferences : {};
  const coursesObj = snap.courses && typeof snap.courses === 'object' ? snap.courses : {};
  const coursesSummary = {};
  let totalItems = 0;

  for (const lang of ['en', 'ja', 'zh']) {
    const c = coursesObj[lang];
    if (!c || typeof c !== 'object') continue;
    let itemsCount = 0;
    const itemStats = c.itemStats && typeof c.itemStats === 'object' ? c.itemStats : null;
    if (itemStats) {
      for (const bucket of Object.values(itemStats)) {
        if (bucket && typeof bucket === 'object') itemsCount += Object.keys(bucket).length;
      }
    }
    const historyLen = Array.isArray(c.history) ? c.history.length : 0;
    const count = Math.max(itemsCount, historyLen);
    totalItems += count;
    const lvl = Number(c.level) || 1;
    if (count > 0 || lvl > 1 || c.placementDone) {
      coursesSummary[lang] = {
        level: lvl,
        placementDone: Boolean(c.placementDone),
        practicedCount: count
      };
    }
  }

  return {
    userName: typeof snap.userName === 'string' ? snap.userName.trim().slice(0, 48) : '',
    level: Math.max(1, Number(snap.level) || 1),
    streak: Math.max(0, Number(snap.streak) || 0),
    targetLang: typeof prefs.targetLang === 'string' && prefs.targetLang ? prefs.targetLang : 'en',
    activeLevel: typeof prefs.activeLevel === 'string' ? prefs.activeLevel : '',
    gemBalance: Math.max(0, Math.floor(Number(gems.balance) || 0)),
    gemEarned: Math.max(0, Math.floor(Number(gems.earnedTotal) || 0)),
    gemSpent: Math.max(0, Math.floor(Number(gems.spentTotal) || 0)),
    gemLedger: Array.isArray(gems.ledger) ? gems.ledger.slice(-25).reverse() : [],
    lastStudyDate: snap.daily && typeof snap.daily.date === 'string' ? snap.daily.date : '',
    totalItems,
    coursesSummary
  };
}

function generateTempPassword() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  let out = 'Fz';
  for (let i = 0; i < 8; i += 1) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  out += String((bytes[8] % 9) + 1) + '!';
  return out;
}

function buildAutoHandle(sub, email) {
  if (email && typeof email === 'string') {
    const base = email.split('@')[0].toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 24);
    if (base.length >= 2) return `${base}_${String(sub).slice(0, 4).toLowerCase()}`;
  }
  return `user_${String(sub).replace(/[^a-zA-Z0-9]/g, '').slice(0, 10).toLowerCase()}`;
}

/**
 * GET /api/owner/users
 * Menggabungkan seluruh tabel akun/murid/guru di CORE_DB dalam satu tarikan paralel.
 */
export async function routeOwnerUsers(ctx) {
  const opt = { headers: ctx.corsHeaders || {} };
  const deny = await authorizeOwner(ctx);
  if (deny) return deny;

  const db = getCoreDb(ctx.env);
  if (!db) return jsonError(503, ERR.UNAVAILABLE, {}, opt);

  await ensureOwnerCommandSchema(db);
  try { await ensureAuthSchema(db); } catch (_) {}

  const nowMs = Number(ctx.now) || Date.now();
  const todayWib = studyDayWib(nowMs);

  const qRaw = String(ctx.url.searchParams.get('q') || '').trim().toLowerCase();
  const filter = String(ctx.url.searchParams.get('filter') || 'all').trim().toLowerCase();
  const sort = String(ctx.url.searchParams.get('sort') || 'recent').trim().toLowerCase();
  const limit = Math.max(1, Math.min(500, Math.floor(Number(ctx.url.searchParams.get('limit')) || 250)));
  const offset = Math.max(0, Math.floor(Number(ctx.url.searchParams.get('offset')) || 0));

  const [
    identRows,
    acctRows,
    credRows,
    emailRows,
    oauthRows,
    nameRows,
    cloudRows,
    lbRows,
    evRows,
    socialRows,
    teacherRows,
    modRows,
    grantAggRows,
    msgAggRows
  ] = await Promise.all([
    safeAll(db, 'SELECT sub, created_at, last_seen_day, class, plan, revoked_at FROM identity ORDER BY created_at DESC LIMIT 2500'),
    safeAll(db, 'SELECT sub, role, login_handle, status, created_at, last_login_at, institution_id FROM auth_account LIMIT 2500'),
    safeAll(db, 'SELECT sub, failed_count, locked_until, updated_at FROM auth_credential LIMIT 2500'),
    safeAll(db, 'SELECT sub, email, verified, source, updated_at FROM auth_email LIMIT 2500'),
    safeAll(db, 'SELECT sub, provider, linked_at FROM auth_oauth_identity LIMIT 2500'),
    safeAll(db, 'SELECT sub, name, name_day, updated_at FROM learner_name LIMIT 2500'),
    safeAll(db, 'SELECT sub, snapshot_json, revision, updated_at FROM account_cloud_state ORDER BY updated_at DESC LIMIT 1500'),
    safeAll(db, 'SELECT sub, handle, display_name, band, xp_total, daily_xp, daily_day, streak_days, total_answered, total_correct, updated_at FROM universal_leaderboard LIMIT 2500'),
    safeAll(db, 'SELECT sub, first_day, last_day, updated_at, evidence_n, decision_n, last_level, last_mastery, last_trend FROM learner_evidence_state LIMIT 2500'),
    safeAll(db, 'SELECT sub, handle, display_name, band, streak_days, last_meaningful_day, created_day FROM social_profile LIMIT 2500'),
    safeAll(db, 'SELECT sub, teacher_name, institution, institution_type, subject_id, grade_id, class_code, activated_at FROM teacher_profile LIMIT 1000'),
    safeAll(db, 'SELECT sub, status, reason, updated_at, updated_by FROM account_moderation LIMIT 2500'),
    safeAll(db, 'SELECT sub, SUM(CASE WHEN claimed_at IS NULL THEN amount ELSE 0 END) AS pending_gems, SUM(CASE WHEN claimed_at IS NOT NULL THEN amount ELSE 0 END) AS claimed_gems, COUNT(*) AS grant_count FROM gem_grant GROUP BY sub LIMIT 2500'),
    safeAll(db, "SELECT sub, SUM(CASE WHEN sender = 'learner' AND is_read = 0 THEN 1 ELSE 0 END) AS unread_replies, COUNT(*) AS total_msgs, MAX(created_at) AS last_msg_at FROM owner_learner_message GROUP BY sub LIMIT 2500")
  ]);

  const bySub = new Map();
  const touch = (sub) => {
    const key = String(sub || '').trim();
    if (!key) return null;
    let rec = bySub.get(key);
    if (!rec) {
      rec = { sub: key };
      bySub.set(key, rec);
    }
    return rec;
  };

  for (const r of identRows) { const u = touch(r.sub); if (u) u.ident = r; }
  for (const r of acctRows) { const u = touch(r.sub); if (u) u.acct = r; }
  for (const r of credRows) { const u = touch(r.sub); if (u) u.cred = r; }
  for (const r of emailRows) { const u = touch(r.sub); if (u) u.emailRow = r; }
  for (const r of oauthRows) {
    const u = touch(r.sub);
    if (u) {
      if (!u.oauthProviders) u.oauthProviders = [];
      if (r.provider && !u.oauthProviders.includes(r.provider)) u.oauthProviders.push(r.provider);
      u.oauthLinkedAt = Math.max(Number(u.oauthLinkedAt) || 0, Number(r.linked_at) || 0);
    }
  }
  for (const r of nameRows) { const u = touch(r.sub); if (u) u.nameRow = r; }
  for (const r of cloudRows) { const u = touch(r.sub); if (u) u.cloudRow = r; }
  for (const r of lbRows) { const u = touch(r.sub); if (u) u.lb = r; }
  for (const r of evRows) { const u = touch(r.sub); if (u) u.ev = r; }
  for (const r of socialRows) { const u = touch(r.sub); if (u) u.social = r; }
  for (const r of teacherRows) { const u = touch(r.sub); if (u) u.teacher = r; }
  for (const r of modRows) { const u = touch(r.sub); if (u) u.mod = r; }
  for (const r of grantAggRows) { const u = touch(r.sub); if (u) u.grants = r; }
  for (const r of msgAggRows) { const u = touch(r.sub); if (u) u.msgs = r; }

  const kpis = {
    totalAll: 0,
    realAccounts: 0,
    googleVerified: 0,
    passwordAccounts: 0,
    teachers: 0,
    guests: 0,
    emptyGuests: 0,
    blockedCount: 0,
    lockedCount: 0,
    activeToday: 0,
    totalGemsCirculating: 0,
    pendingGemGrants: 0,
    unreadLearnerReplies: 0
  };

  const allUsers = [];

  for (const raw of bySub.values()) {
    const sub = raw.sub;
    const ident = raw.ident || null;
    const acct = raw.acct || null;
    const cred = raw.cred || null;
    const emailRow = raw.emailRow || null;
    const nameRow = raw.nameRow || null;
    const cloud = raw.cloudRow ? summarizeCloudSnapshot(raw.cloudRow.snapshot_json) : null;
    const lb = raw.lb || null;
    const ev = raw.ev || null;
    const social = raw.social || null;
    const teacher = raw.teacher || null;
    const mod = raw.mod || null;
    const grants = raw.grants || null;
    const msgs = raw.msgs || null;

    const email = emailRow && emailRow.email ? String(emailRow.email).trim() : null;
    const emailVerified = Boolean(emailRow && Number(emailRow.verified) === 1);
    const hasGoogle = Boolean(email || (raw.oauthProviders && raw.oauthProviders.includes('google')));
    const hasPassword = Boolean(cred || (acct && acct.login_handle && !String(acct.login_handle).startsWith('blocked_')));

    const handle =
      (acct && acct.login_handle && !String(acct.login_handle).startsWith('blocked_') ? String(acct.login_handle) : '') ||
      (social && social.handle ? String(social.handle) : '') ||
      (lb && lb.handle ? String(lb.handle) : '') ||
      null;

    // 9-Tier Name Resolution Waterfall (Zero Blank Names)
    let displayName = '';
    let nameSource = 'guest';
    const lbName = lb && lb.display_name && lb.display_name !== 'Pelajar Fiezel' ? String(lb.display_name).trim() : '';
    const cloudName = cloud && cloud.userName && cloud.userName !== 'Pelajar Fiezel' ? cloud.userName : '';

    if (nameRow && nameRow.name) {
      displayName = String(nameRow.name).trim();
      nameSource = 'onboarding';
    } else if (teacher && teacher.teacher_name) {
      displayName = String(teacher.teacher_name).trim();
      nameSource = 'teacher_profile';
    } else if (cloudName) {
      displayName = cloudName;
      nameSource = 'cloud_state';
    } else if (lbName) {
      displayName = lbName;
      nameSource = 'leaderboard';
    } else if (social && social.display_name) {
      displayName = String(social.display_name).trim();
      nameSource = 'social_display';
    } else if (handle) {
      displayName = handle;
      nameSource = 'handle';
    } else if (email) {
      displayName = prettyEmailName(email) || email.split('@')[0];
      nameSource = 'google_email';
    } else {
      displayName = 'Tamu #' + sub.slice(0, 8);
      nameSource = 'guest';
    }

    let role = 'learner';
    if (acct && acct.role) role = String(acct.role);
    else if (teacher) role = 'teacher';

    const isBlocked =
      (mod && mod.status === 'blocked') ||
      (acct && (acct.status === 'blocked' || acct.status === 'suspended')) ||
      Boolean(ident && ident.revoked_at);
    const isLocked = Boolean(cred && cred.locked_until && Number(cred.locked_until) > nowMs);
    const accountStatus = isBlocked ? 'blocked' : (isLocked ? 'locked' : 'active');
    const blockedReason = (mod && mod.reason) ? String(mod.reason) : '';

    const authMethods = [];
    if (hasGoogle) authMethods.push('google');
    if (hasPassword) authMethods.push('password');
    if (authMethods.length === 0) authMethods.push('guest');

    const pendingGemGrant = Math.max(0, Math.floor(Number(grants && grants.pending_gems) || 0));
    const claimedGemGrant = Math.max(0, Math.floor(Number(grants && grants.claimed_gems) || 0));
    const gemBalance = cloud ? cloud.gemBalance : claimedGemGrant;
    const gemEarned = cloud ? Math.max(cloud.gemEarned, claimedGemGrant) : claimedGemGrant;
    const gemSpent = cloud ? cloud.gemSpent : 0;

    const streak = Math.max(
      cloud ? cloud.streak : 0,
      lb ? Number(lb.streak_days) || 0 : 0,
      social ? Number(social.streak_days) || 0 : 0
    );
    const xpTotal = lb ? Math.max(0, Number(lb.xp_total) || 0) : 0;
    const totalAnswered = Math.max(
      lb ? Number(lb.total_answered) || 0 : 0,
      cloud ? cloud.totalItems : 0,
      ev ? (Number(ev.evidence_n) || 0) + (Number(ev.decision_n) || 0) : 0
    );
    const band =
      (cloud && cloud.activeLevel) ||
      (ev && ev.last_level) ||
      (lb && lb.band) ||
      (social && social.band) ||
      'A1';
    const targetLang = cloud ? cloud.targetLang : 'en';

    const dayCandidates = [
      ident && ident.last_seen_day,
      cloud && cloud.lastStudyDate,
      ev && ev.last_day,
      lb && lb.daily_day,
      social && social.last_meaningful_day,
      nameRow && nameRow.name_day
    ].filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d));
    dayCandidates.sort();
    const lastActiveDay = dayCandidates.length ? dayCandidates[dayCandidates.length - 1] : null;

    const createdAt = Math.min(
      ...[
        ident && Number(ident.created_at),
        acct && Number(acct.created_at),
        raw.oauthLinkedAt,
        teacher && Number(teacher.activated_at),
        nameRow && Number(nameRow.updated_at),
        raw.cloudRow && Number(raw.cloudRow.updated_at)
      ].filter((n) => Number.isFinite(n) && n > 0)
    );
    const createdMs = Number.isFinite(createdAt) ? createdAt : 0;

    const lastUpdatedAt = Math.max(
      0,
      Number(raw.cloudRow && raw.cloudRow.updated_at) || 0,
      Number(acct && acct.last_login_at) || 0,
      Number(ev && ev.updated_at) || 0,
      Number(lb && lb.updated_at) || 0,
      Number(nameRow && nameRow.updated_at) || 0,
      Number(emailRow && emailRow.updated_at) || 0,
      Number(msgs && msgs.last_msg_at) || 0,
      createdMs
    );

    const unreadReplies = Math.max(0, Math.floor(Number(msgs && msgs.unread_replies) || 0));
    const totalMessages = Math.max(0, Math.floor(Number(msgs && msgs.total_msgs) || 0));
    const isRealAccount = hasGoogle || hasPassword || role === 'teacher' || role === 'owner' || nameSource !== 'guest';
    const isEmptyGuest = !hasGoogle && !hasPassword && role === 'learner' && nameSource === 'guest' && totalAnswered === 0 && totalMessages === 0;

    kpis.totalAll += 1;
    if (isRealAccount) kpis.realAccounts += 1;
    if (hasGoogle) kpis.googleVerified += 1;
    if (hasPassword) kpis.passwordAccounts += 1;
    if (role === 'teacher') kpis.teachers += 1;
    if (authMethods.includes('guest')) kpis.guests += 1;
    if (isEmptyGuest) kpis.emptyGuests += 1;
    if (isBlocked) kpis.blockedCount += 1;
    if (isLocked) kpis.lockedCount += 1;
    if (lastActiveDay === todayWib) kpis.activeToday += 1;
    kpis.totalGemsCirculating += gemBalance;
    kpis.pendingGemGrants += pendingGemGrant;
    kpis.unreadLearnerReplies += unreadReplies;

    allUsers.push({
      sub,
      displayName,
      nameSource,
      handle,
      email,
      emailVerified,
      role,
      authMethods,
      status: accountStatus,
      blockedReason,
      gemBalance,
      gemEarned,
      gemSpent,
      pendingGemGrant,
      streak,
      xpTotal,
      totalAnswered,
      band,
      targetLang,
      coursesSummary: cloud ? cloud.coursesSummary : {},
      institution: teacher ? teacher.institution : null,
      classCode: teacher ? teacher.class_code : null,
      subjectId: teacher ? teacher.subject_id : null,
      lastActiveDay,
      createdAt: createdMs,
      lastUpdatedAt,
      unreadReplies,
      totalMessages,
      isEmptyGuest
    });
  }

  // Filter
  const filtered = allUsers.filter((u) => {
    if (filter === 'real_accounts' && u.isEmptyGuest) return false;
    if (filter === 'google' && !u.authMethods.includes('google')) return false;
    if (filter === 'password' && !u.authMethods.includes('password')) return false;
    if (filter === 'teacher' && u.role !== 'teacher') return false;
    if (filter === 'guest' && !u.authMethods.includes('guest')) return false;
    if (filter === 'empty_guest' && !u.isEmptyGuest) return false;
    if (filter === 'active_today' && u.lastActiveDay !== todayWib) return false;
    if (filter === 'blocked' && u.status !== 'blocked') return false;
    if (filter === 'unread_msg' && u.unreadReplies <= 0) return false;

    if (qRaw) {
      const hay = [
        u.displayName,
        u.handle ? '@' + u.handle : '',
        u.email || '',
        u.sub,
        u.institution || '',
        u.classCode || '',
        u.role
      ].join(' ').toLowerCase();
      if (!hay.includes(qRaw)) return false;
    }
    return true;
  });

  // Sort
  filtered.sort((a, b) => {
    if (sort === 'gems_desc') return (b.gemBalance + b.pendingGemGrant) - (a.gemBalance + a.pendingGemGrant);
    if (sort === 'xp_desc') return (b.xpTotal - a.xpTotal) || (b.totalAnswered - a.totalAnswered);
    if (sort === 'created_desc') return (b.createdAt || 0) - (a.createdAt || 0);
    if (sort === 'name_asc') return String(a.displayName).localeCompare(String(b.displayName), 'id');
    // Default 'recent': unread replies first, then real accounts with recent activity
    if (b.unreadReplies !== a.unreadReplies) return b.unreadReplies - a.unreadReplies;
    const dayCmp = String(b.lastActiveDay || '').localeCompare(String(a.lastActiveDay || ''));
    if (dayCmp !== 0) return dayCmp;
    return (b.lastUpdatedAt || 0) - (a.lastUpdatedAt || 0);
  });

  const sliced = filtered.slice(offset, offset + limit);

  return jsonResponse({
    ok: true,
    todayWib,
    totalFiltered: filtered.length,
    offset,
    limit,
    kpis,
    users: sliced
  }, opt);
}

/**
 * GET /api/owner/user-detail?sub=...
 */
export async function routeOwnerUserDetail(ctx) {
  const opt = { headers: ctx.corsHeaders || {} };
  const deny = await authorizeOwner(ctx);
  if (deny) return deny;

  const db = getCoreDb(ctx.env);
  if (!db) return jsonError(503, ERR.UNAVAILABLE, {}, opt);

  await ensureOwnerCommandSchema(db);

  const sub = String(ctx.url.searchParams.get('sub') || '').trim();
  if (!sub || sub.length > 96) {
    return jsonError(400, ERR.BAD_REQUEST, { reason: 'missing_sub' }, opt);
  }
  const markRead = ctx.url.searchParams.get('markRead') === '1';

  const [
    ident,
    acct,
    cred,
    emailRow,
    oauthRows,
    nameRow,
    cloudRow,
    lb,
    ev,
    social,
    teacher,
    mod,
    gemGrants,
    messages
  ] = await Promise.all([
    safeFirst(db, 'SELECT sub, created_at, last_seen_day, class, plan, revoked_at FROM identity WHERE sub = ?1', [sub]),
    safeFirst(db, 'SELECT sub, role, login_handle, status, created_at, last_login_at, institution_id FROM auth_account WHERE sub = ?1', [sub]),
    safeFirst(db, 'SELECT sub, failed_count, locked_until, updated_at FROM auth_credential WHERE sub = ?1', [sub]),
    safeFirst(db, 'SELECT sub, email, verified, source, updated_at FROM auth_email WHERE sub = ?1', [sub]),
    safeAll(db, 'SELECT provider, linked_at FROM auth_oauth_identity WHERE sub = ?1', [sub]),
    safeFirst(db, 'SELECT sub, name, name_day, updated_at FROM learner_name WHERE sub = ?1', [sub]),
    safeFirst(db, 'SELECT sub, snapshot_json, revision, updated_at FROM account_cloud_state WHERE sub = ?1', [sub]),
    safeFirst(db, 'SELECT sub, handle, display_name, band, xp_total, daily_xp, daily_day, streak_days, total_answered, total_correct, updated_at FROM universal_leaderboard WHERE sub = ?1', [sub]),
    safeFirst(db, 'SELECT sub, first_day, last_day, updated_at, evidence_n, decision_n, last_level, last_mastery, last_trend, last_misconception, last_calibration, last_consistency, last_retention_risk, last_outcome, last_recommendation FROM learner_evidence_state WHERE sub = ?1', [sub]),
    safeFirst(db, 'SELECT sub, handle, display_name, band, streak_days, last_meaningful_day, created_day FROM social_profile WHERE sub = ?1', [sub]),
    safeFirst(db, 'SELECT sub, teacher_name, institution, institution_type, subject_id, grade_id, class_code, activated_at FROM teacher_profile WHERE sub = ?1', [sub]),
    safeFirst(db, 'SELECT sub, status, reason, updated_at, updated_by FROM account_moderation WHERE sub = ?1', [sub]),
    safeAll(db, 'SELECT id, amount, reason, granted_by, created_at, claimed_at FROM gem_grant WHERE sub = ?1 ORDER BY created_at DESC LIMIT 50', [sub]),
    safeAll(db, 'SELECT id, sub, sender, title, content, gem_amount, is_read, reply_to_id, created_at FROM owner_learner_message WHERE sub = ?1 ORDER BY created_at ASC', [sub])
  ]);

  if (!ident && !acct && !emailRow && !nameRow && !cloudRow && !lb && !ev && !social && !teacher) {
    return jsonError(404, ERR.NOT_FOUND, {}, opt);
  }

  if (markRead) {
    try {
      await db
        .prepare("UPDATE owner_learner_message SET is_read = 1 WHERE sub = ?1 AND sender = 'learner' AND is_read = 0")
        .bind(sub)
        .run();
    } catch (_) {}
  }

  const cloud = cloudRow ? summarizeCloudSnapshot(cloudRow.snapshot_json) : null;
  const email = emailRow && emailRow.email ? String(emailRow.email) : null;
  const handle =
    (acct && acct.login_handle && !String(acct.login_handle).startsWith('blocked_') ? String(acct.login_handle) : '') ||
    (social && social.handle ? String(social.handle) : '') ||
    (lb && lb.handle ? String(lb.handle) : '') ||
    null;

  const displayName =
    (nameRow && nameRow.name) ||
    (teacher && teacher.teacher_name) ||
    (cloud && cloud.userName) ||
    (lb && lb.display_name && lb.display_name !== 'Pelajar Fiezel' ? lb.display_name : '') ||
    (social && social.display_name) ||
    handle ||
    (email ? prettyEmailName(email) : '') ||
    ('Tamu #' + sub.slice(0, 8));

  const isBlocked =
    (mod && mod.status === 'blocked') ||
    (acct && (acct.status === 'blocked' || acct.status === 'suspended')) ||
    Boolean(ident && ident.revoked_at);

  return jsonResponse({
    ok: true,
    profile: {
      sub,
      displayName,
      handle,
      email,
      emailVerified: Boolean(emailRow && Number(emailRow.verified) === 1),
      role: (acct && acct.role) || (teacher ? 'teacher' : 'learner'),
      status: isBlocked ? 'blocked' : 'active',
      blockedReason: (mod && mod.reason) || '',
      hasPassword: Boolean(cred),
      failedLoginCount: cred ? Number(cred.failed_count) || 0 : 0,
      lockedUntil: cred && cred.locked_until ? Number(cred.locked_until) : null,
      oauthProviders: oauthRows.map((o) => o.provider),
      createdAt: (ident && Number(ident.created_at)) || (acct && Number(acct.created_at)) || 0,
      lastSeenDay: (ident && ident.last_seen_day) || (cloud && cloud.lastStudyDate) || null,
      lastLoginAt: acct && acct.last_login_at ? Number(acct.last_login_at) : null,
      teacher: teacher || null,
      cloud: cloud || null,
      leaderboard: lb || null,
      braincore: ev || null
    },
    gemGrants: gemGrants.map((g) => ({
      id: g.id,
      amount: Number(g.amount) || 0,
      reason: g.reason || '',
      grantedBy: g.granted_by || 'owner',
      createdAt: Number(g.created_at) || 0,
      claimedAt: g.claimed_at ? Number(g.claimed_at) : null
    })),
    messages: messages.map((m) => ({
      id: m.id,
      sender: m.sender,
      title: m.title,
      content: m.content,
      gemAmount: Number(m.gem_amount) || 0,
      isRead: Boolean(m.is_read),
      createdAt: Number(m.created_at) || 0
    }))
  }, opt);
}

/**
 * Menghapus 1 atau banyak user dari seluruh tabel per-sub di CORE_DB secara aman & cepat.
 */
async function cascadeDeleteSubs(db, subsToDelete) {
  const subStatements = [
    'DELETE FROM session WHERE sub = ?1',
    'DELETE FROM auth_credential WHERE sub = ?1',
    'DELETE FROM auth_login_handle WHERE sub = ?1',
    'DELETE FROM auth_oauth_identity WHERE sub = ?1',
    'DELETE FROM auth_email WHERE sub = ?1',
    'DELETE FROM auth_account WHERE sub = ?1',
    'DELETE FROM account_moderation WHERE sub = ?1',
    'DELETE FROM learner_name WHERE sub = ?1',
    'DELETE FROM account_cloud_state WHERE sub = ?1',
    'DELETE FROM gem_grant WHERE sub = ?1',
    'DELETE FROM owner_learner_message WHERE sub = ?1',
    'DELETE FROM universal_leaderboard WHERE sub = ?1',
    'DELETE FROM social_profile WHERE sub = ?1',
    'DELETE FROM social_handle WHERE sub = ?1',
    'DELETE FROM social_invite WHERE sub = ?1',
    'DELETE FROM social_counter WHERE sub = ?1',
    'DELETE FROM rank_week WHERE sub = ?1',
    'DELETE FROM social_friend WHERE a = ?1',
    'DELETE FROM social_friend WHERE b = ?1',
    'DELETE FROM friend_request WHERE from_sub = ?1',
    'DELETE FROM friend_request WHERE to_sub = ?1',
    'DELETE FROM notification WHERE to_sub = ?1',
    'DELETE FROM push_subscription WHERE sub = ?1',
    'DELETE FROM push_subscriptions WHERE sub = ?1',
    'DELETE FROM brain_attempts WHERE sub = ?1',
    'DELETE FROM policy_outcomes WHERE sub = ?1',
    'DELETE FROM feedback WHERE sub = ?1',
    'DELETE FROM learner_evidence WHERE sub = ?1',
    'DELETE FROM learner_evidence_state WHERE sub = ?1',
    'DELETE FROM learner_evidence_consent WHERE sub = ?1',
    'DELETE FROM quota_reservation WHERE user_id = ?1',
    'DELETE FROM quota_daily WHERE user_id = ?1',
    'DELETE FROM teacher_profile WHERE sub = ?1',
    'DELETE FROM identity WHERE sub = ?1'
  ];

  for (const sql of subStatements) {
    try {
      if (typeof db.batch === 'function' && subsToDelete.length > 1) {
        for (let i = 0; i < subsToDelete.length; i += 50) {
          const chunk = subsToDelete.slice(i, i + 50);
          await db.batch(chunk.map((s) => db.prepare(sql).bind(s)));
        }
      } else {
        for (const s of subsToDelete) {
          await db.prepare(sql).bind(s).run();
        }
      }
    } catch (_) {
      /* Abaikan tabel opsional yang belum dimigrasi pada fixture uji. */
    }
  }
}

/**
 * POST /api/owner/user/moderate
 * Mendukung eksekusi tunggal (`sub`) maupun multi-select massal (`subs: string[]` s/d 250 user).
 */
export async function routeOwnerUserModerate(ctx) {
  const opt = { headers: ctx.corsHeaders || {} };
  const deny = await authorizeOwner(ctx);
  if (deny) return deny;

  const db = getCoreDb(ctx.env);
  if (!db) return jsonError(503, ERR.UNAVAILABLE, {}, opt);

  await ensureOwnerCommandSchema(db);
  try { await ensureAuthSchema(db); } catch (_) {}

  const parsed = await readJsonFromCtx(ctx, opt);
  if (!parsed.ok) return parsed.response;
  const body = parsed.value || {};

  const action = String(body.action || '').trim().toLowerCase();
  const allowedActions = ['block', 'unblock', 'delete', 'reset_password', 'rename', 'revoke_sessions', 'set_role'];
  if (!allowedActions.includes(action)) {
    return jsonError(400, ERR.BAD_REQUEST, { reason: 'invalid_action' }, opt);
  }

  const rawSubs = [];
  if (typeof body.sub === 'string' && body.sub.trim()) rawSubs.push(body.sub.trim());
  if (Array.isArray(body.subs)) {
    for (const item of body.subs) {
      if (typeof item === 'string' && item.trim()) rawSubs.push(item.trim());
    }
  }
  const uniqueSubs = Array.from(new Set(rawSubs)).filter((s) => s.length > 0 && s.length <= 96).slice(0, 250);
  if (uniqueSubs.length === 0) {
    return jsonError(400, ERR.BAD_REQUEST, { reason: 'missing_subs' }, opt);
  }

  const nowMs = Number(ctx.now) || Date.now();
  const todayWib = studyDayWib(nowMs);

  // Pengaman Anti-Bunuh-Diri: Akun berperanan `owner` tidak pernah boleh dihapus/diblokir.
  const ownerRows = await safeAll(db, "SELECT sub FROM auth_account WHERE role = 'owner' LIMIT 20");
  const ownerSubs = new Set(ownerRows.map((r) => String(r.sub)));
  if (ctx.identity && ctx.identity.sub && ownerSubs.has(ctx.identity.sub)) {
    ownerSubs.add(ctx.identity.sub);
  }

  let targetSubs = uniqueSubs;
  let skippedOwners = 0;
  if (action === 'delete' || action === 'block') {
    targetSubs = uniqueSubs.filter((s) => {
      if (ownerSubs.has(s)) {
        skippedOwners += 1;
        return false;
      }
      return true;
    });
    if (targetSubs.length === 0) {
      return jsonError(403, 'cannot_moderate_owner', { skippedOwners }, opt);
    }
  }

  if (action === 'block') {
    const reason = String(body.reason || 'Diblokir oleh Owner').trim().slice(0, 160);
    for (const s of targetSubs) {
      await db
        .prepare(
          'INSERT INTO account_moderation (sub, status, reason, updated_at, updated_by) VALUES (?1, ?2, ?3, ?4, ?5) ' +
          'ON CONFLICT(sub) DO UPDATE SET status = excluded.status, reason = excluded.reason, updated_at = excluded.updated_at, updated_by = excluded.updated_by'
        )
        .bind(s, 'blocked', reason, nowMs, 'owner')
        .run();

      const fallbackHandle = 'blocked_' + s.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16).toLowerCase();
      try {
        await db
          .prepare(
            'INSERT INTO auth_account (sub, role, login_handle, status, created_at) VALUES (?1, ?2, ?3, ?4, ?5) ' +
            'ON CONFLICT(sub) DO UPDATE SET status = excluded.status'
          )
          .bind(s, 'learner', fallbackHandle, 'blocked', nowMs)
          .run();
      } catch (_) {}

      try {
        await db.prepare('UPDATE identity SET revoked_at = ?2 WHERE sub = ?1').bind(s, nowMs).run();
      } catch (_) {}
      try {
        await db.prepare('DELETE FROM session WHERE sub = ?1').bind(s).run();
      } catch (_) {}
    }

    return jsonResponse({
      ok: true,
      action: 'block',
      affectedCount: targetSubs.length,
      skippedOwners,
      subs: targetSubs
    }, opt);
  }

  if (action === 'unblock') {
    for (const s of targetSubs) {
      await db
        .prepare(
          'INSERT INTO account_moderation (sub, status, reason, updated_at, updated_by) VALUES (?1, ?2, ?3, ?4, ?5) ' +
          'ON CONFLICT(sub) DO UPDATE SET status = excluded.status, reason = excluded.reason, updated_at = excluded.updated_at, updated_by = excluded.updated_by'
        )
        .bind(s, 'active', '', nowMs, 'owner')
        .run();

      try {
        const acct = await safeFirst(db, 'SELECT login_handle FROM auth_account WHERE sub = ?1', [s]);
        if (acct && String(acct.login_handle || '').startsWith('blocked_')) {
          await db.prepare('DELETE FROM auth_account WHERE sub = ?1').bind(s).run();
        } else {
          await db.prepare("UPDATE auth_account SET status = 'active' WHERE sub = ?1").bind(s).run();
        }
      } catch (_) {}

      try {
        await db.prepare('UPDATE identity SET revoked_at = NULL WHERE sub = ?1').bind(s).run();
      } catch (_) {}
      try {
        await db.prepare('UPDATE auth_credential SET failed_count = 0, locked_until = NULL WHERE sub = ?1').bind(s).run();
      } catch (_) {}
    }

    return jsonResponse({
      ok: true,
      action: 'unblock',
      affectedCount: targetSubs.length,
      subs: targetSubs
    }, opt);
  }

  if (action === 'delete') {
    await cascadeDeleteSubs(db, targetSubs);
    return jsonResponse({
      ok: true,
      action: 'delete',
      deletedCount: targetSubs.length,
      skippedOwners,
      subs: targetSubs
    }, opt);
  }

  if (action === 'revoke_sessions') {
    for (const s of targetSubs) {
      try { await db.prepare('DELETE FROM session WHERE sub = ?1').bind(s).run(); } catch (_) {}
      try { await db.prepare('UPDATE auth_credential SET failed_count = 0, locked_until = NULL WHERE sub = ?1').bind(s).run(); } catch (_) {}
    }
    return jsonResponse({
      ok: true,
      action: 'revoke_sessions',
      affectedCount: targetSubs.length,
      subs: targetSubs
    }, opt);
  }

  // Aksi tunggal: reset_password, rename, set_role
  const targetSub = targetSubs[0];

  if (action === 'reset_password') {
    const rawPassword = typeof body.newPassword === 'string' && body.newPassword.trim()
      ? body.newPassword.trim()
      : generateTempPassword();
    const policyProblem = checkPasswordPolicy(rawPassword);
    if (policyProblem) {
      return jsonError(400, policyProblem.problem, { min: policyProblem.min || 8 }, opt);
    }
    const passHash = await hashPassword(rawPassword);

    let acct = await safeFirst(db, 'SELECT sub, role, login_handle, status FROM auth_account WHERE sub = ?1', [targetSub]);
    let loginHandle = acct && acct.login_handle && !String(acct.login_handle).startsWith('blocked_')
      ? String(acct.login_handle)
      : '';

    if (!loginHandle) {
      const emailRow = await safeFirst(db, 'SELECT email FROM auth_email WHERE sub = ?1', [targetSub]);
      loginHandle = buildAutoHandle(targetSub, emailRow && emailRow.email);
      try {
        await db.prepare('INSERT OR IGNORE INTO auth_login_handle (handle, sub) VALUES (?1, ?2)').bind(loginHandle, targetSub).run();
      } catch (_) {}
      await db
        .prepare(
          'INSERT INTO auth_account (sub, role, login_handle, status, created_at) VALUES (?1, ?2, ?3, ?4, ?5) ' +
          "ON CONFLICT(sub) DO UPDATE SET login_handle = excluded.login_handle, status = 'active'"
        )
        .bind(targetSub, 'learner', loginHandle, 'active', nowMs)
        .run();
    } else {
      await db.prepare("UPDATE auth_account SET status = 'active' WHERE sub = ?1").bind(targetSub).run();
    }

    await db
      .prepare(
        'INSERT INTO auth_credential (sub, pass_hash, updated_at, failed_count, locked_until) VALUES (?1, ?2, ?3, 0, NULL) ' +
        'ON CONFLICT(sub) DO UPDATE SET pass_hash = excluded.pass_hash, updated_at = excluded.updated_at, failed_count = 0, locked_until = NULL'
      )
      .bind(targetSub, passHash, nowMs)
      .run();

    return jsonResponse({
      ok: true,
      action: 'reset_password',
      sub: targetSub,
      loginHandle,
      temporaryPassword: rawPassword
    }, opt);
  }

  if (action === 'rename') {
    const cleanName = normalizeLearnerName(body.name);
    if (!cleanName) {
      return jsonError(400, ERR.SCHEMA_INVALID, { reason: 'empty_name' }, opt);
    }
    await db
      .prepare(
        'INSERT INTO learner_name (sub, name, name_day, updated_at) VALUES (?1, ?2, ?3, ?4) ' +
        'ON CONFLICT(sub) DO UPDATE SET name = excluded.name, name_day = excluded.name_day, updated_at = excluded.updated_at'
      )
      .bind(targetSub, cleanName, todayWib, nowMs)
      .run();

    try {
      await db.prepare('UPDATE universal_leaderboard SET display_name = ?2 WHERE sub = ?1').bind(targetSub, cleanName).run();
    } catch (_) {}

    return jsonResponse({
      ok: true,
      action: 'rename',
      sub: targetSub,
      displayName: cleanName
    }, opt);
  }

  if (action === 'set_role') {
    const nextRole = String(body.role || '').trim().toLowerCase();
    if (nextRole !== 'learner' && nextRole !== 'teacher') {
      return jsonError(400, ERR.BAD_REQUEST, { reason: 'invalid_role' }, opt);
    }
    const existing = await safeFirst(db, 'SELECT sub, login_handle FROM auth_account WHERE sub = ?1', [targetSub]);
    if (!existing) {
      const emailRow = await safeFirst(db, 'SELECT email FROM auth_email WHERE sub = ?1', [targetSub]);
      const autoHandle = buildAutoHandle(targetSub, emailRow && emailRow.email);
      try {
        await db.prepare('INSERT OR IGNORE INTO auth_login_handle (handle, sub) VALUES (?1, ?2)').bind(autoHandle, targetSub).run();
      } catch (_) {}
      await db
        .prepare("INSERT INTO auth_account (sub, role, login_handle, status, created_at) VALUES (?1, ?2, ?3, 'active', ?4)")
        .bind(targetSub, nextRole, autoHandle, nowMs)
        .run();
    } else {
      await db.prepare('UPDATE auth_account SET role = ?2 WHERE sub = ?1').bind(targetSub, nextRole).run();
    }

    return jsonResponse({
      ok: true,
      action: 'set_role',
      sub: targetSub,
      role: nextRole
    }, opt);
  }

  return jsonError(400, ERR.BAD_REQUEST, {}, opt);
}

export const ROUTES = [
  ['GET', OWNER_USERS_PATH, routeOwnerUsers],
  ['GET', OWNER_USER_DETAIL_PATH, routeOwnerUserDetail],
  ['POST', OWNER_USER_MODERATE_PATH, routeOwnerUserModerate]
];
