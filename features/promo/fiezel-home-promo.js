/**
 * FIEZEL · features/promo/fiezel-home-promo.js
 *
 * Papan Informasi & Kampanye Promosi Beranda v2 (Owner-Controlled Editorial Banner Engine).
 * Dikendalikan penuh dari Dashboard Owner (`owner.fiezel.my.id` -> `/api/promos/active`):
 *   - 8 Signature Reference Master Templates + 6 Classic Templates
 *   - Anatomi Editorial Lengkap: Brand Lockup FIEZEL, 3D Speech-Ribbon + Ikon 3D,
 *     Tipografi Dua-Nada + Highlight (Kotak 3D Miring / Kapsul Emas / Garis Kuas),
 *     2-4 Pilar Chip Fitur Berikon Vektor (16 ikon termasuk bendera EN/JA/ZH),
 *     Ilustrasi Panggung S-Curve Berlapis + Karakter Siswa Vektor / Foto Cutout PNG / Full Banner 16:6
 *   - 3 Mode aksi: Rute internal aplikasi, Link HTTPS eksternal, atau Popup Poster Detail
 *   - Tersembunyi bersih (`hidden`) bila semua promosi dimatikan (`OFF`) atau di luar target kursus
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
    'pte-emerald-global',
    'indigo-study-smart',
    'lavender-productive',
    'trilingual-sky-hello',
    'smart-violet-quad',
    'horizon-world-explorer',
    'world-orbit-gold',
    'adaptive-mastery-navy',
    'sunburst-fiesta',
    'mint-carnival',
    'berry-pop',
    'royal-sky',
    'lavender-spark',
    'obsidian-gold-vip'
  ];

  var VALID_LAYOUT_MODES = ['editorial-split', 'compact-strip', 'full-banner-image'];
  var VALID_RIBBON_STYLES = ['gold-speech', 'glass-pill', 'accent-tag', 'none'];
  var VALID_RIBBON_ICONS = ['megaphone', 'lightbulb', 'sparkle', 'trophy', 'plane', 'globe', 'none'];
  var VALID_HIGHLIGHT_STYLES = ['tilted-accent', 'gold-pill', 'brush-underline', 'plain'];
  var VALID_CHIP_STYLES = ['elevated-cards', 'divider-strip', 'none'];
  var VALID_CHIP_ICONS = [
    'flag-en', 'flag-ja', 'flag-zh',
    'target', 'chart', 'calendar', 'checklist', 'bulb',
    'brain', 'book', 'headset', 'star', 'devices', 'grad', 'globe', 'mic'
  ];
  var VALID_SCENE_PRESETS = ['scholar-laptop', 'explorer-globe', 'achiever-thumb', 'trilingual-bubbles', 'none'];
  var VALID_CTA_STYLES = ['auto-theme', 'emerald-3d', 'indigo-gloss', 'navy-editorial', 'amber-gold', 'obsidian-dark'];
  var VALID_TARGET_COURSES = ['all', 'en', 'ja', 'zh'];

  var VALID_FRAMES = [
    'cutout-float',
    'polaroid-tilt',
    'glass-medallion',
    'split-banner',
    'full-bleed'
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

  function clampInt(v, min, max, fb) {
    var n = Number(v);
    if (!Number.isFinite(n)) return fb;
    return Math.max(min, Math.min(max, Math.round(n)));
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

  function normalizeChips(rawChips) {
    if (!Array.isArray(rawChips)) return [];
    var out = [];
    for (var i = 0; i < rawChips.length && out.length < 4; i++) {
      var item = rawChips[i];
      if (!item || typeof item !== 'object') continue;
      var lbl = String(item.label || '').trim().slice(0, 34);
      if (!lbl) continue;
      var ic = VALID_CHIP_ICONS.indexOf(item.icon) >= 0 ? item.icon : 'star';
      out.push({ icon: ic, label: lbl });
    }
    return out;
  }

  function defaultSceneForTemplate(tplId) {
    if (tplId === 'pte-emerald-global' || tplId === 'mint-carnival') return 'achiever-thumb';
    if (tplId === 'horizon-world-explorer' || tplId === 'world-orbit-gold' || tplId === 'royal-sky') return 'explorer-globe';
    return 'scholar-laptop';
  }

  function normalizePromo(raw) {
    if (!raw || typeof raw !== 'object' || !raw.title) return null;
    var tplId = VALID_TEMPLATES.indexOf(raw.tplId) >= 0 ? raw.tplId : 'horizon-world-explorer';
    var layoutMode = VALID_LAYOUT_MODES.indexOf(raw.layoutMode) >= 0 ? raw.layoutMode : 'editorial-split';
    var ribbonStyle = VALID_RIBBON_STYLES.indexOf(raw.ribbonStyle) >= 0 ? raw.ribbonStyle : 'gold-speech';
    var ribbonIcon = VALID_RIBBON_ICONS.indexOf(raw.ribbonIcon) >= 0 ? raw.ribbonIcon : 'megaphone';
    var highlightStyle = VALID_HIGHLIGHT_STYLES.indexOf(raw.highlightStyle) >= 0 ? raw.highlightStyle : 'brush-underline';
    var chipStyle = VALID_CHIP_STYLES.indexOf(raw.chipStyle) >= 0 ? raw.chipStyle : 'elevated-cards';
    var scenePreset = VALID_SCENE_PRESETS.indexOf(raw.scenePreset) >= 0 ? raw.scenePreset : defaultSceneForTemplate(tplId);
    var ctaStyle = VALID_CTA_STYLES.indexOf(raw.ctaStyle) >= 0 ? raw.ctaStyle : 'auto-theme';
    var targetCourse = VALID_TARGET_COURSES.indexOf(raw.targetCourse) >= 0 ? raw.targetCourse : 'all';
    var frame = VALID_FRAMES.indexOf(raw.photoFrame) >= 0 ? raw.photoFrame : 'cutout-float';
    var act = ['internal', 'external', 'modal'].indexOf(raw.actionType) >= 0 ? raw.actionType : 'internal';
    var view = VALID_VIEWS.indexOf(raw.internalView) >= 0 ? raw.internalView : 'scholarships';
    return {
      id: String(raw.id || 'prm-live').slice(0, 64),
      tplId: tplId,
      layoutMode: layoutMode,
      showBrandLockup: raw.showBrandLockup === true,
      ribbonStyle: ribbonStyle,
      ribbonIcon: ribbonIcon,
      badge: String(raw.badge || '').slice(0, 44),
      title: String(raw.title || '').slice(0, 84),
      titleHighlight: String(raw.titleHighlight || '').slice(0, 42),
      highlightStyle: highlightStyle,
      subtitle: String(raw.subtitle || '').slice(0, 140),
      chipStyle: chipStyle,
      chips: normalizeChips(raw.chips),
      scenePreset: scenePreset,
      photoFrame: frame,
      ctaLabel: String(raw.ctaLabel || '→').slice(0, 32),
      ctaStyle: ctaStyle,
      showSparkles: raw.showSparkles !== false,
      targetCourse: targetCourse,
      imageDataUrl: sanitizeImageUrl(raw.imageDataUrl),
      imageAlt: String(raw.imageAlt || raw.title || '').slice(0, 84),
      imageScale: clampInt(raw.imageScale, 70, 150, 100),
      imageOffsetX: clampInt(raw.imageOffsetX, -40, 40, 0),
      imageOffsetY: clampInt(raw.imageOffsetY, -40, 40, 0),
      actionType: act,
      internalView: view,
      externalUrl: sanitizeHttpsUrl(raw.externalUrl),
      modalBody: String(raw.modalBody || '').slice(0, 600),
      modalFollowType: raw.modalFollowType === 'external' ? 'external' : 'internal',
      modalCtaLabel: String(raw.modalCtaLabel || raw.ctaLabel || '→').slice(0, 32),
      startsAt: raw.startsAt || null,
      endsAt: raw.endsAt || null,
      updatedAt: Number(raw.updatedAt) || 0
    };
  }

  /* ==========================================================================
     VECTOR ICONOGRAPHY & ILLUSTRATION ENGINE (ZERO OS EMOJI)
     ========================================================================== */
  function brandLockupSvg(isDark) {
    var wordFill = isDark ? '#FFFDF7' : '#1E2D67';
    return '<span class="fz-prm-brand" aria-hidden="true">' +
      '<svg class="fz-prm-brand-mark" viewBox="0 0 28 28" width="18" height="18" fill="none">' +
        '<path d="M5 7.5C5 5.57 6.57 4 8.5 4H22.2C23.75 4 25 5.25 25 6.8C25 8.35 23.75 9.6 22.2 9.6H11.2V12.5H19.4C20.84 12.5 22 13.66 22 15.1C22 16.54 20.84 17.7 19.4 17.7H11.2V21.2C11.2 22.75 9.95 24 8.4 24H7.8C6.25 24 5 22.75 5 21.2V7.5Z" fill="#3B66F5"/>' +
        '<path d="M5 14.5H15.8C17.24 14.5 18.4 15.66 18.4 17.1C18.4 18.54 17.24 19.7 15.8 19.7H11.2V21.4C11.2 22.84 10.04 24 8.6 24H7.6C6.16 24 5 22.84 5 21.4V14.5Z" fill="#FFC83B"/>' +
        '<circle cx="19.6" cy="21.4" r="2.6" fill="#283B8A"/>' +
      '</svg>' +
      '<span class="fz-prm-brand-word" style="color:' + wordFill + ';">FIEZEL</span>' +
    '</span>';
  }

  function ribbonIconSvg(iconId) {
    if (!iconId || iconId === 'none') return '';
    if (iconId === 'megaphone') {
      return '<svg class="fz-prm-rib-ico" viewBox="0 0 32 32" width="22" height="22" fill="none" aria-hidden="true">' +
        '<path d="M7 13.5L21.5 7.2V23.8L7 17.5V13.5Z" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="1.4" stroke-linejoin="round"/>' +
        '<path d="M5.2 13C4 13 3 14 3 15.2V15.8C3 17 4 18 5.2 18H8.5V13H5.2Z" fill="#2563EB"/>' +
        '<path d="M8.5 17.8L10.4 24.5C10.7 25.5 9.9 26.4 8.9 26.4H7.8C6.9 26.4 6.2 25.8 6 24.9L4.8 18" fill="#93C5FD" stroke="#1E40AF" stroke-width="1.2"/>' +
        '<ellipse cx="21.8" cy="15.5" rx="2.6" ry="8.3" fill="#DBEAFE" stroke="#1D4ED8" stroke-width="1.4"/>' +
        '<path d="M26 11.2L29.2 9.4M26.6 15.5H30M26 19.8L29.2 21.6" stroke="#F59E0B" stroke-width="2" stroke-linecap="round"/>' +
      '</svg>';
    }
    if (iconId === 'lightbulb') {
      return '<svg class="fz-prm-rib-ico" viewBox="0 0 32 32" width="22" height="22" fill="none" aria-hidden="true">' +
        '<circle cx="16" cy="14" r="10.5" fill="#FEF08A" fill-opacity="0.55"/>' +
        '<path d="M16 5.5C11.58 5.5 8 9.08 8 13.5C8 16.38 9.53 18.9 11.82 20.31C12.42 20.68 12.8 21.33 12.8 22.04V23.2H19.2V22.04C19.2 21.33 19.58 20.68 20.18 20.31C22.47 18.9 24 16.38 24 13.5C24 9.08 20.42 5.5 16 5.5Z" fill="#FFD43B" stroke="#B45309" stroke-width="1.4"/>' +
        '<path d="M12.2 11.2C12.8 9.4 14.3 8.4 16 8.4" stroke="#FFFBEB" stroke-width="1.8" stroke-linecap="round"/>' +
        '<rect x="13" y="23.2" width="6" height="3.6" rx="1.5" fill="#64748B"/>' +
        '<path d="M16 1.8V3.6M5.8 6.4L7.2 7.8M26.2 6.4L24.8 7.8M3.2 14H5.2M26.8 14H28.8" stroke="#F59E0B" stroke-width="1.8" stroke-linecap="round"/>' +
      '</svg>';
    }
    if (iconId === 'trophy') {
      return '<svg class="fz-prm-rib-ico" viewBox="0 0 32 32" width="21" height="21" fill="none" aria-hidden="true">' +
        '<path d="M10 6H22V14C22 17.31 19.31 20 16 20C12.69 20 10 17.31 10 14V6Z" fill="#FACC15" stroke="#B45309" stroke-width="1.5"/>' +
        '<path d="M10 8.5H6.5C5.67 8.5 5 9.17 5 10V11.5C5 13.71 6.79 15.5 9 15.5H10.3M22 8.5H25.5C26.33 8.5 27 9.17 27 10V11.5C27 13.71 25.21 15.5 23 15.5H21.7" stroke="#B45309" stroke-width="1.5" stroke-linecap="round"/>' +
        '<path d="M16 20V24.5M11.5 25H20.5" stroke="#92400E" stroke-width="2" stroke-linecap="round"/>' +
      '</svg>';
    }
    if (iconId === 'plane') {
      return '<svg class="fz-prm-rib-ico" viewBox="0 0 32 32" width="21" height="21" fill="none" aria-hidden="true">' +
        '<path d="M4 15.5L27.5 5.5L21.5 26L14.5 19.5L4 15.5Z" fill="#60A5FA" stroke="#1D4ED8" stroke-width="1.4" stroke-linejoin="round"/>' +
        '<path d="M27.5 5.5L14.5 19.5V25L18.2 21.4" fill="#2563EB"/>' +
      '</svg>';
    }
    if (iconId === 'globe') {
      return '<svg class="fz-prm-rib-ico" viewBox="0 0 32 32" width="21" height="21" fill="none" aria-hidden="true">' +
        '<circle cx="16" cy="16" r="11" fill="#60A5FA" stroke="#1D4ED8" stroke-width="1.4"/>' +
        '<path d="M9 11.5C11.5 11 13 13 14.5 12C16 11 17 8.5 19.5 9.5C21.5 10.3 22 13 20.5 15C19 17 16 16.5 15 19C14 21.5 11 22 9.5 19.5" fill="#34D399"/>' +
        '<ellipse cx="16" cy="16" rx="5" ry="11" stroke="#EFF6FF" stroke-opacity="0.65" stroke-width="1.1"/>' +
      '</svg>';
    }
    /* sparkle default */
    return '<svg class="fz-prm-rib-ico" viewBox="0 0 32 32" width="20" height="20" fill="none" aria-hidden="true">' +
      '<path d="M16 3L18.9 12.1L28 15L18.9 17.9L16 27L13.1 17.9L4 15L13.1 12.1L16 3Z" fill="#FBBF24" stroke="#B45309" stroke-width="1.3" stroke-linejoin="round"/>' +
      '<circle cx="25.5" cy="7" r="2.2" fill="#FEF08A"/>' +
    '</svg>';
  }

  function chipIconSvg(iconId) {
    if (iconId === 'flag-en') {
      return '<svg class="fz-prm-chip-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">' +
        '<clipPath id="fzClipUk"><circle cx="12" cy="12" r="10"/></clipPath>' +
        '<g clip-path="url(#fzClipUk)">' +
          '<rect x="2" y="2" width="20" height="20" fill="#1E3A8A"/>' +
          '<path d="M2 2L22 22M22 2L2 22" stroke="#FFFFFF" stroke-width="3.6"/>' +
          '<path d="M2 2L22 22M22 2L2 22" stroke="#DC2626" stroke-width="1.8"/>' +
          '<path d="M12 2V22M2 12H22" stroke="#FFFFFF" stroke-width="5.2"/>' +
          '<path d="M12 2V22M2 12H22" stroke="#DC2626" stroke-width="3"/>' +
        '</g>' +
        '<circle cx="12" cy="12" r="10" stroke="rgba(15,23,42,0.12)" stroke-width="1"/>' +
      '</svg>';
    }
    if (iconId === 'flag-ja') {
      return '<svg class="fz-prm-chip-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">' +
        '<circle cx="12" cy="12" r="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>' +
        '<circle cx="12" cy="12" r="4.6" fill="#E11D48"/>' +
      '</svg>';
    }
    if (iconId === 'flag-zh') {
      return '<svg class="fz-prm-chip-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">' +
        '<circle cx="12" cy="12" r="10" fill="#E11D48"/>' +
        '<polygon points="8.2,7.2 9.1,9.7 11.7,9.7 9.6,11.2 10.4,13.7 8.2,12.1 6.0,13.7 6.8,11.2 4.7,9.7 7.3,9.7" fill="#FACC15"/>' +
        '<circle cx="13.8" cy="6.6" r="1" fill="#FACC15"/>' +
        '<circle cx="15.6" cy="8.6" r="1" fill="#FACC15"/>' +
        '<circle cx="15.5" cy="11.3" r="1" fill="#FACC15"/>' +
        '<circle cx="13.6" cy="13.2" r="1" fill="#FACC15"/>' +
      '</svg>';
    }
    if (iconId === 'target') {
      return '<svg class="fz-prm-chip-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">' +
        '<circle cx="11.5" cy="12.5" r="8.5" fill="#FFE4E6" stroke="#F43F5E" stroke-width="1.8"/>' +
        '<circle cx="11.5" cy="12.5" r="5" fill="#FFFFFF" stroke="#F43F5E" stroke-width="1.8"/>' +
        '<circle cx="11.5" cy="12.5" r="2.1" fill="#E11D48"/>' +
        '<path d="M12.5 11.5L19.5 4.5M19.5 4.5H16.2M19.5 4.5V7.8" stroke="#2563EB" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg>';
    }
    if (iconId === 'chart') {
      return '<svg class="fz-prm-chip-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">' +
        '<rect x="3.5" y="13.5" width="4" height="7" rx="1.4" fill="#A78BFA"/>' +
        '<rect x="10" y="10" width="4" height="10.5" rx="1.4" fill="#7C3AED"/>' +
        '<rect x="16.5" y="6.5" width="4" height="14" rx="1.4" fill="#4F46E5"/>' +
        '<path d="M4 10.5L10.5 6.8L14 8.2L20 3.5M20 3.5H16.4M20 3.5V7.1" stroke="#F59E0B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg>';
    }
    if (iconId === 'calendar') {
      return '<svg class="fz-prm-chip-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">' +
        '<rect x="3" y="4.5" width="18" height="16.5" rx="3.5" fill="#FFFFFF" stroke="#7C3AED" stroke-width="1.6"/>' +
        '<path d="M3 8.5C3 6.29 4.79 4.5 7 4.5H17C19.21 4.5 21 6.29 21 8.5V9.5H3V8.5Z" fill="#7C3AED"/>' +
        '<path d="M8 2.8V5.8M16 2.8V5.8" stroke="#4C1D95" stroke-width="1.8" stroke-linecap="round"/>' +
        '<circle cx="8" cy="13.5" r="1.3" fill="#F59E0B"/><circle cx="12" cy="13.5" r="1.3" fill="#8B5CF6"/><circle cx="16" cy="13.5" r="1.3" fill="#8B5CF6"/>' +
        '<circle cx="8" cy="17.2" r="1.3" fill="#8B5CF6"/><circle cx="12" cy="17.2" r="1.3" fill="#F59E0B"/>' +
      '</svg>';
    }
    if (iconId === 'checklist') {
      return '<svg class="fz-prm-chip-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">' +
        '<rect x="4.5" y="4" width="15" height="17.5" rx="3" fill="#ECFDF5" stroke="#059669" stroke-width="1.6"/>' +
        '<rect x="8.5" y="2.4" width="7" height="3.4" rx="1.5" fill="#10B981"/>' +
        '<path d="M7.8 10.2L9.3 11.7L11.8 9.2M13.5 10.6H16.5M7.8 15.2L9.3 16.7L11.8 14.2M13.5 15.6H16.5" stroke="#047857" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg>';
    }
    if (iconId === 'bulb') {
      return '<svg class="fz-prm-chip-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">' +
        '<path d="M12 3.5C8.41 3.5 5.5 6.41 5.5 10C5.5 12.38 6.78 14.46 8.69 15.6C9.19 15.9 9.5 16.44 9.5 17.02V18H14.5V17.02C14.5 16.44 14.81 15.9 15.31 15.6C17.22 14.46 18.5 12.38 18.5 10C18.5 6.41 15.59 3.5 12 3.5Z" fill="#FACC15" stroke="#B45309" stroke-width="1.5"/>' +
        '<rect x="9.5" y="18" width="5" height="3" rx="1.2" fill="#475569"/>' +
      '</svg>';
    }
    if (iconId === 'brain') {
      return '<svg class="fz-prm-chip-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">' +
        '<rect x="5.5" y="5.5" width="13" height="13" rx="3.5" fill="#EDE9FE" stroke="#6D28D9" stroke-width="1.6"/>' +
        '<circle cx="9.8" cy="10" r="1.4" fill="#7C3AED"/><circle cx="14.2" cy="10" r="1.4" fill="#4F46E5"/><circle cx="12" cy="14.2" r="1.5" fill="#F59E0B"/>' +
        '<path d="M9.8 10L12 14.2L14.2 10M12 2.8V5.5M12 18.5V21.2M2.8 12H5.5M18.5 12H21.2" stroke="#6D28D9" stroke-width="1.6" stroke-linecap="round"/>' +
      '</svg>';
    }
    if (iconId === 'book') {
      return '<svg class="fz-prm-chip-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">' +
        '<path d="M3.5 6.2C3.5 5.1 4.4 4.2 5.5 4.2H10.2C11.2 4.2 12 5 12 6V19.2C12 18.4 11.3 17.8 10.5 17.8H5.5C4.4 17.8 3.5 16.9 3.5 15.8V6.2Z" fill="#3B82F6"/>' +
        '<path d="M20.5 6.2C20.5 5.1 19.6 4.2 18.5 4.2H13.8C12.8 4.2 12 5 12 6V19.2C12 18.4 12.7 17.8 13.5 17.8H18.5C19.6 17.8 20.5 16.9 20.5 15.8V6.2Z" fill="#1D4ED8"/>' +
        '<path d="M15.5 4.2V10.5L17 9.3L18.5 10.5V4.2" fill="#FACC15"/>' +
      '</svg>';
    }
    if (iconId === 'headset') {
      return '<svg class="fz-prm-chip-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">' +
        '<path d="M4.5 13V12C4.5 7.86 7.86 4.5 12 4.5C16.14 4.5 19.5 7.86 19.5 12V13" stroke="#1E3A8A" stroke-width="2.1" stroke-linecap="round"/>' +
        '<rect x="3" y="12" width="4" height="7" rx="2" fill="#3B82F6"/>' +
        '<rect x="17" y="12" width="4" height="7" rx="2" fill="#3B82F6"/>' +
      '</svg>';
    }
    if (iconId === 'devices') {
      return '<svg class="fz-prm-chip-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">' +
        '<rect x="2.5" y="5" width="14" height="10" rx="2" fill="#DBEAFE" stroke="#1D4ED8" stroke-width="1.6"/>' +
        '<path d="M6.5 18H12.5M9.5 15V18" stroke="#1D4ED8" stroke-width="1.6" stroke-linecap="round"/>' +
        '<rect x="15.5" y="9.5" width="6" height="10" rx="1.6" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.6"/>' +
      '</svg>';
    }
    if (iconId === 'grad') {
      return '<svg class="fz-prm-chip-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">' +
        '<path d="M12 4L2.5 9L12 14L21.5 9L12 4Z" fill="#1E293B"/>' +
        '<path d="M6.5 11.5V16.2C6.5 17.8 9 19.2 12 19.2C15 19.2 17.5 17.8 17.5 16.2V11.5" fill="#334155"/>' +
        '<path d="M20 9.8V15.8" stroke="#F59E0B" stroke-width="1.8" stroke-linecap="round"/>' +
      '</svg>';
    }
    if (iconId === 'globe') {
      return '<svg class="fz-prm-chip-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">' +
        '<circle cx="12" cy="12" r="9" fill="#DBEAFE" stroke="#2563EB" stroke-width="1.6"/>' +
        '<ellipse cx="12" cy="12" rx="4.2" ry="9" stroke="#2563EB" stroke-width="1.4"/>' +
        '<path d="M3.5 12H20.5" stroke="#2563EB" stroke-width="1.4"/>' +
      '</svg>';
    }
    if (iconId === 'mic') {
      return '<svg class="fz-prm-chip-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">' +
        '<rect x="9" y="3.5" width="6" height="10.5" rx="3" fill="#10B981"/>' +
        '<path d="M6 11.5C6 14.81 8.69 17.5 12 17.5C15.31 17.5 18 14.81 18 11.5M12 17.5V20.5M8.5 20.5H15.5" stroke="#047857" stroke-width="1.8" stroke-linecap="round"/>' +
      '</svg>';
    }
    /* star default */
    return '<svg class="fz-prm-chip-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">' +
      '<path d="M12 2.8L14.8 8.6L21.2 9.5L16.5 14L17.6 20.4L12 17.4L6.4 20.4L7.5 14L2.8 9.5L9.2 8.6L12 2.8Z" fill="#FACC15" stroke="#D97706" stroke-width="1.3" stroke-linejoin="round"/>' +
    '</svg>';
  }

  /* ==========================================================================
     8 MASTER TEMPLATE ORGANIC STAGE BACKDROPS (FULL-BLEED LAYERED SVG)
     ========================================================================== */
  function templateArtworkSvg(tplId) {
    if (tplId === 'pte-emerald-global' || tplId === 'mint-carnival') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 640 240" preserveAspectRatio="none" aria-hidden="true">' +
        '<g fill="#D6C79C" fill-opacity="0.32">' +
          '<circle cx="292" cy="36" r="2.2"/><circle cx="302" cy="34" r="2.2"/><circle cx="312" cy="38" r="2.2"/><circle cx="322" cy="36" r="2.2"/>' +
          '<circle cx="298" cy="46" r="2.2"/><circle cx="308" cy="46" r="2.2"/><circle cx="318" cy="48" r="2.2"/><circle cx="332" cy="44" r="2.2"/>' +
          '<circle cx="342" cy="52" r="2.2"/><circle cx="352" cy="48" r="2.2"/><circle cx="306" cy="58" r="2.2"/><circle cx="316" cy="60" r="2.2"/>' +
        '</g>' +
        '<path d="M352,240 C358,150 408,58 510,22 C565,3 612,6 640,18 L640,240 Z" fill="#BCEAD5"/>' +
        '<path d="M378,240 C392,162 442,76 534,42 C582,24 618,28 640,42 L640,240 Z" fill="#68D3A8" fill-opacity="0.65"/>' +
        '<path d="M294,104 C314,76 340,62 368,48" fill="none" stroke="#0F766E" stroke-opacity="0.42" stroke-width="1.8" stroke-dasharray="4 4"/>' +
        '<path d="M370,40 L386,35 L379,48 L374,44 Z" fill="#0F766E" fill-opacity="0.68"/>' +
        '<path d="M260,240 C338,204 446,192 640,152 L640,240 Z" fill="#FACC15"/>' +
        '<path d="M286,240 C366,210 472,204 640,174 L640,240 Z" fill="#0D7A52"/>' +
      '</svg>';
    }
    if (tplId === 'indigo-study-smart' || tplId === 'lavender-spark') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 640 240" preserveAspectRatio="none" aria-hidden="true">' +
        '<circle cx="92" cy="36" r="88" fill="#E0E7FF" fill-opacity="0.5"/>' +
        '<path d="M358,0 C318,62 384,142 326,240 L640,240 L640,0 Z" fill="#B9B8FF" fill-opacity="0.58"/>' +
        '<path d="M406,0 C366,74 424,154 368,240 L640,240 L640,0 Z" fill="#8B80F9" fill-opacity="0.46"/>' +
        '<path d="M304,240 C376,204 484,196 640,214 L640,240 Z" fill="#5B3DF5" fill-opacity="0.82"/>' +
        '<path d="M584,48 L587,56 L595,59 L587,62 L584,70 L581,62 L573,59 L581,56 Z" fill="#FFFFFF" fill-opacity="0.85"/>' +
      '</svg>';
    }
    if (tplId === 'lavender-productive') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 640 240" preserveAspectRatio="none" aria-hidden="true">' +
        '<path d="M404,0 C346,56 392,148 338,240 L640,240 L640,0 Z" fill="#CCCFFC" fill-opacity="0.72"/>' +
        '<path d="M282,240 C344,198 468,188 640,198 L640,240 Z" fill="#5846DC"/>' +
      '</svg>';
    }
    if (tplId === 'trilingual-sky-hello' || tplId === 'smart-violet-quad') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 640 240" preserveAspectRatio="none" aria-hidden="true">' +
        '<path d="M366,0 C318,58 386,138 322,240 L640,240 L640,0 Z" fill="#D4E7FF" fill-opacity="0.82"/>' +
        '<path d="M424,0 C384,72 436,148 380,240 L640,240 L640,0 Z" fill="#B5D4FF" fill-opacity="0.58"/>' +
        '<path d="M280,46 C306,28 332,22 356,20" fill="none" stroke="#60A5FA" stroke-width="1.7" stroke-dasharray="4 4"/>' +
        '<path d="M352,14 L374,16 L360,29 L357,21 Z" fill="#60A5FA"/>' +
      '</svg>';
    }
    if (tplId === 'horizon-world-explorer' || tplId === 'royal-sky') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 640 240" preserveAspectRatio="none" aria-hidden="true">' +
        '<path d="M332,0 C292,68 362,146 296,240 L640,240 L640,0 Z" fill="#B9D5FF" fill-opacity="0.62"/>' +
        '<circle cx="484" cy="118" r="102" fill="#60A5FA" fill-opacity="0.34"/>' +
        '<path d="M320,206 C408,186 522,132 612,56 C628,42 622,26 594,32" fill="none" stroke="#FBBF24" stroke-width="4.2" stroke-linecap="round"/>' +
        '<path d="M268,240 C342,206 462,202 640,216 L640,240 Z" fill="#3B66F5" fill-opacity="0.28"/>' +
      '</svg>';
    }
    if (tplId === 'world-orbit-gold') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 640 240" preserveAspectRatio="none" aria-hidden="true">' +
        '<circle cx="486" cy="122" r="92" fill="#93C5FD" fill-opacity="0.48"/>' +
        '<ellipse cx="492" cy="126" rx="126" ry="34" transform="rotate(-16 492 126)" fill="none" stroke="#FCD34D" stroke-width="4.5" stroke-opacity="0.82"/>' +
        '<path d="M334,58 C354,44 374,36 394,30" fill="none" stroke="#64748B" stroke-opacity="0.45" stroke-width="1.6" stroke-dasharray="4 4"/>' +
        '<path d="M324,240 C392,204 510,196 640,214 L640,240 Z" fill="#D1FAE5" fill-opacity="0.72"/>' +
      '</svg>';
    }
    if (tplId === 'adaptive-mastery-navy') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 640 240" preserveAspectRatio="none" aria-hidden="true">' +
        '<path d="M402,0 C348,54 412,138 336,240 L640,240 L640,0 Z" fill="#B5C7FC" fill-opacity="0.76"/>' +
        '<circle cx="598" cy="40" r="24" fill="none" stroke="#64748B" stroke-opacity="0.28" stroke-width="1.4"/>' +
        '<ellipse cx="598" cy="40" rx="11" ry="24" fill="none" stroke="#64748B" stroke-opacity="0.28" stroke-width="1.2"/>' +
        '<path d="M574,40 H622" stroke="#64748B" stroke-opacity="0.28" stroke-width="1.2"/>' +
        '<path d="M302,240 C358,202 468,196 640,204 L640,240 Z" fill="#1E3A8A"/>' +
      '</svg>';
    }
    if (tplId === 'berry-pop') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 640 240" preserveAspectRatio="none" aria-hidden="true">' +
        '<path d="M372,0 C324,62 390,146 326,240 L640,240 L640,0 Z" fill="#FECDD3" fill-opacity="0.72"/>' +
        '<path d="M296,240 C368,204 484,194 640,210 L640,240 Z" fill="#F43F5E" fill-opacity="0.28"/>' +
      '</svg>';
    }
    if (tplId === 'obsidian-gold-vip') {
      return '<svg class="fz-promo-art-svg" viewBox="0 0 640 240" preserveAspectRatio="none" aria-hidden="true">' +
        '<path d="M376,0 C330,66 392,148 330,240 L640,240 L640,0 Z" fill="#FACC15" fill-opacity="0.12"/>' +
        '<ellipse cx="500" cy="120" rx="116" ry="34" transform="rotate(-16 500 120)" fill="none" stroke="#FDE047" stroke-opacity="0.32" stroke-width="2.2"/>' +
        '<path d="M294,240 C368,202 486,192 640,210 L640,240 Z" fill="#F59E0B" fill-opacity="0.22"/>' +
      '</svg>';
    }
    /* sunburst-fiesta */
    return '<svg class="fz-promo-art-svg" viewBox="0 0 640 240" preserveAspectRatio="none" aria-hidden="true">' +
      '<path d="M368,0 C322,64 386,144 322,240 L640,240 L640,0 Z" fill="#FDE047" fill-opacity="0.62"/>' +
      '<path d="M286,240 C364,202 482,194 640,210 L640,240 Z" fill="#F59E0B" fill-opacity="0.32"/>' +
    '</svg>';
  }

  /* ==========================================================================
     4 ILLUSTRATED CHARACTER & SCENE COMPOSITIONS (RIGHT STAGE)
     ========================================================================== */
  function sceneIllustrationSvg(scenePreset, tplId) {
    if (scenePreset === 'none') return '';

    if (scenePreset === 'achiever-thumb') {
      return '<svg class="fz-prm-scene-svg" viewBox="0 0 230 196" fill="none" aria-hidden="true">' +
        /* Big Ben Clock Tower & Opera House Silhouettes */
        '<g opacity="0.92">' +
          '<path d="M188 22L194 6L200 22H188Z" fill="#B45309"/>' +
          '<rect x="184" y="22" width="20" height="78" rx="2" fill="#EAB308" stroke="#A16207" stroke-width="1.2"/>' +
          '<circle cx="194" cy="40" r="6" fill="#FFFBEB" stroke="#92400E" stroke-width="1.2"/>' +
          '<path d="M194 36.5V40L196.5 41.5" stroke="#78350F" stroke-width="1.2" stroke-linecap="round"/>' +
          '<path d="M16 122C20 100 34 94 42 122Z" fill="#FFFDF7" stroke="#CBD5E1" stroke-width="1"/>' +
          '<path d="M30 122C36 96 54 90 64 122Z" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>' +
          '<rect x="12" y="121" width="58" height="8" rx="2" fill="#E2E8F0"/>' +
        '</g>' +
        /* Confident Student in Emerald Hoodie Giving Thumbs-Up + Study Card */
        '<path d="M68 192C70 148 92 128 122 128C152 128 172 148 176 192H68Z" fill="#0D8A5E"/>' +
        '<path d="M92 128C102 138 142 138 152 128L146 118H98L92 128Z" fill="#065F46"/>' +
        /* Head, Wavy Hair, Glasses & Cheerful Wink */
        '<rect x="113" y="106" width="18" height="18" rx="7" fill="#FDBA8C"/>' +
        '<circle cx="122" cy="82" r="31" fill="#FFE0C2"/>' +
        '<path d="M89 78C87 52 104 38 126 40C146 38 160 54 155 78C150 64 139 58 126 60C112 56 97 64 89 78Z" fill="#5C3A21"/>' +
        '<circle cx="109" cy="83" r="10.5" stroke="#1E293B" stroke-width="2.2" fill="#FFFFFF" fill-opacity="0.35"/>' +
        '<circle cx="136" cy="83" r="10.5" stroke="#1E293B" stroke-width="2.2" fill="#FFFFFF" fill-opacity="0.35"/>' +
        '<path d="M119.5 83H125.5" stroke="#1E293B" stroke-width="2.2"/>' +
        '<circle cx="109" cy="83" r="4.2" fill="#3B2314"/><circle cx="107.5" cy="81.2" r="1.4" fill="#FFFFFF"/>' +
        '<path d="M131 83C133.5 79.5 138.5 79.5 141 83" stroke="#3B2314" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path d="M113 96C116 103 128 103 131 96H113Z" fill="#E11D48"/>' +
        /* Big Thumbs-Up Hand */
        '<rect x="52" y="114" width="11" height="20" rx="5.5" fill="#FFE0C2" stroke="#F59E0B" stroke-opacity="0.25"/>' +
        '<rect x="48" y="128" width="24" height="24" rx="9" fill="#FFE0C2"/>' +
        /* Crisp Exam / Study Card on Right */
        '<g transform="rotate(8 176 152)">' +
          '<rect x="148" y="122" width="56" height="68" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>' +
          '<rect x="156" y="134" width="32" height="8" rx="3" fill="#0D8A5E"/>' +
          '<rect x="156" y="149" width="40" height="4.5" rx="2" fill="#CBD5E1"/>' +
          '<rect x="156" y="158" width="34" height="4.5" rx="2" fill="#CBD5E1"/>' +
          '<rect x="156" y="167" width="26" height="4.5" rx="2" fill="#CBD5E1"/>' +
        '</g>' +
        '<path d="M66 66L58 58M73 57L70 46M60 76L49 75" stroke="#FACC15" stroke-width="3" stroke-linecap="round"/>' +
      '</svg>';
    }

    if (scenePreset === 'explorer-globe') {
      return '<svg class="fz-prm-scene-svg" viewBox="0 0 236 196" fill="none" aria-hidden="true">' +
        /* Glowing Earth Globe + Golden Orbit Swoosh + Floating Flag Cards */
        '<circle cx="96" cy="96" r="68" fill="#60A5FA" fill-opacity="0.42"/>' +
        '<path d="M58 68C70 62 84 74 96 66C108 58 118 46 132 56C142 64 138 86 124 96C110 106 94 102 86 118C78 134 60 132 52 114Z" fill="#3B82F6" fill-opacity="0.45"/>' +
        '<ellipse cx="104" cy="102" rx="92" ry="24" transform="rotate(-18 104 102)" stroke="#FBBF24" stroke-width="3.6" fill="none"/>' +
        /* Floating Language Mini-Cards */
        '<g transform="rotate(-9 36 52)">' +
          '<rect x="14" y="34" width="44" height="32" rx="7" fill="#FFFFFF" stroke="#DBEAFE" stroke-width="1.4"/>' +
          '<circle cx="36" cy="46" r="6.5" fill="#1E3A8A"/><path d="M36 39.5V52.5M29.5 46H42.5" stroke="#DC2626" stroke-width="2.2"/>' +
          '<rect x="23" y="57" width="26" height="3.5" rx="1.7" fill="#94A3B8"/>' +
        '</g>' +
        '<g transform="rotate(8 202 64)">' +
          '<rect x="180" y="48" width="42" height="30" rx="7" fill="#FFFFFF" stroke="#DBEAFE" stroke-width="1.4"/>' +
          '<circle cx="201" cy="60" r="5.5" fill="#E11D48"/>' +
          '<rect x="189" y="70" width="24" height="3" rx="1.5" fill="#94A3B8"/>' +
        '</g>' +
        '<g transform="rotate(-6 204 114)">' +
          '<rect x="182" y="98" width="42" height="30" rx="7" fill="#FFFFFF" stroke="#FEE2E2" stroke-width="1.4"/>' +
          '<circle cx="203" cy="110" r="5.8" fill="#E11D48"/><circle cx="201" cy="109" r="2" fill="#FACC15"/>' +
          '<rect x="191" y="120" width="24" height="3" rx="1.5" fill="#94A3B8"/>' +
        '</g>' +
        /* Landmark Silhouettes (Pagoda + Torii) */
        '<path d="M22 178H52L46 168H28L22 178ZM26 166H48L43 157H31L26 166ZM35 148H39V157H35V148Z" fill="#1E3A8A" fill-opacity="0.38"/>' +
        /* Explorer Student with Golden Hoodie, Backpack & FIEZEL Book Pointing Up */
        '<path d="M84 194C86 150 106 130 136 130C166 130 184 150 188 194H84Z" fill="#FBBF24"/>' +
        '<path d="M104 134V186M168 134V186" stroke="#1E293B" stroke-width="6.5" stroke-linecap="round"/>' +
        '<rect x="127" y="110" width="18" height="18" rx="7" fill="#FDBA8C"/>' +
        '<circle cx="136" cy="84" r="29" fill="#FFE0C2"/>' +
        '<path d="M106 80C104 54 120 40 140 42C158 40 172 56 166 80C161 67 151 61 138 63C124 59 113 67 106 80Z" fill="#3B2820"/>' +
        '<circle cx="125" cy="84" r="3.6" fill="#1E293B"/><circle cx="147" cy="84" r="3.6" fill="#1E293B"/>' +
        '<path d="M128 96C131 102 141 102 144 96H128Z" fill="#E11D48"/>' +
        /* Pointing Hand */
        '<path d="M84 148L74 112" stroke="#FBBF24" stroke-width="15" stroke-linecap="round"/>' +
        '<rect x="68" y="92" width="9" height="18" rx="4.5" fill="#FFE0C2"/>' +
        '<circle cx="73" cy="108" r="8.5" fill="#FFE0C2"/>' +
        /* Royal Navy FIEZEL Book */
        '<g transform="rotate(-10 148 164)">' +
          '<rect x="126" y="140" width="42" height="50" rx="6" fill="#1E3A8A" stroke="#EFF6FF" stroke-width="1.5"/>' +
          '<path d="M141 156H153M141 156V172M141 163.5H150" stroke="#93C5FD" stroke-width="3.2" stroke-linecap="round"/>' +
        '</g>' +
      '</svg>';
    }

    if (scenePreset === 'trilingual-bubbles') {
      return '<svg class="fz-prm-scene-svg" viewBox="0 0 230 190" fill="none" aria-hidden="true">' +
        '<circle cx="118" cy="108" r="62" fill="#60A5FA" fill-opacity="0.5"/>' +
        '<ellipse cx="118" cy="108" rx="30" ry="62" stroke="#EFF6FF" stroke-opacity="0.7" stroke-width="1.5"/>' +
        '<path d="M56 108H180" stroke="#EFF6FF" stroke-opacity="0.7" stroke-width="1.5"/>' +
        /* Hello! Bubble */
        '<g transform="rotate(-7 64 46)">' +
          '<rect x="22" y="26" width="82" height="36" rx="11" fill="#3B82F6"/>' +
          '<path d="M76 62L84 72L88 62Z" fill="#3B82F6"/>' +
          '<text x="63" y="49" text-anchor="middle" fill="#FFFFFF" font-family="Plus Jakarta Sans,sans-serif" font-size="14" font-weight="800">Hello!</text>' +
        '</g>' +
        /* Konnichiwa Bubble */
        '<g transform="rotate(6 174 48)">' +
          '<rect x="130" y="28" width="88" height="34" rx="11" fill="#FB7185"/>' +
          '<path d="M148 62L142 71L156 62Z" fill="#FB7185"/>' +
          '<text x="174" y="49" text-anchor="middle" fill="#FFFFFF" font-family="Plus Jakarta Sans,sans-serif" font-size="11.5" font-weight="800">こんにちは!</text>' +
        '</g>' +
        /* Ni Hao Bubble */
        '<g transform="rotate(5 178 116)">' +
          '<rect x="140" y="98" width="76" height="34" rx="11" fill="#FBBF24"/>' +
          '<path d="M154 132L148 141L162 132Z" fill="#FBBF24"/>' +
          '<text x="178" y="119" text-anchor="middle" fill="#FFFFFF" font-family="Plus Jakarta Sans,sans-serif" font-size="13.5" font-weight="800">你好!</text>' +
        '</g>' +
      '</svg>';
    }

    /* Default: scholar-laptop (Refs #2, #3, #4, #5, #8) */
    var hoodieFill = (tplId === 'smart-violet-quad') ? '#6D28D9' : '#FBBF24';
    var hoodieShade = (tplId === 'smart-violet-quad') ? '#4C1D95' : '#D97706';
    var wearGlasses = (tplId === 'indigo-study-smart' || tplId === 'obsidian-gold-vip');
    var showLangBubbles = (tplId === 'trilingual-sky-hello' || tplId === 'smart-violet-quad' || tplId === 'adaptive-mastery-navy');

    return '<svg class="fz-prm-scene-svg" viewBox="0 0 236 196" fill="none" aria-hidden="true">' +
      (showLangBubbles
        ? /* Floating 3-Language Speech Bubbles */
          '<g transform="rotate(-8 48 44)">' +
            '<rect x="12" y="26" width="68" height="28" rx="9" fill="#3B82F6"/>' +
            '<text x="46" y="44" text-anchor="middle" fill="#FFFFFF" font-family="Plus Jakarta Sans,sans-serif" font-size="11.5" font-weight="800">Hello!</text>' +
          '</g>' +
          '<g transform="rotate(7 196 42)">' +
            '<rect x="158" y="24" width="72" height="26" rx="9" fill="#FB7185"/>' +
            '<text x="194" y="41" text-anchor="middle" fill="#FFFFFF" font-family="Plus Jakarta Sans,sans-serif" font-size="9.5" font-weight="800">こんにちは!</text>' +
          '</g>' +
          '<g transform="rotate(6 200 94)">' +
            '<rect x="168" y="78" width="60" height="26" rx="9" fill="#F59E0B"/>' +
            '<text x="198" y="95" text-anchor="middle" fill="#FFFFFF" font-family="Plus Jakarta Sans,sans-serif" font-size="11" font-weight="800">你好!</text>' +
          '</g>'
        : /* Floating Checklist Card + Graduation Mortarboard Accent */
          '<g transform="rotate(-8 44 58)">' +
            '<rect x="18" y="30" width="48" height="56" rx="8" fill="#FFFFFF" stroke="#E0E7FF" stroke-width="1.5"/>' +
            '<rect x="34" y="25" width="16" height="8" rx="2" fill="#FACC15"/>' +
            '<circle cx="29" cy="45" r="4" fill="#7C3AED"/><rect x="37" y="43" width="20" height="3.5" rx="1.7" fill="#CBD5E1"/>' +
            '<circle cx="29" cy="58" r="4" fill="#7C3AED"/><rect x="37" y="56" width="18" height="3.5" rx="1.7" fill="#CBD5E1"/>' +
            '<circle cx="29" cy="71" r="4" fill="#7C3AED"/><rect x="37" y="69" width="16" height="3.5" rx="1.7" fill="#CBD5E1"/>' +
          '</g>' +
          '<g transform="rotate(14 198 40)">' +
            '<path d="M198 24L178 33L198 42L218 33L198 24Z" fill="#1E293B"/>' +
            '<path d="M186 37V45C186 48 192 50 198 50C204 50 210 48 210 45V37" fill="#334155"/>' +
            '<path d="M215 35V46" stroke="#FACC15" stroke-width="2" stroke-linecap="round"/>' +
          '</g>') +
      /* Student Hoodie Torso */
      '<path d="M74 184C78 140 98 120 130 120C162 120 182 140 186 184H74Z" fill="' + hoodieFill + '"/>' +
      '<path d="M104 122C114 132 146 132 156 122" stroke="' + hoodieShade + '" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M120 130V152M140 130V152" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/>' +
      /* Neck, Face & Fluffy Hair */
      '<rect x="121" y="102" width="18" height="17" rx="7" fill="#FDBA8C"/>' +
      '<circle cx="130" cy="77" r="29" fill="#FFE0C2"/>' +
      '<path d="M99 74C96 47 113 33 134 35C154 33 168 49 162 74C157 60 146 54 133 56C119 52 107 60 99 74Z" fill="#4A2E1B"/>' +
      (wearGlasses
        ? '<circle cx="118" cy="78" r="9.5" stroke="#1E293B" stroke-width="2" fill="#FFFFFF" fill-opacity="0.3"/>' +
          '<circle cx="143" cy="78" r="9.5" stroke="#1E293B" stroke-width="2" fill="#FFFFFF" fill-opacity="0.3"/>' +
          '<path d="M127.5 78H133.5" stroke="#1E293B" stroke-width="2"/>'
        : '') +
      '<circle cx="118" cy="78" r="3.6" fill="#291810"/><circle cx="116.8" cy="76.6" r="1.2" fill="#FFFFFF"/>' +
      '<circle cx="143" cy="78" r="3.6" fill="#291810"/><circle cx="141.8" cy="76.6" r="1.2" fill="#FFFFFF"/>' +
      '<path d="M122 90C125 96.5 135 96.5 138 90H122Z" fill="#E11D48"/>' +
      /* Raised Hand Holding Stylus Pen */
      '<circle cx="88" cy="112" r="9" fill="#FFE0C2"/>' +
      '<path d="M78 96L96 122" stroke="#1E293B" stroke-width="3.2" stroke-linecap="round"/>' +
      /* Stacked Books + Sleek Silver Laptop with F Emblem */
      '<rect x="18" y="166" width="44" height="10" rx="3" fill="#2563EB"/>' +
      '<rect x="16" y="176" width="48" height="11" rx="3" fill="#F59E0B"/>' +
      '<path d="M56 132H144L154 186H66L56 132Z" fill="#CBD5E1" stroke="#94A3B8" stroke-width="1.4" stroke-linejoin="round"/>' +
      '<circle cx="105" cy="159" r="8" fill="#F8FAFC" fill-opacity="0.85"/>' +
      '<path d="M102 155H109M102 155V164M102 159.5H107.5" stroke="#64748B" stroke-width="2" stroke-linecap="round"/>' +
      '<rect x="48" y="185" width="122" height="5" rx="2.5" fill="#94A3B8"/>' +
      /* Study Mug on Right */
      '<rect x="186" y="162" width="24" height="26" rx="5" fill="#FFFDF7" stroke="#CBD5E1" stroke-width="1.4"/>' +
      '<path d="M210 168H215C217.5 168 219 170 219 172.5C219 175 217.5 177 215 177H210" stroke="#CBD5E1" stroke-width="2"/>' +
    '</svg>';
  }

  function brushUnderlineSvg() {
    return '<svg class="fz-prm-brush-svg" viewBox="0 0 180 12" preserveAspectRatio="none" aria-hidden="true">' +
      '<path d="M3 8.5C46 3.2 118 2.4 177 6.8" stroke="#FBBF24" stroke-width="4.2" stroke-linecap="round" fill="none"/>' +
    '</svg>';
  }

  function burstRaysSvg(cls) {
    return '<svg class="' + cls + '" viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">' +
      '<path d="M4 10L11 3M7 15L18 10M8 20L19 18" stroke="#FBBF24" stroke-width="2.6" stroke-linecap="round"/>' +
    '</svg>';
  }

  /* ==========================================================================
     CARD MARKUP RENDERER (SHARED 1:1 BY PWA HOME & OWNER STUDIO)
     ========================================================================== */
  function extractTitleParts(p) {
    var hl = String(p.titleHighlight || '').trim();
    var rawTitle = String(p.title || '').trim();
    if (!hl) {
      var bracketMatch = rawTitle.match(/^(.*?)\[([^\]]+)\](.*)$/);
      if (bracketMatch) {
        return {
          before: bracketMatch[1].trim(),
          highlight: bracketMatch[2].trim(),
          after: bracketMatch[3].trim()
        };
      }
      return { before: rawTitle, highlight: '', after: '' };
    }
    var lowerTitle = rawTitle.toLowerCase();
    var lowerHl = hl.toLowerCase();
    var foundIdx = lowerTitle.lastIndexOf(lowerHl);
    if (foundIdx >= 0) {
      return {
        before: rawTitle.slice(0, foundIdx).trim(),
        highlight: rawTitle.slice(foundIdx, foundIdx + hl.length),
        after: rawTitle.slice(foundIdx + hl.length).trim()
      };
    }
    return { before: rawTitle, highlight: hl, after: '' };
  }

  function renderPromoCardMarkup(promo) {
    var p = normalizePromo(promo);
    if (!p) return '';
    var isDark = p.tplId === 'obsidian-gold-vip';

    /* Mode 3: Full Uploaded Panoramic Banner Image (16:6 / Edge-to-Edge Poster) */
    if (p.layoutMode === 'full-banner-image' && p.imageDataUrl) {
      return '<div class="fz-promo-card is-full-banner" data-testid="home-promo-card" data-tpl="' + escHtml(p.tplId) + '" data-layout="full-banner-image" role="button" tabindex="0" onclick="window.FiezelHomePromo&&window.FiezelHomePromo.activateCurrentPromo(event)" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();window.FiezelHomePromo&&window.FiezelHomePromo.activateCurrentPromo(event)}">' +
        '<div class="fz-promo-full-bezel">' +
          '<img class="fz-promo-full-img" src="' + escHtml(p.imageDataUrl) + '" alt="' + escHtml(p.imageAlt) + '" decoding="async">' +
        '</div>' +
      '</div>';
    }

    /* Header row: Brand Lockup +/or 3D Callout Speech-Ribbon */
    var headerParts = '';
    if (p.showBrandLockup) {
      headerParts += brandLockupSvg(isDark);
    }
    if (p.badge && p.ribbonStyle !== 'none') {
      headerParts += '<span class="fz-promo-badge is-rib-' + escHtml(p.ribbonStyle) + '">' +
        ribbonIconSvg(p.ribbonIcon) +
        '<span class="fz-promo-badge-txt">' + escHtml(p.badge) + '</span>' +
      '</span>';
    }

    /* Two-Tone Headline + Climax Highlight */
    var tParts = extractTitleParts(p);
    var hlHtml = '';
    if (tParts.highlight) {
      hlHtml = ' <span class="fz-prm-hl is-hl-' + escHtml(p.highlightStyle) + '">' +
        '<span class="fz-prm-hl-txt">' + escHtml(tParts.highlight) + '</span>' +
        (p.highlightStyle === 'brush-underline' ? brushUnderlineSvg() : '') +
      '</span>';
    }
    var titleHtml = '<h3 class="fz-promo-title">' +
      (tParts.before ? '<span>' + escHtml(tParts.before) + '</span>' : '') +
      hlHtml +
      (tParts.after ? ' <span>' + escHtml(tParts.after) + '</span>' : '') +
      (p.showSparkles ? burstRaysSvg('fz-prm-burst-title') : '') +
    '</h3>';

    /* Feature / Value Chip Row (0-4 items) */
    var chipsHtml = '';
    if (p.chipStyle !== 'none' && p.chips.length > 0 && p.layoutMode !== 'compact-strip') {
      chipsHtml = '<div class="fz-prm-chips is-chips-' + escHtml(p.chipStyle) + ' is-count-' + p.chips.length + '">' +
        p.chips.map(function (ch) {
          return '<span class="fz-prm-chip">' +
            '<span class="fz-prm-chip-ico">' + chipIconSvg(ch.icon) + '</span>' +
            '<span class="fz-prm-chip-lbl">' + escHtml(ch.label) + '</span>' +
          '</span>';
        }).join('') +
      '</div>';
    }

    /* Right Visual Stage: Custom Uploaded Photo/Cutout OR Rich Vector Scene Character */
    var scaleCss = (p.imageScale / 100).toFixed(2);
    var tx = p.imageOffsetX || 0;
    var ty = p.imageOffsetY || 0;
    var visualHtml = '';
    if (p.imageDataUrl) {
      visualHtml = '<div class="fz-promo-visual has-custom-img" data-frame="' + escHtml(p.photoFrame) + '">' +
        (p.scenePreset !== 'none' && p.photoFrame === 'cutout-float'
          ? '<div class="fz-prm-scene-underlay">' + sceneIllustrationSvg('trilingual-bubbles', p.tplId) + '</div>'
          : '') +
        '<img src="' + escHtml(p.imageDataUrl) + '" alt="' + escHtml(p.imageAlt) + '" decoding="async" style="transform:translate(' + tx + 'px,' + ty + 'px) scale(' + scaleCss + ');">' +
      '</div>';
    } else if (p.scenePreset !== 'none') {
      visualHtml = '<div class="fz-promo-visual is-vector-scene" data-scene="' + escHtml(p.scenePreset) + '">' +
        sceneIllustrationSvg(p.scenePreset, p.tplId) +
      '</div>';
    }

    return '<div class="fz-promo-card is-layout-' + escHtml(p.layoutMode) + '" data-testid="home-promo-card" data-tpl="' + escHtml(p.tplId) + '" data-cta-style="' + escHtml(p.ctaStyle) + '" role="button" tabindex="0" onclick="window.FiezelHomePromo&&window.FiezelHomePromo.activateCurrentPromo(event)" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();window.FiezelHomePromo&&window.FiezelHomePromo.activateCurrentPromo(event)}">' +
      templateArtworkSvg(p.tplId) +
      '<div class="fz-promo-copy">' +
        (headerParts ? '<div class="fz-prm-head-row">' + headerParts + '</div>' : '') +
        titleHtml +
        (p.subtitle ? '<p class="fz-promo-sub">' + escHtml(p.subtitle) + '</p>' : '') +
        chipsHtml +
        '<div class="fz-prm-cta-wrap">' +
          (p.showSparkles ? burstRaysSvg('fz-prm-burst-cta') : '') +
          '<span class="fz-promo-cta"><span>' + escHtml(p.ctaLabel) + '</span><i aria-hidden="true">→</i></span>' +
        '</div>' +
      '</div>' +
      visualHtml +
    '</div>';
  }

  function activeLearnerCourse() {
    try {
      if (root && typeof root.activeTargetLang === 'function') {
        var c = String(root.activeTargetLang() || '').trim();
        if (c) return c;
      }
      if (root && root.localStorage) {
        var stored = String(root.localStorage.getItem('fz_target_course') || '').trim();
        if (stored) return stored;
      }
    } catch (_) {}
    return 'en';
  }

  function matchesLearnerCourse(p) {
    if (!p || !p.targetCourse || p.targetCourse === 'all') return true;
    return p.targetCourse === activeLearnerCourse();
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

  function slotMarkup(explicitPromo) {
    var p = explicitPromo !== undefined ? normalizePromo(explicitPromo) : readCachedActivePromo();
    if (!p || (explicitPromo === undefined && !matchesLearnerCourse(p))) {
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
    if (!p || !matchesLearnerCourse(p)) {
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

    var fullTitle = p.title + (p.titleHighlight ? ' ' + p.titleHighlight : '');
    var modalChipsHtml = (p.chips && p.chips.length)
      ? '<div class="fz-prm-chips is-chips-elevated-cards" style="margin-top:4px;">' +
          p.chips.map(function (ch) {
            return '<span class="fz-prm-chip"><span class="fz-prm-chip-ico">' + chipIconSvg(ch.icon) + '</span><span class="fz-prm-chip-lbl">' + escHtml(ch.label) + '</span></span>';
          }).join('') +
        '</div>'
      : '';

    scrim.innerHTML =
      '<div class="fz-promo-modal-sheet" data-tpl="' + escHtml(p.tplId) + '" role="dialog" aria-modal="true">' +
        '<button type="button" class="fz-promo-modal-close" aria-label="' + escHtml(closeLabel) + '">×</button>' +
        (p.imageDataUrl
          ? '<div class="fz-promo-modal-hero"><img src="' + escHtml(p.imageDataUrl) + '" alt="' + escHtml(p.imageAlt) + '"></div>'
          : '') +
        (p.badge ? '<span class="fz-promo-badge is-rib-gold-speech">' + ribbonIconSvg(p.ribbonIcon) + '<span>' + escHtml(p.badge) + '</span></span>' : '') +
        '<h2 class="fz-promo-modal-title">' + escHtml(fullTitle) + '</h2>' +
        (p.subtitle ? '<p class="fz-promo-modal-lead">' + escHtml(p.subtitle) + '</p>' : '') +
        modalChipsHtml +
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
    VALID_LAYOUT_MODES: VALID_LAYOUT_MODES,
    VALID_RIBBON_STYLES: VALID_RIBBON_STYLES,
    VALID_RIBBON_ICONS: VALID_RIBBON_ICONS,
    VALID_HIGHLIGHT_STYLES: VALID_HIGHLIGHT_STYLES,
    VALID_CHIP_STYLES: VALID_CHIP_STYLES,
    VALID_CHIP_ICONS: VALID_CHIP_ICONS,
    VALID_SCENE_PRESETS: VALID_SCENE_PRESETS,
    VALID_CTA_STYLES: VALID_CTA_STYLES,
    VALID_FRAMES: VALID_FRAMES,
    normalizePromo: normalizePromo,
    chipIconSvg: chipIconSvg,
    ribbonIconSvg: ribbonIconSvg,
    sceneIllustrationSvg: sceneIllustrationSvg,
    templateArtworkSvg: templateArtworkSvg,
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
