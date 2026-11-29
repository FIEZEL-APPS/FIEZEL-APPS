/**
 * features/auth/fiezel-google-gate.js
 *
 * Gerbang Pop-up Login Google (Gmail) & Pengelola Kuota Coba Akun FIEZEL:
 *   1. Kirim Masukan ke Pengembang  -> WAJIB sudah login Google (0 sesi coba), agar email pengirim
 *      terverifikasi dan langsung masuk ke email Owner via Resend dengan Reply-To otomatis.
 *   2. Sesi Latihan Belajar         -> Pengguna Akun FIEZEL mendapat 3 sesi latihan percobaan
 *      (Grammar, Kosakata, Membaca, Kana, Mandarin, Adaptif). Pada percobaan ke-4, otomatis
 *      muncul Pop-up Login Google sebelum sesi bisa dimulai (tetap bebas melihat-lihat menu).
 *   3. Studio Kawan Bicara          -> Pengguna Akun FIEZEL mendapat 60 detik (1 menit) sesi coba
 *      dengan indikator hitung mundur. Tepat saat 1 menit habis, panggilan dihentikan dengan rapi
 *      dan otomatis muncul Pop-up Login Google.
 *   4. Sinkronisasi Database & Vault -> Saat login Google berhasil dari Pop-up, cookie `fz_id`
 *      ditautkan ke `auth_oauth_identity` + `auth_email` di Cloudflare D1 (`POST /api/auth/google`),
 *      progres 3 sesi coba disalin utuh tanpa hilang ke vault akun Google, dan disinkronkan ke Cloud.
 */
(function (root) {
  'use strict';
  if (!root) return;

  var MAX_PRACTICE_SESSIONS = 3;
  var MAX_VOICE_TRIAL_MS = 60 * 1000; // 60 detik (1 menit)
  var TRIAL_KEY_PREFIX = 'fz.trial.quota.v1:';
  var MODAL_ID = 'fzGoogleGateOverlay';
  var VOICE_PILL_ID = 'fzVoiceTrialCountdownPill';

  var voiceTickTimer = null;
  var lastVoiceTickAt = 0;

  function t(key, fallback, params) {
    try {
      if (root.FiezelI18n && typeof root.FiezelI18n.t === 'function') {
        var v = root.FiezelI18n.t(key, params);
        if (v && v !== key) return v;
      }
    } catch (_) {}
    if (params && fallback) {
      return String(fallback).replace(/\{(\w+)\}/g, function (_, k) {
        return params[k] != null ? String(params[k]) : '';
      });
    }
    return fallback || key;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function isLocalHostEnv() {
    try {
      if (!root.location) return true;
      var h = String(root.location.hostname || '').toLowerCase();
      return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]' || h === '0.0.0.0';
    } catch (_) {
      return false;
    }
  }

  function isHeadlessBypassOnly() {
    try {
      if (!root.document || !root.document.body) return true;
      var qs = String((root.location && root.location.search) || '');
      if (/(?:^|[?&])fz_real_auth=1(?:&|$)/.test(qs)) return false;
      if (root.localStorage && root.localStorage.getItem('fz_enforce_google_gate') === '1') return false;
      // Jika user masuk memakai Akun FIEZEL (via: 'akun' atau handle nyata), gerbang kuota selalu AKTIF!
      var sess = root.FiezelAuthScreen && typeof root.FiezelAuthScreen.readSession === 'function'
        ? root.FiezelAuthScreen.readSession(root)
        : null;
      if (sess && sess.signedIn === true && sess.via === 'akun') return false;
      if (root.FiezelAccount && typeof root.FiezelAccount.signedIn === 'function' && root.FiezelAccount.signedIn()) {
        var st = root.FiezelAccount.state && root.FiezelAccount.state();
        if (st && st.handle && st.handle !== 'pengguna_uji') return false;
      }
      // Hanya lewati untuk runner otomasi headless (Playwright quick-screenshot / audio probe) yang tidak meminta fz_real_auth=1.
      // Di browser asli pengguna pada localhost, gerbang kuota tetap aktif agar bisa diuji langsung.
      if (typeof root.isLocalTestServer === 'function' && root.isLocalTestServer()) {
        if (root.navigator && root.navigator.webdriver === true) return true;
      }
    } catch (_) {}
    return false;
  }

  function isTeacherRole() {
    try {
      if (typeof root.isVerifiedTeacher === 'function' && root.isVerifiedTeacher()) return true;
      var sess = root.FiezelAuthScreen && root.FiezelAuthScreen.readSession ? root.FiezelAuthScreen.readSession(root) : null;
      if (sess && sess.role === 'guru') return true;
    } catch (_) {}
    return false;
  }

  /**
   * Apakah pengguna saat ini SUDAH terverifikasi login Google (Gmail)?
   */
  function isGoogleVerified() {
    if (isTeacherRole()) return true;
    try {
      var gMail = root.FiezelGoogle && typeof root.FiezelGoogle.rememberedEmail === 'function'
        ? String(root.FiezelGoogle.rememberedEmail() || '').trim()
        : '';
      if (gMail && gMail.indexOf('@') !== -1) return true;
      var sess = root.FiezelAuthScreen && typeof root.FiezelAuthScreen.readSession === 'function'
        ? root.FiezelAuthScreen.readSession(root)
        : null;
      if (sess && sess.signedIn === true && sess.via === 'google') return true;
    } catch (_) {}
    return false;
  }

  /**
   * Apakah pengguna saat ini berada pada tier Akun FIEZEL (belum taut Gmail) yang dibatasi kuota coba?
   */
  function isTrialGated() {
    if (isGoogleVerified()) return false;
    if (isHeadlessBypassOnly()) return false;
    return true;
  }

  function activeScopeId() {
    try {
      var acc = root.FiezelAccount && root.FiezelAccount.state ? root.FiezelAccount.state() : null;
      if (acc && acc.handle) return 'h:' + String(acc.handle).toLowerCase();
    } catch (_) {}
    return 'device';
  }

  function readQuota() {
    var def = { practiceCount: 0, voiceUsedMs: 0, updatedAt: 0 };
    try {
      if (!root.localStorage) return def;
      var raw = JSON.parse(root.localStorage.getItem(TRIAL_KEY_PREFIX + activeScopeId()) || 'null');
      if (!raw || typeof raw !== 'object') return def;
      return {
        practiceCount: Math.max(0, Math.floor(Number(raw.practiceCount) || 0)),
        voiceUsedMs: Math.max(0, Math.floor(Number(raw.voiceUsedMs) || 0)),
        updatedAt: Number(raw.updatedAt) || 0
      };
    } catch (_) {
      return def;
    }
  }

  function writeQuota(q) {
    try {
      if (!root.localStorage) return;
      root.localStorage.setItem(TRIAL_KEY_PREFIX + activeScopeId(), JSON.stringify({
        practiceCount: Math.max(0, Math.floor(Number(q.practiceCount) || 0)),
        voiceUsedMs: Math.max(0, Math.floor(Number(q.voiceUsedMs) || 0)),
        updatedAt: Date.now()
      }));
    } catch (_) {}
  }

  function getTrialSummary() {
    var verified = isGoogleVerified();
    var email = '';
    try {
      email = (root.FiezelGoogle && root.FiezelGoogle.rememberedEmail && root.FiezelGoogle.rememberedEmail()) || '';
    } catch (_) {}
    var q = readQuota();
    return {
      googleVerified: verified,
      email: email,
      trialGated: isTrialGated(),
      practiceUsed: q.practiceCount,
      practiceMax: MAX_PRACTICE_SESSIONS,
      practiceRemaining: Math.max(0, MAX_PRACTICE_SESSIONS - q.practiceCount),
      voiceUsedMs: q.voiceUsedMs,
      voiceMaxMs: MAX_VOICE_TRIAL_MS,
      voiceRemainingMs: Math.max(0, MAX_VOICE_TRIAL_MS - q.voiceUsedMs)
    };
  }

  function formatMmSs(ms) {
    var totalSec = Math.max(0, Math.ceil(ms / 1000));
    var m = Math.floor(totalSec / 60);
    var s = totalSec % 60;
    return ('0' + m).slice(-2) + ':' + ('0' + s).slice(-2);
  }

  function closePopup() {
    try {
      var el = root.document && root.document.getElementById(MODAL_ID);
      if (el && el.parentNode) el.parentNode.removeChild(el);
    } catch (_) {}
  }

  /**
   * Menyalin progres latihan dari sesi Akun FIEZEL ke vault Google tanpa kehilangan 1 jawaban pun,
   * lalu memperbarui penanda sesi dan memicu sinkronisasi D1 Cloud.
   */
  async function finalizeGoogleUpgrade(email, onSuccess, displayName) {
    var cleanEmail = String(email || '').trim();
    var preservedName = String(
      displayName
      || (root.state && root.state.userName)
      || ''
    ).trim();
    stopVoiceTimer();
    closePopup();

    try {
      if (cleanEmail && root.FiezelGoogle && typeof root.FiezelGoogle.rememberedEmail === 'function') {
        try { root.localStorage.setItem('fz.google.email', cleanEmail); } catch (_) {}
      }
      if (root.FiezelAuthScreen && typeof root.FiezelAuthScreen.saveSession === 'function') {
        root.FiezelAuthScreen.saveSession(root, { role: 'murid', via: 'google', email: cleanEmail, name: preservedName });
      }
      if (typeof root.saveFlushWrite === 'function') {
        try { root.saveFlushWrite(); } catch (_) {}
      } else if (typeof root.save === 'function') {
        try { root.save(); } catch (_) {}
      }
      if (cleanEmail && typeof root.activateAccountState === 'function') {
        var gVaultId = 'g_' + cleanEmail.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64);
        try {
          if (root.localStorage) {
            var curAcc = root.FiezelAccount && root.FiezelAccount.state ? root.FiezelAccount.state() : null;
            var lastAccUuid = '';
            try { lastAccUuid = (JSON.parse(root.localStorage.getItem('fz_last_account') || '{}') || {}).uuid || ''; } catch (_) {}
            var prevUuid = (typeof root.activeAccountIdentifier === 'function' && root.activeAccountIdentifier())
              || lastAccUuid
              || (curAcc && curAcc.handle ? String(curAcc.handle).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 128) : '');
            if (prevUuid && prevUuid !== gVaultId) {
              var srcBase = 'fiezel-v5-state:' + prevUuid;
              var dstBase = 'fiezel-v5-state:' + gVaultId;
              ['', '@en', '@ja', '@zh'].forEach(function (sfx) {
                var srcVal = root.localStorage.getItem(srcBase + sfx);
                var dstVal = root.localStorage.getItem(dstBase + sfx);
                if (srcVal && !dstVal) {
                  try {
                    var parsed = JSON.parse(srcVal);
                    if (parsed && typeof parsed === 'object') {
                      parsed.ownerUuid = gVaultId;
                      root.localStorage.setItem(dstBase + sfx, JSON.stringify(parsed));
                    }
                  } catch (_) {}
                }
              });
            }
          }
        } catch (_) {}
        root.activateAccountState(gVaultId);
        if (preservedName && root.state && !String(root.state.userName || '').trim()) {
          if (typeof root.setLearnerName === 'function') root.setLearnerName(preservedName);
          else root.state.userName = preservedName;
          if (typeof root.save === 'function') root.save();
        }
      }
      if (typeof root.awaitAccountCloudSyncReady === 'function') {
        try { await root.awaitAccountCloudSyncReady(600); } catch (_) {}
      }
    } catch (_) {}

    try {
      if (typeof root.showToast === 'function') {
        root.showToast(
          t('ggate.toast-sukses', 'Akun Google berhasil terhubung ({email})! Akses penuh terbuka.', {
            email: cleanEmail || 'Gmail'
          }),
          'success'
        );
      }
      if (typeof root.render === 'function' && (!root.state || root.state.view !== 'chat')) {
        root.render();
      }
    } catch (_) {}

    if (typeof onSuccess === 'function') {
      setTimeout(function () {
        try { onSuccess(cleanEmail); } catch (_) {}
      }, 120);
    }
  }

  function copyByReason(reason, summary) {
    if (reason === 'feedback') {
      return {
        badge: t('ggate.badge-feedback', 'VERIFIKASI PENGIRIM MASUKAN'),
        title: t('ggate.title-feedback', 'Masuk dengan Google terlebih dahulu'),
        desc: t('ggate.desc-feedback', 'Agar masukanmu langsung terkirim ke email resmi pengembang FIEZEL dan bisa dibalas dengan jelas, hubungkan akun Google (Gmail) kamu dulu ya.'),
        pill: t('ggate.pill-feedback', 'Langsung terhubung ke kotak masuk pengembang')
      };
    }
    if (reason === 'voice') {
      return {
        badge: t('ggate.badge-voice', 'SESI COBA 1 MENIT SELESAI'),
        title: t('ggate.title-voice', 'Lanjutkan Kawan Bicara dengan Google'),
        desc: t('ggate.desc-voice', 'Waktu coba 1 menit Kawan Bicara di akun FIEZEL sudah habis. Masuk dengan Google (Gmail) sekarang untuk lanjut ngobrol dua arah tanpa batas waktu!'),
        pill: t('ggate.pill-voice', 'Kuota coba Kawan Bicara: 01:00 / 01:00 selesai')
      };
    }
    if (reason === 'practice') {
      return {
        badge: t('ggate.badge-practice', 'BATAS 3 SESI LATIHAN COBA'),
        title: t('ggate.title-practice', 'Masuk dengan Google untuk Lanjut Belajar'),
        desc: t('ggate.desc-practice', 'Kamu sudah menyelesaikan {max} sesi latihan percobaan! Hubungkan akun Google (Gmail) agar bisa lanjut belajar semua materi Grammar, Kosakata, & Kursus tanpa batas serta menyimpan progresmu ke Cloud.', { max: summary.practiceMax }),
        pill: t('ggate.pill-practice', 'Sesi latihan coba terpakai: {used} / {max}', { used: summary.practiceUsed, max: summary.practiceMax })
      };
    }
    return {
      badge: t('ggate.badge-manual', 'TAUTKAN AKUN GOOGLE'),
      title: t('ggate.title-manual', 'Buka Akses Penuh FIEZEL dengan Google'),
      desc: t('ggate.desc-manual', 'Tautkan akun Google (Gmail) kamu untuk membuka latihan tanpa batas, Kawan Bicara penuh, kirim masukan ke pengembang, dan sinkronisasi progres otomatis.'),
      pill: t('ggate.pill-manual', 'Progres belajarmu saat ini tetap aman & tersimpan')
    };
  }

  /**
   * Membuka Pop-up Modal Login Google resmi di atas layar aktif.
   */
  function openPopup(opts) {
    var o = opts || {};
    var doc = root.document;
    if (!doc || !doc.body) return;
    closePopup();

    var summary = getTrialSummary();
    var copy = copyByReason(o.reason || 'manual', summary);
    var showLocalDevSim = isLocalHostEnv();

    var overlay = doc.createElement('div');
    overlay.id = MODAL_ID;
    overlay.className = 'fz-ggate-backdrop';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('data-testid', 'fz-google-gate-modal');
    overlay.setAttribute('data-gate-reason', String(o.reason || 'manual'));

    overlay.innerHTML = ''
      + '<div class="fz-ggate-card">'
      + '  <button type="button" class="fz-ggate-close fz-plain" data-ggate-close aria-label="' + esc(t('common.tutup', 'Close')) + '">✕</button>'
      + '  <div class="fz-ggate-badge">' + esc(copy.badge) + '</div>'
      + '  <h2 class="fz-ggate-title">' + esc(copy.title) + '</h2>'
      + '  <p class="fz-ggate-desc">' + esc(copy.desc) + '</p>'
      + '  <div class="fz-ggate-meter">'
      + '    <span class="fz-ggate-dot"></span>'
      + '    <span>' + esc(copy.pill) + '</span>'
      + '  </div>'
      + '  <div class="fz-ggate-btn-wrap" data-ggate-btn-wrap>'
      + '    <button type="button" class="fz-ggate-google-fallback" data-ggate-native-trigger data-testid="fz-ggate-google-btn">'
      + '      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">'
      + '        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>'
      + '        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>'
      + '        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>'
      + '        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>'
      + '      </svg>'
      + '      <span>' + esc(t('ggate.btn-google', 'Masuk dengan Google (Gmail)')) + '</span>'
      + '    </button>'
      + '    <div class="fz-ggate-gsi-slot" data-ggate-gsi-slot></div>'
      + '  </div>'
      + '  <p class="fz-ggate-status" data-ggate-status role="status"></p>'
      + (showLocalDevSim
        ? '<div class="fz-ggate-local-dev">'
          + '  <button type="button" class="fz-ggate-dev-btn fz-plain" data-ggate-local-sim data-testid="fz-ggate-local-sim">'
          + '    ' + (typeof FiezelIcons !== 'undefined' && FiezelIcons.inline ? FiezelIcons.inline('bolt', 14) + ' ' : '') + 'Mode Uji Localhost: Simulasi Login Gmail (penguji@gmail.com)'
          + '  </button>'
          + '</div>'
        : '')
      + '  <button type="button" class="fz-ggate-later fz-plain" data-ggate-close>'
      +      esc(t('ggate.btn-later', 'Nanti saja, lihat-lihat menu dulu'))
      + '  </button>'
      + '</div>';

    doc.body.appendChild(overlay);

    var statusEl = overlay.querySelector('[data-ggate-status]');
    var gsiSlot = overlay.querySelector('[data-ggate-gsi-slot]');
    var nativeTrigger = overlay.querySelector('[data-ggate-native-trigger]');

    overlay.addEventListener('click', function (e) {
      var tEl = e.target;
      if (tEl === overlay || (tEl && tEl.closest && tEl.closest('[data-ggate-close]'))) {
        closePopup();
        if (typeof o.onCancel === 'function') {
          try { o.onCancel(); } catch (_) {}
        }
        return;
      }
      if (tEl && tEl.closest && tEl.closest('[data-ggate-local-sim]')) {
        finalizeGoogleUpgrade('penguji.fiezel@gmail.com', o.onSuccess);
      }
    });

    if (nativeTrigger) {
      nativeTrigger.onclick = function () {
        if (root.google && root.google.accounts && root.google.accounts.id && typeof root.google.accounts.id.prompt === 'function') {
          try { root.google.accounts.id.prompt(); } catch (_) {}
        } else if (statusEl) {
          statusEl.textContent = t('ggate.menghubungkan', 'Menghubungkan ke Google...');
        }
      };
    }

    if (gsiSlot && root.FiezelGoogle && typeof root.FiezelGoogle.renderButton === 'function' && root.FiezelGoogle.available()) {
      root.FiezelGoogle.renderButton(gsiSlot, function (res) {
        if (res && res.ok) {
          finalizeGoogleUpgrade(res.email || root.FiezelGoogle.rememberedEmail() || '', o.onSuccess, res.name || '');
        } else if (statusEl) {
          statusEl.textContent = (res && res.message) || t('ggate.gagal', 'Masuk dengan Google belum berhasil. Coba lagi ya.');
        }
      }, { width: 320, text: 'continue_with' }).then(function (r) {
        if (r && r.ok) {
          gsiSlot.classList.add('is-ready');
          if (gsiSlot.parentNode) gsiSlot.parentNode.classList.add('has-gsi');
        } else if (statusEl && (!r || !r.ok)) {
          statusEl.textContent = (r && r.message) || '';
        }
      }).catch(function () {});
    }
  }

  /**
   * 1. Gerbang Kirim Masukan ke Pengembang (0 percobaan — wajib Google terlebih dahulu).
   */
  function guardFeedback(onDeferredAllow) {
    if (!isTrialGated()) {
      return true;
    }
    openPopup({ reason: 'feedback', onSuccess: onDeferredAllow });
    return false;
  }

  /**
   * 2. Gerbang Sesi Latihan Belajar (maksimal 3 sesi coba untuk Akun FIEZEL).
   * Placement test awal (`cfg.placement === true`) dikecualikan agar alur Onboarding mulus.
   */
  function guardPracticeSession(cfg, retryFn) {
    if (!isTrialGated()) return true;
    if (cfg && cfg.placement) return true;

    var q = readQuota();
    if (q.practiceCount >= MAX_PRACTICE_SESSIONS) {
      openPopup({
        reason: 'practice',
        onSuccess: function () {
          if (typeof retryFn === 'function') retryFn();
        }
      });
      return false;
    }

    q.practiceCount += 1;
    writeQuota(q);
    if (q.practiceCount === MAX_PRACTICE_SESSIONS && typeof root.showToast === 'function') {
      try {
        root.showToast(
          t('ggate.toast-last-trial', 'Sesi coba {used}/{max} — tautkan Google setelah sesi ini untuk lanjut belajar tanpa batas!', {
            used: q.practiceCount,
            max: MAX_PRACTICE_SESSIONS
          }),
          'info'
        );
      } catch (_) {}
    }
    return true;
  }

  function removeVoicePill() {
    try {
      var pill = root.document && root.document.getElementById(VOICE_PILL_ID);
      if (pill && pill.parentNode) pill.parentNode.removeChild(pill);
    } catch (_) {}
  }

  function renderOrUpdateVoicePill(remainingMs) {
    var doc = root.document;
    if (!doc || !doc.body) return;
    var pill = doc.getElementById(VOICE_PILL_ID);
    if (!pill) {
      pill = doc.createElement('div');
      pill.id = VOICE_PILL_ID;
      pill.className = 'fz-voice-trial-pill';
      pill.setAttribute('data-testid', 'fz-voice-trial-pill');
      doc.body.appendChild(pill);
    }
    pill.textContent = t('ggate.voice-pill', 'Mode Coba Kawan Bicara · {time}', {
      time: formatMmSs(remainingMs)
    });
  }

  function stopVoiceTimer() {
    if (voiceTickTimer) {
      clearInterval(voiceTickTimer);
      voiceTickTimer = null;
    }
    lastVoiceTickAt = 0;
    removeVoicePill();
  }

  /**
   * 3. Gerbang Kawan Bicara (maksimal 60 detik / 1 menit kumulatif untuk Akun FIEZEL).
   */
  function guardVoiceStart(onResumeAfterLogin) {
    if (!isTrialGated()) {
      stopVoiceTimer();
      return true;
    }
    var q = readQuota();
    var remaining = MAX_VOICE_TRIAL_MS - q.voiceUsedMs;
    if (remaining <= 0) {
      stopVoiceTimer();
      openPopup({
        reason: 'voice',
        onSuccess: function () {
          if (typeof onResumeAfterLogin === 'function') onResumeAfterLogin();
        }
      });
      return false;
    }

    stopVoiceTimer();
    lastVoiceTickAt = Date.now();
    renderOrUpdateVoicePill(remaining);

    voiceTickTimer = setInterval(function () {
      if (!isTrialGated()) {
        stopVoiceTimer();
        return;
      }
      var isChatActive = Boolean(
        (root.state && root.state.view === 'chat') ||
        (root.document && root.document.getElementById('fzMitraKaiwaStudioFrame'))
      );
      if (!isChatActive) {
        stopVoiceTimer();
        return;
      }

      var now = Date.now();
      var delta = Math.max(0, Math.min(2500, now - (lastVoiceTickAt || now)));
      lastVoiceTickAt = now;

      var cur = readQuota();
      cur.voiceUsedMs = Math.min(MAX_VOICE_TRIAL_MS, cur.voiceUsedMs + delta);
      writeQuota(cur);

      var rem = MAX_VOICE_TRIAL_MS - cur.voiceUsedMs;
      if (rem <= 0) {
        stopVoiceTimer();
        try {
          if (root.FiezelInteractiveChat && typeof root.FiezelInteractiveChat.unmount === 'function') {
            root.FiezelInteractiveChat.unmount();
          }
          if (typeof root.go === 'function') root.go('home');
        } catch (_) {}
        openPopup({
          reason: 'voice',
          onSuccess: function () {
            if (typeof root.go === 'function') root.go('chat');
          }
        });
        return;
      }
      renderOrUpdateVoicePill(rem);
    }, 1000);

    return true;
  }

  root.FiezelGoogleGate = Object.freeze({
    MAX_PRACTICE_SESSIONS: MAX_PRACTICE_SESSIONS,
    MAX_VOICE_TRIAL_MS: MAX_VOICE_TRIAL_MS,
    isGoogleVerified: isGoogleVerified,
    isTrialGated: isTrialGated,
    getTrialSummary: getTrialSummary,
    openPopup: openPopup,
    closePopup: closePopup,
    guardFeedback: guardFeedback,
    guardPracticeSession: guardPracticeSession,
    guardVoiceStart: guardVoiceStart,
    stopVoiceTimer: stopVoiceTimer,
    finalizeGoogleUpgrade: finalizeGoogleUpgrade
  });
}(typeof self !== 'undefined' ? self : this));
