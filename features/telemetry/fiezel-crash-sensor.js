/* FIEZEL Client Crash Sensor & AEGIS Over-the-Air Self-Heal Receiver.
 * 1. Reports uncaught runtime exceptions and unhandled promise rejections to the
 *    Owner Engine Cockpit (/api/telemetry/client-crash) with zero PII.
 * 2. Executes idempotent, progress-safe client self-healing directives broadcast
 *    from Owner Cockpit AEGIS via /api/config (`selfHeal`).
 */
(function (root) {
  'use strict';
  if (!root || typeof root.addEventListener !== 'function' || typeof root.fetch !== 'function') return;
  if (root.__fiezelCrashSensorBound) return;
  root.__fiezelCrashSensorBound = true;

  var MAX_REPORTS_PER_SESSION = 3;
  var AEGIS_EPOCH_KEY = 'fz_aegis_healed_epoch_v1';
  var AEGIS_AUDIO_FALLBACK_KEY = 'fz_aegis_legacy_audio_build_v1';
  var sentCount = 0;
  var seenSignatures = Object.create(null);

  // Restore sticky legacy audio fallback if activated for current build
  try {
    var currentBuild = String(root.FIEZEL_PAGE_BUILD || '');
    if (currentBuild && root.localStorage && root.localStorage.getItem(AEGIS_AUDIO_FALLBACK_KEY) === currentBuild) {
      root.__fiezelForceLegacyAudioFallback = true;
    }
  } catch (_) {}

  function sanitizeText(raw, maxLen) {
    var s = String(raw == null ? '' : raw);
    s = s
      .replace(/https?:\/\/[^\s)]+/gi, '[url]')
      .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[redacted]')
      .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[redacted]')
      .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[jwt]')
      .replace(/[\u0000-\u001f\u007f<>]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return s.slice(0, maxLen || 160);
  }

  function isBenignOrSyntheticNoise(code, message, sourceFile, routePath) {
    var c = String(code || '');
    var m = String(message || '');
    var f = String(sourceFile || '');
    var r = String(routePath || '');
    if (/^(probe_skip|synthetic_probe|health_probe)$/i.test(c)) return true;
    if (/^\/probe(\/|$)/i.test(r)) return true;
    if (/ResizeObserver loop|Script error\.?$|^probe_skip$/i.test(m)) return true;
    if (/(chrome-extension|moz-extension|safari-extension|safari-web-extension):\/\//i.test(f + ' ' + m)) {
      return true;
    }
    return false;
  }

  function resolveApiBase() {
    var cf = root.FIEZEL_CF_CONFIG;
    if (!cf || cf.enabled !== true || typeof cf.base !== 'string' || !cf.base) return '';
    var origin = root.location && typeof root.location.origin === 'string' ? root.location.origin : '';
    if (/^(http:\/\/127\.0\.0\.1|http:\/\/localhost)/i.test(origin) && !root.__FIEZEL_ENABLE_LOCAL_CRASH_SENSOR) {
      return '';
    }
    return cf.base.replace(/\/+$/, '');
  }

  function sendCrashReport(code, rawMessage, sourceFile, lineNo) {
    if (sentCount >= MAX_REPORTS_PER_SESSION) return;
    var base = resolveApiBase();
    if (!base) return;

    var routePath = root.location && root.location.pathname ? sanitizeText(root.location.pathname, 64) : '/';
    if (isBenignOrSyntheticNoise(code, rawMessage, sourceFile, routePath)) return;

    var cleanCode = sanitizeText(code || 'client_error', 48).replace(/[^A-Za-z0-9_.:-]/g, '_') || 'client_error';
    var cleanMsg = sanitizeText(rawMessage || 'Uncaught runtime exception', 160);
    if (!cleanMsg) return;

    var fileHint = '';
    if (sourceFile) {
      var parts = String(sourceFile).split(/[/?#]/).filter(Boolean);
      fileHint = sanitizeText(parts[parts.length - 1] || '', 48);
    }
    var locationTag = fileHint ? (routePath + ':' + fileHint + (lineNo ? ':' + Number(lineNo) : '')) : routePath;
    var sig = cleanCode + '|' + locationTag + '|' + cleanMsg.slice(0, 60);
    if (seenSignatures[sig]) return;
    seenSignatures[sig] = 1;
    sentCount += 1;

    var payload = {
      source: 'pwa_client',
      code: cleanCode.slice(0, 48),
      route: locationTag.slice(0, 80),
      build: sanitizeText(root.FIEZEL_PAGE_BUILD || 'unknown', 32),
      message: cleanMsg
    };

    try {
      root.fetch(base + '/api/telemetry/client-crash', {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        keepalive: true,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(function () {});
    } catch (_) {}
  }

  function safeUpdateServiceWorker(reg) {
    try {
      if (!reg || typeof reg.update !== 'function') return Promise.resolve(false);
      if (!(reg.active || reg.waiting)) return Promise.resolve(false);
      if (root.document && root.document.visibilityState === 'hidden') return Promise.resolve(false);
      return Promise.resolve()
        .then(function () { return reg.update(); })
        .then(function () { return true; }, function () { return false; });
    } catch (_) {
      return Promise.resolve(false);
    }
  }

  function applySelfHealDirective(directive) {
    if (!directive || typeof directive !== 'object' || directive.active !== true) {
      return Promise.resolve({ applied: false, reason: 'inactive' });
    }
    var epoch = Number(directive.epoch) || 0;
    if (epoch <= 0) return Promise.resolve({ applied: false, reason: 'invalid_epoch' });

    try {
      if (root.localStorage && Number(root.localStorage.getItem(AEGIS_EPOCH_KEY) || 0) >= epoch) {
        return Promise.resolve({ applied: false, reason: 'already_healed' });
      }
      if (root.localStorage) {
        root.localStorage.setItem(AEGIS_EPOCH_KEY, String(epoch));
      }
    } catch (_) {}

    var actions = Array.isArray(directive.actions) ? directive.actions : [];
    var pageBuild = String(root.FIEZEL_PAGE_BUILD || '');
    var tasks = [];

    if (actions.indexOf('force_legacy_audio_fallback') >= 0) {
      root.__fiezelForceLegacyAudioFallback = true;
      try {
        if (root.localStorage && pageBuild) {
          root.localStorage.setItem(AEGIS_AUDIO_FALLBACK_KEY, pageBuild);
        }
      } catch (_) {}
    }

    if (actions.indexOf('purge_stale_sw_caches') >= 0 && root.caches && typeof root.caches.keys === 'function') {
      tasks.push(
        root.caches.keys().then(function (keys) {
          var dels = [];
          for (var i = 0; i < keys.length; i += 1) {
            var k = String(keys[i] || '');
            if (k.indexOf('fiezel-shell-') === 0 && (!pageBuild || k.indexOf(pageBuild) < 0)) {
              dels.push(root.caches.delete(k).catch(function () { return false; }));
            }
          }
          return Promise.all(dels);
        }).catch(function () {})
      );
    }

    if (actions.indexOf('purge_stale_vault_builds') >= 0) {
      try {
        var vault = root.FiezelOfflineVault;
        if (vault && typeof vault.purgeStaleBuilds === 'function' && pageBuild) {
          tasks.push(Promise.resolve(vault.purgeStaleBuilds(pageBuild)).catch(function () {}));
        }
      } catch (_) {}
    }

    if (actions.indexOf('resync_sw_safe') >= 0 && root.navigator && root.navigator.serviceWorker && typeof root.navigator.serviceWorker.getRegistration === 'function') {
      tasks.push(
        root.navigator.serviceWorker.getRegistration().then(function (reg) {
          if (!reg) return false;
          if (reg.waiting) {
            try { reg.waiting.postMessage({ type: 'FIEZEL_SKIP_WAITING' }); } catch (_) {}
          }
          return safeUpdateServiceWorker(reg);
        }).catch(function () {})
      );
    }

    return Promise.all(tasks).then(function () {
      return { applied: true, epoch: epoch, actions: actions };
    });
  }

  function pollSelfHealOnce() {
    var base = resolveApiBase();
    if (!base) return;
    try {
      root.fetch(base + '/api/config', {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store'
      })
        .then(function (r) { return r && r.ok ? r.json() : null; })
        .then(function (cfg) {
          if (cfg && cfg.selfHeal) {
            return applySelfHealDirective(cfg.selfHeal);
          }
          return null;
        })
        .catch(function () {});
    } catch (_) {}
  }

  root.addEventListener('error', function (ev) {
    if (!ev) return;
    var errObj = ev.error;
    var errCode = (errObj && errObj.name) ? String(errObj.name) : 'window_error';
    var msg = ev.message || (errObj && errObj.message) || '';
    if (!msg) return;
    sendCrashReport(errCode, msg, ev.filename || '', ev.lineno || 0);
  });

  root.addEventListener('unhandledrejection', function (ev) {
    if (!ev) return;
    var reason = ev.reason;
    var errCode = (reason && reason.name) ? String(reason.name) : 'unhandled_rejection';
    var msg = (reason && reason.message) ? String(reason.message) : String(reason || '');
    if (!msg || msg === '[object Object]') return;
    sendCrashReport(errCode, msg, '', 0);
  });

  if (typeof root.setTimeout === 'function') {
    root.setTimeout(pollSelfHealOnce, 4200);
  }

  root.FiezelCrashSensor = Object.freeze({
    report: function (code, message, moduleName) {
      sendCrashReport(code || 'feature_crash', message || 'Module error', moduleName || '', 0);
    },
    applySelfHeal: applySelfHealDirective,
    safeSwUpdate: safeUpdateServiceWorker
  });
})(typeof globalThis !== 'undefined' ? globalThis : self);
