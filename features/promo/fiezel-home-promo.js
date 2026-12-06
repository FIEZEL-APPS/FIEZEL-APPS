/**
 * FIEZEL · features/promo/fiezel-home-promo.js
 *
 * Area Promosi Beranda Eksklusif (1 Kartu Aktif di bawah Progres | KelasKu).
 * Dikendalikan penuh dari Dashboard Owner (`owner.fiezel.my.id` -> `/api/promos/active`):
 *   - 6 Template desain grafis vektor berlapis yang eksklusif & ceria
 *   - Mendukung foto `.jpg`/`.png` (termasuk cutout PNG transparan & bingkai 3D)
 *   - 3 Mode aksi: Rute internal aplikasi, Link HTTPS eksternal, atau Popup Poster Detail
 *   - Tersembunyi bersih (`hidden`) bila semua promosi dimatikan (`OFF`)
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.FiezelHomePromo = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function (root) {
  'use strict';

  var CACHE_KEY = 'fiezel-home-promos-cache-v1';
  var SYNC_COOLDOWN_MS = 45 * 1000;
  var FETCH_TIMEOUT_MS = 5500;

  var VALID_TEMPLATES = [
    'sunburst-fiesta',
    'mint-carnival',
    'berry-pop',
    'royal-sky',
    'lavender-spark',
    'obsidian-gold-vip'
  ];

  var VALID_FRAMES = [
    'cutout-float',
    'polaroid-tilt',
    'glass-medallion',
    'split-banner'
  ];

  var VALID_VIEWS = [
    'home', 'chat', 'classroom', 'scholarships', 'latihan',
    'vocab', 'grammar', 'listening', 'speaking', 'reading',
    'writing', 'kana', 'story', 'pte', 'progress', 'online'
  ];

  var memoryPromo = undefined;
  var lastSyncAt = 0;
  var syncing = false;

  function escHtml(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }

  function sanitizeImageUrl(url) {
    var s = String(url || '').trim();
    if (!s) return '';
    if (/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(s)) return s;
    return '';
  }

  function sanitizeHttpsUrl(url) {
    var s = String(url || '').trim();
    if (!s) return '';
    try {
      var u = new URL(s);
      return u.protocol === 'https:' ? u.toString() : '';
    } catch (_) {
      return '';
    }
  }

  function normalizePromo(raw) {
    if (!raw || typeof raw !== 'object' || !raw.title) return null;
    var tplId = VALID_TEMPLATES.indexOf(raw.tplId) >= 0 ? raw.tplId : 'sunburst-fiesta';
    var frame = VALID_FRAMES.indexOf(raw.photoFrame) >= 0 ? raw.photoFrame : 'cutout-float';
    var act = ['internal', 'external', 'modal'].indexOf(raw.actionType) >= 0 ? raw.actionType : 'internal';
    var view = VALID_VIEWS.indexOf(raw.internalView) >= 0 ? raw.internalView : 'scholarships';
    return {
      id: String(raw.id || 'prm-live').slice(0, 64),
      tplId: tplId,
      photoFrame: frame,
      badge: String(raw.badge || '').slice(0, 36),
      title: String(raw.title || '').slice(0, 76),
      subtitle: String(raw.subtitle || '').slice(0, 120),
      ctaLabel: String(raw.ctaLabel || '→').slice(0, 28),
      imageDataUrl: sanitizeImageUrl(raw.imageDataUrl),
      imageAlt: String(raw.imageAlt || raw.title || '').slice(0, 76),
      imageScale: Math.max(80, Math.min(135, Math.round(Number(raw.imageScale) || 100))),
      actionType: act,
      internalView: view,
      externalUrl: sanitizeHttpsUrl(raw.externalUrl),
      modalBody: String(raw.modalBody || '').slice(0, 600),
      modalFollowType: raw.modalFollowType === 'external' ? 'external' : 'internal',
      modalCtaLabel: String(raw.modalCtaLabel || raw.ctaLabel || '→').slice(0, 32),
      updatedAt: Number(raw.updatedAt) || 0
    };
  }

  function readCachedActivePromo() {
    if (memoryPromo !== undefined) return memoryPromo;
    try {
      var raw = root && root.localStorage ? root.localStorage.getItem(CACHE_KEY) : null;
      if (!raw) {
        memoryPromo = null;
        return null;
      }
      var parsed = JSON.parse(raw);
      memoryPromo = parsed && parsed.activePromo ? normalizePromo(parsed.activePromo) : null;
      return memoryPromo;
    } catch (_) {
      memoryPromo = null;
      return null;
    }
  }

  function writeCachedActivePromo(promo) {
    var norm = normalizePromo(promo);
    memoryPromo = norm;
    try {
      if (root && root.localStorage) {
        if (norm) {
          root.localStorage.setItem(CACHE_KEY, JSON.stringify({ activePromo: norm, savedAt: Date.now() }));
        } else {
          root.localStorage.removeItem(CACHE_KEY);
        }
      }
    } catch (_) {}
    return norm;
  }

  function templateArtworkSvg(tplId) {
    if (tplId === 'mint-carnival') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 380 112" preserveAspectRatio="none" aria-hidden="true">' +
        '<circle cx="332" cy="18" r="64" fill="#6EE7B7" fill-opacity="0.45"/>' +
        '<circle cx="272" cy="96" r="42" fill="#A7F3D0" fill-opacity="0.55"/>' +
        '<path d="M0,90 C72,70 132,106 206,84 C280,62 326,94 380,76 L380,112 L0,112 Z" fill="#34D399" fill-opacity="0.24"/>' +
        '<polygon points="256,16 260,25 270,26 262,32 264,42 256,36 248,42 250,32 242,26 252,25" fill="#FBBF24"/>' +
        '<circle cx="228" cy="56" r="4.2" fill="#10B981" fill-opacity="0.48"/>' +
        '<rect x="284" y="58" width="9" height="9" rx="3" transform="rotate(24 288 62)" fill="#F59E0B" fill-opacity="0.52"/>' +
      '</svg>';
    }
    if (tplId === 'berry-pop') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 380 112" preserveAspectRatio="none" aria-hidden="true">' +
        '<circle cx="336" cy="24" r="62" fill="#FDA4AF" fill-opacity="0.44"/>' +
        '<circle cx="276" cy="96" r="44" fill="#FDBA74" fill-opacity="0.44"/>' +
        '<path d="M238,16 L242,24 L250,28 L242,32 L238,40 L234,32 L226,28 L234,24 Z" fill="#FB7185" fill-opacity="0.72"/>' +
        '<rect x="268" y="14" width="11" height="11" rx="3.5" transform="rotate(20 273 19)" fill="#F59E0B" fill-opacity="0.62"/>' +
        '<circle cx="224" cy="76" r="4.5" fill="#F43F5E" fill-opacity="0.38"/>' +
      '</svg>';
    }
    if (tplId === 'royal-sky') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 380 112" preserveAspectRatio="none" aria-hidden="true">' +
        '<circle cx="338" cy="20" r="60" fill="#93C5FD" fill-opacity="0.50"/>' +
        '<path d="M214,98 C228,76 256,76 270,92 C284,72 318,74 332,94 C346,82 366,86 380,100 L380,112 L214,112 Z" fill="#FFFFFF" fill-opacity="0.68"/>' +
        '<polygon points="262,18 265,27 274,30 265,33 262,42 259,33 250,30 259,27" fill="#FACC15"/>' +
        '<circle cx="234" cy="54" r="4" fill="#3B82F6" fill-opacity="0.38"/>' +
      '</svg>';
    }
    if (tplId === 'lavender-spark') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 380 112" preserveAspectRatio="none" aria-hidden="true">' +
        '<circle cx="330" cy="54" r="60" fill="#C4B5FD" fill-opacity="0.46"/>' +
        '<ellipse cx="322" cy="56" rx="74" ry="28" transform="rotate(-18 322 56)" fill="none" stroke="#8B5CF6" stroke-opacity="0.28" stroke-width="2"/>' +
        '<polygon points="250,18 253,27 262,30 253,33 250,42 247,33 238,30 247,27" fill="#F59E0B"/>' +
        '<circle cx="228" cy="74" r="4.2" fill="#8B5CF6" fill-opacity="0.42"/>' +
      '</svg>';
    }
    if (tplId === 'obsidian-gold-vip') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 380 112" preserveAspectRatio="none" aria-hidden="true">' +
        '<circle cx="334" cy="24" r="68" fill="#FACC15" fill-opacity="0.14"/>' +
        '<circle cx="334" cy="24" r="44" fill="none" stroke="#FDE047" stroke-opacity="0.26" stroke-width="1.4"/>' +
        '<path d="M196,112 C240,68 304,58 380,82 L380,112 Z" fill="#F59E0B" fill-opacity="0.16"/>' +
        '<polygon points="258,20 261,29 270,32 261,35 258,44 255,35 246,32 255,29" fill="#FDE047"/>' +
      '</svg>';
    }
    /* Default: sunburst-fiesta */
    return '<svg class="fz-promo-art-svg" viewBox="0 0 380 112" preserveAspectRatio="none" aria-hidden="true">' +
      '<circle cx="332" cy="56" r="70" fill="#FDE047" fill-opacity="0.54"/>' +
      '<g stroke="#F59E0B" stroke-opacity="0.24" stroke-width="4" stroke-linecap="round">' +
        '<line x1="332" y1="-8" x2="332" y2="14"/>' +
        '<line x1="274" y1="12" x2="288" y2="26"/>' +
        '<line x1="256" y1="56" x2="278" y2="56"/>' +
        '<line x1="274" y1="98" x2="288" y2="84"/>' +
      '</g>' +
      '<rect x="238" y="16" width="11" height="11" rx="3.5" transform="rotate(24 243 21)" fill="#FF5A4E" fill-opacity="0.74"/>' +
      '<circle cx="222" cy="84" r="4.5" fill="#10B981" fill-opacity="0.68"/>' +
      '<polygon points="274,72 277,78 284,80 277,82 274,88 271,82 264,80 271,78" fill="#FF5A4E" fill-opacity="0.62"/>' +
    '</svg>';
  }

  function defaultEmblemSvg(tplId) {
    var starFill = tplId === 'obsidian-gold-vip' ? '#FDE047' : '#F59E0B';
    var ringFill = tplId === 'obsidian-gold-vip' ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.76)';
    return '<svg viewBox="0 0 76 76" width="62" height="62" fill="none" aria-hidden="true">' +
      '<circle cx="38" cy="38" r="31" fill="' + ringFill + '"/>' +
      '<path d="M38 15l5.9 13.4 14.6 1.4-11.1 9.7 3.2 14.3L38 46.4 25.4 53.8l3.2-14.3-11.1-9.7 14.6-1.4L38 15z" fill="' + starFill + '" stroke="#B45309" stroke-width="1.8" stroke-linejoin="round"/>' +
    '</svg>';
  }

  function renderPromoCardMarkup(promo) {
    var p = normalizePromo(promo);
    if (!p) return '';
    var scaleCss = (p.imageScale / 100).toFixed(2);
    var visualHtml = p.imageDataUrl
      ? '<div class="fz-promo-visual" data-frame="' + escHtml(p.photoFrame) + '">' +
          '<img src="' + escHtml(p.imageDataUrl) + '" alt="' + escHtml(p.imageAlt) + '" decoding="async" style="transform:scale(' + scaleCss + ');">' +
        '</div>'
      : '<div class="fz-promo-visual is-vector-emblem" data-frame="cutout-float">' +
          defaultEmblemSvg(p.tplId) +
        '</div>';

    return '<div class="fz-promo-card" data-testid="home-promo-card" data-tpl="' + escHtml(p.tplId) + '" role="button" tabindex="0" onclick="window.FiezelHomePromo&&window.FiezelHomePromo.activateCurrentPromo(event)" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();window.FiezelHomePromo&&window.FiezelHomePromo.activateCurrentPromo(event)}">' +
      templateArtworkSvg(p.tplId) +
      '<div class="fz-promo-copy">' +
        (p.badge ? '<span class="fz-promo-badge">' + escHtml(p.badge) + '</span>' : '') +
        '<h3 class="fz-promo-title">' + escHtml(p.title) + '</h3>' +
        (p.subtitle ? '<p class="fz-promo-sub">' + escHtml(p.subtitle) + '</p>' : '') +
        '<span class="fz-promo-cta"><span>' + escHtml(p.ctaLabel) + '</span><i aria-hidden="true">→</i></span>' +
      '</div>' +
      visualHtml +
    '</div>';
  }

  function slotMarkup(explicitPromo) {
    var p = explicitPromo !== undefined ? normalizePromo(explicitPromo) : readCachedActivePromo();
    if (!p) {
      return '<section id="fzHomePromoSlot" class="fz-home-promo-slot is-empty" hidden aria-hidden="true"></section>';
    }
    return '<section id="fzHomePromoSlot" class="fz-home-promo-slot is-active" aria-label="Promo">' +
      renderPromoCardMarkup(p) +
    '</section>';
  }

  function refreshDomSlot() {
    var doc = root && root.document;
    if (!doc) return;
    var slot = doc.getElementById('fzHomePromoSlot');
    if (!slot) return;
    var p = readCachedActivePromo();
    if (!p) {
      slot.innerHTML = '';
      slot.className = 'fz-home-promo-slot is-empty';
      slot.setAttribute('hidden', '');
      slot.setAttribute('aria-hidden', 'true');
      return;
    }
    slot.className = 'fz-home-promo-slot is-active';
    slot.removeAttribute('hidden');
    slot.removeAttribute('aria-hidden');
    slot.innerHTML = renderPromoCardMarkup(p);
  }

  function navigateInternal(viewName) {
    var target = VALID_VIEWS.indexOf(viewName) >= 0 ? viewName : 'scholarships';
    if (target === 'chat' && root && typeof root.openKawanBicaraCallModal === 'function') {
      root.openKawanBicaraCallModal();
      return;
    }
    if (root && typeof root.go === 'function') {
      root.go(target);
    }
  }

  function openExternalSafe(url) {
    var clean = sanitizeHttpsUrl(url);
    if (!clean || !root || typeof root.open !== 'function') return;
    root.open(clean, '_blank', 'noopener,noreferrer');
  }

  function closePromoDetailModal() {
    var doc = root && root.document;
    if (!doc) return;
    var existing = doc.getElementById('fzPromoDetailScrim');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
  }

  function openPromoDetailModal(p) {
    var doc = root && root.document;
    if (!doc || !doc.body || !p) return;
    closePromoDetailModal();
    var scrim = doc.createElement('div');
    scrim.id = 'fzPromoDetailScrim';
    scrim.className = 'fz-promo-modal-scrim';
    scrim.addEventListener('click', function (ev) {
      if (ev.target === scrim) closePromoDetailModal();
    });

    var closeLabel = (root.FiezelI18n && typeof root.FiezelI18n.t === 'function')
      ? root.FiezelI18n.t('common.tutup', '×')
      : '×';

    scrim.innerHTML =
      '<div class="fz-promo-modal-sheet" data-tpl="' + escHtml(p.tplId) + '" role="dialog" aria-modal="true">' +
        '<button type="button" class="fz-promo-modal-close" aria-label="' + escHtml(closeLabel) + '">×</button>' +
        (p.imageDataUrl
          ? '<div class="fz-promo-modal-hero"><img src="' + escHtml(p.imageDataUrl) + '" alt="' + escHtml(p.imageAlt) + '"></div>'
          : '') +
        (p.badge ? '<span class="fz-promo-badge">' + escHtml(p.badge) + '</span>' : '') +
        '<h2 class="fz-promo-modal-title">' + escHtml(p.title) + '</h2>' +
        (p.subtitle ? '<p class="fz-promo-modal-lead">' + escHtml(p.subtitle) + '</p>' : '') +
        (p.modalBody ? '<div class="fz-promo-modal-body">' + escHtml(p.modalBody) + '</div>' : '') +
        '<button type="button" class="fz-promo-modal-cta">' + escHtml(p.modalCtaLabel || p.ctaLabel) + ' →</button>' +
      '</div>';

    var closeBtn = scrim.querySelector('.fz-promo-modal-close');
    if (closeBtn) closeBtn.addEventListener('click', closePromoDetailModal);
    var ctaBtn = scrim.querySelector('.fz-promo-modal-cta');
    if (ctaBtn) {
      ctaBtn.addEventListener('click', function () {
        closePromoDetailModal();
        if (p.externalUrl) openExternalSafe(p.externalUrl);
        else navigateInternal(p.internalView);
      });
    }
    doc.body.appendChild(scrim);
  }

  function activateCurrentPromo(ev) {
    if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
    var p = readCachedActivePromo();
    if (!p) return false;
    if (p.actionType === 'external' && p.externalUrl) {
      openExternalSafe(p.externalUrl);
      return true;
    }
    if (p.actionType === 'modal') {
      openPromoDetailModal(p);
      return true;
    }
    navigateInternal(p.internalView);
    return true;
  }

  function resolveApiBase() {
    var cfg = root && root.FIEZEL_CF_CONFIG;
    var base = cfg && typeof cfg.base === 'string' ? cfg.base.trim().replace(/\/+$/, '') : '';
    return base || 'https://api.fiezel.my.id';
  }

  function syncNow(force, fetchImpl) {
    var now = Date.now();
    if (syncing) return Promise.resolve(readCachedActivePromo());
    if (!force && lastSyncAt > 0 && (now - lastSyncAt) < SYNC_COOLDOWN_MS) {
      return Promise.resolve(readCachedActivePromo());
    }
    var doFetch = typeof fetchImpl === 'function' ? fetchImpl : (root && typeof root.fetch === 'function' ? root.fetch.bind(root) : null);
    if (!doFetch) return Promise.resolve(readCachedActivePromo());

    syncing = true;
    lastSyncAt = now;
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (_) {} }, FETCH_TIMEOUT_MS) : null;

    return doFetch(resolveApiBase() + '/api/promos/active', {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
      signal: ctrl ? ctrl.signal : undefined,
      headers: { 'accept': 'application/json' }
    })
      .then(function (res) {
        if (timer) clearTimeout(timer);
        if (!res || !res.ok) return null;
        return res.json();
      })
      .then(function (data) {
        syncing = false;
        if (!data || data.ok !== true) return readCachedActivePromo();
        var nextPromo = data.activePromo ? normalizePromo(data.activePromo) : null;
        writeCachedActivePromo(nextPromo);
        refreshDomSlot();
        return nextPromo;
      })
      .catch(function () {
        if (timer) clearTimeout(timer);
        syncing = false;
        return readCachedActivePromo();
      });
  }

  function scheduleSync() {
    if (!root || typeof root.setTimeout !== 'function') return;
    root.setTimeout(function () { syncNow(false); }, 120);
  }

  return {
    VALID_TEMPLATES: VALID_TEMPLATES,
    VALID_FRAMES: VALID_FRAMES,
    readCachedActivePromo: readCachedActivePromo,
    writeCachedActivePromo: writeCachedActivePromo,
    renderPromoCardMarkup: renderPromoCardMarkup,
    slotMarkup: slotMarkup,
    refreshDomSlot: refreshDomSlot,
    activateCurrentPromo: activateCurrentPromo,
    openPromoDetailModal: openPromoDetailModal,
    closePromoDetailModal: closePromoDetailModal,
    syncNow: syncNow,
    scheduleSync: scheduleSync
  };
});
