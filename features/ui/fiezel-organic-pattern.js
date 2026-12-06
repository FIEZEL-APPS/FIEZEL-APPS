/**
 * FIEZEL · features/ui/fiezel-organic-pattern.js
 *
 * Reusable Background Component: FIEZEL Signature Organic Language Pattern.
 * Combines:
 *   1. Warm Ivory (#FFF9ED), Secondary Cream (#F8F0DF), Pale Vanilla (#FFFDF7) organic gradients.
 *   2. Seamless irregular Organic Topographic Line & Elevation Pattern (720x720 vector tile).
 *   3. Interlocking Thin-Line Hand-Drawn Language Doodles in Soft Champagne Beige (#EBD8B3)
 *      (520x520 prime-offset vector tapestry: Mochi mascot, Globe, Headphones, Microphone,
 *      Speech bubbles, Open books, Graduation cap, Language symbols, Play button, Sakura,
 *      Japanese Torii, Chinese Pagoda, Korean norigae/Hangul, and botanical leaves).
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.FiezelOrganicPattern = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function (root) {
  'use strict';

  var PALETTE = Object.freeze({
    baseIvory: '#FFF9ED',
    secondaryCream: '#F8F0DF',
    champagneLine: '#EBD8B3',
    paleVanilla: '#FFFDF7'
  });

  function encodeSvgDataUri(svgText) {
    var compact = String(svgText || '')
      .replace(/\r?\n\s*/g, ' ')
      .replace(/>\s+</g, '><')
      .trim();
    return 'url("data:image/svg+xml,' + encodeURIComponent(compact)
      .replace(/'/g, '%27')
      .replace(/\(/g, '%28')
      .replace(/\)/g, '%29') + '")';
  }

  /**
   * Seamless 720x720 Organic Topographic Contour & Cream Elevation SVG.
   * Edge endpoints match across x=0<->720 and y=0<->720 so tiling has zero seams.
   */
  function buildTopographicSvg() {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 720" width="720" height="720" fill="none">' +
      /* Organic Secondary Cream (#F8F0DF) & Pale Vanilla (#FFFDF7) Soft Elevation Plateaus */
      '<path d="M-40,140 C95,62 248,96 342,188 C436,280 578,262 760,140 L760,340 C602,418 438,392 318,308 C198,224 72,244 -40,340 Z" fill="#F8F0DF" fill-opacity="0.52"/>' +
      '<path d="M-40,520 C112,442 268,468 386,548 C504,628 618,608 760,520 L760,690 C612,742 462,728 334,658 C206,588 86,608 -40,690 Z" fill="#F8F0DF" fill-opacity="0.46"/>' +
      '<ellipse cx="168" cy="116" rx="154" ry="86" transform="rotate(-14 168 116)" fill="#FFFDF7" fill-opacity="0.76"/>' +
      '<ellipse cx="546" cy="432" rx="168" ry="94" transform="rotate(11 546 432)" fill="#FFFDF7" fill-opacity="0.70"/>' +
      /* Hair-Thin Flowing Topographic Isolines (#EBD8B3) */
      '<g stroke="#EBD8B3" stroke-width="1.0" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.54">' +
        '<path d="M0,118 C118,54 252,78 356,164 C460,250 598,238 720,118"/>' +
        '<path d="M0,152 C124,92 246,116 344,198 C442,280 590,274 720,152"/>' +
        '<path d="M0,318 C136,256 268,282 384,362 C500,442 612,412 720,318"/>' +
        '<path d="M0,354 C144,296 262,320 374,396 C486,472 606,448 720,354"/>' +
        '<path d="M0,536 C126,468 282,486 396,562 C510,638 616,612 720,536"/>' +
        '<path d="M0,574 C132,512 276,526 388,598 C500,670 612,648 720,574"/>' +
        /* Organic Closed Cartographic Contour Islands */
        '<path d="M132,72 C188,48 258,64 274,104 C290,144 238,176 176,172 C114,168 78,136 86,102 C92,82 108,82 132,72 Z"/>' +
        '<path d="M152,90 C188,76 232,86 242,110 C252,134 218,152 178,150 C138,148 118,128 124,108 C128,96 138,96 152,90 Z" stroke-opacity="0.38"/>' +
        '<path d="M498,382 C562,356 636,378 648,424 C660,470 604,508 534,502 C464,496 426,458 438,418 C446,396 468,394 498,382 Z"/>' +
        '<path d="M520,404 C562,388 608,402 616,430 C624,458 588,482 542,478 C496,474 472,450 480,426 C486,412 500,412 520,404 Z" stroke-opacity="0.38"/>' +
        '<path d="M196,422 C248,398 312,416 322,454 C332,492 284,522 228,518 C172,514 142,482 152,450 C158,434 174,432 196,422 Z" stroke-opacity="0.42"/>' +
      '</g>' +
    '</svg>';
  }

  /**
   * Seamless 520x520 Thin-Line Hand-Drawn FIEZEL Signature Language Doodles (#EBD8B3).
   * Replicates the cohesive interlocking monoline doodle density & organic angles of the
   * reference illustration while blending delicately into Warm Ivory (#FFF9ED).
   */
  function buildSignatureDoodleSvg() {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 520" width="520" height="520" fill="none">' +
      '<g stroke="#EBD8B3" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.66">' +

        /* 1. MOCHI MASCOT (Top-Left, Cheerful Thin-Line Daifuku with Mini Headphones) */
        '<g transform="translate(56 58) rotate(-8)">' +
          '<path d="M-22,6 C-24,-12 -12,-22 0,-22 C12,-22 24,-12 22,6 C21,18 12,22 0,22 C-12,22 -21,18 -22,6 Z"/>' +
          '<path d="M-15,-17 C-19,-28 -10,-32 -5,-21"/>' +
          '<path d="M15,-17 C19,-28 10,-32 5,-21"/>' +
          '<path d="M-24,2 C-26,-16 -14,-27 0,-27 C14,-27 26,-16 24,2"/>' +
          '<rect x="-28" y="-2" width="6" height="12" rx="3"/>' +
          '<rect x="22" y="-2" width="6" height="12" rx="3"/>' +
          '<circle cx="-8" cy="2" r="2.2"/>' +
          '<circle cx="8" cy="2" r="2.2"/>' +
          '<path d="M-3.5,6.5 Q0,9.5 3.5,6.5 Q7,9.5 3.5,6.5"/>' +
          '<path d="M-4,6.5 C-2,9 0,9 0,7 C0,9 2,9 4,6.5"/>' +
          '<ellipse cx="-13" cy="7" rx="2.6" ry="1.4" stroke-opacity="0.45"/>' +
          '<ellipse cx="13" cy="7" rx="2.6" ry="1.4" stroke-opacity="0.45"/>' +
        '</g>' +

        /* 2. SPEECH BUBBLES + LANGUAGE SYMBOLS (Top-Center: あ & A) */
        '<g transform="translate(178 52) rotate(6)">' +
          '<path d="M-26,-16 H12 A10,10 0 0 1 22,-6 V8 A10,10 0 0 1 12,18 H-6 L-16,26 L-14,18 H-26 A10,10 0 0 1 -36,8 V-6 A10,10 0 0 1 -26,-16 Z"/>' +
          '<path d="M-20,-5 H-4 M-12,-11 V9 M-19,5 C-14,-2 -4,-2 -3,5 C-2,10 -9,12 -14,10"/>' +
          '<path d="M16,-4 H34 A8,8 0 0 1 42,4 V14 A8,8 0 0 1 34,22 H28 L32,28 L22,22 H16 A8,8 0 0 1 8,14 V4 A8,8 0 0 1 16,-4 Z"/>' +
          '<path d="M21,15 L25,4 L29,15 M22.5,12 H27.5"/>' +
        '</g>' +

        /* 3. JAPANESE TORII GATE (Top-Right) */
        '<g transform="translate(318 62) rotate(-5)">' +
          '<path d="M-30,-18 Q0,-25 30,-18"/>' +
          '<path d="M-26,-13 H26"/>' +
          '<path d="M-22,-5 H22"/>' +
          '<path d="M-15,-13 L-17,22 M15,-13 L17,22"/>' +
          '<path d="M0,-13 V-5"/>' +
          '<path d="M-21,22 H-12 M12,22 H21"/>' +
        '</g>' +

        /* 4. GLOBE ON MERIDIAN STAND (Upper Far-Right) */
        '<g transform="translate(446 66) rotate(9)">' +
          '<circle cx="0" cy="-2" r="20"/>' +
          '<ellipse cx="0" cy="-2" rx="9" ry="20"/>' +
          '<path d="M-19,-2 H19 M-16,-11 H16 M-16,7 H16"/>' +
          '<path d="M-15,-20 A25,25 0 0 0 -15,16 M0,18 V27 M-10,27 H10"/>' +
        '</g>' +

        /* 5. OPEN BOOK + RISING KNOWLEDGE SPARKS (Upper-Left-Mid) */
        '<g transform="translate(114 158) rotate(7)">' +
          '<path d="M0,-12 C-10,-17 -22,-16 -30,-11 V15 C-22,10 -10,11 0,16 C10,11 22,10 30,15 V-11 C22,-16 10,-17 0,-12 Z"/>' +
          '<path d="M0,-12 V16"/>' +
          '<path d="M-23,-5 C-16,-7 -10,-7 -5,-4 M-23,2 C-16,0 -10,0 -5,3"/>' +
          '<path d="M5,-4 C10,-7 16,-7 23,-5 M5,3 C10,0 16,0 23,2"/>' +
          '<path d="M0,-24 L2,-19 L7,-17 L2,-15 L0,-10 L-2,-15 L-7,-17 L-2,-19 Z"/>' +
        '</g>' +

        /* 6. STUDIO CONDENSER MICROPHONE + SOUND ARC (Center-Left) */
        '<g transform="translate(244 156) rotate(-11)">' +
          '<rect x="-9" y="-22" width="18" height="28" rx="9"/>' +
          '<path d="M-9,-12 H9 M-9,-6 H9"/>' +
          '<path d="M-16,-6 V-2 A16,16 0 0 0 16,-2 V-6"/>' +
          '<path d="M0,14 V24 M-10,24 H10"/>' +
          '<path d="M21,-14 A14,14 0 0 1 21,2 M26,-18 A20,20 0 0 1 26,6"/>' +
        '</g>' +

        /* 7. SAKURA 5-PETAL BLOSSOM + DRIFTING PETALS (Center-Right) */
        '<g transform="translate(382 154) rotate(14)">' +
          '<circle cx="0" cy="0" r="3.5"/>' +
          '<path d="M0,-4 C-6,-14 -12,-20 -3,-23 L0,-19 L3,-23 C12,-20 6,-14 0,-4 Z"/>' +
          '<path d="M0,-4 C-6,-14 -12,-20 -3,-23 L0,-19 L3,-23 C12,-20 6,-14 0,-4 Z" transform="rotate(72)"/>' +
          '<path d="M0,-4 C-6,-14 -12,-20 -3,-23 L0,-19 L3,-23 C12,-20 6,-14 0,-4 Z" transform="rotate(144)"/>' +
          '<path d="M0,-4 C-6,-14 -12,-20 -3,-23 L0,-19 L3,-23 C12,-20 6,-14 0,-4 Z" transform="rotate(216)"/>' +
          '<path d="M0,-4 C-6,-14 -12,-20 -3,-23 L0,-19 L3,-23 C12,-20 6,-14 0,-4 Z" transform="rotate(288)"/>' +
        '</g>' +

        /* 8. PLAY BUTTON & AUDIO WAVE PILL (Far-Left Mid) */
        '<g transform="translate(46 254) rotate(-6)">' +
          '<rect x="-26" y="-15" width="52" height="30" rx="15"/>' +
          '<polygon points="-14,-7 -14,7 -2,0"/>' +
          '<path d="M6,-5 V5 M12,-9 V9 M18,-4 V4"/>' +
        '</g>' +

        /* 9. CHINESE PAGODA + TASSEL LANTERN (Center) */
        '<g transform="translate(182 266) rotate(5)">' +
          '<path d="M0,-28 V-22"/>' +
          '<path d="M-16,-14 Q0,-24 16,-14 H-16 Z"/>' +
          '<path d="M-11,-14 V-7 H11 V-14"/>' +
          '<path d="M-22,1 Q0,-10 22,1 H-22 Z"/>' +
          '<path d="M-15,1 V10 H15 V1"/>' +
          '<path d="M-27,18 Q0,7 27,18 H-27 Z"/>' +
          '<path d="M-19,18 V26 H19 V18 M-4,26 V20 H4 V26"/>' +
        '</g>' +

        /* 10. GRADUATION CAP WITH TASSEL (Center-Right Mid) */
        '<g transform="translate(316 258) rotate(-9)">' +
          '<polygon points="0,-16 28,-4 0,8 -28,-4"/>' +
          '<path d="M-15,2 V13 C-15,18 15,18 15,13 V2"/>' +
          '<path d="M24,-2 V14 M24,14 L21,19 M24,14 L27,19"/>' +
        '</g>' +

        /* 11. KOREAN HANGUL TILE & NORIGAE KNOT TASSEL (Right Mid) */
        '<g transform="translate(448 256) rotate(8)">' +
          '<rect x="-20" y="-20" width="32" height="32" rx="8"/>' +
          '<path d="M-8,-14 H0 M-13,-10 H5 M-4,-5 A5.5,5.5 0 1 0 -3.9,-5"/>' +
          '<path d="M18,-6 L24,0 L18,6 L12,0 Z"/>' +
          '<path d="M18,6 V20 M15,20 L18,14 L21,20"/>' +
        '</g>' +

        /* 12. STUDIO HEADPHONES + EQUALIZER (Lower-Left) */
        '<g transform="translate(96 368) rotate(10)">' +
          '<path d="M-22,4 V-4 A22,22 0 0 1 22,-4 V4"/>' +
          '<rect x="-26" y="0" width="8" height="17" rx="4"/>' +
          '<rect x="18" y="0" width="8" height="17" rx="4"/>' +
          '<path d="M-8,4 V12 M-2,0 V16 M4,3 V13 M10,6 V10"/>' +
        '</g>' +

        /* 13. LANGUAGE CHARACTER CARDS (文 & 語/ABC, Lower-Center) */
        '<g transform="translate(248 372) rotate(-7)">' +
          '<rect x="-24" y="-18" width="30" height="34" rx="7"/>' +
          '<path d="M-9,-12 V-8 M-18,-8 H0 M-4,-8 C-6,2 -12,8 -18,11 M-14,-5 C-10,2 -5,8 0,11"/>' +
          '<path d="M10,-8 H26 A6,6 0 0 1 32,-2 V18 A6,6 0 0 1 26,24 H10 A6,6 0 0 1 4,18 V16"/>' +
          '<path d="M14,13 L18,2 L22,13 M15.5,10 H20.5"/>' +
        '</g>' +

        /* 14. MOCHI STUDYING WITH TINY GRADUATION LEAF & TEA CUP (Lower-Right) */
        '<g transform="translate(394 368) rotate(-6)">' +
          '<path d="M-20,6 C-22,-10 -11,-19 0,-19 C11,-19 22,-10 20,6 C19,16 11,20 0,20 C-11,20 -19,16 -20,6 Z"/>' +
          '<path d="M-13,-15 C-17,-25 -9,-28 -4,-18 M13,-15 C17,-25 9,-28 4,-18"/>' +
          '<path d="M-9,2 Q-7,-1 -5,2 M5,2 Q7,-1 9,2"/>' +
          '<path d="M-3,7 Q0,10 3,7"/>' +
          '<path d="M0,-19 C2,-27 11,-29 14,-23 C9,-20 3,-19 0,-19 Z"/>' +
        '</g>' +

        /* 15. TRADITIONAL LANTERN, PAPER PLANE & FOUNTAIN PEN (Bottom Row) */
        '<g transform="translate(58 468) rotate(12)">' +
          '<path d="M-22,4 L20,-12 L4,18 L-2,6 L-22,4 Z M-2,6 L20,-12"/>' +
        '</g>' +
        '<g transform="translate(172 468) rotate(-10)">' +
          '<ellipse cx="0" cy="0" rx="15" ry="18"/>' +
          '<ellipse cx="0" cy="0" rx="7" ry="18"/>' +
          '<path d="M-8,-18 H8 M-8,18 H8 M0,-24 V-18 M0,18 V27 M-3,27 H3"/>' +
        '</g>' +
        '<g transform="translate(308 466) rotate(9)">' +
          '<path d="M0,-22 L10,-4 L5,14 H-5 L-10,-4 Z"/>' +
          '<circle cx="0" cy="-5" r="2.2"/>' +
          '<path d="M0,-22 V-7 M-7,14 H7 V20 H-7 Z"/>' +
        '</g>' +
        '<g transform="translate(446 466) rotate(-12)">' +
          '<path d="M-18,12 C-8,-6 8,-14 22,-12 C20,2 10,16 -8,18 Z"/>' +
          '<path d="M-20,14 L20,-10 M-4,2 L-6,-8 M4,-2 L12,-1"/>' +
        '</g>' +

        /* 15B. INTERLOCKING SECONDARY LANGUAGE VIGNETTES (Tea Cup, Compass, Music Notes, Korean Fan, Scroll, Flashcard) */
        '<g transform="translate(116 48) rotate(-11)">' +
          '<path d="M-12,-4 H12 V5 C12,12 -12,12 -12,5 Z M12,-1 H16 C19,-1 19,5 16,5 H12 M-15,12 H15"/>' +
          '<path d="M-4,-8 C-6,-12 -2,-14 -4,-18 M3,-8 C1,-12 5,-14 3,-18"/>' +
        '</g>' +
        '<g transform="translate(254 96) rotate(8)">' +
          '<circle cx="0" cy="0" r="14"/>' +
          '<polygon points="0,-9 3,-2 9,0 3,2 0,9 -3,2 -9,0 -3,-2"/>' +
        '</g>' +
        '<g transform="translate(388 88) rotate(-9)">' +
          '<path d="M-6,8 V-10 L10,-13 V5"/>' +
          '<circle cx="-9" cy="9" r="3.5"/><circle cx="7" cy="6" r="3.5"/>' +
        '</g>' +
        '<g transform="translate(44 166) rotate(11)">' +
          '<path d="M-18,6 A20,20 0 0 1 18,6 L0,16 Z"/>' +
          '<path d="M-10,9 L0,16 L10,9 M0,-14 V16"/>' +
        '</g>' +
        '<g transform="translate(182 198) rotate(-8)">' +
          '<rect x="-15" y="-11" width="30" height="22" rx="5"/>' +
          '<path d="M-9,-4 H9 M-9,2 H3 M7,2 L10,5 L14,-1"/>' +
        '</g>' +
        '<g transform="translate(314 198) rotate(10)">' +
          '<path d="M-14,-10 H14 V10 H-2 L-9,16 L-8,10 H-14 Z"/>' +
          '<circle cx="-5" cy="0" r="1.4"/><circle cx="0" cy="0" r="1.4"/><circle cx="5" cy="0" r="1.4"/>' +
        '</g>' +
        '<g transform="translate(116 296) rotate(-7)">' +
          '<circle cx="0" cy="0" r="14"/>' +
          '<path d="M0,-9 V0 L6,4 M-4,-17 H4 M0,-17 V-14"/>' +
        '</g>' +
        '<g transform="translate(386 296) rotate(9)">' +
          '<path d="M-14,-12 C-14,-16 14,-16 14,-12 V12 C14,8 -14,8 -14,12 Z"/>' +
          '<path d="M-8,-5 H8 M-8,1 H5"/>' +
        '</g>' +

        /* 16. ORGANIC BOTANICAL LEAVES, MICRO-RINGS, & SPARKLES (Interlocking Fillers) */
        '<g stroke-width="1.2" stroke-opacity="0.52">' +
          /* Small Leaf Sprigs */
          '<path d="M118,96 C126,84 138,82 142,90 C134,98 124,98 118,96 Z M114,100 L138,86"/>' +
          '<path d="M372,96 C380,84 392,82 396,90 C388,98 378,98 372,96 Z M368,100 L392,86"/>' +
          '<path d="M254,224 C264,214 276,214 278,222 C270,230 260,228 254,224 Z"/>' +
          '<path d="M114,296 C122,284 134,284 138,292 C130,300 120,298 114,296 Z"/>' +
          '<path d="M358,312 C368,302 380,302 382,310 C374,318 364,316 358,312 Z"/>' +
          '<path d="M234,442 C242,430 254,430 258,438 C250,446 240,444 234,442 Z"/>' +
          '<path d="M486,162 C494,150 506,150 508,158 C500,166 490,164 486,162 Z"/>' +
          /* Delicate Micro Open Circles (Signature Interlocking Rhythm) */
          '<circle cx="114" cy="42" r="3.2"/>' +
          '<circle cx="256" cy="44" r="2.8"/>' +
          '<circle cx="388" cy="46" r="3.4"/>' +
          '<circle cx="498" cy="112" r="2.8"/>' +
          '<circle cx="42" cy="146" r="3.2"/>' +
          '<circle cx="182" cy="128" r="2.6"/>' +
          '<circle cx="312" cy="138" r="3.2"/>' +
          '<circle cx="118" cy="222" r="3.0"/>' +
          '<circle cx="384" cy="228" r="2.8"/>' +
          '<circle cx="248" cy="298" r="3.4"/>' +
          '<circle cx="496" cy="336" r="3.0"/>' +
          '<circle cx="34" cy="348" r="2.8"/>' +
          '<circle cx="174" cy="356" r="3.2"/>' +
          '<circle cx="322" cy="348" r="2.8"/>' +
          '<circle cx="118" cy="444" r="3.2"/>' +
          '<circle cx="378" cy="446" r="3.0"/>' +
          '<circle cx="496" cy="496" r="2.8"/>' +
          /* Delicate 4-Point Hand-Drawn Stars & Soft Ticks */
          '<path d="M248,96 L250,101 L255,103 L250,105 L248,110 L246,105 L241,103 L246,101 Z"/>' +
          '<path d="M446,168 L448,173 L453,175 L448,177 L446,182 L444,177 L439,175 L444,173 Z"/>' +
          '<path d="M98,256 L100,261 L105,263 L100,265 L98,270 L96,265 L91,263 L96,261 Z"/>' +
          '<path d="M312,398 L314,403 L319,405 L314,407 L312,412 L310,407 L305,405 L310,403 Z"/>' +
          '<path d="M492,42 L498,48 M498,42 L492,48"/>' +
          '<path d="M184,202 L190,208 M190,202 L184,208"/>' +
          '<path d="M48,412 L54,418 M54,412 L48,418"/>' +
        '</g>' +
      '</g>' +
    '</svg>';
  }

  var cachedTopoUri = '';
  var cachedDoodleUri = '';

  function getTopoDataUri() {
    if (!cachedTopoUri) cachedTopoUri = encodeSvgDataUri(buildTopographicSvg());
    return cachedTopoUri;
  }

  function getDoodleDataUri() {
    if (!cachedDoodleUri) cachedDoodleUri = encodeSvgDataUri(buildSignatureDoodleSvg());
    return cachedDoodleUri;
  }

  function installCssVariables(doc) {
    var d = doc || (root && root.document);
    if (!d || !d.documentElement || !d.documentElement.style) return false;
    d.documentElement.style.setProperty('--fz-organic-base', PALETTE.baseIvory);
    d.documentElement.style.setProperty('--fz-organic-cream', PALETTE.secondaryCream);
    d.documentElement.style.setProperty('--fz-organic-line', PALETTE.champagneLine);
    d.documentElement.style.setProperty('--fz-organic-vanilla', PALETTE.paleVanilla);
    d.documentElement.style.setProperty('--fz-organic-topo-bg', getTopoDataUri());
    d.documentElement.style.setProperty('--fz-organic-doodle-bg', getDoodleDataUri());
    d.documentElement.classList.add('fz-has-organic-pattern');
    return true;
  }

  function surfaceMarkup(opts) {
    var o = opts || {};
    var variant = String(o.variant || 'canvas').replace(/[^a-z-]/g, '');
    return '<div class="fz-organic-bg-layer is-' + (variant || 'canvas') + '" aria-hidden="true"></div>';
  }

  function spawnWaterRipple(btn, clientX, clientY, isWake) {
    if (!btn || !btn.ownerDocument) return;
    if (root && root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var rect = btn.getBoundingClientRect();
    var rx = (typeof clientX === 'number' && rect.width > 0) ? (clientX - rect.left) : (rect.width / 2);
    var ry = (typeof clientY === 'number' && rect.height > 0) ? (clientY - rect.top) : (rect.height / 2);
    rx = Math.max(8, Math.min(Math.max(8, rect.width - 8), rx));
    ry = Math.max(6, Math.min(Math.max(6, rect.height - 6), ry));

    btn.style.setProperty('--water-x', rx.toFixed(1) + 'px');
    btn.style.setProperty('--water-y', ry.toFixed(1) + 'px');

    var doc = btn.ownerDocument;
    var ring1 = doc.createElement('i');
    ring1.setAttribute('aria-hidden', 'true');
    ring1.className = 'fz-water-ripple-ring' + (isWake ? ' is-wake' : '');
    ring1.style.left = rx.toFixed(1) + 'px';
    ring1.style.top = ry.toFixed(1) + 'px';
    btn.appendChild(ring1);
    setTimeout(function () {
      if (ring1.parentNode) ring1.parentNode.removeChild(ring1);
    }, isWake ? 680 : 960);

    if (!isWake) {
      var ring2 = doc.createElement('i');
      ring2.setAttribute('aria-hidden', 'true');
      ring2.className = 'fz-water-ripple-ring is-secondary';
      ring2.style.left = rx.toFixed(1) + 'px';
      ring2.style.top = ry.toFixed(1) + 'px';
      btn.appendChild(ring2);
      setTimeout(function () {
        if (ring2.parentNode) ring2.parentNode.removeChild(ring2);
      }, 1080);
    }
  }

  function installLiquidWaterTouch(doc) {
    var d = doc || (root && root.document);
    if (!d || d._fzLiquidWaterBound) return;
    d._fzLiquidWaterBound = true;

    var activeBtn = null;
    var lastWakeAt = 0;
    var lastX = 0;
    var lastY = 0;

    function findHeroWaterBtn(target) {
      if (!target || typeof target.closest !== 'function') return null;
      var direct = target.closest('#btnStartSession, button.fz-arah2-cmd-key');
      if (direct) return direct;
      var card = target.closest('#heroCard');
      return card ? card.querySelector('#btnStartSession, button.fz-arah2-cmd-key') : null;
    }

    function releaseActive() {
      if (!activeBtn) return;
      var el = activeBtn;
      activeBtn = null;
      el.classList.remove('is-water-pressed');
      el.classList.add('is-water-rebound');
      setTimeout(function () {
        el.classList.remove('is-water-rebound');
      }, 420);
    }

    d.addEventListener('pointerdown', function (ev) {
      var btn = findHeroWaterBtn(ev.target);
      if (!btn) return;
      activeBtn = btn;
      lastX = ev.clientX || 0;
      lastY = ev.clientY || 0;
      lastWakeAt = Date.now();
      btn.classList.remove('is-water-rebound');
      btn.classList.add('is-water-pressed');
      spawnWaterRipple(btn, ev.clientX, ev.clientY, false);
    }, { passive: true });

    d.addEventListener('pointermove', function (ev) {
      if (!activeBtn) return;
      var rect = activeBtn.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        var rx = Math.max(8, Math.min(rect.width - 8, ev.clientX - rect.left));
        var ry = Math.max(6, Math.min(rect.height - 6, ev.clientY - rect.top));
        activeBtn.style.setProperty('--water-x', rx.toFixed(1) + 'px');
        activeBtn.style.setProperty('--water-y', ry.toFixed(1) + 'px');
      }
      var dx = (ev.clientX || 0) - lastX;
      var dy = (ev.clientY || 0) - lastY;
      var now = Date.now();
      if ((dx * dx + dy * dy) > 625 && (now - lastWakeAt) > 105) {
        lastX = ev.clientX || 0;
        lastY = ev.clientY || 0;
        lastWakeAt = now;
        spawnWaterRipple(activeBtn, ev.clientX, ev.clientY, true);
      }
    }, { passive: true });

    d.addEventListener('pointerup', releaseActive, { passive: true });
    d.addEventListener('pointercancel', releaseActive, { passive: true });
  }

  if (root && root.document) {
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', function () {
        installCssVariables(root.document);
        installLiquidWaterTouch(root.document);
      }, { once: true });
    }
    installCssVariables(root.document);
    installLiquidWaterTouch(root.document);
  }

  return {
    PALETTE: PALETTE,
    buildTopographicSvg: buildTopographicSvg,
    buildSignatureDoodleSvg: buildSignatureDoodleSvg,
    getTopoDataUri: getTopoDataUri,
    getDoodleDataUri: getDoodleDataUri,
    installCssVariables: installCssVariables,
    installLiquidWaterTouch: installLiquidWaterTouch,
    spawnWaterRipple: spawnWaterRipple,
    surfaceMarkup: surfaceMarkup
  };
});
