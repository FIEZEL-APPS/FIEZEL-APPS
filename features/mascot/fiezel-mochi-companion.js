/* ============================================================================
   features/mascot/fiezel-mochi-companion.js — 3D Mochi Mascot PWA Integration

   Integrates the authentic 3D Volumetric Jelly Mochi Mascot (Three.js) directly
   into PWA Fiezel practice sessions (Grammar, Listening/Chokai, Vocab, Reading,
   Writing, and Quiz Stages).

   Preserves existing SVG rig in the DOM for accessibility and static test suites
   while rendering the live 3D viscoelastic Mochi companion with:
   - Dynamic Expressions:
     * 'dots': 3D sparkling cat eyes + sweet kitten mouth + glossy violet typing badge
     * 'happy': arched happy eyes (⌒ ⌒) + open mouth + stars fx burst + joyful hop
     * 'pout': adorable toddler pout (manyun) on wrong answers with puffed round
       cheeks, pursed protruding lips, glossy puppy eyes, furrowed drama brows,
       and authentic strawberry cheek blush contour!
   - Option C marshmallow paws with pink toe beans & palm pads reacting dynamically:
     wave on hover, cheer on correct, sulk on wrong.
   - Audio listening indicator badge for chokai & listening practice.
   ============================================================================ */
(function (global) {
  'use strict';
  if (!global || !global.document) return;

  function prefersReducedMotion() {
    try {
      return (global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches) ||
        (global.document.body && global.document.body.classList.contains('reduce-motion'));
    } catch (_) { return false; }
  }

  function motionAllowed() {
    if (prefersReducedMotion()) return false;
    try {
      var st = typeof global.__getFiezelState === 'function' ? global.__getFiezelState() : null;
      if (st && st.preferences && st.preferences.motion === false) return false;
    } catch (_) { }
    return true;
  }

  /* Target practice containers where 3D Mochi companion sits */
  var PRACTICE_CONTAINER_SELECTORS = [
    '.quiz-stage',
    '.fz-paw-slot',
    '.quiz-shell',
    '.fsl-player',
    '.fsl-mascot-slot',
    '.fsl-mascot-strip',
    '.writing-stage',
    '.lesson-stage-paw',
    '.lesson-mascot',
    '.result-stage',
    '.coach-strip-face',
    '.quiz-mascot',
    '.jlpt-mascot-slot',
    '.jlpt-mobile-card',
    '.zh-ls-mochi',
    '.zh-ls-stage',
    '.zh-ls-stage-card',
    '.zh-ls-shell',
    '.fz-vissol-mascot-wrap'
  ];

  function isPracticeHost(host) {
    if (!host) return false;
    // Universally replace all old SVG PAW mascots across all surfaces:
    // practice sessions, onboarding, coach bubbles, lesson stages, and home.
    return true;
  }

  /* ONE live Mochi for the whole app (m025-567).
     Every <fiezel-mascot> used to get its own WebGL renderer, 60 fps loop and body-wide
     MutationObserver, and every quiz question re-render (setApp) threw that renderer away
     and built a new one: new GL context, new geometry, new skin texture, shader compile -
     the lag students felt on each "Lanjut" tap on phones. Now a single instance is moved
     between hosts: the newest rendered host wins, the others keep the 2D rig, and with no
     host left the instance is parked (paused) and freed after PARK_TTL_MS. */
  var PARK_TTL_MS = 45000;
  var pool = { mochi: null, viewport: null, host: null, ro: null, parkTimer: null, failed: false };
  var seenSeq = 0;

  function createViewport() {
    var viewport = global.document.createElement('div');
    viewport.className = 'fz-mochi-viewport';
    viewport.setAttribute('aria-hidden', 'true');
    viewport.style.position = 'absolute';
    viewport.style.top = '0';
    viewport.style.left = '0';
    viewport.style.width = '100%';
    viewport.style.height = '100%';
    viewport.style.display = 'flex';
    viewport.style.alignItems = 'center';
    viewport.style.justifyContent = 'center';
    viewport.style.overflow = 'visible';
    viewport.style.pointerEvents = 'auto';
    viewport.style.cursor = 'grab';
    viewport.style.touchAction = 'none';
    viewport.style.userSelect = 'none';
    viewport.style.webkitUserSelect = 'none';
    viewport.style.zIndex = '2';
    return viewport;
  }

  function measureHost(host) {
    var w = host.offsetWidth > 20 ? host.offsetWidth : (host.getBoundingClientRect ? host.getBoundingClientRect().width : 380);
    var h = host.offsetHeight > 20 ? host.offsetHeight : (host.getBoundingClientRect ? host.getBoundingClientRect().height : 360);
    if (w <= 20) w = 380;
    if (h <= 20) h = 360;
    return { w: Math.round(w), h: Math.round(h) };
  }

  function detectSession(host) {
    try {
      if (!host) return 'quiz';
      if (host.closest && host.closest('.fiezel-ob')) {
        return 'onboarding';
      }
      if (host.closest('.writing-stage') ||
          host.closest('.writing-shell') ||
          host.classList.contains('writing-mascot') ||
          (typeof global.__getFiezelState === 'function' && global.__getFiezelState()?.view === 'writing')) {
        return 'writing';
      }
      if (host.closest('.reading-stage') ||
          host.closest('.reading-shell') ||
          host.closest('.quiz-shell.is-reading') ||
          (typeof global.__getFiezelState === 'function' && global.__getFiezelState()?.view === 'reading')) {
        return 'reading';
      }
      if (host.closest('.jlpt-mascot-slot') ||
          host.closest('.fsl-mascot-slot') ||
          host.closest('#listeningPanelModal') ||
          host.closest('.fsl-player') ||
          host.closest('.zh-ls-stage') ||
          host.closest('.zh-ls-stage-card') ||
          host.closest('.zh-ls-shell') ||
          host.classList.contains('zh-ls-mochi') ||
          (typeof global.__getFiezelState === 'function' && global.__getFiezelState()?.view === 'listening')) {
        return 'listening';
      }
      if (host.closest('.fz-vissol-mascot-wrap') ||
          host.classList.contains('fz-vissol-mascot-wrap') ||
          host.closest('.tactile-welcome-bar')) {
        return 'home';
      }
    } catch (_) {}
    return 'quiz';
  }

  function isVoiceCompanionOrSosContext() {
    try {
      var st = typeof global.__getFiezelState === 'function' ? global.__getFiezelState() : null;
      if (st && st.view === 'chat') return true;
      if (global.FiezelMochiVoiceSos && typeof global.FiezelMochiVoiceSos.isSosSurfaceActive === 'function') {
        if (global.FiezelMochiVoiceSos.isSosSurfaceActive()) return true;
      }
    } catch (_) {}
    return false;
  }

  function syncStrictModeOnMochi(m) {
    if (!m || typeof m.setVoiceCompanionStrictMode !== 'function') return isVoiceCompanionOrSosContext();
    var strict = isVoiceCompanionOrSosContext();
    if (!!m.voiceCompanionStrictMode !== strict) {
      m.setVoiceCompanionStrictMode(strict);
    }
    return strict;
  }

  function applySessionAccessories(m, host) {
    if (!m || typeof m.setAccessory !== 'function') return;
    var strict = syncStrictModeOnMochi(m);
    var session = detectSession(host);

    // Mochi Voice SOS Teaching Mode: Wajib kacamata + headset ('teacher') saat saklar aktif di sesi quiz/SOS
    var sos = (typeof root !== 'undefined' ? root.FiezelMochiVoiceSos : (typeof globalThis !== 'undefined' ? globalThis.FiezelMochiVoiceSos : (typeof window !== 'undefined' ? window.FiezelMochiVoiceSos : null)));
    var sosCallActive = !!(sos && typeof sos.isCallActive === 'function' && sos.isCallActive());
    if (sos && typeof sos.isMochiEnabled === 'function' && sos.isMochiEnabled() && (session === 'quiz' || sosCallActive)) {
      m.setAccessory('teacher');
      m.setAura(null);
      return;
    }

    if (strict) {
      if (session === 'reading') m.setAccessory('glasses');
      else if (session === 'writing') m.setAccessory('pencil');
      else m.setAccessory(null);
      m.setAura(null);
      return;
    }
    if (session === 'onboarding') {
      var obBox = host.closest ? host.closest('[data-ob-mascot]') : null;
      var obIntent = (obBox && obBox.getAttribute && obBox.getAttribute('data-ob-mascot-intent')) || 'greeting';
      if (obIntent === 'curious') {
        m.setAccessory('glasses');
        m.setAura('blue');
        m.setMood('dots');
      } else if (obIntent === 'observing' || obIntent === 'listening') {
        m.setAccessory('headset');
        m.setAura('gold');
        m.setMood('dots');
      } else if (obIntent === 'encouraging' || obIntent === 'pointing' || obIntent === 'celebrating' || obIntent === 'proud') {
        m.setAccessory('teacher');
        m.setAura('gold');
        m.setMood('happy');
      } else {
        m.setAccessory('teacher');
        m.setAura('gold');
        m.setMood('dots');
      }
      return;
    }
    if (session === 'home') {
      m.setAccessory(null);
      m.setAura(null);
      m.setFx(null);
      m.setMood('dots');
      m.retractHands();
      m.autoExpressions = false;
    } else if (session === 'listening') {
      m.setAccessory('headset');
      m.setAura('blue');
      m.autoExpressions = !strict;
    } else if (session === 'reading') {
      m.setAccessory('glasses');
      m.setAura(null);
      m.autoExpressions = !strict;
    } else if (session === 'writing') {
      m.setAccessory('pencil');
      m.setAura(null);
      m.autoExpressions = !strict;
    } else {
      m.setAccessory(null);
      m.setAura(null);
      m.autoExpressions = !strict;
    }
  }

  /**
   * 4-Stage Interactive Mascot Sound & Choreography Cycle
   * 1. paw_greet:     Chirp vibrato (38 Hz, F4->A4). Signature sound. Mood: wink, gesture: wave, aura: gold, hop: 0.32, earWiggle: 1.3
   * 2. paw_appear:    Trill roll (24 Hz, ~C5). Perky & curious. Mood: dots, gesture: cheer, aura: blue, hop: 0.24, earWiggle: 1.8
   * 3. paw_encourage: Purr (26 Hz AM, F2 87Hz). Warm soothing comfort. Mood: hearts, gesture: pout/snuggle, aura: pink, hop: 0.14, earWiggle: 0.7
   * 4. paw_celebrate: Meow (F4->C5 + shimmer). High joy celebration. Mood: happy, gesture: cheer, aura: green, hop: 0.48, earWiggle: 1.6, fx: 'orbit'
   */
  var TOUCH_VOICE_STEPS = [
    {
      sfx: 'paw_greet',
      mood: 'wink',
      gesture: 'wave',
      aura: 'gold',
      hop: 0.32,
      earWiggle: 1.3,
      talkDuration: 0.88,
      holdSec: 3.5,
      fx: null,
      title: 'Chirp Greet'
    },
    {
      sfx: 'paw_appear',
      mood: 'dots',
      gesture: 'cheer',
      aura: 'blue',
      hop: 0.24,
      earWiggle: 1.8,
      talkDuration: 0.68,
      holdSec: 3.2,
      fx: null,
      title: 'Trill Pop'
    },
    {
      sfx: 'paw_encourage',
      mood: 'hearts',
      gesture: 'pout',
      aura: 'pink',
      hop: 0.14,
      earWiggle: 0.7,
      talkDuration: 1.48,
      holdSec: 3.8,
      fx: null,
      title: 'Purr Cuddle'
    },
    {
      sfx: 'paw_celebrate',
      mood: 'happy',
      gesture: 'cheer',
      aura: 'green',
      hop: 0.48,
      earWiggle: 1.6,
      talkDuration: 1.78,
      holdSec: 4.2,
      fx: 'orbit',
      title: 'Meow Celebrate'
    }
  ];
  var touchStepIndex = 0;
  var _touchFxTimer = null;
  var _lastInteractAt = 0;

  function interactTouch(m, overrideIndex) {
    var mochi = m || pool.mochi;
    if (!mochi) return null;

    if (syncStrictModeOnMochi(mochi)) {
      try {
        var sos = (typeof root !== 'undefined' ? root.FiezelMochiVoiceSos : (typeof globalThis !== 'undefined' ? globalThis.FiezelMochiVoiceSos : (typeof window !== 'undefined' ? window.FiezelMochiVoiceSos : null)));
        if (sos && typeof sos.handleMascotTap === 'function') {
          var handled = sos.handleMascotTap('companion-tap');
          if (handled) {
            return {
              sfx: null,
              mood: 'happy',
              gesture: 'wave',
              aura: null,
              fx: null,
              title: 'Mochi SOS Activated'
            };
          }
        }
      } catch (_) {}
      try {
        clearTimeout(_touchFxTimer);
        if (typeof mochi.setMood === 'function') mochi.setMood('dots');
        if (typeof mochi.setBadge === 'function') mochi.setBadge(null);
        if (typeof mochi.setFx === 'function') mochi.setFx(null);
        if (typeof mochi.setAura === 'function') mochi.setAura(null);
        if (typeof mochi.triggerHandGesture === 'function') mochi.triggerHandGesture('wave', 2.0);
      } catch (_) {}
      return {
        sfx: null,
        mood: 'dots',
        gesture: 'wave',
        aura: null,
        fx: null,
        title: 'Open-Eyes Greeting'
      };
    }

    var now = Date.now();
    if (typeof overrideIndex !== 'number' && now - _lastInteractAt < 250) {
      return TOUCH_VOICE_STEPS[(touchStepIndex + TOUCH_VOICE_STEPS.length - 1) % TOUCH_VOICE_STEPS.length];
    }
    _lastInteractAt = now;

    var idx = (typeof overrideIndex === 'number' && overrideIndex >= 0)
      ? (overrideIndex % TOUCH_VOICE_STEPS.length)
      : touchStepIndex;

    var step = TOUCH_VOICE_STEPS[idx];
    if (typeof overrideIndex !== 'number') {
      touchStepIndex = (touchStepIndex + 1) % TOUCH_VOICE_STEPS.length;
    }

    try {
      if (typeof mochi.setMood === 'function') mochi.setMood(step.mood);
      if (typeof mochi.holdMood === 'function') mochi.holdMood(step.holdSec);
      if (typeof mochi.setAura === 'function') mochi.setAura(step.aura);
      if (typeof mochi.setTalking === 'function') mochi.setTalking(true, step.talkDuration);
      if (typeof mochi.triggerHop === 'function') mochi.triggerHop(step.hop);
      if (typeof mochi.triggerHandGesture === 'function') mochi.triggerHandGesture(step.gesture, step.holdSec);
      if (typeof mochi.triggerEarWiggle === 'function') mochi.triggerEarWiggle(step.earWiggle);
      if (typeof mochi.setFx === 'function') {
        clearTimeout(_touchFxTimer);
        mochi.setFx(step.fx);
        if (step.fx) {
          _touchFxTimer = setTimeout(function () {
            if (mochi.fx === step.fx) mochi.setFx(null);
          }, Math.round(step.talkDuration * 1000) + 400);
        }
      }
      if (typeof global.uiSfx === 'function') {
        global.uiSfx(step.sfx, { force: true });
      }
    } catch (_) {}
    return step;
  }

  function createPoolInstance(size) {
    var viewport = createViewport();
    var mochi = new global.FiezelMochi(viewport, {
      mood: 'dots',
      badge: null,       // Badges purple GONE on idle! Only appears when thinking
      aura: null,
      showHands: true,
      showEars: true,
      showTail: false,
      width: size.w,
      height: size.h
    });

    // Wire up tactile tap & click feedback
    mochi.onTap = function () {
      interactTouch(mochi);
    };

    viewport.addEventListener('click', function (e) {
      e.stopPropagation();
      interactTouch(mochi);
    });

    // Responsive ResizeObserver, re-pointed at whichever host holds the viewport
    var ro = null;
    if (typeof global.ResizeObserver !== 'undefined') {
      ro = new global.ResizeObserver(function (entries) {
        for (var r = 0; r < entries.length; r++) {
          var cr = entries[r].contentRect;
          if (entries[r].target === pool.host && cr.width > 0 && cr.height > 0 && pool.mochi) {
            pool.mochi.updateSize(cr.width, cr.height);
          }
        }
      });
    }

    pool.mochi = mochi;
    pool.viewport = viewport;
    pool.ro = ro;
  }

  function hookHost(host) {
    if (host.__mochiHooked) return;
    host.__mochiHooked = true;

    // Hook element react method
    var origReact = typeof host.react === 'function' ? host.react.bind(host) : null;
    host.react = function (evt, detail) {
      var ret = true;
      var isCustom3dEvent = (evt === 'question-shown' || evt === 'listening-start' || evt === 'listening-stop' || evt === 'speak-start' || evt === 'speak-end' || evt === 'hover-answer' || evt === 'hover-leave' || evt === 'answer-picked' || evt === 'idle');
      // A host that shows the 2D rig again (Mochi moved to a newer host) gets every event.
      if (origReact && (!isCustom3dEvent || !host.__mochiInstance)) {
        try { ret = origReact(evt, detail); } catch (_) {}
      }
      if (!host.__mochiInstance) return ret;
      var m = host.__mochiInstance;

      if (syncStrictModeOnMochi(m)) {
        host.__mochiHoldUntil = 0;
        m.setMood('dots');
        m.setBadge(null);
        m.setFx(null);
        m.setAura(null);
        if (evt === 'speaking' || evt === 'talk' || evt === 'listening-start') {
          if (typeof m.setTalking === 'function') m.setTalking(true, (detail && detail.duration) ? detail.duration : 0);
          m.triggerHandGesture('wave', 2.2);
        } else if (evt === 'speaking-stop' || evt === 'listening-stop') {
          if (typeof m.setTalking === 'function') m.setTalking(false);
          m.retractHands();
        } else if (evt === 'greeting' || evt === 'lesson-start' || evt === 'session-start' || evt === 'welcome-back' || evt === 'hover-answer') {
          m.triggerHandGesture('wave', 1.8);
        } else {
          m.retractHands();
        }
        applySessionAccessories(m, host);
        return ret;
      }

      switch (evt) {
        case 'correct':
          host.__mochiHoldUntil = Date.now() + 2200;
          m.setMood('happy');
          m.setAura('green');
          m.setFx('stars');
          m.triggerHop(0.38);
          m.triggerHandGesture('cheer', 1.8);
          setTimeout(function () {
            if (Date.now() >= (host.__mochiHoldUntil || 0) && host.__mochiInstance) {
              m.setMood('dots');
              m.setBadge(null);
              m.setAura(null);
              m.setFx(null);
              m.retractHands();
              applySessionAccessories(m, host);
            }
          }, 2300);
          break;
        case 'wrong':
          // Toddler pout (manyun) on wrong answers!
          host.__mochiHoldUntil = Date.now() + 2000;
          m.setMood('pout');
          m.setAura('pink');
          m.setFx(null);
          m.triggerHandGesture('sulk', 2.0);
          setTimeout(function () {
            if (Date.now() >= (host.__mochiHoldUntil || 0) && host.__mochiInstance) {
              m.setMood('dots');
              m.setBadge(null);
              m.setAura(null);
              m.setFx(null);
              m.retractHands();
              applySessionAccessories(m, host);
            }
          }, 2100);
          break;
        case 'listening-start':
          m.setMood('dots');
          m.setBadge(null);
          m.setAccessory('headset');
          m.setAura('blue');
          // Do NOT force generic talking here before real audio frames play;
          // real speech lip-sync is driven by syncAudioElement / startSpeechSync!
          if (typeof m.triggerEarWiggle === 'function') m.triggerEarWiggle(1.2);
          break;
        case 'listening-stop':
          m.setMood('dots');
          m.setBadge(null);
          stopSpeechSync();
          if (typeof m.setTalking === 'function') m.setTalking(false);
          m.retractHands();
          applySessionAccessories(m, host);
          break;
        case 'speak-start':
        case 'speaking':
        case 'talk':
          if (!_speechSyncState.active && typeof m.setTalking === 'function') {
            m.setTalking(true, (detail && detail.duration) ? detail.duration : 0);
          }
          break;
        case 'speak-end':
        case 'speaking-stop':
          if (!_speechSyncState.active && typeof m.setTalking === 'function') {
            m.setTalking(false);
          }
          break;
        case 'think':
        case 'thinking':
        case 'evaluating':
        case 'analyzing':
        case 'loading':
          if (typeof m.setThinking === 'function') m.setThinking(true);
          else { m.setBadge('chat_purple'); m.setAura('purple'); }
          break;
        case 'think-end':
        case 'thinking-end':
        case 'think-stop':
          if (typeof m.setThinking === 'function') m.setThinking(false);
          else { m.setBadge(null); m.setAura(null); }
          applySessionAccessories(m, host);
          break;
        case 'question-shown':
          host.__mochiHoldUntil = 0;
          m.setMood('dots');
          m.setBadge(null); // Purple badge GONE on question shown!
          m.setAura(null);
          m.retractHands();
          if (typeof m.triggerEarWiggle === 'function') m.triggerEarWiggle(1.3);
          applySessionAccessories(m, host);
          break;
        case 'idle':
          host.__mochiHoldUntil = 0;
          m.setMood('dots');
          m.setBadge(null); // Purple badge GONE on idle!
          m.setAura(null);
          m.setFx(null);
          m.retractHands();
          applySessionAccessories(m, host);
          break;
        case 'hover-answer':
          m.triggerHandGesture('wave', 1.5);
          if (typeof m.triggerEarWiggle === 'function') m.triggerEarWiggle(0.8);
          break;
        case 'hover-leave':
          m.retractHands();
          break;
        case 'answer-picked':
          m.setMood('dots');
          m.setBadge(null);
          if (typeof m.triggerEarWiggle === 'function') m.triggerEarWiggle(1.0);
          break;
        case 'reward':
        case 'milestone':
        case 'level-up':
        case 'completion':
        case 'lesson-complete':
          if (detectSession(host) === 'home') {
            m.setMood('dots');
            m.setBadge(null);
            m.setAura(null);
            m.setFx(null);
            m.retractHands();
            m.autoExpressions = false;
            m.triggerHop(0.14);
            break;
          }
          host.__mochiHoldUntil = Date.now() + 2500;
          m.setMood('happy');
          m.setAura('amber');
          m.setFx('stars');
          m.triggerHop(0.35);
          m.triggerHandGesture('cheer', 1.8);
          if (typeof m.triggerEarWiggle === 'function') m.triggerEarWiggle(1.6);
          setTimeout(function () {
            if (Date.now() >= (host.__mochiHoldUntil || 0) && host.__mochiInstance) {
              m.setMood('dots');
              m.setBadge(null);
              m.setAura(null);
              m.setFx(null);
              m.retractHands();
              applySessionAccessories(m, host);
            }
          }, 2600);
          break;
        case 'lesson-start':
        case 'session-start':
        case 'greeting':
        case 'welcome-back':
        case 'onboard':
          host.__mochiHoldUntil = 0;
          m.setMood('dots');
          m.setBadge(null);
          m.triggerHop(0.25);
          m.triggerHandGesture('wave', 1.4);
          if (typeof m.triggerEarWiggle === 'function') m.triggerEarWiggle(1.3);
          applySessionAccessories(m, host);
          break;
        case 'curious':
        case 'encouraging':
          host.__mochiHoldUntil = 0;
          m.setMood('dots');
          m.setBadge(null);
          if (typeof m.triggerEarWiggle === 'function') m.triggerEarWiggle(1.3);
          applySessionAccessories(m, host);
          break;
        case 'wake':
          m.setMood('dots');
          m.setBadge(null);
          m.triggerHop(0.22);
          if (typeof m.triggerEarWiggle === 'function') m.triggerEarWiggle(1.3);
          applySessionAccessories(m, host);
          break;
      }
      return ret;
    };

    // Hook element setState method
    var origSetState = typeof host.setState === 'function' ? host.setState.bind(host) : null;
    host.setState = function (name, opts) {
      var ret = true;
      if (origSetState) {
        try { ret = origSetState(name, opts); } catch (_) {}
      }
      if (!host.__mochiInstance) return ret;
      var m = host.__mochiInstance;

      if (syncStrictModeOnMochi(m)) {
        m.setMood('dots');
        m.setBadge(null);
        m.setFx(null);
        m.setAura(null);
        if (name === 'greeting' || name === 'lesson-start' || name === 'session-start' || name === 'welcome-back') {
          m.triggerHandGesture('wave', 1.8);
        } else {
          m.retractHands();
        }
        applySessionAccessories(m, host);
        return ret;
      }

      // If hold timer is active, do not let low-priority states stomp active mood
      if (Date.now() < (host.__mochiHoldUntil || 0) &&
          (name === 'idle' || name === 'encouraging' || name === 'curious')) {
        return ret;
      }

      switch (name) {
        case 'celebrating':
        case 'proud':
        case 'love':
          m.setMood('happy');
          m.setAura('green');
          m.setFx('stars');
          m.triggerHop(0.35);
          m.triggerHandGesture('cheer', 1.8);
          if (typeof m.triggerEarWiggle === 'function') m.triggerEarWiggle(1.3);
          break;
        case 'sad':
        case 'confused':
          m.setMood('pout');
          m.setAura('pink');
          m.setFx(null);
          m.triggerHandGesture('sulk', 2.0);
          break;
        case 'thinking':
          if (typeof m.setThinking === 'function') m.setThinking(true);
          else { m.setBadge('chat_purple'); m.setAura('purple'); }
          break;
        case 'listening':
          m.setMood('dots');
          m.setBadge(null);
          m.setAccessory('headset');
          m.setAura('blue');
          if (typeof m.triggerEarWiggle === 'function') m.triggerEarWiggle(1.3);
          break;
        case 'reading':
          m.setMood('dots');
          m.setBadge(null);
          m.setAccessory('glasses');
          m.setAura(null);
          break;
        case 'writing':
          m.setMood('dots');
          m.setBadge(null);
          m.setAccessory('pencil');
          m.setAura(null);
          break;
        case 'curious':
        case 'encouraging':
          m.setMood('dots');
          m.setBadge(null);
          if (typeof m.triggerEarWiggle === 'function') m.triggerEarWiggle(1.3);
          applySessionAccessories(m, host);
          break;
        case 'lesson-start':
        case 'session-start':
        case 'greeting':
        case 'welcome-back':
        case 'onboard':
          m.setMood('dots');
          m.setBadge(null);
          m.triggerHop(0.25);
          m.triggerHandGesture('wave', 1.4);
          if (typeof m.triggerEarWiggle === 'function') m.triggerEarWiggle(1.3);
          applySessionAccessories(m, host);
          break;
        case 'sleepy':
          m.setMood('sleepy');
          m.setBadge(null);
          m.setAura(null);
          break;
        case 'idle':
          m.setMood('dots');
          m.setBadge(null);
          m.setFx(null);
          m.retractHands();
          if (typeof m.triggerEarWiggle === 'function') m.triggerEarWiggle(0.9);
          applySessionAccessories(m, host);
          break;
      }
      return ret;
    };

    var origSetViseme = typeof host.setViseme === 'function' ? host.setViseme.bind(host) : null;
    host.setViseme = function (shape) {
      var ret = true;
      if (origSetViseme) {
        try { ret = origSetViseme(shape); } catch (_) {}
      }
      if (!host.__mochiInstance || _speechSyncState.active) return ret;
      var m = host.__mochiInstance;
      if (typeof m.setViseme === 'function') {
        var map = { rest: null, small: 'E', open: 'A', wide: 'I', round: 'O' };
        var mapped = Object.prototype.hasOwnProperty.call(map, shape) ? map[shape] : shape;
        m.setViseme(mapped, 0.9);
      }
      return ret;
    };

  }

  function releaseHost(host) {
    if (!host) return;
    host.__mochiInstance = null;
    host.__mochiAttached = false;
    host.__mochiHoldUntil = 0;
    try {
      host.classList.remove('mochi-active');
      host.classList.remove('has-3d-mochi');
    } catch (_) {}
    var svg = host.querySelector ? host.querySelector('.fz-svg') : null;
    if (svg) {
      svg.style.removeProperty('opacity');
      svg.style.removeProperty('display');
      svg.style.removeProperty('visibility');
    }
    var fallbackImg = host.querySelector ? host.querySelector('.fz-vissol-mascot-img, .fz-vissol-mascot-fallback-svg') : null;
    if (fallbackImg) {
      fallbackImg.style.removeProperty('opacity');
      fallbackImg.style.removeProperty('display');
      fallbackImg.style.removeProperty('visibility');
    }
    if (pool.ro) {
      try { pool.ro.unobserve(host); } catch (_) {}
    }
    if (pool.viewport && pool.viewport.parentNode === host) host.removeChild(pool.viewport);
    if (pool.host === host) pool.host = null;
  }

  function mountOn(host) {
    if (pool.host === host && host.__mochiInstance) return;

    // Ensure host has relative positioning so viewport covers it without breaking Home flex centering
    var isHomeHost = !!(host.classList && host.classList.contains('fz-vissol-mascot-wrap'));
    host.style.position = 'relative';
    if (!isHomeHost) {
      host.style.display = 'block';
    }
    if (host.closest('.fsl-mascot-slot') || host.closest('.jlpt-mascot-slot') || host.classList.contains('jlpt-mascot') || host.classList.contains('zh-ls-mochi') || host.closest('.zh-ls-stage')) {
      host.style.width = '100%';
      host.style.height = '100%';
    }
    var size = measureHost(host);

    if (!pool.mochi) {
      try {
        createPoolInstance(size);
      } catch (err) {
        // No WebGL here: every host keeps its 2D rig, and we stop retrying on each scan.
        console.warn('[FiezelMochiCompanion] Failed to initialize 3D Mochi:', err);
        pool.failed = true;
        try {
          var fb = host.querySelector ? host.querySelector('.fz-vissol-mascot-img') : null;
          if (fb) {
            fb.style.removeProperty('opacity');
            fb.style.removeProperty('display');
            fb.style.removeProperty('visibility');
          }
          host.classList.remove('has-3d-mochi');
        } catch (_) {}
        return;
      }
    }

    if (pool.host && pool.host !== host) releaseHost(pool.host);
    if (pool.parkTimer) {
      clearTimeout(pool.parkTimer);
      pool.parkTimer = null;
    }

    var m = pool.mochi;
    host.__mochiAttached = true;
    host.__mochiInstance = m;
    host.__mochiHoldUntil = 0;
    host.classList.add('mochi-active');
    host.classList.add('has-3d-mochi');
    hookHost(host);

    // Hide the 2D SVG or fallback image visually while preserving it in the DOM for a11y & tests
    var svg = host.querySelector('.fz-svg');
    if (svg) {
      svg.style.setProperty('opacity', '0', 'important');
      svg.style.setProperty('display', 'none', 'important');
      svg.style.setProperty('visibility', 'hidden', 'important');
    }
    var fallbackImg = host.querySelector('.fz-vissol-mascot-img, .fz-vissol-mascot-fallback-svg');
    if (fallbackImg) {
      fallbackImg.style.setProperty('opacity', '0', 'important');
      fallbackImg.style.setProperty('display', 'none', 'important');
      fallbackImg.style.setProperty('visibility', 'hidden', 'important');
    }

    host.appendChild(pool.viewport);
    pool.host = host;
    if (pool.ro) pool.ro.observe(host);
    m.updateSize(size.w, size.h);

    // Apply session mood + accessories BEFORE first visible resumed frame so Home Mochi never flashes bare 'dots' -> headset jump
    try {
      var targetSession = detectSession(host);
      m.setBadge(null); // Purple badge GONE on mount/idle!
      m.setFx(null);
      m.retractHands();
      if (m.mood !== 'dots') m.setMood('dots');
      applySessionAccessories(m, host);
      m.resume();
      if (targetSession !== 'home' && typeof m.triggerEarWiggle === 'function') m.triggerEarWiggle(1.1);
    } catch (_) {}

    // Re-calibrate size after CSS modal/card pop animations settle (280ms) ONLY if box actually changed
    setTimeout(function () {
      try {
        if (pool.host === host && pool.mochi) {
          var r = host.getBoundingClientRect();
          var rw = Math.round(r.width);
          var rh = Math.round(r.height);
          if (rw > 20 && rh > 20 && (Math.abs(rw - (pool.mochi.width || 0)) >= 2 || Math.abs(rh - (pool.mochi.height || 0)) >= 2)) {
            pool.mochi.updateSize(rw, rh);
          }
        }
      } catch (_) {}
    }, 280);
  }

  function destroyPool() {
    if (pool.parkTimer) {
      clearTimeout(pool.parkTimer);
      pool.parkTimer = null;
    }
    if (pool.host) releaseHost(pool.host);
    if (pool.ro) {
      try { pool.ro.disconnect(); } catch (_) {}
    }
    if (pool.mochi) {
      try { pool.mochi.destroy(); } catch (_) {}
    }
    pool.mochi = null;
    pool.viewport = null;
    pool.ro = null;
  }

  function park() {
    if (pool.host) releaseHost(pool.host);
    if (!pool.mochi) return;
    pool.mochi.pause();
    if (!pool.parkTimer) pool.parkTimer = setTimeout(destroyPool, PARK_TTL_MS);
  }

  // Judge the slot, not the host: CSS keeps some hosts (.writing-mascot, .path-mascot)
  // display:none until they hold the viewport, so the host alone would never qualify.
  function isRendered(el) {
    return (el.parentElement || el).getClientRects().length > 0;
  }

  function isActiveStageHost(el) {
    if (!el || !el.closest) return false;
    return !!(
      el.closest('.fiezel-ob') ||
      el.closest('.quiz-stage') ||
      el.closest('.quiz-shell') ||
      el.closest('.fsl-player') ||
      el.closest('.fsl-mascot-slot') ||
      el.closest('.jlpt-mascot-slot') ||
      el.closest('#listeningPanelModal') ||
      el.closest('.zh-ls-stage') ||
      el.closest('.zh-ls-stage-card') ||
      el.closest('.zh-ls-shell') ||
      (el.classList && el.classList.contains('zh-ls-mochi')) ||
      el.closest('.writing-stage') ||
      el.closest('.lesson-stage-paw') ||
      el.closest('.lesson-mascot') ||
      el.closest('.result-stage') ||
      el.closest('.fz-sos-modal') ||
      el.closest('.fz-sos-stage')
    );
  }

  // Is host `a` a better home for Mochi than host `b`? Rendered beats display:none, then
  // active practice/quiz stages beat the Home card, while transient home overlays/popups
  // never steal Mochi off Home's stable stage.
  function outranks(a, b) {
    var ra = isRendered(a), rb = isRendered(b);
    if (ra !== rb) return ra;
    var aIsHome = a.classList.contains('fz-vissol-mascot-wrap') || !!a.closest('.tactile-welcome-bar');
    var bIsHome = b.classList.contains('fz-vissol-mascot-wrap') || !!b.closest('.tactile-welcome-bar');
    if (aIsHome !== bIsHome) {
      if (aIsHome) return !isActiveStageHost(b);
      return isActiveStageHost(a);
    }
    if (a.__mochiSeen !== b.__mochiSeen) return a.__mochiSeen > b.__mochiSeen;
    return a.offsetWidth * a.offsetHeight > b.offsetWidth * b.offsetHeight;
  }

  function pickHost() {
    var mascots = global.document.querySelectorAll('fiezel-mascot, .fz-vissol-mascot-wrap');
    var stamp = 0;
    var best = (pool.host && pool.host.isConnected) ? pool.host : null;
    for (var i = 0; i < mascots.length; i++) {
      var el = mascots[i];
      if (!el.__mochiSeen) {
        // Hosts that appear in the same scan share a stamp; size breaks the tie.
        if (!stamp) stamp = ++seenSeq;
        el.__mochiSeen = stamp;
      }
      if (el === best || !isPracticeHost(el)) continue;
      if (!best || outranks(el, best)) best = el;
    }
    return best;
  }

  function scanAndAttach() {
    try {
      if (!motionAllowed()) {
        if (pool.mochi) destroyPool();
        try {
          var wraps = global.document.querySelectorAll('.fz-vissol-mascot-wrap');
          for (var w = 0; w < wraps.length; w++) {
            wraps[w].classList.remove('has-3d-mochi', 'mochi-active');
            var img = wraps[w].querySelector('.fz-vissol-mascot-img');
            if (img) {
              img.style.removeProperty('display');
              img.style.removeProperty('opacity');
              img.style.removeProperty('visibility');
            }
          }
        } catch (_) {}
        return;
      }
      if (!global.FiezelMochi) {
        ensureMochiModule();
        return;
      }
      if (pool.failed) return;
      var best = pickHost();
      if (best) mountOn(best);
      else park();
    } catch (_) {}
  }

  function attachMochi(host) {
    if (!host || !motionAllowed() || !isPracticeHost(host)) return;
    // An explicit attach outranks every host discovered so far.
    host.__mochiSeen = ++seenSeq;
    if (!global.FiezelMochi) {
      ensureMochiModule();
      return;
    }
    if (pool.failed) return;
    try { mountOn(host); } catch (_) {}
  }

  // Load FiezelMochi module if not yet loaded
  var moduleLoading = false;
  function ensureMochiModule() {
    if (global.FiezelMochi) {
      scanAndAttach();
      return;
    }
    if (moduleLoading) return;
    moduleLoading = true;
    var base = '';
    try {
      base = new URL('.', window.location.href).href;
    } catch (_) {
      base = './';
    }
    var candidatePaths = [
      new URL('mochi-mascot/fiezel-mochi.js', window.location.href).href,
      base + 'mochi-mascot/fiezel-mochi.js',
      '/app/mochi-mascot/fiezel-mochi.js',
      './mochi-mascot/fiezel-mochi.js'
    ];
    function tryNext(idx) {
      if (idx >= candidatePaths.length) {
        moduleLoading = false;
        return;
      }
      import(candidatePaths[idx]).then(function (mod) {
        if (mod && mod.FiezelMochi) global.FiezelMochi = mod.FiezelMochi;
        moduleLoading = false;
        scanAndAttach();
      }).catch(function () {
        tryNext(idx + 1);
      });
    }
    tryNext(0);
  }

  // Only a new <fiezel-mascot> or the loss of the current host can change who holds Mochi.
  function needsRescan(mutations) {
    if (pool.host && !pool.host.isConnected) return true;
    for (var i = 0; i < mutations.length; i++) {
      var added = mutations[i].addedNodes;
      if (!added) continue;
      for (var j = 0; j < added.length; j++) {
        var n = added[j];
        if (n.nodeType !== 1) continue;
        if (n.localName === 'fiezel-mascot' ||
            (n.classList && n.classList.contains('fz-vissol-mascot-wrap')) ||
            (n.firstElementChild && n.querySelector('fiezel-mascot, .fz-vissol-mascot-wrap'))) return true;
      }
    }
    return false;
  }

  function isSplashActive() {
    if (global.__fiezelBootSplashDismissed) return false;
    try {
      var docEl = global.document.documentElement;
      if (docEl && docEl.classList && (docEl.classList.contains('fz-app-open') || !docEl.classList.contains('fz-booting'))) {
        return false;
      }
    } catch (_) {}
    var sp = global.document.getElementById('fiezelBootSplash') ||
             global.document.querySelector('[data-fiezel-boot-splash]:not([data-fiezel-boot-claimed="disposed"])');
    if (!sp || !sp.parentNode || sp.classList.contains('is-leaving')) return false;
    try { if (sp.getClientRects && sp.getClientRects().length === 0) return false; } catch (_) {}
    return true;
  }

  function init() {
    function start() {
      ensureMochiModule();

      // One body-wide MutationObserver hands Mochi to new quiz stages and practice panels.
      // It runs before paint, so a re-rendered question never flashes the 2D rig first.
      try {
        var mo = new MutationObserver(function (mutations) {
          if (pool._manuallyPaused) return;
          if (needsRescan(mutations)) scanAndAttach();
        });
        mo.observe(global.document.body || global.document.documentElement, {
          childList: true,
          subtree: true
        });
      } catch (_) {}

      // Global custom element defined hook
      if (global.customElements && typeof global.customElements.whenDefined === 'function') {
        global.customElements.whenDefined('fiezel-mascot').then(function () {
          if (!pool._manuallyPaused) scanAndAttach();
        }).catch(function () {});
      }
    }

    if (isSplashActive()) {
      var started = false;
      var checkTimer = null;
      var fallbackTimer = null;
      var safetyTimer = null;
      function onceStart() {
        if (started) return;
        started = true;
        if (checkTimer) { clearInterval(checkTimer); checkTimer = null; }
        if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = null; }
        if (safetyTimer) { clearInterval(safetyTimer); safetyTimer = null; }
        start();
      }
      checkTimer = setInterval(function () {
        if (!isSplashActive()) onceStart();
      }, 120);
      try {
        global.addEventListener('fiezel:splash-dismissed', onceStart, { once: true });
      } catch (_) {}
      fallbackTimer = setTimeout(function () {
        if (!isSplashActive()) {
          onceStart();
        } else {
          if (checkTimer) { clearInterval(checkTimer); checkTimer = null; }
          safetyTimer = setInterval(function () {
            if (!isSplashActive()) onceStart();
          }, 250);
        }
      }, 5000);
    } else {
      start();
    }
  }

  if (global.document.readyState === 'loading') {
    global.document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  // =========================================================================
  // Universal Real-Time Audio + Vowel Phonetic Lip-Sync Engine (EN / JA / ZH)
  // Synchronizes 3D Mochi's mouth 1:1 to HTMLAudioElement currentTime + WebAudio
  // formant/RMS energy + phonetic vowel sequences, snapping closed on pause/silence.
  // =========================================================================
  var _audioMediaSourceMap = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  var _speechSyncState = {
    active: false,
    text: '',
    lang: 'en',
    audioEl: null,
    turns: null,
    activeTurnIdx: -2,
    rafId: 0
  };

  function getSafeSharedAudioContext() {
    try {
      var Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) return null;
      var ctx = global.__fiezelSharedAudioContext;
      if (!ctx || ctx.state === 'closed') {
        ctx = new Ctx();
        global.__fiezelSharedAudioContext = ctx;
      }
      if (ctx.state === 'suspended') {
        try { ctx.resume(); } catch (_) {}
      }
      return ctx;
    } catch (_) {
      return null;
    }
  }

  function isSafeSameOriginOrBlobAudio(audioEl) {
    try {
      if (!audioEl) return false;
      var src = String(audioEl.currentSrc || audioEl.src || '').trim();
      if (!src) return false;
      if (src.indexOf('blob:') === 0 || src.indexOf('data:') === 0) return true;
      var u = new URL(src, global.location ? global.location.href : 'http://localhost/');
      return !!(global.location && u.origin === global.location.origin);
    } catch (_) {
      return false;
    }
  }

  function tryAttachElementAnalyser(audioEl) {
    try {
      if (!pool.mochi || typeof pool.mochi.attachAudioAnalyser !== 'function' || !_audioMediaSourceMap) return false;
      if (!isSafeSameOriginOrBlobAudio(audioEl)) return false;
      var ctx = getSafeSharedAudioContext();
      if (!ctx || ctx.state !== 'running') return false;
      var entry = _audioMediaSourceMap.get(audioEl);
      if (!entry) {
        var sourceNode = ctx.createMediaElementSource(audioEl);
        var analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.45;
        sourceNode.connect(analyser);
        analyser.connect(ctx.destination);
        entry = { ctx: ctx, sourceNode: sourceNode, analyser: analyser };
        _audioMediaSourceMap.set(audioEl, entry);
      }
      pool.mochi.attachAudioAnalyser(entry.analyser, entry.ctx.sampleRate || 24000);
      return true;
    } catch (_) {
      return false;
    }
  }

  function normalizeLipSyncLang(raw, sampleText) {
    var v = String(raw || '').toLowerCase();
    if (v.indexOf('ja') === 0) return 'ja';
    if (v.indexOf('zh') === 0 || v.indexOf('cmn') === 0) return 'zh';
    if (v.indexOf('en') === 0) return 'en';
    var s = String(sampleText || '');
    if (/[\u3040-\u30FF]/.test(s)) return 'ja';
    if (/[\u4E00-\u9FAF]/.test(s)) return 'zh';
    return 'en';
  }

  function cancelSpeechRaf() {
    if (_speechSyncState.rafId && typeof global.cancelAnimationFrame === 'function') {
      try { global.cancelAnimationFrame(_speechSyncState.rafId); } catch (_) {}
    }
    _speechSyncState.rafId = 0;
  }

  function stopSpeechSync() {
    cancelSpeechRaf();
    var sosActive = false;
    try {
      sosActive = !!(global.FiezelMochiVoiceSos && typeof global.FiezelMochiVoiceSos.isCallActive === 'function' && global.FiezelMochiVoiceSos.isCallActive());
    } catch (_) {}
    _speechSyncState.active = false;
    _speechSyncState.text = '';
    _speechSyncState.audioEl = null;
    _speechSyncState.turns = null;
    _speechSyncState.activeTurnIdx = -2;
    if (pool.mochi && !sosActive) {
      try {
        if (typeof pool.mochi.detachAudioAnalyser === 'function') pool.mochi.detachAudioAnalyser();
        if (typeof pool.mochi.setTalking === 'function') pool.mochi.setTalking(false);
        if (typeof pool.mochi.setViseme === 'function') pool.mochi.setViseme(null);
      } catch (_) {}
    }
  }

  function startSpeechSync(scriptText, lang, durationSec, turnTimeline, deferUntilAudio) {
    var clean = String(scriptText || '').trim();
    if (!clean) return;
    scanAndAttach();
    var normLang = normalizeLipSyncLang(lang, clean);
    _speechSyncState.active = true;
    _speechSyncState.text = clean;
    _speechSyncState.lang = normLang;
    _speechSyncState.turns = Array.isArray(turnTimeline) && turnTimeline.length > 0 ? turnTimeline : null;
    _speechSyncState.activeTurnIdx = -2;
    if (pool.mochi && typeof pool.mochi.speakPhrase === 'function') {
      if (deferUntilAudio) {
        if (typeof pool.mochi.setTalking === 'function') pool.mochi.setTalking(false);
      } else if (!_speechSyncState.turns) {
        pool.mochi.speakPhrase(clean, normLang, Number(durationSec) > 0 ? Number(durationSec) : 0);
      }
    }
  }

  function updateSpeechProgress(currentTimeSec, durationSec) {
    if (!_speechSyncState.active || !pool.mochi) return;
    var m = pool.mochi;
    var cur = Number(currentTimeSec) || 0;
    var dur = Number(durationSec) || 0;

    // Multi-turn timestamp precision (e.g. JLPT Chokai multi-character dialogue with silence gaps)
    if (_speechSyncState.turns && _speechSyncState.turns.length > 0) {
      var matchedIdx = -1;
      var matchedTurn = null;
      for (var i = 0; i < _speechSyncState.turns.length; i++) {
        var t = _speechSyncState.turns[i];
        if (t && cur >= (Number(t.start) || 0) && cur <= (Number(t.end) || 0)) {
          matchedIdx = i;
          matchedTurn = t;
          break;
        }
      }
      if (matchedIdx === -1 || !matchedTurn) {
        // Inter-turn pause / thinking pocket: Mochi closes lips completely!
        if (_speechSyncState.activeTurnIdx !== -1) {
          _speechSyncState.activeTurnIdx = -1;
          if (typeof m.setTalking === 'function') m.setTalking(false);
        }
        return;
      }
      var rate = (_speechSyncState.audioEl && _speechSyncState.audioEl.playbackRate > 0) ? _speechSyncState.audioEl.playbackRate : 1.0;
      var turnSpan = Math.max(0.15, ((Number(matchedTurn.end) || 0) - (Number(matchedTurn.start) || 0)) / rate);
      if (_speechSyncState.activeTurnIdx !== matchedIdx) {
        _speechSyncState.activeTurnIdx = matchedIdx;
        if (typeof m.speakPhrase === 'function') {
          m.speakPhrase(String(matchedTurn.text || _speechSyncState.text), _speechSyncState.lang, turnSpan);
        }
      }
      if (typeof m.syncSpeechClock === 'function') {
        m.syncSpeechClock((cur - (Number(matchedTurn.start) || 0)) / rate, turnSpan);
      }
      return;
    }

    if (!m.isTalking && _speechSyncState.text && typeof m.speakPhrase === 'function') {
      var effRate = (_speechSyncState.audioEl && _speechSyncState.audioEl.playbackRate > 0) ? _speechSyncState.audioEl.playbackRate : 1.0;
      var effDur = dur > 0.15 ? (dur / effRate) : 0;
      m.speakPhrase(_speechSyncState.text, _speechSyncState.lang, effDur);
    }
    if (dur > 0.15 && typeof m.syncSpeechClock === 'function') {
      m.syncSpeechClock(cur, dur);
    }
  }

  function stepAudioSyncFrame() {
    _speechSyncState.rafId = 0;
    var el = _speechSyncState.audioEl;
    if (!_speechSyncState.active || !el) return;
    if (el.ended || el.error) {
      stopSpeechSync();
      return;
    }
    if (el.paused) {
      if (pool.mochi && pool.mochi.isTalking && typeof pool.mochi.setTalking === 'function') {
        pool.mochi.setTalking(false);
      }
    } else if ((el.currentTime || 0) > 0.005 || el.readyState >= 3) {
      updateSpeechProgress(el.currentTime || 0, el.duration || 0);
    }
    if (typeof global.requestAnimationFrame === 'function') {
      _speechSyncState.rafId = global.requestAnimationFrame(stepAudioSyncFrame);
    }
  }

  function bindPlaybackAudio(audioEl) {
    if (!audioEl || typeof audioEl.addEventListener !== 'function') return;
    _speechSyncState.audioEl = audioEl;
    var startLoop = function () {
      if (!_speechSyncState.active && _speechSyncState.text) {
        _speechSyncState.active = true;
      }
      if (!_speechSyncState.active) return;
      tryAttachElementAnalyser(audioEl);
      var rate = audioEl.playbackRate > 0 ? audioEl.playbackRate : 1.0;
      var dur = (Number.isFinite(audioEl.duration) && audioEl.duration > 0.15) ? (audioEl.duration / rate) : 0;
      if (pool.mochi && !_speechSyncState.turns && _speechSyncState.text && typeof pool.mochi.speakPhrase === 'function') {
        pool.mochi.speakPhrase(_speechSyncState.text, _speechSyncState.lang, dur);
      }
      cancelSpeechRaf();
      if (typeof global.requestAnimationFrame === 'function') {
        _speechSyncState.rafId = global.requestAnimationFrame(stepAudioSyncFrame);
      }
    };
    var onPause = function () {
      if (_speechSyncState.audioEl !== audioEl) return;
      if (audioEl.ended) {
        stopSpeechSync();
      } else if (pool.mochi && typeof pool.mochi.setTalking === 'function') {
        pool.mochi.setTalking(false);
      }
    };
    var onDone = function () {
      if (_speechSyncState.audioEl === audioEl) stopSpeechSync();
    };
    audioEl.addEventListener('playing', startLoop);
    audioEl.addEventListener('loadedmetadata', function () {
      if (!audioEl.paused && _speechSyncState.audioEl === audioEl) startLoop();
    });
    audioEl.addEventListener('pause', onPause);
    audioEl.addEventListener('ended', onDone);
    audioEl.addEventListener('error', onDone);
    if (!audioEl.paused && audioEl.readyState >= 2) startLoop();
  }

  function syncAudioElement(audioEl, scriptText, lang, turnTimeline) {
    startSpeechSync(scriptText, lang, 0, turnTimeline, true);
    bindPlaybackAudio(audioEl);
  }

  // Real-time Audio / Speech Watcher: Fallback ONLY when no explicit speech-sync or SOS call is active
  if (typeof global.setInterval !== 'undefined') {
    global.setInterval(function () {
      try {
        if (pool._manuallyPaused || !pool.mochi || !pool.host || pool.mochi._paused) return;
        if (global.document && global.document.hidden) return;
        if (_speechSyncState.active) return;
        if (global.FiezelMochiVoiceSos && typeof global.FiezelMochiVoiceSos.isCallActive === 'function' && global.FiezelMochiVoiceSos.isCallActive()) return;
        var isSpeaking = false;
        if (typeof global.voiceIsSpeaking === 'function') isSpeaking = global.voiceIsSpeaking();
        else if (global.FiezelSpeechBridge && global.FiezelSpeechBridge.speaking && global.FiezelSpeechBridge.speaking()) isSpeaking = true;
        else if (global.FiezelPuterVoice && global.FiezelPuterVoice.status && global.FiezelPuterVoice.status().speaking) isSpeaking = true;

        if (pool._lastSpeaking !== isSpeaking) {
          pool._lastSpeaking = isSpeaking;
          if (typeof pool.mochi.setTalking === 'function') {
            pool.mochi.setTalking(isSpeaking);
          }
        }
      } catch (_) {}
    }, 180);
  }

  global.FiezelMochiCompanion = {
    scan: scanAndAttach,
    attach: attachMochi,
    getInstance: function () { return pool.mochi; },
    isFailed: function () { return !!pool.failed; },
    pause: function (opts) {
      pool._manuallyPaused = true;
      if (opts && opts.releaseWebGL) {
        try { destroyPool(); } catch (_) {}
        return;
      }
      try { if (pool.mochi && typeof pool.mochi.pause === 'function') pool.mochi.pause(); } catch (_) {}
    },
    suspendWebGL: function () {
      pool._manuallyPaused = true;
      try { destroyPool(); } catch (_) {}
    },
    resume: function () {
      pool._manuallyPaused = false;
      try { if (pool.mochi && typeof pool.mochi.resume === 'function') pool.mochi.resume(); } catch (_) {}
      try { scanAndAttach(); } catch (_) {}
    },
    setAccessory: function (acc) { if (pool.mochi && typeof pool.mochi.setAccessory === 'function') pool.mochi.setAccessory(acc); },
    setThinking: function (th) { if (pool.mochi && typeof pool.mochi.setThinking === 'function') pool.mochi.setThinking(th); },
    setTalking: function (tk, dur) { if (pool.mochi && typeof pool.mochi.setTalking === 'function') pool.mochi.setTalking(tk, dur); },
    startSpeechSync: startSpeechSync,
    updateSpeechProgress: updateSpeechProgress,
    stopSpeechSync: stopSpeechSync,
    bindPlaybackAudio: bindPlaybackAudio,
    syncAudioElement: syncAudioElement,
    interact: function (idx) { return interactTouch(pool.mochi, idx); },
    getVoiceSequence: function () { return TOUCH_VOICE_STEPS; },
    getCurrentStepIndex: function () { return touchStepIndex; }
  };

})(typeof self !== 'undefined' ? self : (typeof window !== 'undefined' ? window : null));
