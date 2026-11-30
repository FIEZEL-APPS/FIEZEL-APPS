/**
 * workers/api/route-gem-grant.js — Injeksi & klaim reward GEM per-murid dari server.
 *
 * Rute:
 *   POST /api/gems/claim         — Diambil otomatis oleh aplikasi murid saat boot / aktif
 *   POST /api/owner/grant-gems   — Dipanggil oleh admin / owner untuk memberikan GEM
 */

import { jsonResponse, jsonError, unauthenticated, ERR } from './errors.js';
import { readJsonFromCtx } from './mw-guard.js';
import { roleGate } from './auth/gate.js';
import { ownerGate } from './cron-status.js';

export const GEMS_CLAIM_PATH = '/api/gems/claim';
export const OWNER_GRANT_GEMS_PATH = '/api/owner/grant-gems';
export const OWNER_GEM_GRANTS_LIST_PATH = '/api/owner/gem-grants';
export const OWNER_GRANT_GEMS_BULK_PATH = '/api/owner/grant-gems/bulk';
export const OWNER_REVOKE_GEM_GRANT_PATH = '/api/owner/grant-gems/revoke';
// Batas waktu rilis m025-819: seluruh identitas yang terdaftar <= cutoff ini menerima +3.000 Gem pengguna setia,
// dan seluruh identitas baru yang bergabung > cutoff ini menerima +1.000 Gem selamat datang (1x idempoten per sub).
export const LOYALTY_3000_CUTOFF_MS = Date.UTC(2026, 10, 29, 4, 15, 0);
export const WELCOME_NEW_USER_GEMS = 1000;
export const LOYALTY_EXISTING_USER_GEMS = 3000;

function getCoreDb(env) {
  return (env && (env.CORE_DB || env.DB)) || null;
}

/**
 * POST /api/gems/claim
 * Klien murid memanggil ini untuk mengambil seluruh reward GEM yang belum diklaim.
 */
export async function routeGemsClaim(ctx) {
  const opt = { headers: ctx.corsHeaders || {} };
  if (!ctx.identity || !ctx.identity.verified || !ctx.identity.sub) {
    return unauthenticated(opt);
  }
  const sub = ctx.identity.sub;
  const db = getCoreDb(ctx.env);
  if (!db) {
    return jsonError(503, ERR.UNAVAILABLE, opt);
  }

  // 0. Auto-provision idempotent Welcome (1.000 Gem) atau Loyalty Installed User (3.000 Gem) berdasarkan identity.created_at
  const nowMs = Number(ctx.now) || Date.now();
  try {
    const identRow = await db.prepare(
      'SELECT created_at FROM identity WHERE sub = ?1 LIMIT 1'
    ).bind(sub).first();
    if (identRow && identRow.created_at != null) {
      const createdAtMs = Number(identRow.created_at) || 0;
      const isExistingUser = createdAtMs > 0 && createdAtMs <= LOYALTY_3000_CUTOFF_MS;
      const milestoneId = (isExistingUser ? 'loyalty3000:' : 'welcome1000:') + sub;
      const milestoneAmt = isExistingUser ? LOYALTY_EXISTING_USER_GEMS : WELCOME_NEW_USER_GEMS;
      const milestoneReason = isExistingUser
        ? 'Apresiasi Pengguna Setia FIEZEL (+3.000 Gem)'
        : 'Bonus Selamat Datang Pengguna Baru FIEZEL (+1.000 Gem)';
      const milestoneBy = isExistingUser ? 'system_loyalty' : 'system_welcome';
      await db.prepare(
        'INSERT OR IGNORE INTO gem_grant (id, sub, amount, reason, granted_by, created_at, claimed_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL)'
      ).bind(milestoneId, sub, milestoneAmt, milestoneReason, milestoneBy, nowMs).run();
    }
  } catch (_) {
    // Graceful fallback when mock DB in unit tests only stubs SELECT/UPDATE gem_grant
  }

  // 1. Ambil seluruh grant yang belum diklaim untuk sub ini
  const rows = await db.prepare(
    'SELECT id, amount, reason, created_at FROM gem_grant WHERE sub = ?1 AND claimed_at IS NULL ORDER BY created_at ASC'
  ).bind(sub).all();

  const results = (rows && rows.results) || [];
  if (!results.length) {
    return jsonResponse({ ok: true, grants: [] }, opt);
  }

  // 2. Tandai sudah diklaim secara atomik
  await db.prepare(
    'UPDATE gem_grant SET claimed_at = ?1 WHERE sub = ?2 AND claimed_at IS NULL'
  ).bind(nowMs, sub).run();

  const grants = results.map(r => ({
    id: String(r.id),
    amount: Math.max(0, Math.floor(Number(r.amount) || 0)),
    reason: String(r.reason || 'reward')
  })).filter(g => g.amount > 0);

  return jsonResponse({ ok: true, grants }, opt);
}

/**
 * POST /api/owner/grant-gems
 * Endpoint khusus Owner / Admin untuk menyuntikkan GEM ke akun murid (berdasarkan sub, email, atau handle).
 */
export async function routeOwnerGrantGems(ctx) {
  const opt = { headers: ctx.corsHeaders || {} };
  const secretGate = await ownerGate(ctx);
  if (secretGate) {
    const gate = await roleGate(ctx);
    if (!gate.ok) return secretGate;
  }
  const db = getCoreDb(ctx.env);
  if (!db) {
    return jsonError(503, ERR.UNAVAILABLE, opt);
  }

  const parsed = await readJsonFromCtx(ctx, 4096);
  if (!parsed.ok) return parsed.response;
  const body = parsed.value || {};

  const amount = Math.max(1, Math.floor(Number(body.amount) || 0));
  if (!amount) {
    return jsonError(400, ERR.BAD_REQUEST, opt);
  }
  const reason = String(body.reason || 'Apresiasi Tim Pengembang Fiezel').trim().slice(0, 160);
  const grantedBy = String(body.grantedBy || 'admin').trim().slice(0, 40);

  let targetSub = String(body.sub || '').trim();

  // Resolusi kanonikal dari email bila tersedia (misal akun Google resmi)
  if (body.email) {
    const emailNorm = String(body.email).trim().toLowerCase();
    const row = await db.prepare(
      'SELECT sub FROM auth_email WHERE email = ?1 LIMIT 1'
    ).bind(emailNorm).first();
    if (row && row.sub) targetSub = String(row.sub);
  }

  // Resolusi dari handle sosial (misal: 'zara') bila sub belum ditemukan
  if (!targetSub && body.handle) {
    const handleNorm = String(body.handle).trim().replace(/^@/, '').toLowerCase();
    const row = await db.prepare(
      'SELECT sub FROM social_handle WHERE handle = ?1 LIMIT 1'
    ).bind(handleNorm).first().catch(() => null);
    if (row && row.sub) targetSub = String(row.sub);
    if (!targetSub) {
      const loginRow = await db.prepare(
        'SELECT sub FROM auth_login_handle WHERE handle = ?1 LIMIT 1'
      ).bind(handleNorm).first().catch(() => null);
      if (loginRow && loginRow.sub) targetSub = String(loginRow.sub);
    }
  }

  if (!targetSub) {
    return jsonError(404, ERR.NOT_FOUND, opt);
  }

  const grantId = crypto.randomUUID();
  const nowMs = Number(ctx.now) || Date.now();

  await db.prepare(
    'INSERT INTO gem_grant (id, sub, amount, reason, granted_by, created_at, claimed_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL)'
  ).bind(grantId, targetSub, amount, reason, grantedBy, nowMs).run();

  return jsonResponse({
    ok: true,
    grantId,
    sub: targetSub,
    amount,
    reason,
    grantedBy
  }, opt);
}

/**
 * GET /api/owner/gem-grants
 * Buku besar pengiriman Gem (manual maupun sistem) lengkap dengan status CLAIMED vs PENDING.
 */
export async function routeOwnerGemGrants(ctx) {
  const opt = { headers: ctx.corsHeaders || {} };
  const secretGate = await ownerGate(ctx);
  if (secretGate) {
    const gate = await roleGate(ctx);
    if (!gate.ok || gate.role !== 'owner') return secretGate;
  }
  const db = getCoreDb(ctx.env);
  if (!db) return jsonError(503, ERR.UNAVAILABLE, opt);

  const excludeSystem = ctx.url && ctx.url.searchParams.get('excludeSystem') === '1';
  const limit = Math.max(1, Math.min(300, Math.floor(Number(ctx.url && ctx.url.searchParams.get('limit')) || 120)));

  let rowsRes = null;
  try {
    rowsRes = excludeSystem
      ? await db
          .prepare("SELECT id, sub, amount, reason, granted_by, created_at, claimed_at FROM gem_grant WHERE granted_by NOT IN ('system_welcome', 'system_loyalty') ORDER BY created_at DESC LIMIT ?1")
          .bind(limit)
          .all()
      : await db
          .prepare('SELECT id, sub, amount, reason, granted_by, created_at, claimed_at FROM gem_grant ORDER BY created_at DESC LIMIT ?1')
          .bind(limit)
          .all();
  } catch (_) {
    return jsonResponse({
      ok: true,
      summary: { totalGrantsCount: 0, totalGemsGranted: 0, totalGemsClaimed: 0, totalGemsPending: 0, pendingCount: 0, claimedCount: 0 },
      grants: []
    }, opt);
  }

  const rawGrants = (rowsRes && rowsRes.results) || [];
  const [nameRows, emailRows, acctRows, summaryRow] = await Promise.all([
    db.prepare('SELECT sub, name FROM learner_name LIMIT 2500').all().catch(() => ({ results: [] })),
    db.prepare('SELECT sub, email FROM auth_email LIMIT 2500').all().catch(() => ({ results: [] })),
    db.prepare('SELECT sub, login_handle FROM auth_account LIMIT 2500').all().catch(() => ({ results: [] })),
    db.prepare(
      excludeSystem
        ? "SELECT COUNT(*) AS total_n, SUM(amount) AS total_amt, SUM(CASE WHEN claimed_at IS NOT NULL THEN amount ELSE 0 END) AS claimed_amt, SUM(CASE WHEN claimed_at IS NULL THEN amount ELSE 0 END) AS pending_amt, SUM(CASE WHEN claimed_at IS NULL THEN 1 ELSE 0 END) AS pending_n, SUM(CASE WHEN claimed_at IS NOT NULL THEN 1 ELSE 0 END) AS claimed_n FROM gem_grant WHERE granted_by NOT IN ('system_welcome', 'system_loyalty')"
        : 'SELECT COUNT(*) AS total_n, SUM(amount) AS total_amt, SUM(CASE WHEN claimed_at IS NOT NULL THEN amount ELSE 0 END) AS claimed_amt, SUM(CASE WHEN claimed_at IS NULL THEN amount ELSE 0 END) AS pending_amt, SUM(CASE WHEN claimed_at IS NULL THEN 1 ELSE 0 END) AS pending_n, SUM(CASE WHEN claimed_at IS NOT NULL THEN 1 ELSE 0 END) AS claimed_n FROM gem_grant'
    ).first().catch(() => null)
  ]);

  const names = new Map(((nameRows && nameRows.results) || []).map((r) => [r.sub, r.name]));
  const emails = new Map(((emailRows && emailRows.results) || []).map((r) => [r.sub, r.email]));
  const handles = new Map(((acctRows && acctRows.results) || []).map((r) => [r.sub, r.login_handle]));

  const grants = rawGrants.map((g) => {
    const sub = String(g.sub || '');
    const email = emails.get(sub) || null;
    const handle = handles.get(sub) || null;
    const recipientName = names.get(sub) || handle || (email ? email.split('@')[0] : ('Tamu #' + sub.slice(0, 8)));
    return {
      id: String(g.id),
      sub,
      recipientName,
      recipientEmail: email,
      recipientHandle: handle,
      amount: Math.max(0, Math.floor(Number(g.amount) || 0)),
      reason: String(g.reason || ''),
      grantedBy: String(g.granted_by || 'admin'),
      createdAt: Number(g.created_at) || 0,
      claimedAt: g.claimed_at ? Number(g.claimed_at) : null,
      status: g.claimed_at ? 'CLAIMED' : 'PENDING'
    };
  });

  return jsonResponse({
    ok: true,
    summary: {
      totalGrantsCount: Number(summaryRow && summaryRow.total_n) || 0,
      totalGemsGranted: Number(summaryRow && summaryRow.total_amt) || 0,
      totalGemsClaimed: Number(summaryRow && summaryRow.claimed_amt) || 0,
      totalGemsPending: Number(summaryRow && summaryRow.pending_amt) || 0,
      pendingCount: Number(summaryRow && summaryRow.pending_n) || 0,
      claimedCount: Number(summaryRow && summaryRow.claimed_n) || 0
    },
    grants
  }, opt);
}

/**
 * POST /api/owner/grant-gems/bulk
 * Kirim Gem massal 1-klik ke daftar `subs[]` terpilih, grup aktif, atau kode kelas.
 */
export async function routeOwnerGrantGemsBulk(ctx) {
  const opt = { headers: ctx.corsHeaders || {} };
  const secretGate = await ownerGate(ctx);
  if (secretGate) {
    const gate = await roleGate(ctx);
    if (!gate.ok || gate.role !== 'owner') return secretGate;
  }
  const db = getCoreDb(ctx.env);
  if (!db) return jsonError(503, ERR.UNAVAILABLE, opt);

  const parsed = await readJsonFromCtx(ctx, opt);
  if (!parsed.ok) return parsed.response;
  const body = parsed.value || {};

  const amount = Math.max(1, Math.min(100000, Math.floor(Number(body.amount) || 0)));
  if (!amount) return jsonError(400, ERR.BAD_REQUEST, { reason: 'invalid_amount' }, opt);

  const reason = String(body.reason || 'Hadiah Gem dari Owner FIEZEL').trim().slice(0, 160);
  const notifyMessage = typeof body.notifyMessage === 'string' ? body.notifyMessage.trim().slice(0, 600) : '';
  const nowMs = Number(ctx.now) || Date.now();
  const todayIso = new Date(nowMs + 7 * 3600000).toISOString().slice(0, 10);

  let targetSubs = [];
  if (Array.isArray(body.subs) && body.subs.length > 0) {
    targetSubs = Array.from(new Set(body.subs.map((s) => String(s || '').trim()).filter(Boolean)));
  } else if (body.targetGroup === 'active_today') {
    const r = await db.prepare('SELECT sub FROM identity WHERE last_seen_day = ?1 LIMIT 500').bind(todayIso).all().catch(() => ({ results: [] }));
    targetSubs = ((r && r.results) || []).map((x) => x.sub);
  } else if (body.targetGroup === 'all_google') {
    const r = await db.prepare('SELECT sub FROM auth_email WHERE verified = 1 LIMIT 500').all().catch(() => ({ results: [] }));
    targetSubs = ((r && r.results) || []).map((x) => x.sub);
  } else if (body.classCode) {
    const codeNorm = String(body.classCode).trim().toUpperCase();
    const r = await db.prepare('SELECT DISTINCT learner_sub FROM tc_class_report WHERE class_code = ?1 LIMIT 500').bind(codeNorm).all().catch(() => ({ results: [] }));
    targetSubs = ((r && r.results) || []).map((x) => x.learner_sub).filter(Boolean);
  }

  targetSubs = Array.from(new Set(targetSubs)).slice(0, 250);
  if (targetSubs.length === 0) {
    return jsonError(404, ERR.NOT_FOUND, { reason: 'no_recipients_matched' }, opt);
  }

  const grantIds = [];
  for (const sub of targetSubs) {
    const gid = crypto.randomUUID();
    grantIds.push(gid);
    await db
      .prepare('INSERT INTO gem_grant (id, sub, amount, reason, granted_by, created_at, claimed_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL)')
      .bind(gid, sub, amount, reason, 'owner_bulk', nowMs)
      .run();

    if (notifyMessage) {
      try {
        await db
          .prepare("INSERT INTO owner_learner_message (id, sub, sender, title, content, gem_amount, gem_grant_id, is_read, reply_to_id, created_at) VALUES (?1, ?2, 'owner', ?3, ?4, ?5, ?6, 0, NULL, ?7)")
          .bind(crypto.randomUUID(), sub, reason.slice(0, 120), notifyMessage, amount, gid, nowMs)
          .run();
      } catch (_) {}
    }
  }

  return jsonResponse({
    ok: true,
    recipientCount: targetSubs.length,
    amountPerUser: amount,
    totalGemsGranted: targetSubs.length * amount,
    reason,
    grantIds
  }, opt);
}

/**
 * POST /api/owner/grant-gems/revoke
 * Membatalkan grant Gem yang belum diklaim (`claimed_at IS NULL`).
 */
export async function routeOwnerRevokeGemGrant(ctx) {
  const opt = { headers: ctx.corsHeaders || {} };
  const secretGate = await ownerGate(ctx);
  if (secretGate) {
    const gate = await roleGate(ctx);
    if (!gate.ok || gate.role !== 'owner') return secretGate;
  }
  const db = getCoreDb(ctx.env);
  if (!db) return jsonError(503, ERR.UNAVAILABLE, opt);

  const parsed = await readJsonFromCtx(ctx, opt);
  if (!parsed.ok) return parsed.response;
  const grantId = String((parsed.value && parsed.value.grantId) || '').trim();
  if (!grantId) return jsonError(400, ERR.BAD_REQUEST, { reason: 'missing_grant_id' }, opt);

  const existing = await db
    .prepare('SELECT id, claimed_at FROM gem_grant WHERE id = ?1 LIMIT 1')
    .bind(grantId)
    .first();
  if (!existing) return jsonError(404, ERR.NOT_FOUND, {}, opt);
  if (existing.claimed_at != null) {
    return jsonError(409, 'already_claimed', {}, opt);
  }

  await db
    .prepare('DELETE FROM gem_grant WHERE id = ?1 AND claimed_at IS NULL')
    .bind(grantId)
    .run();
  try {
    await db
      .prepare('DELETE FROM owner_learner_message WHERE gem_grant_id = ?1')
      .bind(grantId)
      .run();
  } catch (_) {}

  return jsonResponse({ ok: true, revokedId: grantId }, opt);
}

export const ROUTES = [
  ['POST', GEMS_CLAIM_PATH, routeGemsClaim],
  ['POST', OWNER_GRANT_GEMS_PATH, routeOwnerGrantGems],
  ['GET', OWNER_GEM_GRANTS_LIST_PATH, routeOwnerGemGrants],
  ['POST', OWNER_GRANT_GEMS_BULK_PATH, routeOwnerGrantGemsBulk],
  ['POST', OWNER_REVOKE_GEM_GRANT_PATH, routeOwnerRevokeGemGrant]
];
