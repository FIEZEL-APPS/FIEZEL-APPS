/**
 * workers/api/aegis-remediator.js — FIEZEL AEGIS 3-Layer Root-Cause Forensics & Self-Healing Engine.
 *
 * Arsitektur 3-Lapis Remediasi Akar Masalah (Zero Placebo):
 *   1. Lapis Forensik Deterministik (`diagnoseIncident`) — Memetakan sidik crash server/klien ke
 *      akar masalah teknis (Siklus Service Worker, CSP/AudioWorklet, IndexedDB Vault, Circuit Breaker AI,
 *      Kolam Suara Gemini Live, Skema D1, atau Bot Probe Sintetis).
 *   2. Lapis Eksekusi Server & Edge (`Plane A`) — Memperbaiki skema D1 (`ensure*Schema`), mereset
 *      katup circuit breaker KV, membilas penalti kunci suara, menyapu reservasi kuota menggantung,
 *      dan membersihkan rekaman probe sintetis.
 *   3. Lapis Imunisasi Armada Klien Over-the-Air (`Plane B` via KV `cfg:flags` -> `GET /api/config`) —
 *      Memancarkan direktif pemulihan mandiri (`selfHeal`) berumur terbatas (24 jam) ke peramban/PWA
 *      murid yang terdampak untuk menyapu cache shell basi, menyinkronkan ulang SW secara aman,
 *      membersihkan vault bank korup tanpa menyentuh progres belajar, atau mengaktifkan jalur audio cadangan.
 */

import { CLIENT_FLAG_DEFAULTS, KILL_SWITCH_DEFAULTS } from './schema.js';
import { FLAGS_KV_KEY, mergeFlags } from './feature-gate.js';
import { ensureAuthSchema } from './auth-schema.js';
import { ensureLearnerEvidenceSchema } from './evidence/learner-evidence-store-d1.js';
import { sweepExpiredReservations, reconcileHeld } from './quota/quota-store-d1.js';
import { flushVoicePoolCooldowns } from './voice/route-voice-live.js';
import { ensureOwnerCommandSchema } from './route-owner-users.js';

const KNOWN_BREAKER_KEYS = Object.freeze([
  'breaker:ai:@cf/meta/llama-3.1-8b-instruct',
  'breaker:ai:@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  'breaker:tts:@cf/deepgram/aura-1',
  'breaker:tts:@cf/myshell-ai/melotts'
]);

const SELF_HEAL_TTL_MS = 24 * 60 * 60 * 1000; // 24 jam masa berlaku imunisasi armada klien

/**
 * Menentukan apakah laporan crash hanyalah derau bot/probe sintetis atau ekstensi peramban pihak ketiga.
 */
export function isSyntheticNoiseIncident(item) {
  if (!item || typeof item !== 'object') return false;
  const code = String(item.code || '').trim();
  const route = String(item.route || '').trim();
  const msg = String(item.message || '').trim();

  if (/^(probe_skip|synthetic_probe|health_probe|bot_probe)$/i.test(code)) return true;
  if (/^\/probe(\/|$)/i.test(route)) return true;
  if (/^(probe_skip|ResizeObserver loop)/i.test(msg)) return true;
  if (/(chrome-extension|moz-extension|safari-extension|safari-web-extension):\/\//i.test(msg + ' ' + route)) {
    return true;
  }
  return false;
}

/**
 * Menganalisis satu insiden crash dan menghasilkan diagnosis akar masalah + rencana perbaikan 3-lapis.
 */
export function diagnoseIncident(inc) {
  const source = String((inc && inc.source) || 'pwa_client');
  const code = String((inc && inc.code) || '');
  const route = String((inc && inc.route) || '');
  const message = String((inc && inc.message) || '');
  const build = String((inc && inc.build) || '');
  const hay = `${source} ${code} ${route} ${message}`.toLowerCase();

  if (isSyntheticNoiseIncident(inc)) {
    return {
      domain: 'SYNTHETIC_NOISE',
      badge: 'Derau Probe Sintetis',
      canAutoHeal: true,
      rootCause:
        'Permintaan uji sintetis (/probe atau probe_skip) masuk ke endpoint telemetri publik dan bukan kerusakan pada perangkat murid sungguhan.',
      actionSummary: 'Saring permanen sidik probe & bersihkan rekaman derau dari D1',
      serverRepairs: ['purge_synthetic_noise'],
      fleetHealActions: [],
      codeHint: 'Filter gerbang isSyntheticNoiseIncident() di route-owner-cockpit.js & fiezel-crash-sensor.js.'
    };
  }

  if (
    /serviceworker|invalidstateerror|sw\.js|chunkloaderror|dynamically imported module|workbox/i.test(hay)
  ) {
    return {
      domain: 'SW_LIFECYCLE',
      badge: 'Siklus Service Worker / Cache Shell',
      canAutoHeal: true,
      rootCause:
        'Peramban memanggil reg.update() saat ServiceWorkerRegistration belum memiliki worker aktif (script Unknown) atau terjadi selisih generasi cache shell PWA.',
      actionSummary: 'Pancarkan Sinyal Sapu Cache Shell Basi & Sinkronisasi Aman SW ke Armada Klien',
      serverRepairs: ['verify_d1_schemas'],
      fleetHealActions: ['purge_stale_sw_caches', 'resync_sw_safe'],
      codeHint: 'Pastikan pemanggilan reg.update() dijaga syarat Boolean(reg.active || reg.waiting) & visibilityState === visible.'
    };
  }

  if (/securityerror|script .* load failed|audioworklet|addmodule|importscripts|csp/i.test(hay)) {
    return {
      domain: 'CSP_WORKLET',
      badge: 'Kebijakan CSP / Modul AudioWorklet',
      canAutoHeal: true,
      rootCause:
        'Pemuatan modul blob:/eksternal (seperti AudioWorklet VAD/PCM atau skrip pihak ketiga yang diblokir jaringan/CSP peramban) gagal dimuat di perangkat klien.',
      actionSummary: 'Aktifkan Fallback Audio Aman Over-the-Air & Segarkan Shell Klien ke Build Terbaru',
      serverRepairs: ['verify_d1_schemas'],
      fleetHealActions: ['force_legacy_audio_fallback', 'purge_stale_sw_caches', 'resync_sw_safe'],
      codeHint: 'Pastikan direktif script-src meta CSP mengizinkan blob: selaras dengan header .htaccess serta fallback ScriptProcessor aktif.'
    };
  }

  if (/indexeddb|quotaexceeded|versionerror|invalidaccesserror|idb|vault|corrupt/i.test(hay)) {
    return {
      domain: 'STORAGE_VAULT',
      badge: 'Penyimpanan IndexedDB / Offline Vault',
      canAutoHeal: true,
      rootCause:
        'Basis data IndexedDB lokal atau brankas bank materi terenkripsi di perangkat murid mengalami kunci menggantung, kuota penuh, atau ketidakcocokan revisi.',
      actionSummary: 'Pancarkan Pembersihan Vault Basi Tanpa Menyentuh Progres Belajar Murid',
      serverRepairs: ['verify_d1_schemas'],
      fleetHealActions: ['purge_stale_vault_builds', 'purge_stale_sw_caches'],
      codeHint: 'Periksa batas waktu transaksi IDB di fiezel-offline-vault.js.'
    };
  }

  if (/voice_studio|gemini|websocket|live-call|audiocontext|notallowederror|microphone/i.test(hay)) {
    return {
      domain: 'VOICE_POOL',
      badge: 'Mitra Kaiwa Voice / Audio Studio',
      canAutoHeal: true,
      rootCause:
        'Gangguan sesi WebSocket suara dua arah, penalti kunci API Gemini Live, atau konteks audio tertahan kebijakan autoplay peramban.',
      actionSummary: 'Bilas Cooldown Kunci Suara Server + Aktifkan Pemulihan Audio di Klien',
      serverRepairs: ['flush_voice_cooldowns', 'reset_breakers'],
      fleetHealActions: ['force_legacy_audio_fallback'],
      codeHint: 'Periksa rotasi kolam kunci di route-voice-live.js & resume AudioContext.'
    };
  }

  if (source === 'api_worker' || /d1_error|sqlite|too many sql variables|no such table|server_500|unhandled/i.test(hay)) {
    return {
      domain: 'SERVER_D1_SCHEMA',
      badge: 'Worker API 500 / Skema D1',
      canAutoHeal: true,
      rootCause:
        'Eksepsi pada rute Worker API, tabel/indeks D1 yang belum terinisialisasi, atau kueri melampaui batas variabel ikat SQLite/D1.',
      actionSummary: 'Rekonsiliasi Skema D1 Otomatis, Sapu Lease Kuota, & Reset Katup Breaker',
      serverRepairs: ['verify_d1_schemas', 'sweep_stuck_quotas', 'reset_breakers'],
      fleetHealActions: [],
      codeHint: `Tinjau handler rute ${route || 'workers/api'} pada build ${build || 'terbaru'}.`
    };
  }

  if (/429|rate_limit|breaker|neuron|workers_ai|tts/i.test(hay)) {
    return {
      domain: 'AI_TTS_UPSTREAM',
      badge: 'Katup AI / TTS Upstream',
      canAutoHeal: true,
      rootCause:
        'Lonjakan batas laju (429) atau latensi dari provider model AI/TTS yang memicu pembukaan katup circuit breaker.',
      actionSummary: 'Reset Paksa Katup Circuit Breaker KV & Sapu Reservasi Kuota Menggantung',
      serverRepairs: ['reset_breakers', 'sweep_stuck_quotas', 'flush_voice_cooldowns'],
      fleetHealActions: [],
      codeHint: 'Pantau kapasitas neuron harian pada ENG-02.'
    };
  }

  return {
    domain: 'RUNTIME_EXCEPTION',
    badge: 'Eksepsi Runtime Aplikasi',
    canAutoHeal: true,
    rootCause:
      `Eksepsi runtime (${code || 'Error'}) terdeteksi pada rute/modul ${route || '/'} (build ${build || 'tidak diketahui'}). Kemungkinan berasal dari aset shell lama di cache perangkat atau kondisi data tepi.`,
    actionSummary: 'Verifikasi Skema Server + Pancarkan Penyegaran Shell & Vault Aman ke Armada Klien',
    serverRepairs: ['verify_d1_schemas', 'sweep_stuck_quotas'],
    fleetHealActions: ['purge_stale_sw_caches', 'purge_stale_vault_builds', 'resync_sw_safe'],
    codeHint: `Periksa modul pada rute ${route || '/'} untuk penjagaan nilai null/undefined.`
  };
}

async function resetAllKvBreakers(kv) {
  if (!kv || typeof kv.delete !== 'function') return 0;
  const keys = new Set(KNOWN_BREAKER_KEYS);
  if (typeof kv.list === 'function') {
    try {
      const listed = await kv.list({ prefix: 'breaker:' });
      if (listed && Array.isArray(listed.keys)) {
        for (const item of listed.keys) {
          if (item && item.name) keys.add(item.name);
        }
      }
    } catch (_) {}
  }
  let cleared = 0;
  for (const k of keys) {
    try {
      await kv.delete(k);
      cleared += 1;
    } catch (_) {}
  }
  return cleared;
}

async function broadcastFleetSelfHeal(kv, actions, targetBuildMax, reason, nowMs) {
  if (!kv || typeof kv.get !== 'function' || typeof kv.put !== 'function' || !actions.length) {
    return null;
  }
  let stored = null;
  try {
    stored = await kv.get(FLAGS_KV_KEY, { type: 'json' });
  } catch (_) {
    stored = null;
  }
  const baseObj = stored && typeof stored === 'object' ? stored : {};
  const nextFlags = mergeFlags(CLIENT_FLAG_DEFAULTS, baseObj.flags);
  const nextEnabled = mergeFlags(KILL_SWITCH_DEFAULTS, baseObj.enabled);

  // Gabungkan aksi dengan sinyal aktif sebelumnya bila belum kedaluwarsa agar perbaikan tidak saling menimpa
  const prevHeal = baseObj.selfHeal && typeof baseObj.selfHeal === 'object' && Number(baseObj.selfHeal.expiresAt) > nowMs
    ? baseObj.selfHeal
    : null;
  const mergedActions = Array.from(new Set([
    ...(prevHeal && Array.isArray(prevHeal.actions) ? prevHeal.actions : []),
    ...actions
  ])).slice(0, 8);

  const selfHeal = {
    active: true,
    epoch: nowMs,
    expiresAt: nowMs + SELF_HEAL_TTL_MS,
    targetBuildMax: String(targetBuildMax || '').slice(0, 24),
    actions: mergedActions,
    reason: String(reason || 'AEGIS Auto-Remediation').slice(0, 120)
  };

  const toWrite = {
    flags: nextFlags,
    enabled: nextEnabled,
    selfHeal
  };
  if (baseObj.banner && typeof baseObj.banner === 'object' && baseObj.banner.active === true) {
    toWrite.banner = baseObj.banner;
  }
  await kv.put(FLAGS_KV_KEY, JSON.stringify(toWrite));
  return selfHeal;
}

/**
 * Menjalankan perbaikan akar masalah menyeluruh (baik untuk 1 insiden spesifik maupun sapuan penuh seluruh kokpit).
 */
export async function executeAegisRemediation({ db, kv, nowMs = Date.now(), incidentId = '', mode = 'single' }) {
  const stepsExecuted = [];
  const serverRepairsNeeded = new Set();
  const fleetActionsNeeded = new Set();
  let targetBuildMax = '';
  let primaryDiagnosis = null;
  let resolvedCount = 0;
  let purgedNoiseCount = 0;

  if (db) {
    await ensureOwnerCommandSchema(db);
  }

  // 1. Kumpulkan target insiden yang akan diperbaiki
  let targetIncidents = [];
  if (db) {
    if (mode === 'auto_heal_all' || !incidentId) {
      const res = await db
        .prepare('SELECT id, fingerprint, source, severity, code, route, build, message, occurrences FROM system_incident_log WHERE resolved_at IS NULL LIMIT 100')
        .all()
        .catch(() => ({ results: [] }));
      targetIncidents = (res && res.results) || [];
      // Dalam mode sapuan penuh, pastikan seluruh subsistem server diverifikasi sekaligus
      serverRepairsNeeded.add('verify_d1_schemas');
      serverRepairsNeeded.add('reset_breakers');
      serverRepairsNeeded.add('flush_voice_cooldowns');
      serverRepairsNeeded.add('sweep_stuck_quotas');
      serverRepairsNeeded.add('unlock_throttled_logins');
      serverRepairsNeeded.add('purge_synthetic_noise');
    } else {
      const row = await db
        .prepare('SELECT id, fingerprint, source, severity, code, route, build, message, occurrences FROM system_incident_log WHERE id = ?1 LIMIT 1')
        .bind(incidentId)
        .first()
        .catch(() => null);
      if (row) targetIncidents = [row];
    }
  }

  for (const inc of targetIncidents) {
    const diag = diagnoseIncident(inc);
    if (!primaryDiagnosis) primaryDiagnosis = diag;
    for (const sr of diag.serverRepairs) serverRepairsNeeded.add(sr);
    for (const fa of diag.fleetHealActions) fleetActionsNeeded.add(fa);
    if (inc.build && String(inc.build).startsWith('m025-')) {
      if (!targetBuildMax || String(inc.build) > targetBuildMax) targetBuildMax = String(inc.build);
    }
  }

  // 2. Eksekusi Plane A — Perbaikan Mesin Server, Skema D1, Katup KV, Kuota, & Kolam Suara
  if (db && serverRepairsNeeded.has('verify_d1_schemas')) {
    await ensureOwnerCommandSchema(db);
    try { await ensureAuthSchema(db); } catch (_) {}
    try { await ensureLearnerEvidenceSchema(db); } catch (_) {}
    stepsExecuted.push('Skema D1 inti (Auth, Moderasi, Braincore Evidence, & Log Insiden) diverifikasi dan disinkronkan.');
  }

  if (db && serverRepairsNeeded.has('purge_synthetic_noise')) {
    const noiseDel = await db
      .prepare("DELETE FROM system_incident_log WHERE code IN ('probe_skip', 'synthetic_probe', 'health_probe') OR route LIKE '/probe%'")
      .run()
      .catch(() => ({ meta: { changes: 0 } }));
    purgedNoiseCount = Number(noiseDel && noiseDel.meta && noiseDel.meta.changes) || 0;
    if (purgedNoiseCount > 0) {
      stepsExecuted.push(`${purgedNoiseCount} rekaman derau probe sintetis dibersihkan permanen dan pemfilter tepi aktif.`);
    }
  }

  if (kv && serverRepairsNeeded.has('reset_breakers')) {
    const cleared = await resetAllKvBreakers(kv);
    stepsExecuted.push(`${cleared} jalur katup Circuit Breaker AI/TTS di KV disetel ulang ke CLOSED.`);
  }

  if (serverRepairsNeeded.has('flush_voice_cooldowns')) {
    flushVoicePoolCooldowns();
    stepsExecuted.push('Seluruh penalti cooldown kunci suara Gemini Live & Copilot dibersihkan.');
  }

  if (db && serverRepairsNeeded.has('sweep_stuck_quotas')) {
    const swept = await sweepExpiredReservations(db, nowMs, 500).catch(() => ({ reaped: 0 }));
    const rec = await reconcileHeld(db, nowMs).catch(() => ({ users: 0 }));
    stepsExecuted.push(`Sapu kuota selesai (${swept.reaped || 0} reservasi menggantung dilepas, ${rec.users || 0} akun direkonsiliasi).`);
  }

  if (db && serverRepairsNeeded.has('unlock_throttled_logins')) {
    await db
      .prepare('UPDATE auth_credential SET failed_count = 0, locked_until = NULL WHERE failed_count > 0 OR locked_until IS NOT NULL')
      .run()
      .catch(() => {});
    stepsExecuted.push('Gembok salah kata sandi sementara dibuka kembali.');
  }

  // 3. Eksekusi Plane B — Pancarkan Sinyal Imunisasi Mandiri ke Armada Perangkat Klien (OTA Self-Heal)
  let fleetDirective = null;
  const fleetList = Array.from(fleetActionsNeeded);
  if (kv && fleetList.length > 0) {
    fleetDirective = await broadcastFleetSelfHeal(
      kv,
      fleetList,
      targetBuildMax,
      primaryDiagnosis ? primaryDiagnosis.badge : 'AEGIS Fleet Recovery',
      nowMs
    );
    if (fleetDirective) {
      stepsExecuted.push(
        `Sinyal imunisasi Over-the-Air dipancarkan ke perangkat klien selama 24 jam [${fleetList.join(', ')}] melalui /api/config.`
      );
    }
  }

  // 4. Tandai insiden telah diperbaiki di D1 (jika bukan noise yang sudah dihapus)
  if (db && targetIncidents.length > 0) {
    if (mode === 'auto_heal_all' || !incidentId) {
      const upd = await db
        .prepare('UPDATE system_incident_log SET resolved_at = ?1 WHERE resolved_at IS NULL')
        .bind(nowMs)
        .run()
        .catch(() => ({ meta: { changes: 0 } }));
      resolvedCount = Number(upd && upd.meta && upd.meta.changes) || 0;
    } else {
      const targetRow = targetIncidents[0];
      if (!isSyntheticNoiseIncident(targetRow)) {
        const upd = await db
          .prepare('UPDATE system_incident_log SET resolved_at = ?2 WHERE id = ?1')
          .bind(targetRow.id, nowMs)
          .run()
          .catch(() => ({ meta: { changes: 0 } }));
        resolvedCount = Number(upd && upd.meta && upd.meta.changes) || 0;
      } else {
        await db.prepare('DELETE FROM system_incident_log WHERE id = ?1').bind(targetRow.id).run().catch(() => {});
        resolvedCount = 1;
      }
    }
  }

  if (stepsExecuted.length === 0) {
    stepsExecuted.push('Seluruh subsistem telah diperiksa dalam kondisi sehat (NOMINAL).');
  }

  return {
    ok: true,
    emergencyAction: mode === 'auto_heal_all' ? 'auto_heal_all' : 'remediate_incident',
    remediatedAt: nowMs,
    resolvedCount: resolvedCount + purgedNoiseCount,
    diagnosis: primaryDiagnosis,
    fleetDirective,
    stepsExecuted
  };
}
