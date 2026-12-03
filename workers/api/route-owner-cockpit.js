/**
 * workers/api/route-owner-cockpit.js — EICAS Engine Cockpit, Crash Radar, & Emergency Switch Deck.
 *
 * Rute:
 *   GET  /api/owner/system-cockpit   — Sensor waktu-nyata 8 mesin sistem + daftar alarm + log insiden crash
 *   POST /api/owner/emergency        — Eksekusi tombol darurat 1-klik (kill-switches, reset breaker,
 *                                      flush kunci suara, sweep kuota, buka kunci login, spanduk maintenance,
 *                                      acknowledge/clear crash)
 *   POST /api/telemetry/client-crash — Endpoint publik ber-rate-limit ketat & bebas-PII untuk PWA murid
 */

import { jsonResponse, jsonError, ERR } from './errors.js';
import { readJsonFromCtx } from './mw-guard.js';
import { validateShape, CLIENT_FLAG_DEFAULTS, KILL_SWITCH_DEFAULTS } from './schema.js';
import { roleGate } from './auth/gate.js';
import { ownerGate, cronDayKey, shiftCronDay, readCronRuns, summarizeCronRuns, CRON_JOBS } from './cron-status.js';
import { FLAGS_KV_KEY, mergeFlags } from './feature-gate.js';
import { accountCapNeurons, readAccountDay } from './ai/ai-account-budget.js';
import { sweepExpiredReservations, reconcileHeld } from './quota/quota-store-d1.js';
import { inspectVoicePoolHealth, flushVoicePoolCooldowns } from './voice/route-voice-live.js';
import { ensureOwnerCommandSchema, countBlockedModeratedUsers } from './route-owner-users.js';
import {
  isSyntheticNoiseIncident,
  diagnoseIncident,
  executeAegisRemediation
} from './aegis-remediator.js';

export const OWNER_SYSTEM_COCKPIT_PATH = '/api/owner/system-cockpit';
export const OWNER_EMERGENCY_PATH = '/api/owner/emergency';
export const CLIENT_CRASH_TELEMETRY_PATH = '/api/telemetry/client-crash';

const KNOWN_BREAKER_KEYS = Object.freeze([
  'breaker:ai:@cf/meta/llama-3.1-8b-instruct',
  'breaker:ai:@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  'breaker:tts:@cf/deepgram/aura-1',
  'breaker:tts:@cf/myshell-ai/melotts'
]);

const SCHEMA_CLIENT_CRASH = {
  allow: {
    source: { type: 'string', max: 32 },
    code: { type: 'string', max: 64, required: true },
    route: { type: 'string', max: 120 },
    build: { type: 'string', max: 32 },
    message: { type: 'string', max: 240, required: true }
  }
};

const _crashIpBuckets = new Map();

function checkCrashIpRateLimit(ip, nowMs) {
  const key = ip || 'anon';
  const entry = _crashIpBuckets.get(key);
  if (!entry || nowMs - entry.start >= 60000) {
    if (_crashIpBuckets.size > 4000) _crashIpBuckets.clear();
    _crashIpBuckets.set(key, { start: nowMs, count: 1 });
    return true;
  }
  if (entry.count >= 10) return false;
  entry.count += 1;
  return true;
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

export function sanitizeIncidentText(raw, maxLen = 220) {
  const s = String(raw == null ? '' : raw)
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[redacted-key]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[redacted-jwt]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[redacted-email]')
    .replace(/([?&](?:key|token|secret|password)=)[^&\s"']+/gi, '$1[redacted]')
    .replace(/[\u0000-\u001f\u007f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return s.slice(0, maxLen);
}

/**
 * Mencatat error server `500` atau crash klien ke cincin `system_incident_log`
 * secara terdeduplikasi per `(source, code, route)`. Tidak pernah melempar keluar.
 */
export async function recordSystemIncident(db, incident, nowMs = Date.now()) {
  if (!db || typeof db.prepare !== 'function') return { recorded: false };
  try {
    await ensureOwnerCommandSchema(db);
    const source = sanitizeIncidentText(incident && incident.source ? incident.source : 'api_worker', 32) || 'api_worker';
    const severity = ['critical', 'error', 'warning', 'info'].includes(incident && incident.severity)
      ? incident.severity
      : 'error';
    const code = sanitizeIncidentText(incident && incident.code ? incident.code : 'internal_error', 64) || 'internal_error';
    const route = sanitizeIncidentText(incident && incident.route ? incident.route : '', 100);
    const build = sanitizeIncidentText(incident && incident.build ? incident.build : '', 32);
    const message = sanitizeIncidentText(incident && incident.message ? incident.message : code, 220) || code;
    const fingerprint = `${source}|${code}|${route}`.slice(0, 180);
    const at = Number(nowMs) || Date.now();

    const existing = await db
      .prepare('SELECT id, occurrences FROM system_incident_log WHERE fingerprint = ?1 LIMIT 1')
      .bind(fingerprint)
      .first();

    if (existing && existing.id) {
      const nextCount = (Number(existing.occurrences) || 1) + 1;
      await db
        .prepare(
          'UPDATE system_incident_log SET occurrences = ?2, last_at = ?3, message = ?4, build = ?5, severity = ?6, resolved_at = NULL WHERE id = ?1'
        )
        .bind(existing.id, nextCount, at, message, build, severity)
        .run();
      return { recorded: true, id: existing.id, occurrences: nextCount, deduplicated: true };
    }

    const id = crypto.randomUUID();
    await db
      .prepare(
        'INSERT INTO system_incident_log (id, fingerprint, source, severity, code, route, build, message, occurrences, first_at, last_at, resolved_at) ' +
        'VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 1, ?9, ?9, NULL)'
      )
      .bind(id, fingerprint, source, severity, code, route, build, message, at)
      .run();

    // Jaga ukuran cincin maksimum ~300 baris agar hemat D1 gratis
    try {
      const cntRow = await db.prepare('SELECT COUNT(*) AS c FROM system_incident_log').first();
      if (cntRow && Number(cntRow.c) > 300) {
        await db
          .prepare('DELETE FROM system_incident_log WHERE id IN (SELECT id FROM system_incident_log ORDER BY last_at ASC LIMIT 25)')
          .run();
      }
    } catch (_) {}

    return { recorded: true, id, occurrences: 1, deduplicated: false };
  } catch (_) {
    return { recorded: false };
  }
}

export async function listSystemIncidents(db, limit = 50) {
  if (!db || typeof db.prepare !== 'function') return { open: [], recentResolved: [] };
  try {
    await ensureOwnerCommandSchema(db);
    const cap = Math.max(1, Math.min(100, Math.floor(Number(limit) || 50)));
    const [openRes, resolvedRes] = await Promise.all([
      db.prepare(
        'SELECT id, fingerprint, source, severity, code, route, build, message, occurrences, first_at, last_at, resolved_at FROM system_incident_log WHERE resolved_at IS NULL ORDER BY last_at DESC LIMIT ?1'
      ).bind(cap).all(),
      db.prepare(
        'SELECT id, fingerprint, source, severity, code, route, build, message, occurrences, first_at, last_at, resolved_at FROM system_incident_log WHERE resolved_at IS NOT NULL ORDER BY last_at DESC LIMIT 15'
      ).all()
    ]);
    return {
      open: ((openRes && openRes.results) || []).map((inc) => Object.assign({}, inc, { diagnosis: diagnoseIncident(inc) })),
      recentResolved: ((resolvedRes && resolvedRes.results) || []).map((inc) => Object.assign({}, inc, { diagnosis: diagnoseIncident(inc) }))
    };
  } catch (_) {
    return { open: [], recentResolved: [] };
  }
}

async function probeDbBinding(db) {
  if (!db || typeof db.prepare !== 'function') return { bound: false, healthy: false };
  const t0 = Date.now();
  try {
    const r = await db.prepare('SELECT 1 AS ok').first();
    return { bound: true, healthy: Boolean(r && Number(r.ok) === 1), latencyMs: Math.max(0, Date.now() - t0) };
  } catch (_) {
    return { bound: true, healthy: false, latencyMs: Math.max(0, Date.now() - t0) };
  }
}

async function inspectCircuitBreakers(env, nowMs) {
  const kv = env && env.CFG;
  if (!kv || typeof kv.get !== 'function') {
    return { kvBound: false, openCount: 0, halfOpenCount: 0, breakers: [] };
  }
  const keySet = new Set(KNOWN_BREAKER_KEYS);
  if (typeof kv.list === 'function') {
    try {
      const listed = await kv.list({ prefix: 'breaker:' });
      if (listed && Array.isArray(listed.keys)) {
        for (const item of listed.keys) {
          if (item && typeof item.name === 'string') keySet.add(item.name);
        }
      }
    } catch (_) {}
  }

  const keys = Array.from(keySet).slice(0, 20);
  const items = await Promise.all(keys.map(async (key) => {
    let val = null;
    try {
      val = await kv.get(key, { type: 'json' });
    } catch (_) {
      val = null;
    }
    const target = key.replace(/^breaker:/, '');
    if (!val || typeof val !== 'object') {
      return { key, target, state: 'CLOSED', failures: 0, reopenInSec: 0, lastFailureKind: '' };
    }
    const rawState = val.state === 'OPEN' || val.state === 'HALF_OPEN' ? val.state : 'CLOSED';
    const openedUntil = Number(val.openedUntil) || 0;
    const effectiveState = rawState === 'OPEN' && openedUntil > 0 && openedUntil <= nowMs ? 'HALF_OPEN' : rawState;
    return {
      key,
      target,
      state: effectiveState,
      failures: Array.isArray(val.failures) ? val.failures.length : 0,
      consecutive429: Number(val.consecutive429) || 0,
      reopenInSec: effectiveState === 'OPEN' && openedUntil > nowMs ? Math.ceil((openedUntil - nowMs) / 1000) : 0,
      lastFailureKind: String(val.lastFailureKind || '')
    };
  }));

  const openCount = items.filter((b) => b.state === 'OPEN').length;
  const halfOpenCount = items.filter((b) => b.state === 'HALF_OPEN').length;
  return { kvBound: true, openCount, halfOpenCount, breakers: items };
}

async function readRawFlagsSnapshot(env) {
  const clientDefaults = CLIENT_FLAG_DEFAULTS;
  const killDefaults = KILL_SWITCH_DEFAULTS;
  const empty = {
    kvBound: Boolean(env && env.CFG),
    storedExists: false,
    flags: mergeFlags(clientDefaults, null),
    enabled: mergeFlags(killDefaults, null),
    banner: null
  };
  const kv = env && env.CFG;
  if (!kv || typeof kv.get !== 'function') return empty;
  try {
    const stored = await kv.get(FLAGS_KV_KEY, { type: 'json' });
    if (!stored || typeof stored !== 'object') return empty;
    const banner = stored.banner && typeof stored.banner === 'object' && stored.banner.active === true
      ? {
          active: true,
          severity: String(stored.banner.severity || 'warning').slice(0, 20),
          notice: String(stored.banner.notice || '').slice(0, 240),
          updatedAt: Number(stored.banner.updatedAt) || 0
        }
      : null;
    const selfHeal = stored.selfHeal && typeof stored.selfHeal === 'object' && stored.selfHeal.active === true
      ? stored.selfHeal
      : null;
    return {
      kvBound: true,
      storedExists: true,
      flags: mergeFlags(clientDefaults, stored.flags),
      enabled: mergeFlags(killDefaults, stored.enabled),
      banner,
      selfHeal
    };
  } catch (_) {
    return empty;
  }
}

/**
 * GET /api/owner/system-cockpit
 * Mengembalikan pembacaan lengkap 8 mesin (Airbus EICAS / Ship Engine Room) + daftar alarm aktif.
 */
export async function routeOwnerSystemCockpit(ctx) {
  const opt = { headers: ctx.corsHeaders || {} };
  const deny = await authorizeOwner(ctx);
  if (deny) return deny;

  const nowMs = Number(ctx.now) || Date.now();
  const db = getCoreDb(ctx.env);
  if (db) await ensureOwnerCommandSchema(db);

  const todayCron = cronDayKey(nowMs);
  const fromCron = shiftCronDay(todayCron, -6);

  // Ukur latensi murni D1 sebelum gelombang kueri paralel agar tidak terdistorsi antrean single-thread D1
  const coreProbe = await probeDbBinding(db);

  const [
    statsProbe,
    evidenceProbe,
    neuronDay,
    breakerStatus,
    voicePool,
    cronRows,
    flagsSnap,
    incidents,
    feedbackRows,
    lockedRow,
    blockedCount,
    unreadMsgRow,
    heldLeasesRow
  ] = await Promise.all([
    probeDbBinding(ctx.env && (ctx.env.STATS_DB || ctx.env.ANALYTICS_DB)),
    probeDbBinding(ctx.env && ctx.env.EVIDENCE_DB),
    db ? readAccountDay(db, nowMs) : Promise.resolve(null),
    inspectCircuitBreakers(ctx.env, nowMs),
    inspectVoicePoolHealth(ctx).catch(() => ({ totalKeys: 0, healthyKeys: 0, cooldownKeys: 0, deadKeys: 0, copilotCooldowns: 0, ttsCooldowns: 0, slots: [] })),
    db ? readCronRuns(db, fromCron, todayCron).catch(() => []) : Promise.resolve([]),
    readRawFlagsSnapshot(ctx.env),
    db ? listSystemIncidents(db, 40) : Promise.resolve({ open: [], recentResolved: [] }),
    db ? db.prepare('SELECT id, sub, kind, data, created_at FROM feedback ORDER BY created_at DESC LIMIT 30').all().then((r) => (r && r.results) || []).catch(() => []) : Promise.resolve([]),
    db ? db.prepare('SELECT COUNT(*) AS c FROM auth_credential WHERE locked_until > ?1').bind(nowMs).first().catch(() => null) : Promise.resolve(null),
    db ? countBlockedModeratedUsers(db) : Promise.resolve(0),
    db ? db.prepare('SELECT COUNT(*) AS c FROM owner_learner_message WHERE sender = ?1 AND is_read = 0').bind('learner').first().catch(() => null) : Promise.resolve(null),
    db ? db.prepare('SELECT COUNT(*) AS c FROM quota_reservation WHERE expires_at <= ?1').bind(nowMs).first().catch(() => null) : Promise.resolve(null)
  ]);

  const neuronCap = accountCapNeurons(ctx.env);
  const neuronsUsed = neuronDay ? Number(neuronDay.neurons) || 0 : 0;
  const aiRequestsToday = neuronDay ? Number(neuronDay.requests) || 0 : 0;
  const neuronPct = neuronCap > 0 ? Math.min(100, Math.round((neuronsUsed / neuronCap) * 1000) / 10) : 0;

  const cronSummary = summarizeCronRuns(cronRows, { days: 7, today: todayCron });
  const sweepJob = cronSummary.jobs.find((j) => j.job === CRON_JOBS.QUOTA_SWEEP) || null;
  const rollupJob = cronSummary.jobs.find((j) => j.job === CRON_JOBS.ANALYTICS_ROLLUP) || null;

  const lockedLoginsCount = Number(lockedRow && lockedRow.c) || 0;
  const unreadLearnerReplies = Number(unreadMsgRow && unreadMsgRow.c) || 0;
  const expiredQuotaLeases = Number(heldLeasesRow && heldLeasesRow.c) || 0;

  const parsedFeedback = feedbackRows.map((f) => {
    let payload = {};
    try { payload = JSON.parse(f.data || '{}'); } catch (_) { payload = { text: String(f.data || '') }; }
    return {
      id: f.id,
      sub: String(f.sub || ''),
      kind: String(f.kind || 'feedback'),
      text: String(payload.message || payload.text || payload.feedback || f.data || '').slice(0, 300),
      category: String(payload.category || payload.type || f.kind || 'bug').slice(0, 40),
      createdAt: Number(f.created_at) || 0
    };
  });

  const alarms = [];

  // Engine 1: Core Storage
  let eng1Status = 'NOMINAL';
  if (!coreProbe.healthy) {
    eng1Status = 'WARNING';
    alarms.push({
      id: 'd1_core_down',
      severity: 'WARNING',
      engineId: 'ENG-01',
      title: 'Database Utama (CORE_DB) Tidak Merespons',
      detail: 'Koneksi ke D1 fiezel-core gagal atau belum terikat.',
      actionLabel: null,
      actionPayload: null
    });
  } else if ((statsProbe.bound && !statsProbe.healthy) || !flagsSnap.kvBound) {
    eng1Status = 'CAUTION';
  }

  // Engine 2: Neuron Fuel Tank
  let eng2Status = 'NOMINAL';
  if (neuronPct >= 90) {
    eng2Status = 'WARNING';
    alarms.push({
      id: 'neuron_fuel_critical',
      severity: 'WARNING',
      engineId: 'ENG-02',
      title: `Tangki Neuron AI Kritis (${neuronPct}% Terpakai)`,
      detail: `${neuronsUsed.toLocaleString('id-ID')} dari ${neuronCap.toLocaleString('id-ID')} neuron harian telah terpakai.`,
      actionLabel: 'Matikan Darurat AI Berbayar',
      actionPayload: { emergencyAction: 'toggle_flag', target: 'panic_paid_off' }
    });
  } else if (neuronPct >= 75) {
    eng2Status = 'CAUTION';
    alarms.push({
      id: 'neuron_fuel_high',
      severity: 'CAUTION',
      engineId: 'ENG-02',
      title: `Pemakaian Neuron AI Tinggi (${neuronPct}%)`,
      detail: `${neuronsUsed.toLocaleString('id-ID')} / ${neuronCap.toLocaleString('id-ID')} neuron UTC hari ini.`,
      actionLabel: null,
      actionPayload: null
    });
  }

  // Engine 3: Circuit Breakers
  let eng3Status = 'NOMINAL';
  if (breakerStatus.openCount > 0) {
    eng3Status = 'WARNING';
    alarms.push({
      id: 'circuit_breaker_open',
      severity: 'WARNING',
      engineId: 'ENG-03',
      title: `${breakerStatus.openCount} Katup Circuit Breaker AI/TTS Terbuka (OPEN)`,
      detail: 'Provider AI/TTS sedang ditahan otomatis karena lonjakan error/429.',
      actionLabel: 'Reset Paksa Semua Breaker',
      actionPayload: { emergencyAction: 'reset_breakers' }
    });
  } else if (breakerStatus.halfOpenCount > 0) {
    eng3Status = 'CAUTION';
  }

  // Engine 4: Gemini Live Voice Pool
  let eng4Status = 'NOMINAL';
  if (voicePool.totalKeys > 0 && voicePool.healthyKeys === 0) {
    eng4Status = 'WARNING';
    alarms.push({
      id: 'voice_pool_exhausted',
      severity: 'WARNING',
      engineId: 'ENG-04',
      title: 'Seluruh Kunci Suara Gemini Live Sedang Cooldown / Habis',
      detail: `0 dari ${voicePool.totalKeys} kunci sehat (${voicePool.cooldownKeys} cooldown, ${voicePool.deadKeys} kuota habis).`,
      actionLabel: 'Flush Cooldown Kunci Suara',
      actionPayload: { emergencyAction: 'flush_voice_cooldowns' }
    });
  } else if (voicePool.cooldownKeys > 0 || voicePool.deadKeys > 0 || voicePool.totalKeys === 0) {
    eng4Status = 'CAUTION';
    if (voicePool.cooldownKeys > 0 || voicePool.deadKeys > 0) {
      alarms.push({
        id: 'voice_pool_degraded',
        severity: 'CAUTION',
        engineId: 'ENG-04',
        title: `Sebagian Kunci Suara Sedang Cooldown (${voicePool.healthyKeys}/${voicePool.totalKeys} Sehat)`,
        detail: `${voicePool.cooldownKeys} kunci cooldown 429, ${voicePool.deadKeys} kunci penalti kuota.`,
        actionLabel: 'Flush Cooldown Kunci Suara',
        actionPayload: { emergencyAction: 'flush_voice_cooldowns' }
      });
    }
  }

  // Engine 5: Cron Heartbeat & Quota Leases
  let eng5Status = 'NOMINAL';
  const sweepAgeMin = sweepJob && sweepJob.lastSuccessAt ? Math.round((nowMs - sweepJob.lastSuccessAt) / 60000) : null;
  if ((sweepJob && sweepJob.failed > 0 && sweepJob.ok === 0) || expiredQuotaLeases > 15) {
    eng5Status = 'WARNING';
    alarms.push({
      id: 'cron_sweep_stuck',
      severity: 'WARNING',
      engineId: 'ENG-05',
      title: 'Antrean Reservasi Kuota Menggantung / Cron Gagal',
      detail: `${expiredQuotaLeases} lease kuota kadaluwarsa belum tersapu.`,
      actionLabel: 'Sapu Paksa Kuota Sekarang',
      actionPayload: { emergencyAction: 'force_quota_sweep' }
    });
  } else if (expiredQuotaLeases > 0 || (sweepAgeMin !== null && sweepAgeMin > 30)) {
    eng5Status = 'CAUTION';
  }

  // Engine 6: Kill-Switches & Maintenance Mode
  let eng6Status = 'NOMINAL';
  if (flagsSnap.banner && flagsSnap.banner.active) {
    eng6Status = 'CAUTION';
    alarms.push({
      id: 'maintenance_banner_active',
      severity: 'CAUTION',
      engineId: 'ENG-06',
      title: 'Mode Pengumuman / Maintenance Sedang Aktif',
      detail: flagsSnap.banner.notice,
      actionLabel: 'Matikan Spanduk Maintenance',
      actionPayload: { emergencyAction: 'clear_banner' }
    });
  }

  // Engine 7: Crash & Exception Radar
  let eng7Status = 'NOMINAL';
  const openIncidents = incidents.open || [];
  const serverCrashes = openIncidents.filter((i) => i.source === 'api_worker' || i.severity === 'critical' || i.severity === 'error');
  if (serverCrashes.length > 0) {
    eng7Status = 'WARNING';
    const topCrash = serverCrashes[0];
    alarms.push({
      id: 'open_crash_detected',
      severity: 'WARNING',
      engineId: 'ENG-07',
      title: `${openIncidents.length} Insiden Crash Sistem Terdeteksi (${topCrash.code})`,
      detail: `${topCrash.message} (${topCrash.occurrences}x kejadian pada ${topCrash.route || 'runtime'})`,
      actionLabel: 'Perbaiki Akar Masalah Otomatis',
      actionPayload: { emergencyAction: 'auto_heal_all' }
    });
  } else if (openIncidents.length > 0) {
    eng7Status = 'CAUTION';
    alarms.push({
      id: 'client_warning_detected',
      severity: 'CAUTION',
      engineId: 'ENG-07',
      title: `${openIncidents.length} Peringatan Klien Belum Ditangani`,
      detail: openIncidents[0].message,
      actionLabel: 'Perbaiki Akar Masalah Otomatis',
      actionPayload: { emergencyAction: 'auto_heal_all' }
    });
  }

  // Engine 8: Auth & Security Shield
  let eng8Status = 'NOMINAL';
  const edgeMode = String((ctx.env && ctx.env.EDGE_GUARD_MODE) || 'enforce');
  if (edgeMode === 'off') {
    eng8Status = 'CAUTION';
  } else if (lockedLoginsCount >= 5) {
    eng8Status = 'CAUTION';
    alarms.push({
      id: 'locked_accounts_spike',
      severity: 'CAUTION',
      engineId: 'ENG-08',
      title: `${lockedLoginsCount} Akun Sedang Terkunci Salah Sandi`,
      detail: 'Kemungkinan murid lupa kata sandi atau percobaan brute-force tertahan.',
      actionLabel: 'Buka Semua Gembok Login',
      actionPayload: { emergencyAction: 'unlock_logins' }
    });
  }

  const engines = [
    {
      id: 'ENG-01',
      name: 'Core API & D1 Storage',
      status: eng1Status,
      metric: coreProbe.healthy ? `${coreProbe.latencyMs} ms` : 'DOWN',
      sublabel: `Core: ${coreProbe.healthy ? 'OK' : 'ERR'} · Stats: ${statsProbe.healthy ? 'OK' : (statsProbe.bound ? 'ERR' : 'N/A')} · KV: ${flagsSnap.kvBound ? 'OK' : 'N/A'}`
    },
    {
      id: 'ENG-02',
      name: 'Workers AI Fuel Tank',
      status: eng2Status,
      metric: `${neuronPct}%`,
      sublabel: `${neuronsUsed.toLocaleString('id-ID')} / ${neuronCap.toLocaleString('id-ID')} neuron (${aiRequestsToday} req hari ini)`
    },
    {
      id: 'ENG-03',
      name: 'Circuit Breakers AI/TTS',
      status: eng3Status,
      metric: breakerStatus.openCount > 0 ? `${breakerStatus.openCount} OPEN` : 'ALL CLOSED',
      sublabel: `${breakerStatus.breakers.length} jalur dipantau · ${breakerStatus.halfOpenCount} half-open`
    },
    {
      id: 'ENG-04',
      name: 'Mitra Kaiwa Voice Pool',
      status: eng4Status,
      metric: `${voicePool.healthyKeys}/${voicePool.totalKeys} Sehat`,
      sublabel: `${voicePool.cooldownKeys} cooldown · ${voicePool.deadKeys} limit kuota`
    },
    {
      id: 'ENG-05',
      name: 'Cron & Quota Sweeper',
      status: eng5Status,
      metric: sweepJob ? `${sweepJob.ok} OK` : 'IDLE',
      sublabel: `Lease kadaluwarsa: ${expiredQuotaLeases} · Rollup gagal: ${rollupJob ? rollupJob.failed : 0}`
    },
    {
      id: 'ENG-06',
      name: 'Kill-Switch & Banner',
      status: eng6Status,
      metric: flagsSnap.banner && flagsSnap.banner.active ? 'MAINTENANCE' : 'LIVE',
      sublabel: `AI: ${flagsSnap.enabled.ai && flagsSnap.flags.cfAiEnabled ? 'ON' : 'OFF'} · TTS: ${flagsSnap.enabled.tts && flagsSnap.flags.cfTtsEnabled ? 'ON' : 'OFF'} · Social: ${flagsSnap.flags.cfSocialEnabled ? 'ON' : 'OFF'}`
    },
    {
      id: 'ENG-07',
      name: 'Crash & Exception Radar',
      status: eng7Status,
      metric: openIncidents.length > 0 ? `${openIncidents.length} AKTIF` : '0 CRASH',
      sublabel: `${parsedFeedback.length} laporan masukan/bug murid tersimpan`
    },
    {
      id: 'ENG-08',
      name: 'Auth & Flood Shield',
      status: eng8Status,
      metric: `Edge: ${edgeMode.toUpperCase()}`,
      sublabel: `${blockedCount} akun diblokir · ${lockedLoginsCount} gembok sandi aktif`
    }
  ];

  const masterStatus = engines.some((e) => e.status === 'WARNING')
    ? 'WARNING'
    : (engines.some((e) => e.status === 'CAUTION') ? 'CAUTION' : 'NOMINAL');

  return jsonResponse({
    ok: true,
    checkedAt: nowMs,
    masterStatus,
    alarms,
    engines,
    neurons: {
      used: neuronsUsed,
      cap: neuronCap,
      pct: neuronPct,
      requestsToday: aiRequestsToday
    },
    breakers: breakerStatus.breakers,
    voicePool,
    cron: {
      window: { from: cronSummary.from, to: cronSummary.to },
      jobs: cronSummary.jobs,
      expiredQuotaLeases
    },
    switches: {
      kvBound: flagsSnap.kvBound,
      storedExists: flagsSnap.storedExists,
      flags: flagsSnap.flags,
      enabled: flagsSnap.enabled,
      banner: flagsSnap.banner,
      selfHeal: flagsSnap.selfHeal && (!flagsSnap.selfHeal.expiresAt || Number(flagsSnap.selfHeal.expiresAt) > nowMs)
        ? flagsSnap.selfHeal
        : null,
      deployVars: {
        FEATURE_AI: String((ctx.env && ctx.env.FEATURE_AI) || 'off'),
        FEATURE_TTS: String((ctx.env && ctx.env.FEATURE_TTS) || 'off'),
        FEATURE_SOCIAL: String((ctx.env && ctx.env.FEATURE_SOCIAL) || 'off'),
        FEATURE_STAGE: String((ctx.env && ctx.env.FEATURE_STAGE) || 'off'),
        FEATURE_LEARNER_EVIDENCE: String((ctx.env && ctx.env.FEATURE_LEARNER_EVIDENCE) || 'off')
      }
    },
    incidents: {
      open: openIncidents,
      recentResolved: incidents.recentResolved || []
    },
    feedback: parsedFeedback,
    security: {
      edgeMode,
      lockedLoginsCount,
      blockedUsersCount: blockedCount,
      unreadLearnerReplies
    }
  }, opt);
}

/**
 * POST /api/owner/emergency
 * Menjalankan sakelar & tombol darurat 1-klik dari Kokpit Mesin Owner.
 */
export async function routeOwnerEmergency(ctx) {
  const opt = { headers: ctx.corsHeaders || {} };
  const deny = await authorizeOwner(ctx);
  if (deny) return deny;

  const parsed = await readJsonFromCtx(ctx, opt);
  if (!parsed.ok) return parsed.response;
  const body = parsed.value || {};

  const action = String(body.emergencyAction || body.action || '').trim().toLowerCase();
  const nowMs = Number(ctx.now) || Date.now();
  const db = getCoreDb(ctx.env);
  const kv = ctx.env && ctx.env.CFG;

  if (db) await ensureOwnerCommandSchema(db);

  if (action === 'toggle_flag' || action === 'set_banner' || action === 'clear_banner') {
    if (!kv || typeof kv.put !== 'function') {
      return jsonError(503, ERR.UNAVAILABLE, { reason: 'kv_binding_missing' }, opt);
    }
    const snap = await readRawFlagsSnapshot(ctx.env);
    const nextFlags = Object.assign({}, snap.flags);
    const nextEnabled = Object.assign({}, snap.enabled);
    let nextBanner = snap.banner;

    if (action === 'toggle_flag') {
      const target = String(body.target || '').trim();
      const desired = typeof body.enabled === 'boolean' ? body.enabled : null;

      if (target === 'panic_paid_off') {
        nextEnabled.ai = false;
        nextEnabled.tts = false;
        nextEnabled.coach = false;
        nextFlags.cfAiEnabled = false;
        nextFlags.cfTtsEnabled = false;
      } else if (target === 'restore_all_nominal') {
        nextFlags.cfApiEnabled = true;
        nextFlags.cfIdentityEnabled = true;
        nextFlags.cfQuotaEnabled = true;
        nextFlags.cfAnalyticsEnabled = true;
        nextFlags.cfSocialEnabled = true;
        nextFlags.cfLearnerEvidenceEnabled = true;
        nextEnabled.learnerEvidence = true;
      } else if (target === 'ai') {
        const val = desired !== null ? desired : !(nextEnabled.ai && nextFlags.cfAiEnabled);
        nextEnabled.ai = val;
        nextFlags.cfAiEnabled = val;
      } else if (target === 'tts') {
        const val = desired !== null ? desired : !(nextEnabled.tts && nextFlags.cfTtsEnabled);
        nextEnabled.tts = val;
        nextFlags.cfTtsEnabled = val;
      } else if (target === 'learnerEvidence') {
        const val = desired !== null ? desired : !(nextEnabled.learnerEvidence && nextFlags.cfLearnerEvidenceEnabled);
        nextEnabled.learnerEvidence = val;
        nextFlags.cfLearnerEvidenceEnabled = val;
      } else if (target === 'social') {
        nextFlags.cfSocialEnabled = desired !== null ? desired : !nextFlags.cfSocialEnabled;
      } else if (target === 'stage') {
        nextFlags.cfStageEnabled = desired !== null ? desired : !nextFlags.cfStageEnabled;
      } else if (target === 'analytics') {
        nextFlags.cfAnalyticsEnabled = desired !== null ? desired : !nextFlags.cfAnalyticsEnabled;
      } else if (target === 'quota') {
        nextFlags.cfQuotaEnabled = desired !== null ? desired : !nextFlags.cfQuotaEnabled;
      } else if (Object.prototype.hasOwnProperty.call(nextFlags, target)) {
        nextFlags[target] = desired !== null ? desired : !nextFlags[target];
      } else if (Object.prototype.hasOwnProperty.call(nextEnabled, target)) {
        nextEnabled[target] = desired !== null ? desired : !nextEnabled[target];
      } else {
        return jsonError(400, ERR.BAD_REQUEST, { reason: 'unknown_flag_target' }, opt);
      }
    } else if (action === 'set_banner') {
      const notice = sanitizeIncidentText(body.notice || body.message || 'Sistem sedang dalam pemeliharaan terjadwal.', 240);
      if (!notice) return jsonError(400, ERR.BAD_REQUEST, { reason: 'empty_banner_notice' }, opt);
      const severity = ['info', 'warning', 'critical'].includes(body.severity) ? body.severity : 'warning';
      nextBanner = { active: true, severity, notice, updatedAt: nowMs };
    } else if (action === 'clear_banner') {
      nextBanner = null;
    }

    const toStore = { flags: nextFlags, enabled: nextEnabled };
    if (nextBanner) toStore.banner = nextBanner;
    if (snap.selfHeal && snap.selfHeal.active === true && Number(snap.selfHeal.expiresAt) > nowMs) {
      toStore.selfHeal = snap.selfHeal;
    }
    await kv.put(FLAGS_KV_KEY, JSON.stringify(toStore));

    return jsonResponse({
      ok: true,
      emergencyAction: action,
      flags: nextFlags,
      enabled: nextEnabled,
      banner: nextBanner
    }, opt);
  }

  if (action === 'reset_breakers') {
    if (!kv || typeof kv.delete !== 'function') {
      return jsonError(503, ERR.UNAVAILABLE, { reason: 'kv_binding_missing' }, opt);
    }
    const keysToDelete = new Set(KNOWN_BREAKER_KEYS);
    if (typeof kv.list === 'function') {
      try {
        const listed = await kv.list({ prefix: 'breaker:' });
        if (listed && Array.isArray(listed.keys)) {
          for (const item of listed.keys) {
            if (item && item.name) keysToDelete.add(item.name);
          }
        }
      } catch (_) {}
    }
    for (const k of keysToDelete) {
      try { await kv.delete(k); } catch (_) {}
    }
    return jsonResponse({ ok: true, emergencyAction: 'reset_breakers', clearedKeys: Array.from(keysToDelete) }, opt);
  }

  if (action === 'flush_voice_cooldowns') {
    const flushed = flushVoicePoolCooldowns();
    return jsonResponse({ ok: true, emergencyAction: 'flush_voice_cooldowns', ...flushed }, opt);
  }

  if (action === 'force_quota_sweep') {
    if (!db) return jsonError(503, ERR.UNAVAILABLE, {}, opt);
    const swept = await sweepExpiredReservations(db, nowMs, 500).catch(() => ({ reaped: 0, scanned: 0 }));
    const reconciled = await reconcileHeld(db, nowMs).catch(() => ({ users: 0 }));
    return jsonResponse({
      ok: true,
      emergencyAction: 'force_quota_sweep',
      reaped: swept.reaped || 0,
      reconciledUsers: reconciled.users || 0
    }, opt);
  }

  if (action === 'unlock_logins') {
    if (!db) return jsonError(503, ERR.UNAVAILABLE, {}, opt);
    await db
      .prepare('UPDATE auth_credential SET failed_count = 0, locked_until = NULL WHERE failed_count > 0 OR locked_until IS NOT NULL')
      .run()
      .catch(() => {});
    return jsonResponse({ ok: true, emergencyAction: 'unlock_logins' }, opt);
  }

  if (action === 'remediate_incident' || action === 'auto_heal_all') {
    const result = await executeAegisRemediation({
      db,
      kv,
      nowMs,
      incidentId: String(body.incidentId || '').trim(),
      mode: action === 'auto_heal_all' ? 'auto_heal_all' : 'single'
    });
    return jsonResponse(result, opt);
  }

  if (action === 'resolve_incident') {
    if (!db) return jsonError(503, ERR.UNAVAILABLE, {}, opt);
    const incidentId = String(body.incidentId || '').trim();
    if (!incidentId) return jsonError(400, ERR.BAD_REQUEST, { reason: 'missing_incident_id' }, opt);
    await db.prepare('UPDATE system_incident_log SET resolved_at = ?2 WHERE id = ?1').bind(incidentId, nowMs).run();
    return jsonResponse({ ok: true, emergencyAction: 'resolve_incident', incidentId }, opt);
  }

  if (action === 'clear_incidents') {
    if (!db) return jsonError(503, ERR.UNAVAILABLE, {}, opt);
    if (body.purge === true) {
      await db.prepare('DELETE FROM system_incident_log WHERE resolved_at IS NOT NULL').run();
    } else {
      await db.prepare('UPDATE system_incident_log SET resolved_at = ?1 WHERE resolved_at IS NULL').bind(nowMs).run();
    }
    return jsonResponse({ ok: true, emergencyAction: 'clear_incidents' }, opt);
  }

  if (action === 'mark_messages_read') {
    if (!db) return jsonError(503, ERR.UNAVAILABLE, {}, opt);
    const sub = typeof body.sub === 'string' ? body.sub.trim() : '';
    if (sub) {
      await db.prepare("UPDATE owner_learner_message SET is_read = 1 WHERE sub = ?1 AND sender = 'learner' AND is_read = 0").bind(sub).run();
    } else {
      await db.prepare("UPDATE owner_learner_message SET is_read = 1 WHERE sender = 'learner' AND is_read = 0").run();
    }
    return jsonResponse({ ok: true, emergencyAction: 'mark_messages_read' }, opt);
  }

  if (action === 'delete_feedback') {
    if (!db) return jsonError(503, ERR.UNAVAILABLE, {}, opt);
    const feedbackId = Number(body.feedbackId);
    if (Number.isFinite(feedbackId) && feedbackId > 0) {
      await db.prepare('DELETE FROM feedback WHERE id = ?1').bind(feedbackId).run();
    }
    return jsonResponse({ ok: true, emergencyAction: 'delete_feedback' }, opt);
  }

  return jsonError(400, ERR.BAD_REQUEST, { reason: 'unknown_emergency_action' }, opt);
}

/**
 * POST /api/telemetry/client-crash
 * Menerima laporan crash fatal dari PWA klien (tanpa PII, ber-rate-limit ketat).
 */
export async function routeClientCrashTelemetry(ctx) {
  const opt = { headers: ctx.corsHeaders || {} };
  const nowMs = Number(ctx.now) || Date.now();
  const ip = ctx.request && ctx.request.headers
    ? (ctx.request.headers.get('cf-connecting-ip') || String(ctx.request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'anon')
    : 'anon';

  if (!checkCrashIpRateLimit(ip, nowMs)) {
    return jsonError(429, ERR.RATE_LIMITED, {}, opt);
  }

  const parsed = await readJsonFromCtx(ctx, opt);
  if (!parsed.ok) return parsed.response;
  const shape = validateShape(parsed.value, SCHEMA_CLIENT_CRASH);
  if (!shape.ok) {
    return jsonError(400, ERR.SCHEMA_INVALID, {}, opt);
  }

  const db = getCoreDb(ctx.env);
  if (!db) return jsonResponse({ ok: true, accepted: false }, { status: 202, ...opt });

  const v = parsed.value;
  if (isSyntheticNoiseIncident(v)) {
    return jsonResponse({ ok: true, accepted: false, ignoredNoise: true }, { status: 202, ...opt });
  }
  const res = await recordSystemIncident(db, {
    source: v.source === 'voice_studio' ? 'voice_studio' : 'pwa_client',
    severity: 'warning',
    code: v.code,
    route: v.route || '/',
    build: v.build || '',
    message: v.message
  }, nowMs);

  return jsonResponse({ ok: true, accepted: Boolean(res.recorded) }, { status: 202, ...opt });
}

export const ROUTES = [
  ['GET', OWNER_SYSTEM_COCKPIT_PATH, routeOwnerSystemCockpit],
  ['POST', OWNER_EMERGENCY_PATH, routeOwnerEmergency],
  ['POST', CLIENT_CRASH_TELEMETRY_PATH, routeClientCrashTelemetry]
];
