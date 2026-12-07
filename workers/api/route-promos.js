/**
 * workers/api/route-promos.js — SLOT 21: Studio & Papan Informasi Promosi Beranda v2 (Owner-Controlled).
 *
 * Rute:
 *   GET  /api/promos/active — Endpoint publik ringan (baca KV ter-cache edge 60 dtk) untuk PWA murid.
 *                             Mengembalikan MAKSIMAL 1 kartu promosi aktif (atau `activePromo: null` bila OFF / di luar jadwal).
 *   GET  /api/owner/promos  — Pustaka kampanye + katalog template/ikon/preset Studio Papan Informasi di Dashboard Owner.
 *   POST /api/owner/promos  — Simpan/edit (`upsert`), duplikat (`duplicate`), aktifkan/matikan (`activate` / `master_toggle`),
 *                             dan hapus (`delete`) kampanye lengkap dengan validasi magic-byte biner `.jpg` (`FFD8FF`) & `.png` (`89504E47`).
 */

import { jsonResponse, jsonError, badRequest, ERR } from './errors.js';
import { readJsonFromCtx } from './mw-guard.js';
import { roleGate } from './auth/gate.js';
import { ownerGate } from './cron-status.js';

export const PROMOS_PUBLIC_ACTIVE_PATH = '/api/promos/active';
export const PROMOS_OWNER_PATH = '/api/owner/promos';
export const PROMOS_KV_KEY = 'cfg:home_promos_v1';

const KV_EDGE_CACHE_TTL_S = 60;
const MAX_PROMO_CAMPAIGNS = 20;
const MAX_IMAGE_DATA_URL_CHARS = 720000; // ~520 KB biner tajam Retina (mendukung cutout PNG & full banner 1280px)

export const PROMO_TEMPLATES = Object.freeze([
  // 8 Signature Reference Series
  'pte-emerald-global',
  'indigo-study-smart',
  'lavender-productive',
  'trilingual-sky-hello',
  'smart-violet-quad',
  'horizon-world-explorer',
  'world-orbit-gold',
  'adaptive-mastery-navy',
  // 6 Legacy / Classic Series (backward-compatible)
  'sunburst-fiesta',
  'mint-carnival',
  'berry-pop',
  'royal-sky',
  'lavender-spark',
  'obsidian-gold-vip'
]);

export const PROMO_LAYOUT_MODES = Object.freeze([
  'editorial-split',
  'compact-strip',
  'full-banner-image'
]);

export const PROMO_RIBBON_STYLES = Object.freeze([
  'gold-speech',
  'glass-pill',
  'accent-tag',
  'none'
]);

export const PROMO_RIBBON_ICONS = Object.freeze([
  'megaphone',
  'lightbulb',
  'sparkle',
  'trophy',
  'plane',
  'globe',
  'none'
]);

export const PROMO_HIGHLIGHT_STYLES = Object.freeze([
  'tilted-accent',
  'gold-pill',
  'brush-underline',
  'plain'
]);

export const PROMO_CHIP_STYLES = Object.freeze([
  'elevated-cards',
  'divider-strip',
  'none'
]);

export const PROMO_CHIP_ICONS = Object.freeze([
  'flag-en',
  'flag-ja',
  'flag-zh',
  'target',
  'chart',
  'calendar',
  'checklist',
  'bulb',
  'brain',
  'book',
  'headset',
  'star',
  'devices',
  'grad',
  'globe',
  'mic'
]);

export const PROMO_SCENE_PRESETS = Object.freeze([
  'scholar-laptop',
  'explorer-globe',
  'achiever-thumb',
  'trilingual-bubbles',
  'none'
]);

export const PROMO_CTA_STYLES = Object.freeze([
  'auto-theme',
  'emerald-3d',
  'indigo-gloss',
  'navy-editorial',
  'amber-gold',
  'obsidian-dark'
]);

export const PROMO_TARGET_COURSES = Object.freeze([
  'all',
  'en',
  'ja',
  'zh'
]);

export const PROMO_PHOTO_FRAMES = Object.freeze([
  'cutout-float',
  'polaroid-tilt',
  'glass-medallion',
  'split-banner',
  'full-bleed'
]);

export const PROMO_ACTION_TYPES = Object.freeze([
  'internal',
  'external',
  'modal'
]);

export const PROMO_INTERNAL_VIEWS = Object.freeze([
  'home',
  'chat',
  'classroom',
  'scholarships',
  'latihan',
  'vocab',
  'grammar',
  'listening',
  'speaking',
  'reading',
  'writing',
  'kana',
  'story',
  'pte',
  'progress',
  'online'
]);

async function authorizeOwner(ctx) {
  const secretGate = await ownerGate(ctx);
  if (!secretGate) return null;
  const gate = await roleGate(ctx);
  if (gate && gate.ok && gate.role === 'owner') return null;
  return secretGate;
}

function cleanText(raw, maxLen = 120) {
  return String(raw == null ? '' : raw)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function cleanMultilineText(raw, maxLen = 600) {
  return String(raw == null ? '' : raw)
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim()
    .slice(0, maxLen);
}

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function sanitizeChips(rawChips) {
  if (!Array.isArray(rawChips)) return [];
  const out = [];
  for (let i = 0; i < rawChips.length && out.length < 4; i++) {
    const c = rawChips[i];
    if (!c || typeof c !== 'object') continue;
    const label = cleanText(c.label, 34);
    if (!label) continue;
    const icon = PROMO_CHIP_ICONS.includes(c.icon) ? c.icon : 'star';
    out.push({ icon, label });
  }
  return out;
}

export function validateSafeHttpsUrl(rawUrl) {
  const s = String(rawUrl == null ? '' : rawUrl).trim();
  if (!s) return { ok: true, url: '' };
  if (s.length > 500) return { ok: false, reason: 'url_too_long' };
  let parsed = null;
  try {
    parsed = new URL(s);
  } catch {
    return { ok: false, reason: 'invalid_url' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'https_required' };
  }
  return { ok: true, url: parsed.toString() };
}

/**
 * Validasi ketat Data URL foto `.jpg`/`.jpeg` atau `.png` termasuk verifikasi
 * header magic-bytes biner sesudah base64 decode. Menolak keras SVG/HTML/skrip.
 */
export function validatePromoImageDataUrl(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return { ok: true, dataUrl: '', mime: '' };
  if (s.length > MAX_IMAGE_DATA_URL_CHARS) {
    return { ok: false, reason: 'image_too_large' };
  }
  const m = s.match(/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!m) {
    return { ok: false, reason: 'unsupported_image_format' };
  }
  const kind = m[1];
  const b64Clean = m[2].replace(/\s+/g, '');
  if (b64Clean.length < 16 || b64Clean.length % 4 !== 0) {
    return { ok: false, reason: 'corrupt_base64' };
  }
  let headBin = '';
  try {
    headBin = atob(b64Clean.slice(0, 24));
  } catch {
    return { ok: false, reason: 'corrupt_base64' };
  }
  const b = Array.from(headBin, (ch) => ch.charCodeAt(0));
  if (kind === 'jpeg') {
    if (!(b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)) {
      return { ok: false, reason: 'invalid_jpeg_magic' };
    }
  } else if (kind === 'png') {
    const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (b.length < 8 || !pngMagic.every((v, idx) => b[idx] === v)) {
      return { ok: false, reason: 'invalid_png_magic' };
    }
  }
  return {
    ok: true,
    dataUrl: `data:image/${kind};base64,${b64Clean}`,
    mime: `image/${kind}`
  };
}

function parseOptionalEpoch(raw) {
  if (raw == null || raw === '') return null;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return Math.floor(raw);
  const s = String(raw).trim();
  if (!s) return null;
  if (/^\d{10,15}$/.test(s)) return Number(s);
  const ms = Date.parse(s);
  return Number.isFinite(ms) && ms > 0 ? ms : null;
}

function normalizeStoredStore(raw) {
  const base = raw && typeof raw === 'object' ? raw : {};
  const items = Array.isArray(base.items) ? base.items.slice(0, MAX_PROMO_CAMPAIGNS) : [];
  return {
    schema: 'fiezel-home-promos-v2',
    masterEnabled: base.masterEnabled !== false,
    updatedAt: Number(base.updatedAt) || 0,
    items
  };
}

async function readPromoStore(env, useCache = false) {
  const kv = env && env.CFG;
  if (!kv || typeof kv.get !== 'function') {
    return { bound: false, store: normalizeStoredStore(null) };
  }
  try {
    const raw = useCache
      ? await kv.get(PROMOS_KV_KEY, { type: 'json', cacheTtl: KV_EDGE_CACHE_TTL_S })
      : await kv.get(PROMOS_KV_KEY, { type: 'json' });
    return { bound: true, store: normalizeStoredStore(raw) };
  } catch {
    return { bound: true, store: normalizeStoredStore(null) };
  }
}

async function writePromoStore(env, store) {
  const kv = env && env.CFG;
  if (!kv || typeof kv.put !== 'function') {
    return { ok: false, reason: 'kv_unbound' };
  }
  await kv.put(PROMOS_KV_KEY, JSON.stringify(store));
  return { ok: true };
}

function projectPublicPromoItem(item, storeUpdatedAt = 0) {
  const tplId = PROMO_TEMPLATES.includes(item.tplId) ? item.tplId : 'horizon-world-explorer';
  return {
    id: String(item.id || ''),
    tplId,
    layoutMode: PROMO_LAYOUT_MODES.includes(item.layoutMode) ? item.layoutMode : 'editorial-split',
    showBrandLockup: item.showBrandLockup === true,
    ribbonStyle: PROMO_RIBBON_STYLES.includes(item.ribbonStyle) ? item.ribbonStyle : 'gold-speech',
    ribbonIcon: PROMO_RIBBON_ICONS.includes(item.ribbonIcon) ? item.ribbonIcon : 'megaphone',
    badge: cleanText(item.badge, 44),
    title: cleanText(item.title, 84),
    titleHighlight: cleanText(item.titleHighlight, 42),
    highlightStyle: PROMO_HIGHLIGHT_STYLES.includes(item.highlightStyle) ? item.highlightStyle : 'brush-underline',
    subtitle: cleanText(item.subtitle, 140),
    chipStyle: PROMO_CHIP_STYLES.includes(item.chipStyle) ? item.chipStyle : 'elevated-cards',
    chips: sanitizeChips(item.chips),
    scenePreset: PROMO_SCENE_PRESETS.includes(item.scenePreset) ? item.scenePreset : 'explorer-globe',
    photoFrame: PROMO_PHOTO_FRAMES.includes(item.photoFrame) ? item.photoFrame : 'cutout-float',
    ctaLabel: cleanText(item.ctaLabel, 32) || 'Mulai Sekarang',
    ctaStyle: PROMO_CTA_STYLES.includes(item.ctaStyle) ? item.ctaStyle : 'auto-theme',
    showSparkles: item.showSparkles !== false,
    targetCourse: PROMO_TARGET_COURSES.includes(item.targetCourse) ? item.targetCourse : 'all',
    imageDataUrl: typeof item.imageDataUrl === 'string' ? item.imageDataUrl : '',
    imageAlt: cleanText(item.imageAlt || item.title, 84),
    imageScale: clampInt(item.imageScale, 70, 150, 100),
    imageOffsetX: clampInt(item.imageOffsetX, -40, 40, 0),
    imageOffsetY: clampInt(item.imageOffsetY, -40, 40, 0),
    actionType: PROMO_ACTION_TYPES.includes(item.actionType) ? item.actionType : 'internal',
    internalView: PROMO_INTERNAL_VIEWS.includes(item.internalView) ? item.internalView : 'scholarships',
    externalUrl: typeof item.externalUrl === 'string' ? item.externalUrl : '',
    modalBody: cleanMultilineText(item.modalBody, 600),
    modalFollowType: item.modalFollowType === 'external' ? 'external' : 'internal',
    modalCtaLabel: cleanText(item.modalCtaLabel || item.ctaLabel, 32) || 'Buka Sekarang',
    startsAt: item.startsAt || null,
    endsAt: item.endsAt || null,
    updatedAt: Number(item.updatedAt || storeUpdatedAt || 0)
  };
}

export function pickSingleActivePromo(store, nowMs = Date.now()) {
  if (!store || store.masterEnabled === false || !Array.isArray(store.items)) return null;
  for (const item of store.items) {
    if (!item || item.active !== true) continue;
    if (item.startsAt && Number(item.startsAt) > nowMs) continue;
    if (item.endsAt && Number(item.endsAt) < nowMs) continue;
    return projectPublicPromoItem(item, store.updatedAt);
  }
  return null;
}

export async function routePromosActive(ctx) {
  const nowMs = Number(ctx.now) || Date.now();
  const { store } = await readPromoStore(ctx.env, true);
  const activePromo = pickSingleActivePromo(store, nowMs);
  return jsonResponse(
    {
      ok: true,
      activePromo,
      updatedAt: store.updatedAt || 0
    },
    {
      headers: {
        ...ctx.corsHeaders,
        'cache-control': 'no-store'
      }
    }
  );
}

export async function routeOwnerPromosGet(ctx) {
  const denied = await authorizeOwner(ctx);
  if (denied) return denied;
  const nowMs = Number(ctx.now) || Date.now();
  const { bound, store } = await readPromoStore(ctx.env, false);
  return jsonResponse(
    {
      ok: true,
      kvBound: bound,
      masterEnabled: store.masterEnabled !== false,
      updatedAt: store.updatedAt || 0,
      activePromoId: (pickSingleActivePromo(store, nowMs) || {}).id || null,
      items: store.items,
      templates: PROMO_TEMPLATES,
      layoutModes: PROMO_LAYOUT_MODES,
      ribbonStyles: PROMO_RIBBON_STYLES,
      ribbonIcons: PROMO_RIBBON_ICONS,
      highlightStyles: PROMO_HIGHLIGHT_STYLES,
      chipStyles: PROMO_CHIP_STYLES,
      chipIcons: PROMO_CHIP_ICONS,
      scenePresets: PROMO_SCENE_PRESETS,
      ctaStyles: PROMO_CTA_STYLES,
      targetCourses: PROMO_TARGET_COURSES,
      photoFrames: PROMO_PHOTO_FRAMES,
      internalViews: PROMO_INTERNAL_VIEWS
    },
    { headers: ctx.corsHeaders }
  );
}

export async function routeOwnerPromosPost(ctx) {
  const denied = await authorizeOwner(ctx);
  if (denied) return denied;

  const parsed = await readJsonFromCtx(ctx);
  if (!parsed.ok) return parsed.response;
  const body = parsed.value || {};
  const mode = String(body.mode || body.action || 'upsert').trim();
  const nowMs = Number(ctx.now) || Date.now();

  const { bound, store } = await readPromoStore(ctx.env, false);
  if (!bound) {
    return jsonError(503, ERR.SERVICE_UNAVAILABLE || 'kv_unavailable', { reason: 'kv_unbound' }, { headers: ctx.corsHeaders });
  }

  if (mode === 'master_toggle') {
    store.masterEnabled = Boolean(body.enabled);
    store.updatedAt = nowMs;
    await writePromoStore(ctx.env, store);
    return jsonResponse({
      ok: true,
      masterEnabled: store.masterEnabled,
      activePromo: pickSingleActivePromo(store, nowMs),
      items: store.items
    }, { headers: ctx.corsHeaders });
  }

  if (mode === 'activate') {
    const id = cleanText(body.id, 64);
    const turnOn = Boolean(body.active);
    if (id === '__all_off__') {
      store.masterEnabled = false;
      store.items = store.items.map((it) => Object.assign({}, it, { active: false }));
    } else {
      const exists = store.items.some((it) => it && it.id === id);
      if (!exists) return badRequest('promo_not_found', { headers: ctx.corsHeaders });
      if (turnOn) store.masterEnabled = true;
      store.items = store.items.map((it) => {
        if (!it) return it;
        if (it.id === id) return Object.assign({}, it, { active: turnOn, updatedAt: nowMs });
        return turnOn ? Object.assign({}, it, { active: false }) : it;
      });
    }
    store.updatedAt = nowMs;
    await writePromoStore(ctx.env, store);
    return jsonResponse({
      ok: true,
      masterEnabled: store.masterEnabled,
      activePromo: pickSingleActivePromo(store, nowMs),
      items: store.items
    }, { headers: ctx.corsHeaders });
  }

  if (mode === 'duplicate') {
    const srcId = cleanText(body.id, 64);
    const src = store.items.find((it) => it && it.id === srcId);
    if (!src) return badRequest('promo_not_found', { headers: ctx.corsHeaders });
    if (store.items.length >= MAX_PROMO_CAMPAIGNS) {
      return badRequest('promo_limit_reached', { headers: ctx.corsHeaders });
    }
    const newId = 'prm-' + nowMs.toString(36) + '-' + Math.random().toString(36).slice(2, 6);
    const copy = Object.assign({}, src, {
      id: newId,
      title: cleanText((src.title || 'Kampanye') + ' (Salinan)', 84),
      active: false,
      createdAt: nowMs,
      updatedAt: nowMs
    });
    store.items.unshift(copy);
    store.updatedAt = nowMs;
    await writePromoStore(ctx.env, store);
    return jsonResponse({
      ok: true,
      item: copy,
      masterEnabled: store.masterEnabled,
      activePromo: pickSingleActivePromo(store, nowMs),
      items: store.items
    }, { headers: ctx.corsHeaders });
  }

  if (mode === 'delete') {
    const id = cleanText(body.id, 64);
    if (!id) return badRequest('missing_promo_id', { headers: ctx.corsHeaders });
    const before = store.items.length;
    store.items = store.items.filter((it) => it && it.id !== id);
    if (store.items.length === before) return badRequest('promo_not_found', { headers: ctx.corsHeaders });
    store.updatedAt = nowMs;
    await writePromoStore(ctx.env, store);
    return jsonResponse({
      ok: true,
      masterEnabled: store.masterEnabled,
      activePromo: pickSingleActivePromo(store, nowMs),
      items: store.items
    }, { headers: ctx.corsHeaders });
  }

  if (mode === 'upsert') {
    const rawPromo = (body.promo && typeof body.promo === 'object') ? body.promo : body;
    const layoutMode = PROMO_LAYOUT_MODES.includes(rawPromo.layoutMode) ? rawPromo.layoutMode : 'editorial-split';
    const title = cleanText(rawPromo.title, 84);
    if (!title) {
      return badRequest('missing_promo_title', { headers: ctx.corsHeaders });
    }
    const tplId = PROMO_TEMPLATES.includes(rawPromo.tplId) ? rawPromo.tplId : 'horizon-world-explorer';
    const ribbonStyle = PROMO_RIBBON_STYLES.includes(rawPromo.ribbonStyle) ? rawPromo.ribbonStyle : 'gold-speech';
    const ribbonIcon = PROMO_RIBBON_ICONS.includes(rawPromo.ribbonIcon) ? rawPromo.ribbonIcon : 'megaphone';
    const highlightStyle = PROMO_HIGHLIGHT_STYLES.includes(rawPromo.highlightStyle) ? rawPromo.highlightStyle : 'brush-underline';
    const chipStyle = PROMO_CHIP_STYLES.includes(rawPromo.chipStyle) ? rawPromo.chipStyle : 'elevated-cards';
    const chips = sanitizeChips(rawPromo.chips);
    const scenePreset = PROMO_SCENE_PRESETS.includes(rawPromo.scenePreset) ? rawPromo.scenePreset : 'explorer-globe';
    const ctaStyle = PROMO_CTA_STYLES.includes(rawPromo.ctaStyle) ? rawPromo.ctaStyle : 'auto-theme';
    const targetCourse = PROMO_TARGET_COURSES.includes(rawPromo.targetCourse) ? rawPromo.targetCourse : 'all';
    const photoFrame = PROMO_PHOTO_FRAMES.includes(rawPromo.photoFrame) ? rawPromo.photoFrame : 'cutout-float';
    const actionType = PROMO_ACTION_TYPES.includes(rawPromo.actionType) ? rawPromo.actionType : 'internal';
    const internalView = PROMO_INTERNAL_VIEWS.includes(rawPromo.internalView) ? rawPromo.internalView : 'scholarships';

    const urlCheck = validateSafeHttpsUrl(rawPromo.externalUrl);
    if (!urlCheck.ok) {
      return badRequest(urlCheck.reason || 'invalid_external_url', { headers: ctx.corsHeaders });
    }
    if (actionType === 'external' && !urlCheck.url) {
      return badRequest('external_url_required', { headers: ctx.corsHeaders });
    }

    const imgCheck = validatePromoImageDataUrl(rawPromo.imageDataUrl);
    if (!imgCheck.ok) {
      return badRequest(imgCheck.reason || 'invalid_promo_image', { headers: ctx.corsHeaders });
    }
    if (layoutMode === 'full-banner-image' && !imgCheck.dataUrl) {
      return badRequest('banner_image_required', { headers: ctx.corsHeaders });
    }

    const startsAt = parseOptionalEpoch(rawPromo.startsAt);
    const endsAt = parseOptionalEpoch(rawPromo.endsAt);
    if (startsAt && endsAt && endsAt <= startsAt) {
      return badRequest('invalid_schedule_window', { headers: ctx.corsHeaders });
    }

    const rawId = cleanText(rawPromo.id, 64).replace(/[^A-Za-z0-9_-]/g, '');
    const id = rawId || ('prm-' + nowMs.toString(36) + '-' + Math.random().toString(36).slice(2, 7));
    const makeActive = rawPromo.active === true;

    const existingIdx = store.items.findIndex((it) => it && it.id === id);
    if (existingIdx < 0 && store.items.length >= MAX_PROMO_CAMPAIGNS) {
      return badRequest('promo_limit_reached', { headers: ctx.corsHeaders });
    }

    const nextItem = {
      id,
      tplId,
      layoutMode,
      showBrandLockup: rawPromo.showBrandLockup === true,
      ribbonStyle,
      ribbonIcon,
      badge: cleanText(rawPromo.badge, 44),
      title,
      titleHighlight: cleanText(rawPromo.titleHighlight, 42),
      highlightStyle,
      subtitle: cleanText(rawPromo.subtitle, 140),
      chipStyle,
      chips,
      scenePreset,
      photoFrame,
      ctaLabel: cleanText(rawPromo.ctaLabel, 32) || 'Mulai Sekarang',
      ctaStyle,
      showSparkles: rawPromo.showSparkles !== false,
      targetCourse,
      imageDataUrl: imgCheck.dataUrl,
      imageAlt: cleanText(rawPromo.imageAlt || title, 84),
      imageScale: clampInt(rawPromo.imageScale, 70, 150, 100),
      imageOffsetX: clampInt(rawPromo.imageOffsetX, -40, 40, 0),
      imageOffsetY: clampInt(rawPromo.imageOffsetY, -40, 40, 0),
      actionType,
      internalView,
      externalUrl: urlCheck.url,
      modalBody: cleanMultilineText(rawPromo.modalBody, 600),
      modalFollowType: rawPromo.modalFollowType === 'external' ? 'external' : 'internal',
      modalCtaLabel: cleanText(rawPromo.modalCtaLabel || rawPromo.ctaLabel, 32) || 'Buka Sekarang',
      startsAt,
      endsAt,
      active: makeActive,
      createdAt: existingIdx >= 0 ? (store.items[existingIdx].createdAt || nowMs) : nowMs,
      updatedAt: nowMs
    };

    if (makeActive) {
      store.masterEnabled = true;
      store.items = store.items.map((it) => Object.assign({}, it, { active: false }));
    }

    if (existingIdx >= 0) {
      store.items[existingIdx] = nextItem;
    } else {
      store.items.unshift(nextItem);
    }

    store.updatedAt = nowMs;
    await writePromoStore(ctx.env, store);

    return jsonResponse({
      ok: true,
      item: nextItem,
      masterEnabled: store.masterEnabled,
      activePromo: pickSingleActivePromo(store, nowMs),
      items: store.items
    }, { headers: ctx.corsHeaders });
  }

  return badRequest('unknown_promo_mode', { headers: ctx.corsHeaders });
}

export const ROUTES = [
  ['GET', PROMOS_PUBLIC_ACTIVE_PATH, routePromosActive],
  ['GET', PROMOS_OWNER_PATH, routeOwnerPromosGet],
  ['POST', PROMOS_OWNER_PATH, routeOwnerPromosPost]
];
