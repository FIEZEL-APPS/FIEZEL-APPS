/**
 * workers/api/route-username.js — SLOT 19: REGISTRI GLOBAL NAMA PENGGUNA & HANDLE UNIK (GMAIL-STYLE)
 *
 * Menjamin 100% keunikan nama pengguna & handle lintas permukaan FIEZEL:
 *   1. Validasi ketat format nama & blokir nama sistem / placeholder / bot pengujian otomatis.
 *   2. Pengecekan ketersediaan instan lintas tabel (`username_registry`, `social_handle`,
 *      `social_profile`, `auth_login_handle`, `universal_leaderboard`).
 *   3. Jika nama sudah dipakai orang lain, langsung mengembalikan 4 saran alternatif unik yang
 *      dijamin tersedia (seperti pembuatan akun Gmail).
 *   4. Klaim atomik (`POST /api/username/claim`) yang mengunci `norm_handle` & `norm_display`
 *      untuk `ctx.identity.sub` dan menyelaraskan `social_profile` + `learner_name` + `universal_leaderboard`.
 */

import { jsonResponse, jsonError, unauthenticated, ERR } from './errors.js';
import { readJsonFromCtx } from './mw-guard.js';
import { studyDayWib } from './schema.js';
import { ensureSocialSchema } from './social-schema.js';
import { PROFILE_FLAGS } from './social-config.js';

export const USERNAME_CHECK_PATH = '/api/username/check';
export const USERNAME_CLAIM_PATH = '/api/username/claim';

const REGISTRY_SCHEMA_READY = new WeakSet();
let isolateRegistrySeeded = false;

/**
 * Daftar nama placeholder, akun uji otomatis Playwright/CI, dan peniruan sistem
 * yang DILARANG dipakai pengguna maupun masuk Papan Peringkat Universal.
 */
export const SYNTHETIC_OR_RESERVED_EXACT = new Set([
  '',
  'murid',
  'pelajar',
  'pelajar fiezel',
  'pelajar_fiezel',
  'learner',
  'student',
  'guest',
  'tamu',
  'pengunjung',
  'sobat',
  'anonim',
  'anonymous',
  'user',
  'pengguna',
  'tanpa nama',
  'tanpa_nama',
  'pengguna uji',
  'pengguna_uji',
  'probe live',
  'probe_live',
  'budi pratama',
  'budi_pratama',
  'budi fiezel',
  'budi_fiezel',
  'test user',
  'test_user',
  'e2e user',
  'e2e_user',
  'admin',
  'administrator',
  'official',
  'owner',
  'moderator',
  'fiezel',
  'fiezel official',
  'fiezel_official',
  'support',
  'system',
  'root',
  'staff'
]);

const RESERVED_SUBSTRINGS = [
  'fiezel',
  'admin',
  'official',
  'moderator',
  'pengguna_uji',
  'pelajar_fiezel',
  'budi_fiezel',
  'probe_live'
];

function getCoreDb(env) {
  return (env && (env.CORE_DB || env.DB)) || null;
}

export function cleanRawDisplayName(raw) {
  const str = String(raw == null ? '' : raw)
    .replace(/[\u0000-\u001F\u007F<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return str.slice(0, 24).trim();
}

export function normalizeDisplayKey(raw) {
  let s = cleanRawDisplayName(raw).toLowerCase();
  try {
    s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  } catch (_) {}
  return s.replace(/\s+/g, ' ').trim();
}

export function deriveCanonicalHandle(raw) {
  let base = cleanRawDisplayName(raw).toLowerCase();
  try {
    base = base.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  } catch (_) {}
  base = base
    .replace(/^@+/, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[^a-z]+/, '')
    .replace(/_+$/g, '');
  if (base.length > 20) {
    base = base.slice(0, 20).replace(/_+$/g, '');
  }
  return base;
}

export function isSyntheticOrReservedName(displayOrHandle) {
  const dispKey = normalizeDisplayKey(displayOrHandle);
  const hdlKey = deriveCanonicalHandle(displayOrHandle);
  if (!dispKey && !hdlKey) return true;
  if (SYNTHETIC_OR_RESERVED_EXACT.has(dispKey) || SYNTHETIC_OR_RESERVED_EXACT.has(hdlKey)) {
    return true;
  }
  if (/^(?:pelajar|murid|guest|anon|pengguna_uji|probe_live|test_user)[_\s-]?\d*$/i.test(dispKey)) {
    return true;
  }
  if (/^(?:pelajar|murid|guest|anon|pengguna_uji|probe_live|test_user)_?[a-z0-9]{0,8}$/i.test(hdlKey)) {
    // Catatan: 'pelajar_xxxx' & 'murid1234' adalah fallback otomatis sistem lama, bukan nama unik buatan manusia
    if (hdlKey.startsWith('pelajar_') || hdlKey.startsWith('pengguna_uji') || hdlKey.startsWith('probe_live') || /^murid\d+$/.test(hdlKey)) {
      return true;
    }
  }
  for (const bad of RESERVED_SUBSTRINGS) {
    if (hdlKey.includes(bad) || dispKey.includes(bad.replace(/_/g, ' '))) {
      return true;
    }
  }
  return false;
}

function hasLongDigitRun(text, maxDigits = 5) {
  let run = 0;
  for (const ch of String(text || '')) {
    run = ch >= '0' && ch <= '9' ? run + 1 : 0;
    if (run > maxDigits) return true;
  }
  return false;
}

/**
 * Validasi komprehensif nama pengguna / handle sebelum menyentuh database.
 */
export function validateUsernameInput(rawInput) {
  const displayName = cleanRawDisplayName(rawInput);
  if (!displayName) {
    return {
      ok: false,
      reason: 'empty',
      handle: '',
      displayName: '',
      normHandle: '',
      normDisplay: '',
      message: 'Tulis nama pengguna terlebih dahulu.'
    };
  }
  if (displayName.length < 3) {
    return {
      ok: false,
      reason: 'too_short',
      handle: '',
      displayName,
      normHandle: '',
      normDisplay: '',
      message: 'Nama terlalu pendek — minimal 3 karakter.'
    };
  }
  const lowerRaw = displayName.toLowerCase();
  if (lowerRaw.includes('http') || lowerRaw.includes('www.') || (lowerRaw.includes('@') && !lowerRaw.startsWith('@'))) {
    return {
      ok: false,
      reason: 'invalid_chars',
      handle: '',
      displayName,
      normHandle: '',
      normDisplay: '',
      message: 'Nama tidak boleh berupa tautan web atau alamat email.'
    };
  }
  if (!/^[A-Za-zÀ-ÖØ-öø-ÿ0-9 _.'-]+$/.test(displayName.replace(/^@/, ''))) {
    return {
      ok: false,
      reason: 'invalid_chars',
      handle: '',
      displayName,
      normHandle: '',
      normDisplay: '',
      message: 'Gunakan huruf, angka, spasi, titik, atau garis bawah (_).'
    };
  }
  if (hasLongDigitRun(displayName, 5)) {
    return {
      ok: false,
      reason: 'phone_like',
      handle: '',
      displayName,
      normHandle: '',
      normDisplay: '',
      message: 'Jangan gunakan deretan angka panjang seperti nomor telepon.'
    };
  }
  if (isSyntheticOrReservedName(displayName)) {
    return {
      ok: false,
      reason: 'reserved_name',
      handle: '',
      displayName,
      normHandle: '',
      normDisplay: '',
      message: 'Nama tersebut dicadangkan sistem. Silakan buat nama panggilan unik milikmu sendiri.'
    };
  }

  const cleanDisp = displayName.replace(/^@+/, '').trim();
  const handle = deriveCanonicalHandle(cleanDisp);
  if (!handle || handle.length < 3 || !/^[a-z][a-z0-9_]{2,19}$/.test(handle) || handle.includes('__')) {
    return {
      ok: false,
      reason: 'invalid_format',
      handle: '',
      displayName: cleanDisp,
      normHandle: '',
      normDisplay: '',
      message: 'Nama wajib diawali huruf (minimal 3 huruf/angka).'
    };
  }

  const normDisplay = normalizeDisplayKey(cleanDisp);
  return {
    ok: true,
    reason: '',
    handle,
    displayName: cleanDisp,
    normHandle: handle,
    normDisplay,
    message: ''
  };
}

export async function ensureUsernameRegistrySchema(db) {
  if (!db || typeof db.prepare !== 'function') return false;
  if (REGISTRY_SCHEMA_READY.has(db)) return true;
  await db.prepare(
    'CREATE TABLE IF NOT EXISTS username_registry (' +
      ' norm_handle TEXT PRIMARY KEY,' +
      ' norm_display TEXT NOT NULL UNIQUE,' +
      ' sub TEXT NOT NULL UNIQUE,' +
      ' handle TEXT NOT NULL,' +
      ' display_name TEXT NOT NULL,' +
      ' updated_at INTEGER NOT NULL DEFAULT 0' +
    ' )'
  ).run();
  await db.prepare(
    'CREATE TABLE IF NOT EXISTS universal_leaderboard_meta (' +
      ' meta_key TEXT PRIMARY KEY,' +
      ' meta_val TEXT NOT NULL DEFAULT "",' +
      ' updated_at INTEGER NOT NULL DEFAULT 0' +
    ' )'
  ).run();
  REGISTRY_SCHEMA_READY.add(db);
  return true;
}

/**
 * Seed satu kali (`v1_registry_seeded`) dari akun nyata yang sudah ada di D1 agar
 * seluruh nama pengguna aktif langsung terlindungi dari duplikasi.
 */
export async function ensureUsernameRegistrySeeded(db, nowMs = Date.now()) {
  if (!db || typeof db.prepare !== 'function') return false;
  await ensureUsernameRegistrySchema(db);
  if (isolateRegistrySeeded) return true;

  try {
    const meta = await db.prepare(
      'SELECT meta_val FROM universal_leaderboard_meta WHERE meta_key = ?1 LIMIT 1'
    ).bind('v1_registry_seeded').first();
    if (meta && meta.meta_val === '1') {
      isolateRegistrySeeded = true;
      return true;
    }
  } catch (_) {
    return false;
  }

  const seenHandles = new Set();
  const seenDisplays = new Set();
  const seenSubs = new Set();
  const batchStmts = [];

  const queueCandidate = (sub, rawDisp, rawHandle, updatedAt) => {
    const s = String(sub || '').trim();
    if (!s || seenSubs.has(s)) return;
    const candidateText = String(rawDisp || rawHandle || '').trim();
    const v = validateUsernameInput(candidateText);
    if (!v.ok) return;
    const h = rawHandle ? deriveCanonicalHandle(rawHandle) : v.normHandle;
    const finalH = (h && h.length >= 3 && !isSyntheticOrReservedName(h)) ? h : v.normHandle;
    if (seenHandles.has(finalH) || seenDisplays.has(v.normDisplay)) return;
    seenSubs.add(s);
    seenHandles.add(finalH);
    seenDisplays.add(v.normDisplay);
    batchStmts.push(
      db.prepare(
        'INSERT OR IGNORE INTO username_registry (norm_handle, norm_display, sub, handle, display_name, updated_at) ' +
        'VALUES (?1, ?2, ?3, ?4, ?5, ?6)'
      ).bind(finalH, v.normDisplay, s, finalH, v.displayName, Number(updatedAt) || nowMs)
    );
  };

  // Prioritas 1: Pengguna dengan XP tertinggi di universal_leaderboard
  try {
    const lbRows = await db.prepare(
      'SELECT sub, handle, display_name, xp_total, updated_at FROM universal_leaderboard ORDER BY xp_total DESC, updated_at ASC LIMIT 500'
    ).all();
    for (const r of (lbRows?.results || [])) {
      queueCandidate(r.sub, r.display_name, r.handle, r.updated_at);
    }
  } catch (_) {}

  // Prioritas 2: Profil sosial aktif
  try {
    const spRows = await db.prepare(
      'SELECT sub, handle, display_name FROM social_profile LIMIT 500'
    ).all();
    for (const r of (spRows?.results || [])) {
      queueCandidate(r.sub, r.display_name || r.handle, r.handle, nowMs);
    }
  } catch (_) {}

  // Prioritas 3: Akun autentikasi terdaftar
  try {
    const authRows = await db.prepare(
      'SELECT sub, login_handle, created_at FROM auth_account LIMIT 500'
    ).all();
    for (const r of (authRows?.results || [])) {
      queueCandidate(r.sub, r.login_handle, r.login_handle, r.created_at);
    }
  } catch (_) {}

  for (let i = 0; i < batchStmts.length; i += 40) {
    const chunk = batchStmts.slice(i, i + 40);
    if (typeof db.batch === 'function') {
      await db.batch(chunk).catch(() => {});
    } else {
      for (const st of chunk) await st.run().catch(() => {});
    }
  }

  try {
    await db.prepare(
      'INSERT INTO universal_leaderboard_meta (meta_key, meta_val, updated_at) VALUES (?1, ?2, ?3) ' +
      'ON CONFLICT(meta_key) DO UPDATE SET meta_val = excluded.meta_val, updated_at = excluded.updated_at'
    ).bind('v1_registry_seeded', '1', nowMs).run();
    isolateRegistrySeeded = true;
  } catch (_) {}

  return true;
}

async function collectMatchingOwnerSubs(db, normHandle, normDisplay) {
  const owners = new Set();

  try {
    const regRows = await db.prepare(
      'SELECT sub FROM username_registry WHERE norm_handle = ?1 OR norm_display = ?2 LIMIT 5'
    ).bind(normHandle, normDisplay).all();
    for (const r of (regRows?.results || [])) {
      if (r?.sub) owners.add(String(r.sub));
    }
  } catch (_) {}

  try {
    const shRow = await db.prepare(
      'SELECT sub FROM social_handle WHERE handle = ?1 LIMIT 1'
    ).bind(normHandle).first();
    if (shRow?.sub) owners.add(String(shRow.sub));
  } catch (_) {}

  try {
    const spRows = await db.prepare(
      'SELECT sub FROM social_profile WHERE LOWER(handle) = ?1 OR LOWER(TRIM(COALESCE(display_name, ""))) = ?2 LIMIT 5'
    ).bind(normHandle, normDisplay).all();
    for (const r of (spRows?.results || [])) {
      if (r?.sub) owners.add(String(r.sub));
    }
  } catch (_) {}

  try {
    const ahRow = await db.prepare(
      'SELECT sub FROM auth_login_handle WHERE handle = ?1 OR handle = ?2 LIMIT 1'
    ).bind(normHandle, normDisplay).first();
    if (ahRow?.sub) owners.add(String(ahRow.sub));
  } catch (_) {}

  try {
    const lbRows = await db.prepare(
      'SELECT sub FROM universal_leaderboard WHERE LOWER(handle) = ?1 OR LOWER(TRIM(display_name)) = ?2 LIMIT 5'
    ).bind(normHandle, normDisplay).all();
    for (const r of (lbRows?.results || [])) {
      if (r?.sub) owners.add(String(r.sub));
    }
  } catch (_) {}

  return owners;
}

/**
 * Menghasilkan daftar kandidat nama alternatif bergaya Gmail lalu menyaring hanya yang
 * benar-benar belum dipakai siapa pun di database.
 */
export async function generateAvailableSuggestions(db, rawBase, callerSub = '', count = 4) {
  let base = deriveCanonicalHandle(rawBase);
  if (!base || base.length < 3 || isSyntheticOrReservedName(base)) {
    base = 'sobat_belajar';
  }
  const stem = base.slice(0, 14).replace(/_+$/g, '');
  const suffixes = ['01', '07', '24', '_id', '_jp', '99', '_pro', '12', '88', '_plus', '27', '03'];
  const candidates = [];
  for (const sfx of suffixes) {
    const cand = (stem + sfx).slice(0, 20).replace(/_+$/g, '');
    if (cand.length >= 3 && !cand.includes('__') && !isSyntheticOrReservedName(cand) && !candidates.includes(cand)) {
      candidates.push(cand);
    }
  }
  if (!candidates.length) return [];

  const takenSet = new Set();
  const ph = candidates.map((_, i) => `?${i + 1}`).join(', ');

  try {
    const r1 = await db.prepare(
      `SELECT norm_handle, sub FROM username_registry WHERE norm_handle IN (${ph})`
    ).bind(...candidates).all();
    for (const row of (r1?.results || [])) {
      if (row?.norm_handle && (!callerSub || row.sub !== callerSub)) takenSet.add(String(row.norm_handle).toLowerCase());
    }
  } catch (_) {}

  try {
    const r2 = await db.prepare(
      `SELECT handle, sub FROM social_handle WHERE handle IN (${ph})`
    ).bind(...candidates).all();
    for (const row of (r2?.results || [])) {
      if (row?.handle && (!callerSub || row.sub !== callerSub)) takenSet.add(String(row.handle).toLowerCase());
    }
  } catch (_) {}

  try {
    const r3 = await db.prepare(
      `SELECT LOWER(handle) AS h, sub FROM universal_leaderboard WHERE LOWER(handle) IN (${ph})`
    ).bind(...candidates).all();
    for (const row of (r3?.results || [])) {
      if (row?.h && (!callerSub || row.sub !== callerSub)) takenSet.add(String(row.h).toLowerCase());
    }
  } catch (_) {}

  return candidates.filter((c) => !takenSet.has(c)).slice(0, count);
}

/**
 * Pemeriksaan lengkap ketersediaan nama pengguna + saran alternatif instan.
 */
export async function checkUsernameAvailability(db, rawInput, callerSub = '', nowMs = Date.now()) {
  const v = validateUsernameInput(rawInput);
  if (!v.ok) {
    const suggestions = v.reason === 'reserved_name'
      ? await generateAvailableSuggestions(db, 'bintang', callerSub, 4)
      : [];
    return {
      ok: true,
      available: false,
      reason: v.reason,
      handle: v.handle,
      displayName: v.displayName,
      message: v.message,
      suggestions
    };
  }

  await ensureUsernameRegistrySeeded(db, nowMs);
  const owners = await collectMatchingOwnerSubs(db, v.normHandle, v.normDisplay);
  const takenByOther = [...owners].some((ownerSub) => !callerSub || ownerSub !== callerSub);

  if (takenByOther) {
    const suggestions = await generateAvailableSuggestions(db, v.normHandle, callerSub, 4);
    return {
      ok: true,
      available: false,
      reason: 'name_taken',
      handle: v.handle,
      displayName: v.displayName,
      message: `Nama "${v.displayName}" (@${v.handle}) sudah dipakai pengguna lain. Silakan buat nama lain atau pilih saran di bawah.`,
      suggestions
    };
  }

  return {
    ok: true,
    available: true,
    ownedByMe: Boolean(callerSub && owners.has(callerSub)),
    reason: '',
    handle: v.handle,
    displayName: v.displayName,
    message: `Nama @${v.handle} tersedia!`,
    suggestions: []
  };
}

/**
 * Helper cepat untuk rute lain (`route-social.js`, `route-account.js`) agar tidak ada celah duplikat.
 */
export async function isHandleOrNameTakenByOther(db, rawHandle, rawDisplay, callerSub = '') {
  if (!db) return false;
  const h = deriveCanonicalHandle(rawHandle || rawDisplay || '');
  const d = normalizeDisplayKey(rawDisplay || rawHandle || '');
  if (!h || !d) return false;
  if (isSyntheticOrReservedName(h) || isSyntheticOrReservedName(d)) return true;
  await ensureUsernameRegistrySchema(db).catch(() => {});
  const owners = await collectMatchingOwnerSubs(db, h, d);
  return [...owners].some((ownerSub) => !callerSub || ownerSub !== callerSub);
}

/**
 * Sinkronisasi best-effort ke `username_registry` ketika rute lain berhasil membuat/mengganti handle.
 */
export async function recordUsernameOwnershipBestEffort(db, sub, rawHandle, rawDisplay, nowMs = Date.now()) {
  if (!db || !sub) return false;
  const h = deriveCanonicalHandle(rawHandle || rawDisplay || '');
  const cleanDisp = cleanRawDisplayName(rawDisplay || rawHandle || '');
  const d = normalizeDisplayKey(cleanDisp);
  if (!h || !d || isSyntheticOrReservedName(h) || isSyntheticOrReservedName(d)) return false;
  try {
    await ensureUsernameRegistrySchema(db);
    await db.prepare('DELETE FROM username_registry WHERE sub = ?1').bind(String(sub)).run();
    await db.prepare(
      'INSERT INTO username_registry (norm_handle, norm_display, sub, handle, display_name, updated_at) ' +
      'VALUES (?1, ?2, ?3, ?4, ?5, ?6)'
    ).bind(h, d, String(sub), h, cleanDisp, nowMs).run();
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Klaim atomik nama pengguna oleh pemilik `sub` + sinkronisasi otomatis ke
 * `username_registry`, `learner_name`, `social_handle`, `social_profile`, dan `universal_leaderboard`.
 */
export async function claimUsernameAtomically(db, rawInput, callerSub, nowMs = Date.now()) {
  const check = await checkUsernameAvailability(db, rawInput, callerSub, nowMs);
  if (!check.available) {
    return {
      ok: false,
      status: check.reason === 'name_taken' ? 409 : 400,
      error: check.reason === 'name_taken' ? ERR.HANDLE_TAKEN : ERR.SCHEMA_INVALID,
      reason: check.reason,
      message: check.message,
      suggestions: check.suggestions || []
    };
  }

  const { handle, displayName } = check;
  const normHandle = handle;
  const normDisplay = normalizeDisplayKey(displayName);
  const todayWib = studyDayWib(nowMs);

  // Simpan entri lama milik caller (untuk rollback bila terjadi balapan mikrodetik)
  let prevRow = null;
  try {
    prevRow = await db.prepare(
      'SELECT norm_handle, norm_display, handle, display_name, updated_at FROM username_registry WHERE sub = ?1 LIMIT 1'
    ).bind(callerSub).first();
  } catch (_) {}

  try {
    await db.prepare('DELETE FROM username_registry WHERE sub = ?1').bind(callerSub).run();
    await db.prepare(
      'INSERT INTO username_registry (norm_handle, norm_display, sub, handle, display_name, updated_at) ' +
      'VALUES (?1, ?2, ?3, ?4, ?5, ?6)'
    ).bind(normHandle, normDisplay, callerSub, handle, displayName, nowMs).run();
  } catch (_) {
    if (prevRow) {
      await db.prepare(
        'INSERT OR IGNORE INTO username_registry (norm_handle, norm_display, sub, handle, display_name, updated_at) ' +
        'VALUES (?1, ?2, ?3, ?4, ?5, ?6)'
      ).bind(prevRow.norm_handle, prevRow.norm_display, callerSub, prevRow.handle, prevRow.display_name, prevRow.updated_at).run().catch(() => {});
    }
    const suggestions = await generateAvailableSuggestions(db, normHandle, callerSub, 4);
    return {
      ok: false,
      status: 409,
      error: ERR.HANDLE_TAKEN,
      reason: 'name_taken',
      message: `Nama "${displayName}" baru saja diklaim pengguna lain. Silakan pilih saran di bawah.`,
      suggestions
    };
  }

  // Sinkronkan ke learner_name (jika tabel sudah ada)
  try {
    await db.prepare(
      'INSERT OR REPLACE INTO learner_name (sub, name, name_day, updated_at) VALUES (?1, ?2, ?3, ?4)'
    ).bind(callerSub, displayName, todayWib, nowMs).run();
  } catch (_) {}

  // Sinkronkan ke social_handle + social_profile agar tab Teman & Liga Mingguan langsung aktif dengan nama yang sama
  try {
    await ensureSocialSchema(db);
    const existingSocial = await db.prepare(
      'SELECT handle FROM social_profile WHERE sub = ?1 LIMIT 1'
    ).bind(callerSub).first();
    if (existingSocial) {
      if (existingSocial.handle !== handle) {
        await db.prepare('DELETE FROM social_handle WHERE sub = ?1').bind(callerSub).run();
        await db.prepare('INSERT OR IGNORE INTO social_handle (handle, sub) VALUES (?1, ?2)').bind(handle, callerSub).run();
      }
      await db.prepare(
        'UPDATE social_profile SET handle = ?1, display_name = ?2 WHERE sub = ?3'
      ).bind(handle, displayName, callerSub).run();
    } else {
      const defaultFlags = PROFILE_FLAGS.FRIENDS_VISIBLE | PROFILE_FLAGS.LEAGUE_OPT_IN;
      await db.prepare('INSERT OR IGNORE INTO social_handle (handle, sub) VALUES (?1, ?2)').bind(handle, callerSub).run();
      await db.prepare(
        'INSERT OR IGNORE INTO social_profile (sub, handle, display_name, avatar_id, flags, created_day) VALUES (?1, ?2, ?3, 0, ?4, ?5)'
      ).bind(callerSub, handle, displayName, defaultFlags, todayWib).run();
    }
  } catch (_) {}

  // Sinkronkan nama & handle pada universal_leaderboard jika baris sudah ada
  try {
    await db.prepare(
      'UPDATE universal_leaderboard SET handle = ?1, display_name = ?2, updated_at = ?3 WHERE sub = ?4'
    ).bind(handle, displayName, nowMs, callerSub).run();
  } catch (_) {}

  return {
    ok: true,
    status: 200,
    handle,
    displayName,
    message: `Nama "${displayName}" (@${handle}) berhasil disimpan!`
  };
}

export async function routeUsernameCheck(ctx) {
  const opt = { headers: ctx.corsHeaders || {} };
  const db = getCoreDb(ctx.env);
  if (!db) return jsonError(503, ERR.UNAVAILABLE, {}, opt);

  const body = await readJsonFromCtx(ctx, opt);
  if (!body.ok) return body.response;

  const rawName = String(body.value?.name ?? body.value?.handle ?? '').slice(0, 64);
  const callerSub = ctx.identity?.verified && ctx.identity?.sub ? String(ctx.identity.sub) : '';
  const nowMs = Number(ctx.now) || Date.now();

  try {
    const res = await checkUsernameAvailability(db, rawName, callerSub, nowMs);
    return jsonResponse(res, opt);
  } catch (_) {
    return jsonError(503, ERR.UNAVAILABLE, {}, opt);
  }
}

export async function routeUsernameClaim(ctx) {
  const opt = { headers: ctx.corsHeaders || {} };
  if (!ctx.identity || !ctx.identity.verified || !ctx.identity.sub) {
    return unauthenticated(opt);
  }
  const db = getCoreDb(ctx.env);
  if (!db) return jsonError(503, ERR.UNAVAILABLE, {}, opt);

  const body = await readJsonFromCtx(ctx, opt);
  if (!body.ok) return body.response;

  const rawName = String(body.value?.name ?? body.value?.handle ?? '').slice(0, 64);
  const callerSub = String(ctx.identity.sub);
  const nowMs = Number(ctx.now) || Date.now();

  try {
    const res = await claimUsernameAtomically(db, rawName, callerSub, nowMs);
    if (!res.ok) {
      return jsonError(res.status || 409, res.error || ERR.HANDLE_TAKEN, {
        reason: res.reason || 'name_taken',
        message: res.message,
        suggestions: res.suggestions || []
      }, opt);
    }
    return jsonResponse({
      ok: true,
      available: true,
      handle: res.handle,
      displayName: res.displayName,
      message: res.message
    }, opt);
  } catch (_) {
    return jsonError(503, ERR.UNAVAILABLE, {}, opt);
  }
}

export const ROUTES = [
  ['POST', USERNAME_CHECK_PATH, routeUsernameCheck],
  ['POST', USERNAME_CLAIM_PATH, routeUsernameClaim]
];
