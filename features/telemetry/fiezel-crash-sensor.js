/* FIEZEL Client Crash Sensor (Privacy-Safe, Non-Blocking, Bounded).
 * Reports uncaught runtime exceptions and unhandled promise rejections to the
 * Owner Engine Cockpit (/api/telemetry/client-crash) with zero PII.
 */
(function (root) {
  'use strict';
  if (!root || typeof root.addEventListener !== 'function' || typeof root.fetch !== 'function') return;
  if (root.__fiezelCrashSensorBound) return;
  root.__fiezelCrashSensorBound = true;

  var MAX_REPORTS_PER_SESSION = 3;
  var sentCount = 0;
  var seenSignatures = Object.create(null);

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

  function resolveEndpoint() {
    var cf = root.FIEZEL_CF_CONFIG;
    if (!cf || cf.enabled !== true || typeof cf.base !== 'string' || !cf.base) return '';
    var origin = root.location && typeof root.location.origin === 'string' ? root.location.origin : '';
    if (/^(http:\/\/127\.0\.0\.1|http:\/\/localhost)/i.test(origin) && !root.__FIEZEL_ENABLE_LOCAL_CRASH_SENSOR) {
      return '';
    }
    return cf.base.replace(/\/+$/, '') + '/api/telemetry/client-crash';
  }

  function sendCrashReport(code, rawMessage, sourceFile, lineNo) {
    if (sentCount >= MAX_REPORTS_PER_SESSION) return;
    var endpoint = resolveEndpoint();
    if (!endpoint) return;

    var cleanCode = sanitizeText(code || 'client_error', 48).replace(/[^A-Za-z0-9_.:-]/g, '_') || 'client_error';
    var cleanMsg = sanitizeText(rawMessage || 'Uncaught runtime exception', 160);
    if (!cleanMsg || /ResizeObserver loop|Script error\.?$/i.test(cleanMsg)) return;

    var fileHint = '';
    if (sourceFile) {
      var parts = String(sourceFile).split(/[/?#]/).filter(Boolean);
      fileHint = sanitizeText(parts[parts.length - 1] || '', 48);
    }
    var routePath = root.location && root.location.pathname ? sanitizeText(root.location.pathname, 64) : '/';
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
      root.fetch(endpoint, {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        keepalive: true,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(function () {});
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

  root.FiezelCrashSensor = Object.freeze({
    report: function (code, message, moduleName) {
      sendCrashReport(code || 'feature_crash', message || 'Module error', moduleName || '', 0);
    }
  });
})(typeof globalThis !== 'undefined' ? globalThis : self);
