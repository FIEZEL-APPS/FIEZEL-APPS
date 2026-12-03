/**
 * FIEZEL · features/pte/fiezel-pte-ui.js
 * Interactive Tactile UI Engine for PTE Academic Preparation Hub across all 4 official sections:
 * Speaking (RA, RS, DI, RL), Writing (SWT, Essay, WFD), Reading (R&W Dropdown FIB, Drag & Drop, Re-order),
 * and Listening (SST, Listening FIB, HIW) + 30-Day Guided Plan.
 * Provides deep pedagogical feedback: 3-Second Grammar Formula, Patent Collocations, Linking Words,
 * Distractor Analysis, and Indonesian sentence translation.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.FiezelPteUi = api;
    root.FiezelPteUI = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function pteLoc() {
    try {
      var i = (typeof self !== 'undefined' ? self : globalThis).FiezelI18n;
      return (i && typeof i.getLocale === 'function' && i.getLocale()) || 'id';
    } catch (_) { return 'id'; }
  }

  function pteIsId() {
    return pteLoc() === 'id';
  }

  function ptePick(en, id, vars) {
    try {
      var g = (typeof self !== 'undefined' ? self : globalThis);
      if (g && typeof g.FiezelLocPick === 'function') return g.FiezelLocPick(en, id, null, vars);
    } catch (_) {}
    var out = pteIsId() ? id : en;
    if (vars && typeof vars === 'object') {
      out = String(out || '').replace(/\{([a-zA-Z0-9_]+)\}/g, function (m, k) {
        return Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m;
      });
    }
    return out;
  }

  function pteDeepMerge(dst, src) {
    if (!src || typeof src !== 'object') return dst;
    var out = Object.assign({}, dst || {});
    Object.keys(src).forEach(function (k) {
      var sv = src[k];
      if (sv && typeof sv === 'object' && !Array.isArray(sv) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) {
        out[k] = pteDeepMerge(out[k], sv);
      } else {
        out[k] = sv;
      }
    });
    return out;
  }

  function applyPteSidecarItem(bankKey, rawItem) {
    if (!rawItem || pteIsId()) return rawItem;
    var def = BANK_FILES[bankKey];
    if (!def) return rawItem;
    var fKey = String(def.file || '').split('/').pop().replace(/\.json$/, '');
    var g = (typeof self !== 'undefined' ? self : globalThis);
    var ovFile = g.FiezelEnData && g.FiezelEnData.pteBank && g.FiezelEnData.pteBank.files && g.FiezelEnData.pteBank.files[fKey];
    var ov = ovFile && rawItem.id ? ovFile[String(rawItem.id)] : null;
    if (!ov) return rawItem;
    if (Array.isArray(rawItem.blanks)) {
      var nextBlanks = rawItem.blanks.map(function (b, bIdx) {
        var bOv = ov[String(bIdx)];
        return bOv ? pteDeepMerge(b, bOv) : b;
      });
      return Object.assign({}, rawItem, { blanks: nextBlanks });
    }
    return pteDeepMerge(rawItem, ov);
  }

  // Preloaded Content Bank Caches (All 15 Banks)
  var BANKS = {
    ra: [],
    rs: [],
    di: [],
    wfd: [],
    rwFib: [],
    rDd: [],
    ro: [],
    swt: [],
    essay: [],
    rl: [],
    sst: [],
    lf: [],
    hiw: [],
    templates: null,
    roadmap: null
  };

  if (typeof require === 'function') {
    try { BANKS.ra = require('../../content/pte/pte-read-aloud.json').items || []; } catch (_) {}
    try { BANKS.rs = require('../../content/pte/pte-repeat-sentence.json').items || []; } catch (_) {}
    try { BANKS.di = require('../../content/pte/pte-describe-image.json').items || []; } catch (_) {}
    try { BANKS.wfd = require('../../content/pte/pte-write-dictation.json').items || []; } catch (_) {}
    try { BANKS.rwFib = require('../../content/pte/pte-reading-fib.json').items || []; } catch (_) {}
    try { BANKS.rDd = require('../../content/pte/pte-reading-drag-drop.json').items || []; } catch (_) {}
    try { BANKS.ro = require('../../content/pte/pte-reorder-paragraphs.json').items || []; } catch (_) {}
    try { BANKS.swt = require('../../content/pte/pte-summarize-written-text.json').items || []; } catch (_) {}
    try { BANKS.essay = require('../../content/pte/pte-essay-writing.json').items || []; } catch (_) {}
    try { BANKS.rl = require('../../content/pte/pte-retell-lecture.json').items || []; } catch (_) {}
    try { BANKS.sst = require('../../content/pte/pte-summarize-spoken-text.json').items || []; } catch (_) {}
    try { BANKS.lf = require('../../content/pte/pte-listening-fib.json').items || []; } catch (_) {}
    try { BANKS.hiw = require('../../content/pte/pte-highlight-incorrect-words.json').items || []; } catch (_) {}
    try { BANKS.templates = require('../../content/pte/pte-templates.json') || null; } catch (_) {}
    try { BANKS.roadmap = require('../../content/pte/pte-daily-roadmap.json') || null; } catch (_) {}
  }

  function getSavedDay() {
    if (typeof localStorage !== 'undefined') {
      try {
        var v = parseInt(localStorage.getItem('fz_pte_current_day'), 10);
        if (v >= 1 && v <= 30) return v;
      } catch (_) {}
    }
    return 1;
  }

  function getSavedCompletedTasks() {
    if (typeof localStorage !== 'undefined') {
      try {
        var raw = localStorage.getItem('fz_pte_completed_tasks');
        if (raw) return JSON.parse(raw);
      } catch (_) {}
    }
    return [];
  }

  // Internal Reactive State
  var state = {
    section: 'plan', // 'plan' | 'speaking' | 'writing' | 'reading' | 'listening'
    mode: 'ra', // 'ra'|'rs'|'di'|'rl' | 'swt'|'essay'|'wfd' | 'rwFib'|'rDd'|'ro' | 'sst'|'lf'|'hiw'
    itemIndex: 0,
    timerState: 'idle', // 'idle' | 'preparing' | 'recording' | 'completed' | 'result'
    timerRemainingSec: 0,
    timerTotalSec: 40,
    timerInterval: null,
    silenceWatchdogTimer: null,
    speechRecognizer: null,
    speechTranscript: '',
    speechConfidence: 0,
    speechConfidences: [],
    speechStartTime: 0,
    isAudioPlaying: false,
    lastResult: null,
    overallEstimate: 42,
    templateOpen: false,
    silenceTriggered: false,
    selectedDay: getSavedDay(),
    completedTaskIds: getSavedCompletedTasks(),
    // Section-specific inputs
    rwFibSelections: {},
    rDdAssignments: {},
    rDdWordPool: [],
    roOrder: [],
    swtText: '',
    essayText: '',
    rlTranscript: '',
    sstText: '',
    wfdText: '',
    lfAnswers: {},
    hiwSelectedIndices: [],
    activeDeepFeedback: null,
    showGrammarGuide: false,
    speechErrorNotice: '',
    showManualSpeechInput: false
  };

  function playPearsonBeep() {
    if (typeof window !== 'undefined') {
      try {
        var ctx = getPteAudioContext();
        if (ctx) {
          var osc = ctx.createOscillator();
          var gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(1000, ctx.currentTime);
          gain.gain.setValueAtTime(0.25, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.2);
        }
      } catch (e) {
        console.warn('[PTE Beep]', e);
      }
    }
  }

  function armSilenceWatchdog() {
    if (state.silenceWatchdogTimer) clearTimeout(state.silenceWatchdogTimer);
    // Relaxed silence timeout to accommodate Web Speech API initialization and network delay:
    // If student has not spoken and VAD detected no audio within 8.5 seconds, recording halts
    state.silenceWatchdogTimer = setTimeout(function () {
      if (state.timerState === 'recording' && !pteHasUserSpoken && (!state.speechTranscript || !state.speechTranscript.trim())) {
        console.log('[PTE Silence Watchdog: No Speech Detected]');
        state.silenceTriggered = true;
        stopRecordingAndEvaluate();
      }
    }, 8500);
  }

  function disarmSilenceWatchdog() {
    if (state.silenceWatchdogTimer) {
      clearTimeout(state.silenceWatchdogTimer);
      state.silenceWatchdogTimer = null;
    }
  }

  function getEngine() {
    if (typeof globalThis !== 'undefined' && globalThis.FiezelPteEngine) {
      return globalThis.FiezelPteEngine;
    }
    if (typeof require === 'function') {
      try { return require('./fiezel-pte-engine.js'); } catch (_) {}
    }
    return null;
  }

  var isPteInitialized = false;
  var BANK_FILES = {
    ra: { file: 'content/pte/pte-read-aloud.json', items: true },
    rs: { file: 'content/pte/pte-repeat-sentence.json', items: true },
    di: { file: 'content/pte/pte-describe-image.json', items: true },
    wfd: { file: 'content/pte/pte-write-dictation.json', items: true },
    rwFib: { file: 'content/pte/pte-reading-fib.json', items: true },
    rDd: { file: 'content/pte/pte-reading-drag-drop.json', items: true },
    ro: { file: 'content/pte/pte-reorder-paragraphs.json', items: true },
    swt: { file: 'content/pte/pte-summarize-written-text.json', items: true },
    essay: { file: 'content/pte/pte-essay-writing.json', items: true },
    rl: { file: 'content/pte/pte-retell-lecture.json', items: true },
    sst: { file: 'content/pte/pte-summarize-spoken-text.json', items: true },
    lf: { file: 'content/pte/pte-listening-fib.json', items: true },
    hiw: { file: 'content/pte/pte-highlight-incorrect-words.json', items: true },
    templates: { file: 'content/pte/pte-templates.json', items: false },
    roadmap: { file: 'content/pte/pte-daily-roadmap.json', items: false }
  };
  var SECTION_BANKS = {
    plan: ['roadmap', 'ra'],
    speaking: ['ra', 'rs', 'di', 'rl', 'templates'],
    writing: ['swt', 'essay', 'templates'],
    reading: ['rwFib', 'rDd', 'ro'],
    listening: ['sst', 'lf', 'hiw', 'wfd']
  };
  var bankInflight = {};
  var bankBgScheduled = false;

  function bankLoaded(key) {
    var def = BANK_FILES[key];
    if (!def) return true;
    return def.items ? (Array.isArray(BANKS[key]) && BANKS[key].length > 0) : !!BANKS[key];
  }

  function loadSingleBank(key) {
    var def = BANK_FILES[key];
    if (!def || bankLoaded(key)) return Promise.resolve();
    if (bankInflight[key]) return bankInflight[key];
    bankInflight[key] = fetch(def.file)
      .then(function (r) { return r && r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d) return;
        BANKS[key] = def.items ? (d.items || []) : d;
      })
      .catch(function () {})
      .then(function () { bankInflight[key] = null; });
    return bankInflight[key];
  }

  function resolveScopeKeys(scope) {
    if (Array.isArray(scope)) return scope;
    if (typeof scope === 'string') {
      if (SECTION_BANKS[scope]) return SECTION_BANKS[scope];
      if (BANK_FILES[scope]) return scope === 'di' ? ['di', 'templates'] : [scope];
    }
    var keys = SECTION_BANKS[state.section];
    if (keys && BANK_FILES[state.mode] && keys.indexOf(state.mode) === -1) return keys.concat([state.mode]);
    return keys || SECTION_BANKS.plan;
  }

  function scheduleRemainingBanks() {
    if (bankBgScheduled || typeof fetch !== 'function') return;
    bankBgScheduled = true;
    var runBg = function () {
      Object.keys(BANK_FILES).forEach(function (k) { loadSingleBank(k); });
    };
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(runBg, { timeout: 1500 });
    } else {
      setTimeout(runBg, 120);
    }
  }

  /**
   * Ensure required PTE content banks are populated in browser (section/mode scoped, with idle background warmup).
   */
  function ensureBanksLoaded(scopeOrCallback, maybeCallback) {
    var hasScope = typeof scopeOrCallback !== 'function';
    var callback = hasScope ? maybeCallback : scopeOrCallback;
    var keys = hasScope ? resolveScopeKeys(scopeOrCallback) : resolveScopeKeys(null);
    var missing = keys.filter(function (k) { return !bankLoaded(k); });

    if (missing.length === 0) {
      if (typeof callback === 'function') callback();
      scheduleRemainingBanks();
      return;
    }

    if (typeof fetch !== 'function') {
      if (typeof callback === 'function') callback();
      return;
    }

    Promise.all(missing.map(loadSingleBank)).then(function () {
      if (!isPteInitialized) {
        isPteInitialized = true;
        initCurrentItemState();
      }
      if (typeof callback === 'function') callback();
      scheduleRemainingBanks();
    });
  }

  function getActiveItem() {
    var list = BANKS[state.mode] || [];
    if (list.length === 0) return null;
    var idx = Math.max(0, Math.min(list.length - 1, state.itemIndex));
    return applyPteSidecarItem(state.mode, list[idx] || list[0]);
  }

  function initCurrentItemState() {
    var item = getActiveItem();
    state.lastResult = null;
    state.activeDeepFeedback = null;
    state.speechTranscript = '';
    state.speechConfidence = 0;
    state.speechConfidences = [];
    state.speechErrorNotice = '';
    state.showManualSpeechInput = false;
    state.wfdText = '';
    state.showGrammarGuide = false;
    state.timerState = 'idle';
    state.isAudioPlaying = false;
    clearTimer();
    disarmSilenceWatchdog();
    stopPteAudio();
    closePteAsrWsImmediate();
    stopPteMicBridge();

    if (state.mode === 'rwFib') {
      state.rwFibSelections = {};
    } else if (state.mode === 'rDd') {
      state.rDdAssignments = {};
      state.rDdWordPool = item && Array.isArray(item.wordPool) ? item.wordPool.slice() : [];
    } else if (state.mode === 'ro') {
      if (item && Array.isArray(item.paragraphs)) {
        // Shuffle or default copy
        state.roOrder = item.paragraphs.map(function (p) { return p.id; });
      } else {
        state.roOrder = [];
      }
    } else if (state.mode === 'swt') {
      state.swtText = '';
    } else if (state.mode === 'essay') {
      state.essayText = '';
    } else if (state.mode === 'rl') {
      state.rlTranscript = '';
    } else if (state.mode === 'sst') {
      state.sstText = '';
    } else if (state.mode === 'lf') {
      state.lfAnswers = {};
    } else if (state.mode === 'hiw') {
      state.hiwSelectedIndices = [];
    }
  }

  /**
   * Main Mount Entrypoint.
   */
  function mount(containerEl) {
    if (!containerEl) return;
    if (typeof window !== 'undefined' && window.FiezelLazyLoader && typeof window.FiezelLazyLoader.load === 'function') {
      window.FiezelLazyLoader.load('voice').catch(function () {});
    }
    ensureBanksLoaded(function () {
      if (!isPteInitialized) {
        isPteInitialized = true;
        initCurrentItemState();
      }
      renderHub(containerEl);
    });
  }

  function pteIcon(name) {
    var paths = {
      plan: '<rect x="3" y="4" width="18" height="17" rx="3"/><line x1="8" y1="2.5" x2="8" y2="6"/><line x1="16" y1="2.5" x2="16" y2="6"/><line x1="3" y1="9.5" x2="21" y2="9.5"/><polyline points="9 14.5 11.2 16.7 15.5 12.5"/>',
      speaking: '<rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5 10.5a7 7 0 0 0 14 0"/><line x1="12" y1="17.5" x2="12" y2="21.5"/><line x1="8.5" y1="21.5" x2="15.5" y2="21.5"/>',
      writing: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
      reading: '<path d="M2 4.5h6.5a3.5 3.5 0 0 1 3.5 3.5v12.5a3 3 0 0 0-3-3H2z"/><path d="M22 4.5h-6.5A3.5 3.5 0 0 0 12 8v12.5a3 3 0 0 1 3-3h7z"/>',
      listening: '<path d="M4 13v-1a8 8 0 0 1 16 0v1"/><rect x="3" y="13" width="4" height="7" rx="1.8"/><rect x="17" y="13" width="4" height="7" rx="1.8"/>',
      spark: '<path d="M9.5 18h5"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.8 10.6c.7.6 1.2 1.4 1.3 2.4h5c.1-1 .6-1.8 1.3-2.4A6 6 0 0 0 12 3z"/>',
      volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.8 5.8a9 9 0 0 1 0 12.4"/>',
      play: '<polygon points="7 5 19 12 7 19 7 5" fill="currentColor" stroke="none"/>',
      stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor" stroke="none"/>',
      check: '<polyline points="20 6 9 17 4 12" stroke-width="2.5"/>',
      chevronL: '<polyline points="15 18 9 12 15 6"/>',
      chevronR: '<polyline points="9 18 15 12 9 6"/>',
      chevronD: '<polyline points="6 9 12 15 18 9"/>',
      chevronU: '<polyline points="18 15 12 9 6 15"/>',
      layers: '<polygon points="12 3 2 8 12 13 22 8 12 3"/><polyline points="2 13 12 18 22 13"/><polyline points="2 17.5 12 22.5 22 17.5"/>',
      keyboard: '<rect x="2" y="5" width="20" height="14" rx="2.5"/><line x1="6" y1="9.5" x2="6.01" y2="9.5"/><line x1="10" y1="9.5" x2="10.01" y2="9.5"/><line x1="14" y1="9.5" x2="14.01" y2="9.5"/><line x1="18" y1="9.5" x2="18.01" y2="9.5"/><line x1="7" y1="15" x2="17" y2="15"/>',
      refresh: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><polyline points="3 3 3 8 8 8"/>',
      arrowR: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="13 6 19 12 13 18"/>',
      alert: '<circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="12.5"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
      award: '<circle cx="12" cy="9" r="6"/><polyline points="8.5 14 7 21 12 18.5 17 21 15.5 14"/>',
      clock: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>',
      phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.4 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7A2 2 0 0 1 22 16.9z"/>'
    };
    return '<svg class="fz-pte-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || paths.award) + '</svg>';
  }

  function resolveItemTitle(item) {
    if (item && item.title && !/^[a-z]+[-_]\d+$/i.test(String(item.title).trim())) {
      return String(item.title);
    }
    var fallbackByMode = {
      ra: 'Academic Read Aloud Passage',
      rs: 'Academic Sentence Repetition',
      di: 'Statistical Chart Description',
      rl: 'Academic Lecture Retelling',
      swt: 'Single-Sentence Written Summary',
      essay: 'Argumentative Academic Essay',
      wfd: 'Academic Dictation Prompt',
      rwFib: 'Contextual Reading & Writing FIB',
      rDd: 'Academic Collocation Drag & Drop',
      ro: 'Cohesive Paragraph Sequence',
      sst: 'Spoken Lecture Summary',
      lf: 'Academic Listening Transcription',
      hiw: 'Transcript Discrepancy Audit'
    };
    var base = fallbackByMode[state.mode] || 'PTE Academic Drill';
    var sub = item && (item.category || item.domain);
    return sub ? (base + ' · ' + String(sub)) : (base + ' #' + (state.itemIndex + 1));
  }

  /**
   * Render the complete Hub DOM.
   */
  function renderHub(containerEl) {
    var el = containerEl || (typeof document !== 'undefined' ? document.getElementById('app') : null);
    if (!el) return;

    var out = ['<section id="fzPteHub" class="fz-pte-hub fade">'];

    // 1. Level-1 Segmented Section Navigation (Always anchored at top for instant orientation)
    out.push('  <div class="fz-pte-section-bar" role="tablist" aria-label="PTE Academic Sections">');
    var sections = [
      { id: 'plan', icon: 'plan', label: '30-Day Plan' },
      { id: 'speaking', icon: 'speaking', label: 'Speaking' },
      { id: 'writing', icon: 'writing', label: 'Writing' },
      { id: 'reading', icon: 'reading', label: 'Reading' },
      { id: 'listening', icon: 'listening', label: 'Listening' }
    ];
    sections.forEach(function (s) {
      var act = state.section === s.id ? ' active' : '';
      var ariaSel = state.section === s.id ? 'true' : 'false';
      out.push('    <button type="button" role="tab" aria-selected="' + ariaSel + '" class="fz-pte-section-tab fz-plain' + act + '" onclick="FiezelPteUi.switchSection(\'' + s.id + '\')">' + pteIcon(s.icon) + '<span>' + s.label + '</span></button>');
    });
    out.push('  </div>');

    if (state.speechErrorNotice) {
      out.push('  <div class="fz-pte-secret-tip" style="justify-content:space-between; align-items:center;">');
      out.push('    <span style="display:inline-flex; align-items:center; gap:8px;">' + pteIcon('alert') + '<span>' + esc(state.speechErrorNotice) + '</span></span>');
      out.push('    <button type="button" class="fz-pte-text-link-btn fz-plain" onclick="FiezelPteUi.clearSpeechError()">Dismiss</button>');
      out.push('  </div>');
    }

    // 2. Section Surface
    if (state.section === 'plan') {
      // Signature Obsidian Hero Card (only in Plan view so practice views stay focused)
      var progressPercent = Math.min(100, Math.round((state.overallEstimate / 90) * 100));
      out.push('  <div class="fz-pte-hero-card">');
      out.push('    <div class="fz-pte-badge-row">');
      out.push('      <span class="fz-pte-target-badge">' + pteIcon('award') + '<span>Pearson Target 42+</span></span>');
      out.push('      <span class="fz-pte-hero-kicker-right">10–90 Scale</span>');
      out.push('    </div>');
      out.push('    <h2 class="fz-pte-title">PTE Academic Studio</h2>');
      out.push('    <p class="fz-pte-lead">Structured preparation across all 4 official Pearson sections (Speaking, Writing, Reading, Listening) with real-time acoustic fluency scoring and academic collocation feedback.</p>');
      out.push('    <div class="fz-pte-benchmark-meter">');
      out.push('      <div class="fz-pte-meter-col">');
      out.push('        <div class="fz-pte-meter-meta"><span>Readiness Trajectory</span><span>Target 42 Benchmark</span></div>');
      out.push('        <div class="fz-pte-meter-bar-wrap">');
      out.push('          <div class="fz-pte-meter-bar" style="width:' + progressPercent + '%;"></div>');
      out.push('          <div class="fz-pte-meter-target-marker" title="Target Benchmark: PTE 42"></div>');
      out.push('        </div>');
      out.push('      </div>');
      out.push('      <div class="fz-pte-meter-score-box">');
      out.push('        <span class="fz-pte-meter-score-num">' + state.overallEstimate + ' <small>/ 90</small></span>');
      out.push('        <span class="fz-pte-meter-score-cap">Current Estimate</span>');
      out.push('      </div>');
      out.push('    </div>');
      out.push('  </div>');

      if (BANKS.roadmap) {
        out.push(renderGuidedCoachCard(BANKS.roadmap));
      } else {
        out.push('  <div class="fz-pte-daily-card" style="text-align:center; padding:28px;"><p style="margin:0; color:#64748B; font-weight:600;">Loading 30-Day Guided Plan...</p></div>');
      }
    } else {
      out.push(renderModePills());

      var item = getActiveItem();
      if (state.lastResult) {
        out.push(renderResultScorecard(state.lastResult));
      } else if (item) {
        out.push(renderPracticeCard(item));
      } else {
        out.push('  <div class="fz-pte-practice-card" style="text-align:center; padding:28px;"><p style="margin:0; color:#64748B; font-weight:600;">Loading PTE Academic question bank...</p></div>');
      }
    }

    out.push('</section>');
    el.innerHTML = out.join('\n');
  }

  function renderModePills() {
    var out = ['  <div class="fz-pte-tabs" role="tablist" aria-label="Task Modes">'];
    var modeMap = {
      speaking: [
        { id: 'ra', code: 'RA', name: 'Read Aloud' },
        { id: 'rs', code: 'RS', name: 'Repeat Sentence' },
        { id: 'di', code: 'DI', name: 'Describe Image' },
        { id: 'rl', code: 'RL', name: 'Retell Lecture' }
      ],
      writing: [
        { id: 'swt', code: 'SWT', name: 'Summarize Text' },
        { id: 'essay', code: 'WE', name: 'Write Essay' },
        { id: 'wfd', code: 'WFD', name: 'Write Dictation' }
      ],
      reading: [
        { id: 'rwFib', code: 'R&W FIB', name: 'Dropdown FIB' },
        { id: 'rDd', code: 'R-FIB', name: 'Drag & Drop' },
        { id: 'ro', code: 'RO', name: 'Re-order' }
      ],
      listening: [
        { id: 'sst', code: 'SST', name: 'Spoken Summary' },
        { id: 'lf', code: 'L-FIB', name: 'Listening FIB' },
        { id: 'hiw', code: 'HIW', name: 'Incorrect Words' }
      ]
    };

    var currentPills = modeMap[state.section] || [];
    currentPills.forEach(function (t) {
      var act = state.mode === t.id ? ' active' : '';
      out.push('    <button type="button" class="fz-pte-tab-btn fz-plain' + act + '" onclick="FiezelPteUi.switchMode(\'' + t.id + '\')">');
      out.push('      <span class="fz-pte-tab-code">' + t.code + '</span>');
      out.push('      <span class="fz-pte-tab-name">' + t.name + '</span>');
      out.push('    </button>');
    });
    out.push('  </div>');
    return out.join('\n');
  }

  /**
   * Render Guided Daily Coach Card (30-Day Curriculum & Nakul Protocol).
   */
  function renderGuidedCoachCard(roadmap) {
    var rm = roadmap || BANKS.roadmap;
    if (!rm) return '';
    var engine = getEngine();
    var currentDay = state.selectedDay || 1;
    var dayData = engine && typeof engine.getDailyRoadmapDay === 'function'
      ? engine.getDailyRoadmapDay(currentDay, rm)
      : (rm.days ? rm.days.find(function (d) { return d.day === currentDay; }) || rm.days[0] : null);

    if (!dayData) return '';

    var tasks = Array.isArray(dayData.tasks) ? dayData.tasks : [];
    var progress = engine && typeof engine.calculateDailyProgress === 'function'
      ? engine.calculateDailyProgress(tasks, state.completedTaskIds)
      : { completedCount: 0, totalCount: tasks.length, percent: 0, isDayCompleted: false };
    var weekNum = Math.min(4, Math.ceil(currentDay / 7.5));

    var out = ['  <div class="fz-pte-daily-card">'];

    // Header with clean Day Jump select on right
    out.push('    <div class="fz-pte-daily-header">');
    out.push('      <div class="fz-pte-daily-head-main">');
    out.push('        <div class="fz-pte-daily-pill">Week ' + weekNum + ' · Day ' + dayData.day + ' of ' + (rm.totalDays || 30) + '</div>');
    var cleanDayTitle = dayData.title ? dayData.title.replace(/^Day\s+\d+:\s*/i, '') : '';
    out.push('        <h3 class="fz-pte-daily-title">' + esc(cleanDayTitle) + '</h3>');
    out.push('        <div class="fz-pte-daily-focus">Focus: <b>' + esc(dayData.focus) + '</b> · ' + dayData.targetMinutes + ' min session</div>');
    out.push('      </div>');

    out.push('      <div class="fz-pte-day-picker">');
    out.push('        <select id="fzPteDaySelect" class="fz-pte-select" aria-label="Select Study Day" onchange="FiezelPteUi.selectDay(this.value)">');
    for (var d = 1; d <= (rm.totalDays || 30); d++) {
      var sel = d === currentDay ? ' selected' : '';
      out.push('          <option value="' + d + '"' + sel + '>Day ' + d + '</option>');
    }
    out.push('        </select>');
    out.push('      </div>');
    out.push('    </div>');

    // Compact Day Strip for quick neighbor day switching
    out.push('    <div class="fz-pte-days-carousel-wrap">');
    out.push('      <div class="fz-pte-days-carousel">');
    for (var d2 = 1; d2 <= (rm.totalDays || 30); d2++) {
      var dObj = rm.days ? rm.days[d2 - 1] : null;
      var dDone = dObj && Array.isArray(dObj.tasks) && dObj.tasks.length > 0 && dObj.tasks.every(function (tk) { return state.completedTaskIds.indexOf(tk.id) !== -1; });
      var cls = (d2 === currentDay ? ' active' : '') + (dDone ? ' completed' : '');
      out.push('        <button type="button" class="fz-pte-day-pill fz-plain' + cls + '" onclick="FiezelPteUi.selectDay(' + d2 + ')">D' + d2 + (dDone ? ' ✓' : '') + '</button>');
    }
    out.push('      </div>');
    out.push('    </div>');

    // Daily Progress Strip
    out.push('    <div class="fz-pte-daily-progress-wrap">');
    out.push('      <div class="fz-pte-daily-progress-label">');
    out.push('        <span>Daily Checklist</span>');
    out.push('        <b>' + progress.completedCount + ' / ' + progress.totalCount + ' Completed (' + progress.percent + '%)</b>');
    out.push('      </div>');
    out.push('      <div class="fz-pte-daily-track">');
    out.push('        <div class="fz-pte-daily-fill" style="width:' + progress.percent + '%;"></div>');
    out.push('      </div>');
    out.push('    </div>');

    // Examiner Strategy Callout
    if (dayData.nakulSecret) {
      out.push('    <div class="fz-pte-nakul-callout">');
      out.push('      <div class="fz-pte-callout-icon">' + pteIcon('spark') + '</div>');
      out.push('      <div>');
      out.push('        <div class="fz-pte-nakul-callout-title">Examiner Strategy Note</div>');
      out.push('        <p class="fz-pte-nakul-callout-body">' + esc(dayData.nakulSecret) + '</p>');
      out.push('      </div>');
      out.push('    </div>');
    }

    // Task Checklist
    var typeTagMap = {
      read_aloud: 'RA',
      repeat_sentence: 'RS',
      describe_image: 'DI',
      write_from_dictation: 'WFD',
      kawan_bicara: 'LIVE AI'
    };
    out.push('    <div class="fz-pte-tasks-list">');
    tasks.forEach(function (t) {
      var isChecked = state.completedTaskIds.indexOf(t.id) !== -1;
      var rowClass = isChecked ? ' done' : '';
      var checkClass = isChecked ? ' checked' : '';
      var tagCode = typeTagMap[t.type] || 'DRILL';
      var tagExtra = t.type === 'kawan_bicara' ? ' is-voice' : '';

      out.push('      <div class="fz-pte-task-row' + rowClass + '">');
      out.push('        <div class="fz-pte-task-left">');
      out.push('          <button type="button" class="fz-pte-checkbox-btn fz-plain' + checkClass + '" aria-label="Toggle task completion" onclick="FiezelPteUi.toggleTaskComplete(\'' + esc(t.id) + '\')">' + (isChecked ? pteIcon('check') : '') + '</button>');
      out.push('          <div class="fz-pte-task-details">');
      out.push('            <div class="fz-pte-task-title-line"><span class="fz-pte-task-code-tag' + tagExtra + '">' + tagCode + '</span><span class="fz-pte-task-name">' + esc(t.title) + '</span></div>');
      out.push('            <div class="fz-pte-task-instruction">' + esc(t.instructions) + '</div>');
      out.push('          </div>');
      out.push('        </div>');

      if (t.type === 'kawan_bicara') {
        out.push('        <button type="button" class="fz-pte-task-action-btn is-voice-cta fz-plain" onclick="FiezelPteUi.openVoiceStudio(' + currentDay + ')">' + pteIcon('phone') + '<span>Call Coach</span></button>');
      } else {
        var modeMap = { read_aloud: 'ra', repeat_sentence: 'rs', describe_image: 'di', write_from_dictation: 'wfd' };
        var targetMode = modeMap[t.type] || 'ra';
        out.push('        <button type="button" class="fz-pte-task-action-btn fz-plain" onclick="FiezelPteUi.launchTask(\'' + targetMode + '\', ' + JSON.stringify(t.itemIds || []).replace(/"/g, '&quot;') + ')"><span>Start</span>' + pteIcon('chevronR') + '</button>');
      }

      out.push('      </div>');
    });
    out.push('    </div>');

    out.push('  </div>');
    return out.join('\n');
  }

  /**
   * Render 6 Rumus Grammar 3 Detik & Collocations Quick Guide Drawer.
   */
  function renderGrammarQuickGuide() {
    var closeBtnLabel = ptePick('✕ Close', '✕ Tutup');
    var out = ['  <div class="fz-pte-grammar-guide-card fade">'];
    out.push('    <div class="fz-pte-guide-header">');
    out.push('      <h4>' + ptePick('6 Three-Second Grammar Formulas (FIB Cheat-Sheet)', '6 Rumus Grammar 3 Detik (FIB Cheat-Sheet)') + '</h4>');
    out.push('      <button type="button" class="fz-pte-close-guide fz-plain" onclick="FiezelPteUi.toggleGrammarGuide()">' + closeBtnLabel + '</button>');
    out.push('    </div>');

    out.push('    <div class="fz-pte-rules-grid">');

    out.push('      <div class="fz-pte-rule-item">');
    out.push('        <b>' + ptePick('1. Modal Auxiliary + Base Verb (V1)', '1. Modal Auxiliary + V1') + '</b>');
    out.push('        <p>' + ptePick(
      'After modal verbs (<code>can</code>, <code>will</code>, <code>must</code>, <code>should</code>), use the bare infinitive (V1).<br>Example: <i>will <b>provide</b></i>, <i>must <b>ensure</b></i>.',
      'Setelah modal (<code>can</code>, <code>will</code>, <code>must</code>, <code>should</code>), wajib gunakan V1 dasar.<br>Contoh: <i>will <b>provide</b></i>, <i>must <b>ensure</b></i>.'
    ) + '</p>');
    out.push('      </div>');

    out.push('      <div class="fz-pte-rule-item">');
    out.push('        <b>' + ptePick('2. Passive Voice (be + V3)', '2. Passive Voice (be + V3)') + '</b>');
    out.push('        <p>' + ptePick(
      'After <code>is / are / was / were / been</code> when passive, use Past Participle (V3).<br>Example: <i>was <b>conducted</b></i>, <i>is widely <b>regarded</b></i>.',
      'Setelah <code>is / are / was / were / been</code> untuk makna pasif, wajib Verb 3.<br>Contoh: <i>was <b>conducted</b></i>, <i>is widely <b>regarded</b></i>.'
    ) + '</p>');
    out.push('      </div>');

    out.push('      <div class="fz-pte-rule-item">');
    out.push('        <b>' + ptePick('3. Perfect Aspect (have/has/had + V3)', '3. Perfect Aspect (have/has/had + V3)') + '</b>');
    out.push('        <p>' + ptePick(
      'After <code>has / have / had</code>, always use Past Participle (V3).<br>Example: <i>has <b>developed</b></i>, <i>have <b>demonstrated</b></i>.',
      'Setelah <code>has / have / had</code>, kata kerja wajib Verb 3.<br>Contoh: <i>has <b>developed</b></i>, <i>have <b>demonstrated</b></i>.'
    ) + '</p>');
    out.push('      </div>');

    out.push('      <div class="fz-pte-rule-item">');
    out.push('        <b>' + ptePick('4. Determiner + Adjective + Noun', '4. Determiner + Adjective + Noun') + '</b>');
    out.push('        <p>' + ptePick(
      'Between a Determiner (<code>a / the / their</code>) and a Noun, place an Adjective.<br>Example: <i>a <b>vital</b> role</i>, <i><b>significant</b> impact</i>.',
      'Titik-titik di antara <code>a / an / the / their</code> dan Noun wajib diisi Adjective.<br>Contoh: <i>a <b>vital</b> role</i>, <i><b>significant</b> impact</i>.'
    ) + '</p>');
    out.push('      </div>');

    out.push('      <div class="fz-pte-rule-item">');
    out.push('        <b>' + ptePick('5. Adverb (-ly) + Verb / Adjective', '5. Adverb (-ly) + Verb / Adjective') + '</b>');
    out.push('        <p>' + ptePick(
      'Adverbs ending in <code>-ly</code> modify verbs or adjectives.<br>Example: <i>increased <b>dramatically</b></i>.',
      'Adverb berakhiran <code>-ly</code> menjelaskan Verb atau Adjective.<br>Contoh: <i>increased <b>dramatically</b></i>.'
    ) + '</p>');
    out.push('      </div>');

    out.push('      <div class="fz-pte-rule-item">');
    out.push('        <b>' + ptePick('6. Preposition + V-ing / Noun', '6. Preposition + V-ing / Noun') + '</b>');
    out.push('        <p>' + ptePick(
      'After prepositions (<code>by</code>, <code>in</code>, <code>of</code>, <code>for</code>, <code>without</code>), use <code>V-ing</code>.<br>Example: <i>by <b>analyzing</b></i>.',
      'Setelah preposisi (<code>by</code>, <code>in</code>, <code>of</code>, <code>for</code>, <code>without</code>), wajib <code>V-ing</code>.<br>Contoh: <i>by <b>analyzing</b></i>.'
    ) + '</p>');
    out.push('      </div>');

    out.push('    </div>');

    out.push('    <div class="fz-pte-collocation-summary">');
    out.push('      <b>High-Frequency Academic Collocations:</b> ');
    out.push('      <code>play a vital role in</code> · <code>conduct research</code> · <code>take into account</code> · <code>wide range of</code> · <code>pose a serious threat to</code> · <code>meet the criteria</code>');
    out.push('    </div>');

    out.push('  </div>');
    return out.join('\n');
  }

  function renderStudioAudioBar(title, subtitle, onClickExpr, isWarnSub) {
    var playCls = state.isAudioPlaying ? ' is-playing' : '';
    var subCls = isWarnSub ? ' is-warn' : '';
    var out = ['    <div class="fz-pte-audio-player-box">'];
    out.push('      <button type="button" class="fz-pte-play-btn fz-plain' + playCls + '" aria-label="' + (state.isAudioPlaying ? 'Stop audio' : 'Play audio') + '" onclick="' + onClickExpr + '">' + (state.isAudioPlaying ? pteIcon('stop') : pteIcon('play')) + '</button>');
    out.push('      <div class="fz-pte-audio-meta">');
    out.push('        <div class="fz-pte-audio-title">' + esc(title) + '</div>');
    out.push('        <div class="fz-pte-audio-sub' + subCls + '">' + esc(subtitle) + '</div>');
    out.push('      </div>');
    out.push('      <div class="fz-pte-audio-waveform" aria-hidden="true">');
    for (var w = 0; w < 16; w++) {
      var hClass = state.isAudioPlaying ? ' active' : '';
      out.push('        <div class="fz-pte-wave-bar' + hClass + '" style="animation-delay:' + (w * 0.04) + 's;"></div>');
    }
    out.push('      </div>');
    out.push('    </div>');
    return out.join('\n');
  }

  /**
   * Render individual practice card tailored to active mode.
   */
  function renderPracticeCard(item) {
    var bankList = BANKS[state.mode] || [];
    var totalItems = Math.max(1, bankList.length);
    var curNum = Math.min(totalItems, state.itemIndex + 1);
    var out = ['  <div class="fz-pte-practice-card">'];

    var cross = (state.mode === 'ra' ? 'Speaking + Reading' :
                 state.mode === 'rs' ? 'Speaking + Listening' :
                 state.mode === 'di' ? 'Speaking · Visual Fluency' :
                 state.mode === 'rl' ? 'Speaking + Listening' :
                 state.mode === 'swt' ? 'Reading + Writing' :
                 state.mode === 'essay' ? 'Writing · Argumentation' :
                 state.mode === 'wfd' ? 'Listening + Writing · High Weight' :
                 state.mode === 'rwFib' ? 'Reading + Writing · Collocations' :
                 state.mode === 'rDd' ? 'Reading · Lexical Context' :
                 state.mode === 'ro' ? 'Reading · Discourse Cohesion' :
                 state.mode === 'sst' ? 'Listening + Writing' :
                 state.mode === 'lf' ? 'Listening + Writing' :
                 'Listening + Reading · Negative Marking');

    // Clean Single Workbench Header
    out.push('    <div class="fz-pte-card-header">');
    out.push('      <div class="fz-pte-task-info">');
    out.push('        <span class="fz-pte-task-cross-skills">' + esc(cross) + '</span>');
    out.push('        <div class="fz-pte-task-title">' + esc(resolveItemTitle(item)) + '</div>');
    out.push('      </div>');
    out.push('      <div class="fz-pte-header-right">');
    out.push('        <div class="fz-pte-stepper">');
    out.push('          <button type="button" class="fz-pte-step-btn fz-plain" aria-label="Previous question" onclick="FiezelPteUi.prevItem()"' + (state.itemIndex <= 0 ? ' disabled' : '') + '>' + pteIcon('chevronL') + '</button>');
    out.push('          <span class="fz-pte-step-count">' + curNum + ' / ' + totalItems + '</span>');
    out.push('          <button type="button" class="fz-pte-step-btn fz-plain" aria-label="Next question" onclick="FiezelPteUi.nextItem()">' + pteIcon('chevronR') + '</button>');
    out.push('        </div>');
    if (['ra', 'rs', 'di', 'rl'].indexOf(state.mode) !== -1 && state.timerState === 'idle') {
      var timingInfo = state.mode === 'rs' ? '15s Response' : (state.mode === 'di' ? 'Prep 25s · Rec 40s' : 'Prep 35s · Rec 40s');
      out.push('        <span class="fz-pte-prep-pill">' + pteIcon('clock') + '<span>' + timingInfo + '</span></span>');
    }
    out.push('      </div>');
    out.push('    </div>');

    // Acoustic Status Telemetry Strip (active during prep / recording / processing)
    if (['ra', 'rs', 'di', 'rl'].indexOf(state.mode) !== -1 && state.timerState !== 'idle') {
      out.push('    <div class="fz-pte-pearson-status-box">');
      var statusVal = 'Ready';
      var statusCls = '';
      var barClass = 'ready-bar';
      var progressPct = 0;

      if (state.timerState === 'preparing') {
        statusVal = 'Preparation · Starts in ' + state.timerRemainingSec + 's';
        statusCls = ' is-prep';
        barClass = 'prep-bar';
        var totalPrep = state.timerTotalSec || 35;
        progressPct = Math.round(((totalPrep - state.timerRemainingSec) / totalPrep) * 100);
      } else if (state.timerState === 'recording') {
        statusVal = 'Recording Live · ' + state.timerRemainingSec + 's remaining';
        statusCls = ' is-rec';
        barClass = 'rec-bar';
        var totalRec = state.timerTotalSec || 40;
        progressPct = Math.round(((totalRec - state.timerRemainingSec) / totalRec) * 100);
      } else if (state.timerState === 'completed') {
        statusVal = 'Evaluating Acoustic Cadence...';
        barClass = 'ready-bar';
        progressPct = 100;
      }

      out.push('      <div class="fz-pte-status-text"><span>Current State</span><b class="' + statusCls + '">' + esc(statusVal) + '</b></div>');
      out.push('      <div class="fz-pte-progress-rail">');
      out.push('        <div class="fz-pte-progress-fill ' + barClass + '" style="width:' + progressPct + '%;"></div>');
      if (state.mode === 'di') {
        out.push('        <div class="fz-pte-green-zone-marker" title="Optimal Duration Zone (25–28s)"></div>');
        out.push('        <div class="fz-pte-green-zone-label">Optimal 25–28s</div>');
      }
      out.push('      </div>');
      out.push('    </div>');

      if (state.timerState === 'recording') {
        out.push('    <div class="fz-pte-live-bubble">');
        out.push('      <span class="fz-pte-live-mic-pulse">' + pteIcon('speaking') + '</span>');
        out.push('      <div style="flex:1; min-width:0;">');
        out.push('        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">');
        out.push('          <span style="font-size:0.72rem; font-weight:800; text-transform:uppercase; color:#15803D; letter-spacing:0.05em;">Live ASR Stream</span>');
        out.push('          <span style="font-size:0.7rem; font-weight:700; color:#16A34A;">● Voice Gate Active</span>');
        out.push('        </div>');
        out.push('        <div style="background:#DCFCE7; height:6px; border-radius:999px; overflow:hidden; margin-bottom:7px;">');
        out.push('          <div id="fzPteMicMeterFill" style="width:0%; height:100%; background:#10B981; transition:width 0.08s ease, background-color 0.15s ease;"></div>');
        out.push('        </div>');
        out.push('        <div id="fzPteLiveSpeechText" style="font-size:0.9rem; font-weight:600; color:#14532D; min-height:20px; word-break:break-word;">' + esc(state.speechTranscript || 'Speak clearly at a natural pace...') + '</div>');
        out.push('      </div>');
        out.push('    </div>');
      }
    }

    // TASK CANVAS PER MODE
    if (state.mode === 'ra') {
      out.push('    <div class="fz-pte-prompt-box">');
      out.push('      <div class="fz-pte-prompt-toolbar">');
      out.push('        <span class="fz-pte-prompt-label">Pause only at ‖ markers</span>');
      out.push('        <button type="button" class="fz-pte-inline-audio-btn fz-plain' + (state.isAudioPlaying ? ' is-playing' : '') + '" onclick="FiezelPteUi.playAudioPrompt()">' + (state.isAudioPlaying ? pteIcon('stop') : pteIcon('volume')) + '<span>' + (state.isAudioPlaying ? 'Stop' : 'Model Audio') + '</span></button>');
      out.push('      </div>');
      out.push('      <div class="fz-pte-chunked-text">' + formatChunkedText(item.chunking || item.text) + '</div>');
      out.push('    </div>');
      out.push('    <div class="fz-pte-secret-tip">' + pteIcon('spark') + '<div><b>Cadence Tip:</b> ' + ptePick('Read smoothly in 12–14s (120–145 WPM). Never self-correct mid-sentence—keep flowing to protect Oral Fluency.', 'Baca dengan tempo stabil 12–14 detik (120–145 WPM). Jangan mengulang kata jika salah ucap—lanjutkan terus untuk menjaga skor Oral Fluency.') + '</div></div>');
    } else if (state.mode === 'rs') {
      out.push(renderStudioAudioBar(
        'Repeat Sentence Audio Prompt',
        state.isAudioPlaying ? 'Playing academic sentence — listen closely...' : 'Transcript hidden per Pearson rules. Press Play, then repeat verbatim.',
        'FiezelPteUi.playRsAudioAndListen()',
        false
      ));
      out.push('    <div class="fz-pte-secret-tip">' + pteIcon('spark') + '<div><b>50% Sequence Rule:</b> ' + ptePick('Capture at least 50–60% of words in exact sequence with smooth oral delivery and zero hesitation.', 'Tangkap minimal 50–60% kata secara berurutan dengan irama mulus tanpa jeda "um/uh".') + '</div></div>');
    } else if (state.mode === 'di') {
      if (item.svg) {
        out.push('    <div class="fz-pte-svg-frame">' + item.svg + '</div>');
      }
      out.push('    <div class="fz-pte-template-accord">');
      out.push('      <button type="button" class="fz-pte-accord-toggle fz-plain" onclick="FiezelPteUi.toggleTemplate()">');
      out.push('        <span class="fz-pte-accord-left">' + pteIcon('layers') + '<span>5-Sentence Speaking Structure</span></span>');
      out.push('        <span class="fz-pte-accord-action">' + (state.templateOpen ? 'Hide ▲' : 'Show Framework ▼') + '</span>');
      out.push('      </button>');
      if (state.templateOpen) {
        var tpl = (BANKS.templates && BANKS.templates.templates && BANKS.templates.templates.describe_image) || {};
        var rawLines = String(tpl.text || 'The given image represents [Title].\nAccording to the chart, we can see [Categories].\nThe highest figure is observed in [Max].\nConversely, the lowest figure is seen in [Min].\nIn conclusion, this chart provides significant academic data.').split(/\n+/).filter(Boolean);
        out.push('      <div class="fz-pte-accord-body">');
        out.push('        <div class="fz-pte-template-lines">');
        rawLines.forEach(function (ln, li) {
          out.push('          <div class="fz-pte-tpl-row"><span class="fz-pte-tpl-num">' + (li + 1) + '</span><span>' + esc(ln) + '</span></div>');
        });
        out.push('        </div>');
        out.push('      </div>');
      }
      out.push('    </div>');
    } else if (state.mode === 'rl') {
      out.push(renderStudioAudioBar(
        'Academic Lecture Audio',
        state.isAudioPlaying ? 'Playing lecture — note 4 key noun phrases...' : ('Domain: ' + (item.domain || 'University Seminar') + ' · Take brief keyword notes'),
        'FiezelPteUi.playAudioPrompt()',
        false
      ));
      out.push('    <div class="fz-pte-prompt-box">');
      out.push('      <div class="fz-pte-prompt-label">Target Key Noun Chunks</div>');
      out.push('      <div class="fz-pte-chip-cloud">');
      (item.keyNounChunks || []).forEach(function (chunk) {
        out.push('        <span class="fz-pte-kw-chip">' + esc(chunk) + '</span>');
      });
      out.push('      </div>');
      out.push('    </div>');
      out.push('    <div class="fz-pte-secret-tip">' + pteIcon('spark') + '<div><b>4-Sentence Connector Flow:</b> Link four key noun phrases using <i>"The lecture discussed..."</i>, <i>"Furthermore, the speaker highlighted..."</i>, and <i>"In conclusion..."</i> for 25–28s.</div></div>');
    } else if (state.mode === 'wfd') {
      out.push(renderStudioAudioBar(
        'Dictation Audio Prompt',
        state.isAudioPlaying ? 'Playing sentence — focus on plurals & tense endings...' : 'Press Play to hear the sentence once, then type every word accurately.',
        'FiezelPteUi.playAudioPrompt()',
        false
      ));
      out.push('    <div>');
      out.push('      <textarea id="fzPteDictationInput" class="fz-pte-dictation-editor" placeholder="Type the exact sentence you hear (capitalize first word and end with a period)..." oninput="FiezelPteUi.updateWfdCount()">' + esc(state.wfdText || '') + '</textarea>');
      out.push('      <div class="fz-pte-dictation-stats">');
      var wfdWordCount = state.wfdText ? state.wfdText.trim().split(/\s+/).filter(Boolean).length : 0;
      out.push('        <span id="fzPteWordCountLabel" class="fz-pte-word-pill">' + wfdWordCount + ' words</span>');
      out.push('        <span>1 point per exact word (Listening + Writing)</span>');
      out.push('      </div>');
      out.push('    </div>');
      out.push('    <div class="fz-pte-hack-badge">' + pteIcon('spark') + '<div><b>Singular / Plural Tip:</b> Unsure whether you heard singular or plural? Including both variants (e.g. <code>student students</code>) secures word match credit in practice drills.</div></div>');
    } else if (state.mode === 'rwFib') {
      out.push('    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">');
      out.push('      <span style="font-size:0.78rem; color:#64748B; font-weight:600;">Select the best academic word for each blank:</span>');
      out.push('      <button type="button" class="fz-pte-guide-toggle-btn fz-plain" onclick="FiezelPteUi.toggleGrammarGuide()">' + pteIcon('spark') + '<span>' + (state.showGrammarGuide ? ptePick('Hide Cheat-Sheet', 'Tutup Panduan') : ptePick('6 Quick Grammar Rules', '6 Rumus Grammar 3 Detik')) + '</span></button>');
      out.push('    </div>');
      if (state.showGrammarGuide) {
        out.push(renderGrammarQuickGuide());
      }
      out.push('    <div class="fz-pte-prompt-box">');
      out.push('      <div class="fz-pte-reading-passage">' + renderRwFibPassage(item) + '</div>');
      out.push('    </div>');
    } else if (state.mode === 'rDd') {
      out.push('    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">');
      out.push('      <span style="font-size:0.78rem; color:#64748B; font-weight:600;">Tap a word chip below to fill the next empty slot (tap slot to clear):</span>');
      out.push('      <button type="button" class="fz-pte-guide-toggle-btn fz-plain" onclick="FiezelPteUi.toggleGrammarGuide()">' + pteIcon('spark') + '<span>' + (state.showGrammarGuide ? ptePick('Hide Cheat-Sheet', 'Tutup Panduan') : ptePick('6 Quick Grammar Rules', '6 Rumus Grammar 3 Detik')) + '</span></button>');
      out.push('    </div>');
      if (state.showGrammarGuide) {
        out.push(renderGrammarQuickGuide());
      }
      out.push('    <div class="fz-pte-prompt-box">');
      out.push('      <div class="fz-pte-reading-passage">' + renderReadingDdPassage(item) + '</div>');
      out.push('    </div>');
      out.push('    <div class="fz-pte-word-pool-wrap">');
      out.push('      <div class="fz-pte-word-pool-label">Word Bank</div>');
      out.push('      <div class="fz-pte-word-pool">');
      state.rDdWordPool.forEach(function (word) {
        out.push('        <button type="button" class="fz-pte-pool-chip fz-plain" onclick="FiezelPteUi.assignDdWord(\'' + esc(word) + '\')">' + esc(word) + '</button>');
      });
      out.push('      </div>');
      out.push('    </div>');
    } else if (state.mode === 'ro') {
      out.push('    <div class="fz-pte-prompt-box">');
      out.push('      <div class="fz-pte-prompt-label" style="margin-bottom:10px;">Arrange into logical academic order · Scored by adjacent pairs</div>');
      out.push('      <div class="fz-pte-ro-list">' + renderRoParagraphs(item) + '</div>');
      out.push('    </div>');
    } else if (state.mode === 'swt') {
      out.push('    <div class="fz-pte-prompt-box">');
      out.push('      <div class="fz-pte-prompt-label" style="margin-bottom:8px;">Source Reading Passage</div>');
      out.push('      <div style="max-height:220px; overflow-y:auto; line-height:1.68; font-size:0.93rem; color:#1E293B; padding-right:6px;">' + esc(item.text) + '</div>');
      out.push('    </div>');
      out.push('    <div>');
      out.push('      <textarea id="fzPteSwtInput" class="fz-pte-dictation-editor" placeholder="Write ONE single complex sentence summarizing the passage (target 35–45 words, strict 5–75 word limit)..." oninput="FiezelPteUi.updateSwtCount()">' + esc(state.swtText) + '</textarea>');
      out.push('      <div class="fz-pte-dictation-stats">');
      out.push('        <span id="fzPteSwtCountLabel" class="fz-pte-word-pill">0 words</span>');
      out.push('        <span>Rule: Exactly 1 sentence ending with a single period</span>');
      out.push('      </div>');
      out.push('    </div>');
    } else if (state.mode === 'essay') {
      out.push('    <div class="fz-pte-prompt-box">');
      out.push('      <div class="fz-pte-prompt-label" style="margin-bottom:6px;">Official Essay Prompt</div>');
      out.push('      <div style="font-weight:700; font-size:0.96rem; color:#0F172A; line-height:1.58;">' + esc(item.prompt) + '</div>');
      out.push('    </div>');
      out.push('    <div class="fz-pte-template-accord">');
      out.push('      <button type="button" class="fz-pte-accord-toggle fz-plain" onclick="FiezelPteUi.toggleEssayScaffold()">');
      out.push('        <span class="fz-pte-accord-left">' + pteIcon('layers') + '<span>4-Paragraph Essay Blueprint</span></span>');
      out.push('        <span class="fz-pte-accord-action">' + (state.templateOpen ? 'Hide ▲' : 'Show Plan ▼') + '</span>');
      out.push('      </button>');
      if (state.templateOpen) {
        var plan = item.fourParagraphPlan || {};
        out.push('      <div class="fz-pte-accord-body">');
        out.push('        <div class="fz-pte-template-lines">');
        out.push('          <div class="fz-pte-tpl-row"><span class="fz-pte-tpl-num">P1</span><span><b>Introduction:</b> ' + esc(plan.introduction) + '</span></div>');
        out.push('          <div class="fz-pte-tpl-row"><span class="fz-pte-tpl-num">P2</span><span><b>Body 1:</b> ' + esc(plan.bodyParagraph1) + '</span></div>');
        out.push('          <div class="fz-pte-tpl-row"><span class="fz-pte-tpl-num">P3</span><span><b>Body 2:</b> ' + esc(plan.bodyParagraph2) + '</span></div>');
        out.push('          <div class="fz-pte-tpl-row"><span class="fz-pte-tpl-num">P4</span><span><b>Conclusion:</b> ' + esc(plan.conclusion) + '</span></div>');
        out.push('        </div>');
        out.push('      </div>');
      }
      out.push('    </div>');
      out.push('    <div>');
      out.push('      <textarea id="fzPteEssayInput" class="fz-pte-dictation-editor" style="min-height:165px;" placeholder="Compose your 4-paragraph academic essay here (target 200–300 words)..." oninput="FiezelPteUi.updateEssayCount()">' + esc(state.essayText) + '</textarea>');
      out.push('      <div class="fz-pte-dictation-stats">');
      out.push('        <span id="fzPteEssayCountLabel" class="fz-pte-word-pill">0 words</span>');
      out.push('        <span>Target: 200–300 words · 4 paragraphs</span>');
      out.push('      </div>');
      out.push('    </div>');
    } else if (state.mode === 'sst') {
      out.push(renderStudioAudioBar(
        'Spoken Lecture Audio',
        state.isAudioPlaying ? 'Playing lecture — capture main thesis & supporting evidence...' : 'Listen to the lecture, then write a concise 50–70 word summary.',
        'FiezelPteUi.playAudioPrompt()',
        false
      ));
      out.push('    <div>');
      out.push('      <textarea id="fzPteSstInput" class="fz-pte-dictation-editor" placeholder="Write your 50–70 word summary here..." oninput="FiezelPteUi.updateSstCount()">' + esc(state.sstText) + '</textarea>');
      out.push('      <div class="fz-pte-dictation-stats">');
      out.push('        <span id="fzPteSstCountLabel" class="fz-pte-word-pill">0 words</span>');
      out.push('        <span>Strict Pearson Limit: 50–70 words</span>');
      out.push('      </div>');
      out.push('    </div>');
    } else if (state.mode === 'lf') {
      out.push(renderStudioAudioBar(
        'Listening Fill-in-the-Blanks Audio',
        state.isAudioPlaying ? 'Playing passage — type each missing word in order...' : 'Press Play and type the exact missing words into the inline boxes below.',
        'FiezelPteUi.playAudioPrompt()',
        false
      ));
      out.push('    <div class="fz-pte-prompt-box">');
      out.push('      <div class="fz-pte-reading-passage">' + renderListeningFibPassage(item) + '</div>');
      out.push('    </div>');
    } else if (state.mode === 'hiw') {
      out.push(renderStudioAudioBar(
        'Highlight Incorrect Words Audio',
        state.isAudioPlaying ? 'Audio playing — tap any word below that differs from speech.' : 'Negative Marking: +1 per real discrepancy, -1 per wrong click.',
        'FiezelPteUi.playAudioPrompt()',
        !state.isAudioPlaying
      ));
      out.push('    <div class="fz-pte-prompt-box">');
      out.push('      <div class="fz-pte-hiw-tokens">' + renderHiwTokens(item) + '</div>');
      out.push('    </div>');
    }

    // Speech recognition & manual transcript helper for speaking modes
    if (['ra', 'rs', 'di', 'rl'].indexOf(state.mode) !== -1) {
      out.push('    <div class="fz-pte-vad-status-row">');
      out.push('      <span class="fz-pte-vad-badge"><span class="fz-pte-vad-dot"></span><span>Acoustic VAD Ready</span></span>');
      out.push('      <button type="button" class="fz-pte-text-link-btn fz-plain" onclick="FiezelPteUi.toggleManualSpeechInput()">' + pteIcon('keyboard') + '<span>' + (state.showManualSpeechInput ? 'Hide Text Input' : 'Manual Transcript') + '</span></button>');
      out.push('    </div>');
      if (state.showManualSpeechInput) {
        out.push('    <div class="fz-pte-manual-row">');
        out.push('      <input type="text" id="fzPteManualSpeechInput" class="fz-pte-manual-input" value="' + esc(state.speechTranscript || '') + '" placeholder="Paste or type spoken response..." oninput="FiezelPteUi.setManualSpeech(this.value)">');
        out.push('      <button type="button" class="fz-pte-manual-score-btn fz-plain" onclick="FiezelPteUi.evaluateManualSpeech()">Score</button>');
        out.push('    </div>');
      }
    }

    // Tactile Action Dock
    out.push('    <div class="fz-pte-action-dock">');
    if (state.mode === 'wfd') {
      out.push('      <button type="button" class="fz-pte-btn-primary fz-plain" onclick="FiezelPteUi.submitWfd()">' + pteIcon('check') + '<span>Check Dictation</span></button>');
    } else if (state.mode === 'rwFib') {
      out.push('      <button type="button" class="fz-pte-btn-primary fz-plain" onclick="FiezelPteUi.checkRwFib()">' + pteIcon('check') + '<span>Check Answers</span></button>');
    } else if (state.mode === 'rDd') {
      out.push('      <button type="button" class="fz-pte-btn-primary fz-plain" onclick="FiezelPteUi.checkReadingDd()">' + pteIcon('check') + '<span>Verify Blanks</span></button>');
    } else if (state.mode === 'ro') {
      out.push('      <button type="button" class="fz-pte-btn-primary fz-plain" onclick="FiezelPteUi.checkReorder()">' + pteIcon('check') + '<span>Verify Sequence</span></button>');
    } else if (state.mode === 'swt') {
      out.push('      <button type="button" class="fz-pte-btn-primary fz-plain" onclick="FiezelPteUi.checkSwt()">' + pteIcon('check') + '<span>Evaluate Summary</span></button>');
    } else if (state.mode === 'essay') {
      out.push('      <button type="button" class="fz-pte-btn-primary fz-plain" onclick="FiezelPteUi.checkEssay()">' + pteIcon('check') + '<span>Score Essay</span></button>');
    } else if (state.mode === 'sst') {
      out.push('      <button type="button" class="fz-pte-btn-primary fz-plain" onclick="FiezelPteUi.checkSst()">' + pteIcon('check') + '<span>Evaluate Summary</span></button>');
    } else if (state.mode === 'lf') {
      out.push('      <button type="button" class="fz-pte-btn-primary fz-plain" onclick="FiezelPteUi.checkListeningFib()">' + pteIcon('check') + '<span>Check Spelling</span></button>');
    } else if (state.mode === 'hiw') {
      out.push('      <button type="button" class="fz-pte-btn-primary fz-plain" onclick="FiezelPteUi.checkHiw()">' + pteIcon('check') + '<span>Submit Audit</span></button>');
    } else {
      var isRec = state.timerState === 'recording';
      var recBtnClass = isRec ? ' recording' : '';
      var recIcon = isRec ? pteIcon('stop') : (state.timerState === 'preparing' ? pteIcon('speaking') : pteIcon('play'));
      var recBtnLabel = isRec ? 'Finish & Score' :
                        (state.timerState === 'preparing' ? 'Record Now' :
                        (state.mode === 'rs' ? (state.isAudioPlaying ? 'Stop Prompt' : 'Play & Repeat') : 'Start Preparation'));
      var clickAction = (state.mode === 'rs' && state.timerState === 'idle') ? 'FiezelPteUi.playRsAudioAndListen()' : 'FiezelPteUi.handleMicAction()';
      out.push('      <button type="button" class="fz-pte-btn-primary fz-plain' + recBtnClass + '" onclick="' + clickAction + '">' + recIcon + '<span>' + esc(recBtnLabel) + '</span></button>');
    }
    out.push('      <button type="button" class="fz-pte-btn-secondary fz-plain" onclick="FiezelPteUi.nextItem()"><span>Next</span>' + pteIcon('arrowR') + '</button>');
    out.push('    </div>');

    if (state.activeDeepFeedback) {
      out.push(renderDeepFeedbackDrawer(state.activeDeepFeedback));
    }

    out.push('  </div>');
    return out.join('\n');
  }

  function formatChunkedText(raw) {
    if (!raw) return '';
    return esc(raw).replace(/\/\//g, '<span class="fz-pte-breath-mark" title="Natural breath pause">‖</span>');
  }

  function renderRwFibPassage(item) {
    var text = item.text || '';
    var blanks = item.blanks || [];
    var fbItems = (state.activeDeepFeedback && state.activeDeepFeedback.items) || [];
    var fbMap = {};
    fbItems.forEach(function (fb) { fbMap[fb.id] = fb; });

    blanks.forEach(function (b) {
      var chosen = state.rwFibSelections[b.id] || '';
      var fb = fbMap[b.id];
      var statusClass = '';
      if (fb) {
        statusClass = fb.isCorrect ? ' is-correct' : ' is-wrong';
      } else if (chosen) {
        statusClass = ' is-selected';
      }
      var selHtml = '<select class="fz-pte-fib-select' + statusClass + '" onchange="FiezelPteUi.selectRwFibOption(\'' + esc(b.id) + '\', this.value)">';
      selHtml += '<option value="">Choose...</option>';
      (b.options || []).forEach(function (opt) {
        var isSel = chosen === opt ? ' selected' : '';
        selHtml += '<option value="' + esc(opt) + '"' + isSel + '>' + esc(opt) + '</option>';
      });
      selHtml += '</select>';
      text = text.replace('{' + b.id + '}', selHtml);
      text = text.replace('[' + b.id + ']', selHtml);
    });
    return text;
  }

  function renderReadingDdPassage(item) {
    var text = item.text || '';
    var keys = Object.keys(item.correctAnswers || {});
    var fbItems = (state.activeDeepFeedback && state.activeDeepFeedback.items) || [];
    var fbMap = {};
    fbItems.forEach(function (fb) { fbMap[fb.id] = fb; });

    keys.forEach(function (k, idx) {
      var assigned = state.rDdAssignments[k] || '';
      var fb = fbMap[k];
      var statusClass = '';
      if (fb) {
        statusClass = fb.isCorrect ? ' is-correct' : ' is-wrong';
      } else if (assigned) {
        statusClass = ' filled';
      }
      var slotHtml = '<span class="fz-pte-drop-slot' + statusClass + '" onclick="FiezelPteUi.clearDdBlank(\'' + esc(k) + '\')">' + (assigned ? esc(assigned) : 'Blank ' + (idx + 1)) + '</span>';
      text = text.replace('{' + k + '}', slotHtml);
      text = text.replace('[' + k + ']', slotHtml);
    });
    return text;
  }

  function renderRoParagraphs(item) {
    var paragraphs = item.paragraphs || [];
    var map = {};
    paragraphs.forEach(function (p) { map[p.id] = p; });

    var out = [];
    state.roOrder.forEach(function (pid, idx) {
      var p = map[pid];
      if (!p) return;
      out.push('  <div class="fz-pte-ro-card">');
      out.push('    <div class="fz-pte-ro-card-left">');
      out.push('      <span class="fz-pte-ro-badge">' + esc(p.id) + '</span>');
      out.push('      <div class="fz-pte-ro-text">' + esc(p.text) + '</div>');
      out.push('    </div>');
      out.push('    <div class="fz-pte-ro-controls">');
      out.push('      <button type="button" class="fz-pte-ro-btn fz-plain" aria-label="Move paragraph up" onclick="FiezelPteUi.moveRoParagraph(' + idx + ', -1)"' + (idx === 0 ? ' disabled' : '') + '>' + pteIcon('chevronU') + '</button>');
      out.push('      <button type="button" class="fz-pte-ro-btn fz-plain" aria-label="Move paragraph down" onclick="FiezelPteUi.moveRoParagraph(' + idx + ', 1)"' + (idx === state.roOrder.length - 1 ? ' disabled' : '') + '>' + pteIcon('chevronD') + '</button>');
      out.push('    </div>');
      out.push('  </div>');
    });
    return out.join('\n');
  }

  function renderListeningFibPassage(item) {
    var text = item.displayedText || '';
    var fbItems = (state.activeDeepFeedback && state.activeDeepFeedback.items) || [];
    var fbMap = {};
    fbItems.forEach(function (fb) { fbMap[fb.id] = fb; });

    (item.blanks || []).forEach(function (b, idx) {
      var typed = state.lfAnswers[b.id] || '';
      var fb = fbMap[b.id];
      var statusClass = '';
      if (fb) {
        statusClass = fb.isCorrect ? ' is-correct' : ' is-wrong';
      } else if (typed) {
        statusClass = ' has-value';
      }
      var inputHtml = '<input type="text" class="fz-pte-lf-input' + statusClass + '" value="' + esc(typed) + '" oninput="FiezelPteUi.setLfAnswer(\'' + esc(b.id) + '\', this.value)" placeholder="Blank ' + (idx + 1) + '">';
      text = text.replace('{' + b.id + '}', inputHtml);
      text = text.replace('[' + b.id + ']', inputHtml);
    });
    return text;
  }

  function renderHiwTokens(item) {
    var text = item.displayedText || '';
    var words = text.split(/\s+/);
    var out = [];
    words.forEach(function (w, idx) {
      var isSel = state.hiwSelectedIndices.indexOf(idx) !== -1;
      var selClass = isSel ? ' selected' : '';
      out.push('<span class="fz-pte-hiw-token' + selClass + '" onclick="FiezelPteUi.toggleHiwWord(' + idx + ')">' + esc(w) + '</span>');
    });
    return out.join(' ');
  }

  /**
   * Render Deep Pedagogical Feedback Drawer.
   */
  function renderDeepFeedbackDrawer(data) {
    var out = ['  <div class="fz-pte-deep-feedback-card">'];
    out.push('    <div class="fz-pte-deep-feedback-title">' + pteIcon('spark') + '<span>Diagnostic Breakdown &amp; Formula Rationale</span></div>');

    if (Array.isArray(data.items)) {
      data.items.forEach(function (d, idx) {
        var boxCls = d.isCorrect ? '' : ' is-miss';
        out.push('    <div class="fz-pte-feedback-blank-box' + boxCls + '">');
        out.push('      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; font-size:0.86rem; font-weight:800; color:#0F172A;">');
        out.push('        <span>Blank ' + (idx + 1) + ' · Target: <span style="color:#0F766E;">' + esc(d.correct) + '</span></span>');
        out.push('        <span style="color:' + (d.isCorrect ? '#15803D' : '#DC2626') + ';">' + (d.isCorrect ? '✓ Correct' : '✗ Missed') + '</span>');
        out.push('      </div>');
        if (d.feedback) {
          if (d.feedback.formula || d.feedback.grammarFormula) {
            out.push('      <div class="fz-pte-fb-row"><span class="fz-pte-fb-tag is-amber">Formula</span>' + esc(d.feedback.formula || d.feedback.grammarFormula) + '</div>');
          }
          if (d.feedback.collocation) {
            out.push('      <div class="fz-pte-fb-row"><span class="fz-pte-fb-tag is-teal">Collocation</span><code>' + esc(d.feedback.collocation) + '</code></div>');
          }
          if (d.feedback.linkingWordType) {
            out.push('      <div class="fz-pte-fb-row"><span class="fz-pte-fb-tag">Discourse</span>' + esc(d.feedback.linkingWordType) + '</div>');
          }
          if (d.feedback.distractorAnalysis || d.feedback.distractorTip) {
            out.push('      <div class="fz-pte-fb-row"><span class="fz-pte-fb-tag is-red">Why Others Fail</span>' + esc(d.feedback.distractorAnalysis || d.feedback.distractorTip) + '</div>');
          }
          if (d.feedback.translation && pteIsId()) {
            out.push('      <div class="fz-pte-fb-row" style="padding-top:4px; border-top:1px dashed #E2E8F0; color:#475569;"><b>' + ptePick('Meaning:', 'Arti:') + '</b> <i>"' + esc(d.feedback.translation) + '"</i></div>');
          }
        }
        if (d.spellingTip) {
          out.push('      <div class="fz-pte-fb-row"><span class="fz-pte-fb-tag is-amber">Spelling Rule</span>' + esc(d.spellingTip) + '</div>');
        }
        out.push('    </div>');
      });
    } else if (data.reorderClues) {
      out.push('    <div class="fz-pte-feedback-blank-box">');
      out.push('      <div class="fz-pte-fb-row"><span class="fz-pte-fb-tag is-teal">Topic Opener</span>' + esc(data.reorderClues.independentSentence) + '</div>');
      if (Array.isArray(data.reorderClues.pairingClues)) {
        data.reorderClues.pairingClues.forEach(function (clue, ci) {
          out.push('      <div class="fz-pte-fb-row"><span class="fz-pte-fb-tag">Pair ' + (ci + 1) + '</span>' + esc(clue) + '</div>');
        });
      }
      out.push('    </div>');
    } else if (data.generalFeedback) {
      out.push('    <div class="fz-pte-feedback-blank-box">');
      (data.generalFeedback || []).forEach(function (line) {
        out.push('      <div class="fz-pte-fb-row">• ' + esc(line) + '</div>');
      });
      if (data.modelSummary) {
        out.push('      <div class="fz-pte-fb-row" style="padding-top:6px; border-top:1px dashed #E2E8F0;"><span class="fz-pte-fb-tag is-teal">Model Reference</span>"' + esc(data.modelSummary) + '"</div>');
      }
      out.push('    </div>');
    }

    out.push('  </div>');
    return out.join('\n');
  }

  function renderResultScorecard(res) {
    var out = ['  <div class="fz-pte-result-card">'];
    var item = getActiveItem();

    var pScore = typeof res.pearsonScore === 'number' ? res.pearsonScore : Math.round((res.score / (res.maxScore || 1)) * 90);
    var pass = pScore >= 42;
    var strokeCol = pass ? '#10B981' : '#D97706';
    var ringCirc = 232.5; // 2 * pi * 37
    var ringDash = Math.max(8, Math.round((Math.min(90, Math.max(10, pScore)) / 90) * ringCirc));
    var verdictCls = pass ? 'is-pass' : 'is-warn';
    var verdictLabel = pass ? '✓ Qualified · Target 42+ Met' : 'Below Target 42 Benchmark';

    var scoreDetail = '';
    if (res.content && typeof res.content.score === 'number') {
      scoreDetail = 'Raw Content Credit: ' + res.content.score + ' / ' + res.content.max + ' pts';
    } else if (typeof res.score === 'number' && typeof res.maxScore === 'number') {
      scoreDetail = 'Score: ' + res.score + ' / ' + res.maxScore + ' pts (' + (res.percentage || Math.round((res.score / res.maxScore) * 100)) + '%)';
    }

    out.push('    <div class="fz-pte-score-hero">');
    out.push('      <div class="fz-pte-score-gauge">');
    out.push('        <svg viewBox="0 0 88 88" aria-hidden="true">');
    out.push('          <circle cx="44" cy="44" r="37" fill="none" stroke="#E2E8F0" stroke-width="7"/>');
    out.push('          <circle cx="44" cy="44" r="37" fill="none" stroke="' + strokeCol + '" stroke-width="7" stroke-linecap="round" stroke-dasharray="' + ringDash + ' ' + ringCirc + '"/>');
    out.push('        </svg>');
    out.push('        <div class="fz-pte-score-gauge-center">');
    out.push('          <span class="fz-pte-score-num">' + pScore + '</span>');
    out.push('          <span class="fz-pte-score-scale">/ 90</span>');
    out.push('        </div>');
    out.push('      </div>');
    out.push('      <div class="fz-pte-score-summary">');
    out.push('        <div class="fz-pte-score-top-row">');
    out.push('          <span class="fz-pte-score-task-label">' + esc(res.task || state.mode.toUpperCase()) + ' Score</span>');
    out.push('        </div>');
    out.push('        <span class="fz-pte-verdict-pill ' + verdictCls + '">' + esc(verdictLabel) + '</span>');
    if (scoreDetail) {
      out.push('        <div style="font-size:0.78rem; color:#64748B; font-weight:600;">' + esc(scoreDetail) + '</div>');
    }
    out.push('      </div>');
    out.push('    </div>');

    if (res.noSpeechDetected) {
      out.push('    <div class="fz-pte-rs-rule-badge fail">');
      out.push('      ' + pteIcon('alert'));
      out.push('      <div><b>No vocal input captured.</b> Check microphone permissions and retry, or <button type="button" class="fz-pte-text-link-btn fz-plain" style="padding:0; text-decoration:underline;" onclick="FiezelPteUi.retryItem()">return to type a manual transcript</button>.</div>');
      out.push('    </div>');
    }

    // Enabling Skills Telemetry
    if (res.fluency || res.pronunciation || (res.content && typeof res.content.score === 'number')) {
      out.push('    <div class="fz-pte-skills-panel">');
      out.push('      <div class="fz-pte-skills-heading">Enabling Skills Telemetry</div>');

      if (res.content && typeof res.content.score === 'number') {
        var cPct = Math.min(100, Math.round((res.content.score / (res.content.max || 3)) * 100));
        out.push('      <div class="fz-pte-skill-bar-row">');
        out.push('        <div class="fz-pte-skill-bar-head"><span>Content Accuracy</span><span>' + res.content.score + ' / ' + res.content.max + ' (' + cPct + '%)</span></div>');
        out.push('        <div class="fz-pte-skill-track"><div class="fz-pte-skill-fill" style="width:' + cPct + '%; background:#0F172A;"></div></div>');
        out.push('      </div>');
      }

      if (res.fluency) {
        var fDisplay = typeof res.fluency.exactScore === 'number' ? res.fluency.exactScore.toFixed(1) : String(res.fluency.score);
        var fPct = Math.min(100, Math.round(((typeof res.fluency.exactScore === 'number' ? res.fluency.exactScore : res.fluency.score) / 5) * 100));
        var fBarColor = res.fluency.score >= 4 ? '#0F766E' : (res.fluency.score >= 3 ? '#D97706' : '#DC2626');
        var fMetaParts = [];
        if (res.fluency.wpm > 0) fMetaParts.push(res.fluency.wpm + ' WPM');
        if (typeof res.fluency.activeSpeechSec === 'number' && typeof res.fluency.spanDurationSec === 'number' && res.fluency.activeSpeechSec > 0 && !res.fluency.isEstimatedTiming) {
          fMetaParts.push(ptePick('Active {active}s / {span}s ({pct}%)', 'Aktif {active}d / {span}d ({pct}%)', { active: res.fluency.activeSpeechSec, span: res.fluency.spanDurationSec, pct: Math.round((res.fluency.phonationRatio || 0) * 100) }));
        }
        var fNoticeablePauses = (res.fluency.hesitationPausesCount || 0) + (res.fluency.longPausesCount || 0);
        if (!res.fluency.isEstimatedTiming && typeof res.fluency.pausesCount === 'number') {
          fMetaParts.push(ptePick('{count} pauses >=0.7s', '{count} jeda >=0.7d', { count: (fNoticeablePauses > 0 ? fNoticeablePauses : res.fluency.pausesCount) }));
        }
        if (res.fluency.disfluencyCount > 0) fMetaParts.push(res.fluency.disfluencyCount + ' fillers');
        if (res.fluency.selfCorrectionCount > 0) fMetaParts.push(ptePick('{count} restarts', '{count} koreksi', { count: res.fluency.selfCorrectionCount }));
        var fReasonText = Array.isArray(res.fluency.reasons) && res.fluency.reasons.length > 0
          ? res.fluency.reasons.slice(0, 2).join(' · ')
          : '';
        out.push('      <div class="fz-pte-skill-bar-row">');
        out.push('        <div class="fz-pte-skill-bar-head"><span>Oral Fluency</span><span>' + fDisplay + ' / 5 · ' + esc(res.fluency.label || '') + '</span></div>');
        out.push('        <div class="fz-pte-skill-track"><div class="fz-pte-skill-fill" style="width:' + fPct + '%; background:' + fBarColor + ';"></div></div>');
        if (fMetaParts.length > 0 || fReasonText) {
          out.push('        <div class="fz-pte-skill-meta">' + esc(fMetaParts.join(' · ')) + (fReasonText ? ' — ' + esc(fReasonText) : '') + '</div>');
        }
        out.push('      </div>');
      }

      if (res.pronunciation) {
        var pPct = Math.min(100, Math.round((res.pronunciation.score / 5) * 100));
        out.push('      <div class="fz-pte-skill-bar-row">');
        out.push('        <div class="fz-pte-skill-bar-head"><span>Pronunciation</span><span>' + res.pronunciation.score + ' / 5 · ' + esc(res.pronunciation.label || '') + '</span></div>');
        out.push('        <div class="fz-pte-skill-track"><div class="fz-pte-skill-fill" style="width:' + pPct + '%; background:#0284C7;"></div></div>');
        out.push('      </div>');
      }
      out.push('    </div>');
    }

    if (state.mode === 'rs') {
      var meets50 = res.content && res.content.meets50PercentRule;
      out.push('    <div class="fz-pte-rs-rule-badge ' + (meets50 ? 'pass' : 'fail') + '">');
      out.push('      <span>' + (meets50 ? '✓ 50% Sequence Rule Met — ' : 'Below 50% Sequence Target — ') + (meets50 ? 'Smooth delivery secured key oral fluency & listening marks.' : 'Aim to capture the first 5–6 words fluently without pausing.') + '</span>');
      out.push('    </div>');
      out.push('    <div class="fz-pte-transcript-card">');
      out.push('      <div><b>Reference Prompt:</b> <span style="color:#0F766E;">' + esc((item && item.sentence) || '') + '</span></div>');
      out.push('      <div><b>Your Speech:</b> <span>' + esc(res.studentTranscript || '(no speech detected)') + '</span></div>');
      out.push('    </div>');
    }

    if (state.mode === 'wfd') {
      if (res.extraWordsHackDetected) {
        out.push('    <div class="fz-pte-hack-badge">' + pteIcon('spark') + '<div><b>Variant Pair Detected:</b> ' + esc((res.variantPairs || []).join(', ')) + '</div></div>');
      }
      out.push('    <div class="fz-pte-transcript-card">');
      out.push('      <div><b>Target Sentence:</b> <span style="color:#0F766E;">' + esc((item && item.sentence) || '') + '</span></div>');
      out.push('      <div><b>Your Submission:</b> <span>' + esc(res.studentAnswer || '') + '</span></div>');
      if (res.content && Array.isArray(res.content.matchedWords) && res.content.matchedWords.length > 0) {
        out.push('      <div style="color:#15803D; font-size:0.78rem;"><b>Matched (' + res.content.matchedWords.length + '):</b> ' + esc(res.content.matchedWords.join(', ')) + '</div>');
      }
      if (res.content && Array.isArray(res.content.missedWords) && res.content.missedWords.length > 0) {
        out.push('      <div style="color:#DC2626; font-size:0.78rem;"><b>Missed (' + res.content.missedWords.length + '):</b> ' + esc(res.content.missedWords.join(', ')) + '</div>');
      }
      out.push('    </div>');
    }

    if (state.mode === 'di') {
      var dSec = res.durationSec || 0;
      var inZone = dSec >= 25 && dSec <= 28;
      out.push('    <div class="fz-pte-rs-rule-badge ' + (inZone ? 'pass' : 'fail') + '">');
      out.push('      <span>' + (inZone ? '✓ Optimal Duration Zone Hit (' + dSec + 's)' : 'Spoke for ' + dSec + 's · Aim for 25–28s optimal fluency window') + '</span>');
      out.push('    </div>');
      if ((Array.isArray(res.matchedKeywords) && res.matchedKeywords.length > 0) || (Array.isArray(res.templateMarkersDetected) && res.templateMarkersDetected.length > 0)) {
        out.push('    <div class="fz-pte-transcript-card">');
        if (Array.isArray(res.matchedKeywords) && res.matchedKeywords.length > 0) {
          out.push('      <div><b>Keywords Captured:</b> <span style="color:#0F766E;">' + esc(res.matchedKeywords.join(', ')) + '</span></div>');
        }
        if (Array.isArray(res.templateMarkersDetected) && res.templateMarkersDetected.length > 0) {
          out.push('      <div><b>Structure Markers:</b> <span>' + esc(res.templateMarkersDetected.join(', ')) + '</span></div>');
        }
        out.push('    </div>');
      }
    }

    if (state.mode === 'ra') {
      out.push('    <div class="fz-pte-transcript-card">');
      out.push('      <div style="display:flex; gap:16px; flex-wrap:wrap;"><span><b>Word Error Rate:</b> ' + (typeof res.wer === 'number' ? Math.round(res.wer * 100) + '%' : '0%') + '</span><span><b>Duration:</b> ' + (res.durationSec || 0) + 's (Target 12–14s)</span></div>');
      if (res.studentTranscript) {
        out.push('      <div><b>Transcribed Speech:</b> <span style="color:#475569;">' + esc(res.studentTranscript) + '</span></div>');
      }
      out.push('    </div>');
    }

    out.push('    <div class="fz-pte-action-dock">');
    out.push('      <button type="button" class="fz-pte-btn-primary fz-plain" onclick="FiezelPteUi.retryItem()">' + pteIcon('refresh') + '<span>Retry Question</span></button>');
    out.push('      <button type="button" class="fz-pte-btn-secondary fz-plain" onclick="FiezelPteUi.nextItem()"><span>Next</span>' + pteIcon('arrowR') + '</button>');
    out.push('    </div>');

    out.push('  </div>');
    return out.join('\n');
  }

  // --- Handlers & Controllers ---
  function switchSection(secId) {
    state.section = secId;
    var defaultMode = {
      plan: 'ra',
      speaking: 'ra',
      writing: 'swt',
      reading: 'rwFib',
      listening: 'sst'
    };
    state.mode = defaultMode[secId] || 'ra';
    state.itemIndex = 0;
    if (!bankLoaded(state.mode)) {
      initCurrentItemState();
      renderHub();
      ensureBanksLoaded(secId, function () {
        if (state.section === secId) {
          initCurrentItemState();
          renderHub();
        }
      });
      return;
    }
    initCurrentItemState();
    renderHub();
  }

  function switchMode(m) {
    state.mode = m;
    state.itemIndex = 0;
    if (!bankLoaded(m) || (m === 'di' && !bankLoaded('templates'))) {
      initCurrentItemState();
      renderHub();
      ensureBanksLoaded(m, function () {
        if (state.mode === m) {
          initCurrentItemState();
          renderHub();
        }
      });
      return;
    }
    initCurrentItemState();
    renderHub();
  }

  function nextItem() {
    var list = BANKS[state.mode] || [];
    if (state.itemIndex < list.length - 1) {
      state.itemIndex++;
    } else {
      state.itemIndex = 0;
    }
    initCurrentItemState();
    renderHub();
  }

  function prevItem() {
    if (state.itemIndex > 0) {
      state.itemIndex--;
      initCurrentItemState();
      renderHub();
    }
  }

  function retryItem() {
    initCurrentItemState();
    renderHub();
  }

  function selectDay(val) {
    var d = parseInt(val, 10);
    if (d >= 1 && d <= 30) {
      state.selectedDay = d;
      try { localStorage.setItem('fz_pte_current_day', String(d)); } catch (_) {}
      renderHub();
    }
  }

  function toggleTaskComplete(taskId) {
    var idx = state.completedTaskIds.indexOf(taskId);
    if (idx === -1) {
      state.completedTaskIds.push(taskId);
    } else {
      state.completedTaskIds.splice(idx, 1);
    }
    try { localStorage.setItem('fz_pte_completed_tasks', JSON.stringify(state.completedTaskIds)); } catch (_) {}
    renderHub();
  }

  function launchTask(mode, itemIds) {
    var targetSec = (mode === 'ra' || mode === 'rs' || mode === 'di') ? 'speaking' :
                    (mode === 'wfd') ? 'writing' : 'reading';
    state.section = targetSec;
    state.mode = mode;
    state.itemIndex = 0;
    if (!bankLoaded(mode) || (mode === 'di' && !bankLoaded('templates'))) {
      initCurrentItemState();
      renderHub();
      ensureBanksLoaded(mode, function () {
        if (state.mode === mode) {
          initCurrentItemState();
          renderHub();
        }
      });
      return;
    }
    initCurrentItemState();
    renderHub();
  }

  function openVoiceStudio(day, taskMode, itemId) {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('fz_persona_id', 'dr_julian');
        localStorage.setItem('fz_target_course', 'en');
        if (taskMode) localStorage.setItem('fz_pte_active_task', taskMode);
      } catch (_) {}
      if (typeof window.go === 'function') {
        window.go('chat');
      } else {
        window.location.href = './call.html?persona=dr_julian&course=en' + (taskMode ? '&task=' + encodeURIComponent(taskMode) : '');
      }
    }
  }

  function toggleTemplate() {
    state.templateOpen = !state.templateOpen;
    renderHub();
  }

  function toggleEssayScaffold() {
    state.templateOpen = !state.templateOpen;
    renderHub();
  }

  function toggleGrammarGuide() {
    state.showGrammarGuide = !state.showGrammarGuide;
    renderHub();
  }

  function updateWfdCount() {
    var ta = document.getElementById('fzPteDictationInput');
    var lbl = document.getElementById('fzPteWordCountLabel');
    if (!ta || !lbl) return;
    var words = ta.value.trim().split(/\s+/).filter(Boolean);
    lbl.textContent = words.length + ' words';
  }

  function updateSwtCount() {
    var ta = document.getElementById('fzPteSwtInput');
    var lbl = document.getElementById('fzPteSwtCountLabel');
    if (!ta || !lbl) return;
    state.swtText = ta.value;
    var words = ta.value.trim().split(/\s+/).filter(Boolean);
    var color = words.length > 75 ? '#ef4444' : (words.length >= 35 && words.length <= 45 ? '#10b981' : '#64748b');
    lbl.innerHTML = '<b style="color:' + color + ';">' + words.length + ' words</b> (Max: 75)';
  }

  function updateEssayCount() {
    var ta = document.getElementById('fzPteEssayInput');
    var lbl = document.getElementById('fzPteEssayCountLabel');
    if (!ta || !lbl) return;
    state.essayText = ta.value;
    var words = ta.value.trim().split(/\s+/).filter(Boolean);
    var pars = ta.value.split(/\n+/).filter(function (p) { return p.trim().length > 0; });
    var color = words.length >= 200 && words.length <= 300 ? '#10b981' : (words.length < 120 || words.length > 380 ? '#ef4444' : '#f59e0b');
    lbl.innerHTML = '<b style="color:' + color + ';">' + words.length + ' words</b> · ' + pars.length + ' paragraphs';
  }

  function updateSstCount() {
    var ta = document.getElementById('fzPteSstInput');
    var lbl = document.getElementById('fzPteSstCountLabel');
    if (!ta || !lbl) return;
    state.sstText = ta.value;
    var words = ta.value.trim().split(/\s+/).filter(Boolean);
    var color = words.length >= 50 && words.length <= 70 ? '#10b981' : '#ef4444';
    lbl.innerHTML = '<b style="color:' + color + ';">' + words.length + ' words</b> (Target: 50-70 words)';
  }

  // --- Gemini Multimodal Live API Voice Pipeline (Kawan Bicara Socket Cycle) ---
  // Kanon FIEZEL m025-232/m025-246: TTS bawaan peramban (speechSynthesis) MATI TOTAL.
  // Suara prompt PTE terhubung langsung ke siklus WebSocket Gemini API key (`gemini-3.8-live` audio duplex).
  function getChatVoice() {
    if (typeof window !== 'undefined' && window.FiezelChatVoice) return window.FiezelChatVoice;
    if (typeof require === 'function') {
      try { return require('../interactive-chat/fiezel-chat-voice.js'); } catch (_) {}
    }
    return null;
  }

  var pteAudioCtx = null;
  var pteActiveSources = [];
  var pteActiveWs = null;
  var pteNextAudioPlayTime = 0;
  var pteWsTurnInProgress = false;

  function getPteAudioContext() {
    if (!pteAudioCtx || pteAudioCtx.state === 'closed') {
      var shared = (typeof window !== 'undefined' && window.__fiezelSharedAudioContext && window.__fiezelSharedAudioContext.state !== 'closed') ? window.__fiezelSharedAudioContext : null;
      if (shared) {
        pteAudioCtx = shared;
      } else {
        var AudioCtx = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) || null;
        if (!AudioCtx) return null;
        pteAudioCtx = new AudioCtx();
        if (typeof window !== 'undefined') window.__fiezelSharedAudioContext = pteAudioCtx;
      }
      pteNextAudioPlayTime = pteAudioCtx.currentTime;
    }
    if (pteAudioCtx.state === 'suspended') {
      pteAudioCtx.resume().catch(function () {});
    }
    return pteAudioCtx;
  }

  function pcm16Base64ToAudioBuffer(ctx, base64, sampleRate) {
    sampleRate = sampleRate || 24000;
    var decodeFn = typeof atob === 'function' ? atob : (typeof window !== 'undefined' && window.atob ? window.atob : null);
    if (!decodeFn) {
      if (typeof Buffer !== 'undefined') {
        decodeFn = function (b64) { return Buffer.from(b64, 'base64').toString('binary'); };
      } else {
        return null;
      }
    }
    var binary = decodeFn(base64);
    if (!binary) return null;

    var len = binary.length;
    var samples = Math.floor(len / 2);
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    var view = new DataView(bytes.buffer, bytes.byteOffset, samples * 2);
    var float32 = new Float32Array(samples);
    for (var j = 0; j < samples; j++) {
      float32[j] = view.getInt16(j * 2, true) / 32768.0;
    }
    var buffer = ctx.createBuffer(1, samples, sampleRate);
    buffer.getChannelData(0).set(float32);
    return buffer;
  }

  function schedulePtePcmChunk(base64Pcm, onComplete) {
    var ctx = getPteAudioContext();
    if (!ctx) return;
    var buffer = pcm16Base64ToAudioBuffer(ctx, base64Pcm, 24000);
    if (!buffer) return;

    var source = ctx.createBufferSource();
    source.buffer = buffer;
    var now = ctx.currentTime;
    if (pteNextAudioPlayTime < now + 0.01) {
      pteNextAudioPlayTime = now + 0.03;
    }
    var startAt = pteNextAudioPlayTime;
    pteNextAudioPlayTime = startAt + buffer.duration;

    source.connect(ctx.destination);
    source.start(startAt);
    pteActiveSources.push(source);

    source.onended = function () {
      pteActiveSources = pteActiveSources.filter(function (s) { return s !== source; });
      if (pteActiveSources.length === 0 && !pteWsTurnInProgress) {
        stopPteAudio();
        if (typeof onComplete === 'function') onComplete(true);
      }
    };
  }

  function getUserGeminiApiKey() {
    try {
      var ls = (typeof window !== 'undefined' && window.localStorage) || null;
      if (ls && typeof ls.getItem === 'function') {
        var k = ls.getItem('fz_gemini_api_key') ||
                ls.getItem('gemini_api_key') ||
                ls.getItem('GEMINI_API_KEY');
        if (k && k.trim().length > 10) return k.trim();
      }
    } catch (_) {}
    return '';
  }

  function resolveVoiceApiBases() {
    var bases = [];
    if (typeof window !== 'undefined') {
      var isLocal = /^(localhost|127\.0\.0\.1|0\.0\.0\.0)$/i.test(window.location?.hostname || '');
      if (isLocal) bases.push('');
      if (window.FIEZEL_CF_CONFIG && window.FIEZEL_CF_CONFIG.base) {
        bases.push(window.FIEZEL_CF_CONFIG.base.replace(/\/$/, ''));
      }
    }
    bases.push('https://api.fiezel.my.id');
    return Array.from(new Set(bases));
  }

  function fetchGeminiLiveWsEndpoint() {
    var directKey = getUserGeminiApiKey();
    if (directKey) {
      return Promise.resolve({
        endpoint: 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent?key=' + encodeURIComponent(directKey),
        directKey: true
      });
    }
    var bases = resolveVoiceApiBases();
    var tryBase = function (idx) {
      if (idx >= bases.length) return Promise.resolve(null);
      var base = bases[idx];
      var url = (base ? base : '') + '/api/voice/live-session';
      var fetchFn = typeof fetch === 'function' ? fetch : null;
      if (!fetchFn) return Promise.resolve(null);
      return fetchFn(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}'
      }).then(function (res) {
        if (!res || !res.ok) return tryBase(idx + 1);
        return res.json().then(function (data) {
          if (data && data.ok && data.token) {
            var ep = data.endpoint || 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained';
            return {
              endpoint: ep + '?access_token=' + encodeURIComponent(data.token),
              directKey: false
            };
          }
          return tryBase(idx + 1);
        });
      }).catch(function () {
        return tryBase(idx + 1);
      });
    };
    return tryBase(0);
  }

  function fallbackChatVoice(cleanText, opts, callback) {
    var cv = getChatVoice();
    if (cv && typeof cv.speak === 'function') {
      try {
        var speakPromise = cv.speak(cleanText, 'en', {
          persona: opts.persona || 'aria',
          onSentenceStart: function () {},
          onEnd: function (ok) {
            state.isAudioPlaying = false;
            renderHub();
            if (typeof callback === 'function') callback(ok);
          }
        });
        if (speakPromise && typeof speakPromise.then === 'function') {
          speakPromise.catch(function () {
            state.isAudioPlaying = false;
            renderHub();
            if (typeof callback === 'function') callback(false);
          });
        }
        return;
      } catch (_) {}
    }
    state.isAudioPlaying = false;
    renderHub();
    if (typeof callback === 'function') callback(false);
  }

  function synthesizeGeminiLiveVoice(text, options, callback) {
    var cleanText = String(text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleanText) {
      state.isAudioPlaying = false;
      renderHub();
      if (typeof callback === 'function') callback(false);
      return;
    }

    var opts = options || {};
    var persona = opts.persona || 'aria';
    var isMale = persona === 'guy' || persona === 'keita';
    // Persona muda dan elegan (Aoede: young, elegant, articulate British/American speaker; Fenrir: confident academic lecturer)
    var voiceName = isMale ? 'Fenrir' : 'Aoede';
    var personaStyle = isMale
      ? 'Articulate, confident, young academic lecturer speaking clear standard British/American English'
      : 'Young, elegant, articulate academic speaker with vivid prosody, natural breath, and clear pronunciation';

    fetchGeminiLiveWsEndpoint().then(function (sessionInfo) {
      if (!sessionInfo || !sessionInfo.endpoint) {
        console.warn('[PTE Gemini Live] No live endpoint available, trying chat voice fallback...');
        fallbackChatVoice(cleanText, opts, callback);
        return;
      }

      var ws = null;
      var receivedAudio = false;
      var fallbackTimer = null;

      function triggerFallback() {
        if (receivedAudio || !state.isAudioPlaying) return;
        if (fallbackTimer) {
          clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
        if (ws) {
          try {
            ws.onopen = null;
            ws.onmessage = null;
            ws.onerror = null;
            ws.onclose = null;
            ws.close(1000, 'fallback');
          } catch (_) {}
        }
        pteActiveWs = null;
        pteWsTurnInProgress = false;
        fallbackChatVoice(cleanText, opts, callback);
      }

      fallbackTimer = setTimeout(triggerFallback, 7500);

      try {
        var WsConstructor = (typeof window !== 'undefined' && window.WebSocket) || null;
        if (!WsConstructor) {
          triggerFallback();
          return;
        }
        ws = new WsConstructor(sessionInfo.endpoint);
        pteActiveWs = ws;
        pteWsTurnInProgress = true;

        ws.onopen = function () {
          try {
            ws.send(JSON.stringify({
              setup: {
                model: 'models/gemini-3.8-live',
                generationConfig: {
                  responseModalities: ['AUDIO'],
                  speechConfig: {
                    voiceConfig: {
                      prebuiltVoiceConfig: {
                        voiceName: voiceName
                      }
                    }
                  }
                },
                systemInstruction: {
                  parts: [{
                    text: 'You are an authentic academic speaker in English. Voice profile: ' + personaStyle + '. Speak ONLY the exact line in quotes with vivid human prosody, natural breathing, and clear articulation. Never add extra words outside the quotes.'
                  }]
                }
              }
            }));
          } catch (err) {
            console.warn('[PTE Gemini Live ws.onopen error]', err);
            triggerFallback();
          }
        };

        ws.onmessage = function (ev) {
          var raw = typeof ev.data === 'string' ? ev.data : '';
          if (!raw && ev.data instanceof Blob) {
            ev.data.text().then(handleParsedMsg).catch(function () {});
            return;
          }
          if (raw) handleParsedMsg(raw);
        };

        function handleParsedMsg(str) {
          var msg = null;
          try { msg = JSON.parse(str); } catch (_) { return; }
          if (!msg) return;

          if (msg.setupComplete) {
            try {
              ws.send(JSON.stringify({
                clientContent: {
                  turns: [{
                    role: 'user',
                    parts: [{
                      text: 'Perform clearly in natural academic English: "' + cleanText + '"'
                    }]
                  }],
                  turnComplete: true
                }
              }));
            } catch (err) {
              console.warn('[PTE Gemini Live send speech line error]', err);
            }
            return;
          }

          var parts = msg.serverContent && msg.serverContent.modelTurn && msg.serverContent.modelTurn.parts;
          if (Array.isArray(parts)) {
            for (var i = 0; i < parts.length; i++) {
              var p = parts[i];
              if (p && p.inlineData && p.inlineData.data) {
                if (!receivedAudio) {
                  receivedAudio = true;
                  if (fallbackTimer) {
                    clearTimeout(fallbackTimer);
                    fallbackTimer = null;
                  }
                  state.isAudioPlaying = true;
                  renderHub();
                }
                schedulePtePcmChunk(p.inlineData.data, callback);
              }
            }
          }

          if (msg.serverContent && msg.serverContent.turnComplete) {
            pteWsTurnInProgress = false;
            try {
              ws.onopen = null;
              ws.onmessage = null;
              ws.onerror = null;
              ws.onclose = null;
              ws.close(1000, 'turn_complete');
            } catch (_) {}
            pteActiveWs = null;
            if (!receivedAudio) {
              triggerFallback();
            }
          }
        }

        ws.onerror = function (err) {
          if (!receivedAudio && state.isAudioPlaying) {
            console.warn('[PTE Gemini Live ws.onerror]', err);
            triggerFallback();
          }
        };

        ws.onclose = function () {
          pteActiveWs = null;
          if (!receivedAudio && state.isAudioPlaying) triggerFallback();
        };
      } catch (err) {
        console.warn('[PTE Gemini Live WebSocket creation exception]', err);
        triggerFallback();
      }
    }).catch(function (err) {
      console.warn('[PTE fetchGeminiLiveWsEndpoint error]', err);
      fallbackChatVoice(cleanText, opts, callback);
    });
  }

  function playPteAudio(text, options, callback) {
    stopPteAudio();

    if (!text || !String(text).trim()) {
      if (typeof callback === 'function') callback(false);
      return;
    }

    var cleanText = String(text).trim();
    var opts = options || {};

    state.isAudioPlaying = true;
    renderHub();

    // Kanon FIEZEL: Langsung terhubung ke siklus socket Gemini API key fitur Kawan Bicara!
    // Zero browser TTS (speechSynthesis mati total).
    synthesizeGeminiLiveVoice(cleanText, opts, callback);
  }

  function stopPteAudio() {
    if (pteActiveWs) {
      try {
        pteActiveWs.onopen = null;
        pteActiveWs.onmessage = null;
        pteActiveWs.onerror = null;
        pteActiveWs.onclose = null;
        pteActiveWs.close(1000, 'stopped');
      } catch (_) {}
      pteActiveWs = null;
    }
    pteWsTurnInProgress = false;
    for (var i = 0; i < pteActiveSources.length; i++) {
      try {
        pteActiveSources[i].onended = null;
        pteActiveSources[i].stop();
        pteActiveSources[i].disconnect();
      } catch (_) {}
    }
    pteActiveSources = [];
    if (pteAudioCtx && pteAudioCtx.currentTime != null) {
      pteNextAudioPlayTime = pteAudioCtx.currentTime;
    }
    var cv = getChatVoice();
    if (cv && typeof cv.stop === 'function') {
      try { cv.stop(); } catch (_) {}
    }
    state.isAudioPlaying = false;
  }

  function playAudioPrompt() {
    if (state.isAudioPlaying) {
      stopPteAudio();
      renderHub();
      return;
    }
    var item = getActiveItem();
    if (!item) return;
    var speechText = item.sentence || item.audioTranscript || item.text || '';
    if (!speechText) return;

    var persona = (state.mode === 'wfd' || state.mode === 'sst' || state.mode === 'rl') ? 'guy' : 'aria';
    playPteAudio(speechText, { persona: persona });
  }

  function playRsAudioAndListen() {
    if (state.isAudioPlaying) {
      stopPteAudio();
      renderHub();
      return;
    }
    var item = getActiveItem();
    if (!item) return;
    var speechText = item.sentence || '';
    if (!speechText) return;

    state.timerState = 'idle';
    state.isAudioPlaying = true;
    renderHub();

    playPteAudio(speechText, { persona: item.persona || 'aria' }, function () {
      if (state.mode !== 'rs') return;
      state.isAudioPlaying = false;
      // Audio playback completed: 1-second preparation buffer before Pearson tone.
      // Pre-warm mic bridge + Gemini Live WS immediately so 0ms of RS response is missed.
      state.timerState = 'preparing';
      state.timerRemainingSec = 1;
      state.timerTotalSec = 1;
      prewarmPteCapturePipeline();
      renderHub();

      setTimeout(function () {
        if (state.mode !== 'rs') return;
        playPearsonBeep();
        setTimeout(function () {
          if (state.mode !== 'rs') return;
          startRecordingPhase();
        }, 500);
      }, 950);
    });
  }

  // =========================================================================
  // --- Handy Human-VAD Engine & Gemini Live Multimodal Speech Recognition ---
  // Ported and adapted from `cjpais/Handy` & FIEZEL Kawan Bicara (Mitra Kaiwa)
  // Eliminates ambient noise/traffic/breath pops; measures true vocal duration;
  // streams 16kHz PCM to Gemini 3.8 Live for Pearson-grade real-time ASR.
  // =========================================================================

  var HANDY_SAMPLE_RATE = 16000;
  var HANDY_FRAME_SAMPLES = 512; // 32 ms @ 16 kHz
  var VOCAL_BUCKETS = 16;
  var VOCAL_FREQ_MIN = 400.0;
  var VOCAL_FREQ_MAX = 4000.0;
  var NOISE_ALPHA = 0.002;
  var INITIAL_NOISE_FLOOR_DB = -65.0;

  var HANN_WINDOW = new Float32Array(HANDY_FRAME_SAMPLES);
  var BIT_REV = new Uint16Array(HANDY_FRAME_SAMPLES);
  (function initHandyTables() {
    var N = HANDY_FRAME_SAMPLES;
    for (var i = 0; i < N; i++) {
      HANN_WINDOW[i] = 0.5 * (1.0 - Math.cos((2.0 * Math.PI * i) / N));
      var x = i;
      var y = 0;
      for (var b = 0; b < 9; b++) {
        y = (y << 1) | (x & 1);
        x >>= 1;
      }
      BIT_REV[i] = y;
    }
  })();

  var BUCKET_RANGES = (function initBuckets() {
    var ranges = [];
    var nyquist = HANDY_SAMPLE_RATE / 2;
    var fMin = Math.min(VOCAL_FREQ_MIN, nyquist);
    var fMax = Math.min(VOCAL_FREQ_MAX, nyquist);
    for (var b = 0; b < VOCAL_BUCKETS; b++) {
      var logStart = Math.pow(b / VOCAL_BUCKETS, 2);
      var logEnd = Math.pow((b + 1) / VOCAL_BUCKETS, 2);
      var startHz = fMin + (fMax - fMin) * logStart;
      var endHz = fMin + (fMax - fMin) * logEnd;
      var startBin = Math.floor((startHz * HANDY_FRAME_SAMPLES) / HANDY_SAMPLE_RATE);
      var endBin = Math.floor((endHz * HANDY_FRAME_SAMPLES) / HANDY_SAMPLE_RATE);
      if (endBin <= startBin) endBin = startBin + 1;
      startBin = Math.min(startBin, HANDY_FRAME_SAMPLES / 2);
      endBin = Math.min(endBin, HANDY_FRAME_SAMPLES / 2);
      ranges.push([startBin, endBin]);
    }
    return ranges;
  })();

  function fft512InPlace(re, im) {
    var N = HANDY_FRAME_SAMPLES;
    for (var i = 0; i < N; i++) {
      var j = BIT_REV[i];
      if (j > i) {
        var tr = re[i]; re[i] = re[j]; re[j] = tr;
        var ti = im[i]; im[i] = im[j]; im[j] = ti;
      }
    }
    for (var len = 2; len <= N; len <<= 1) {
      var half = len >> 1;
      var ang = (-2.0 * Math.PI) / len;
      var wLenRe = Math.cos(ang);
      var wLenIm = Math.sin(ang);
      for (var k0 = 0; k0 < N; k0 += len) {
        var wRe = 1.0;
        var wIm = 0.0;
        for (var k = 0; k < half; k++) {
          var uIdx = k0 + k;
          var vIdx = uIdx + half;
          var vr = re[vIdx] * wRe - im[vIdx] * wIm;
          var vi = re[vIdx] * wIm + im[vIdx] * wRe;
          re[vIdx] = re[uIdx] - vr;
          im[vIdx] = im[uIdx] - vi;
          re[uIdx] += vr;
          im[uIdx] += vi;
          var nextWRe = wRe * wLenRe - wIm * wLenIm;
          wIm = wRe * wLenIm + wIm * wLenRe;
          wRe = nextWRe;
        }
      }
    }
  }

  function HandyHumanVad(opts) {
    var o = opts || {};
    this.threshold = typeof o.threshold === 'number' ? o.threshold : 0.45;
    this.prefillFrames = typeof o.prefillFrames === 'number' ? o.prefillFrames : 15; // 480ms pre-roll
    this.hangoverFrames = typeof o.hangoverFrames === 'number' ? o.hangoverFrames : 12; // 384ms hangover
    this.onsetFrames = typeof o.onsetFrames === 'number' ? o.onsetFrames : 2; // 64ms onset confirmation

    this.noiseFloor = new Float32Array(VOCAL_BUCKETS);
    this.noiseFloor.fill(INITIAL_NOISE_FLOOR_DB);
    this.fftRe = new Float32Array(HANDY_FRAME_SAMPLES);
    this.fftIm = new Float32Array(HANDY_FRAME_SAMPLES);
    this.powSpec = new Float32Array(HANDY_FRAME_SAMPLES / 2 + 1);
    this.centered = new Float32Array(HANDY_FRAME_SAMPLES);
    this.hpFiltered = new Float32Array(HANDY_FRAME_SAMPLES);
    this.bucketSnrs = new Float32Array(VOCAL_BUCKETS);

    this.resampleCarry = new Float32Array(HANDY_FRAME_SAMPLES * 4);
    this.resampleCarryLen = 0;

    this.frameBuffer = [];
    this.hangoverCounter = 0;
    this.onsetCounter = 0;
    this.inSpeech = false;
  }

  HandyHumanVad.prototype.reset = function (opts) {
    if (!opts || !opts.preserveNoiseFloor) {
      this.noiseFloor.fill(INITIAL_NOISE_FLOOR_DB);
    }
    this.resampleCarryLen = 0;
    this.frameBuffer = [];
    this.hangoverCounter = 0;
    this.onsetCounter = 0;
    this.inSpeech = false;
  };

  HandyHumanVad.prototype.isInSpeech = function () {
    return Boolean(this.inSpeech);
  };

  HandyHumanVad.prototype.scoreFrame512 = function (frame) {
    var N = HANDY_FRAME_SAMPLES;
    if (!frame || frame.length < N) {
      return { score: 0, isVoice: false, rms: 0, vocalToRumble: 0, spectralFlatness: 1, pitchCorr: 0, vocalSnrDb: 0 };
    }
    var mean = 0;
    for (var i = 0; i < N; i++) {
      var v = frame[i];
      if (!Number.isFinite(v)) {
        return { score: 0, isVoice: false, rms: 0, vocalToRumble: 0, spectralFlatness: 1, pitchCorr: 0, vocalSnrDb: 0 };
      }
      mean += v;
    }
    mean /= N;

    var sumSq = 0;
    var peak = 0;
    var zc = 0;
    var prevX = 0;
    var prevY = 0;
    for (var j = 0; j < N; j++) {
      var c = Math.max(-1, Math.min(1, frame[j] - mean));
      this.centered[j] = c;
      sumSq += c * c;
      var absC = c < 0 ? -c : c;
      if (absC > peak) peak = absC;
      if (j > 0 && ((c >= 0 && this.centered[j - 1] < 0) || (c < 0 && this.centered[j - 1] >= 0))) {
        zc++;
      }
      var hp = 0.964 * (prevY + c - prevX);
      prevX = c;
      prevY = hp;
      this.hpFiltered[j] = hp;
      this.fftRe[j] = c * HANN_WINDOW[j];
      this.fftIm[j] = 0;
    }

    var rms = Math.sqrt(sumSq / N);
    var zcr = zc / N;
    if (rms < 0.0028) {
      return { score: 0, isVoice: false, rms: rms, vocalToRumble: 0, spectralFlatness: 1, pitchCorr: 0, vocalSnrDb: 0 };
    }

    fft512InPlace(this.fftRe, this.fftIm);
    var halfN = N >> 1;
    for (var k = 0; k <= halfN; k++) {
      var r = this.fftRe[k];
      var im = this.fftIm[k];
      this.powSpec[k] = r * r + im * im;
    }

    var rumbleEnergy = 0;
    for (var k1 = 1; k1 <= 2; k1++) rumbleEnergy += this.powSpec[k1];
    var vocalFormantEnergy = 0;
    for (var k2 = 4; k2 <= 115; k2++) vocalFormantEnergy += this.powSpec[k2];
    var upperVocalEnergy = 0;
    for (var k3 = 24; k3 <= 122; k3++) upperVocalEnergy += this.powSpec[k3];
    var totalEnergy = 1e-12;
    for (var k4 = 1; k4 <= 240; k4++) totalEnergy += this.powSpec[k4];

    var vocalToRumble = vocalFormantEnergy / (rumbleEnergy + 1e-12);
    var vocalFormantShare = vocalFormantEnergy / totalEnergy;
    var upperVocalShare = upperVocalEnergy / (vocalFormantEnergy + 1e-12);
    var crestFactor = peak / (rms + 1e-9);

    var logSum = 0;
    var arithSum = 0;
    for (var k5 = 10; k5 <= 122; k5++) {
      var p = this.powSpec[k5] + 1e-12;
      logSum += Math.log(p);
      arithSum += p;
    }
    var spectralFlatness = Math.exp(logSum / 113) / (arithSum / 113 + 1e-12);

    for (var b = 0; b < VOCAL_BUCKETS; b++) {
      var rng = BUCKET_RANGES[b];
      var pSum = 0;
      for (var kb = rng[0]; kb < rng[1]; kb++) pSum += this.powSpec[kb];
      var avgPower = pSum / Math.max(1, rng[1] - rng[0]);
      var db = avgPower > 1e-12 ? 20.0 * Math.log10(Math.sqrt(avgPower) / N) : -80.0;
      if (!this.inSpeech && (db < this.noiseFloor[b] + 8.0 || spectralFlatness > 0.48)) {
        this.noiseFloor[b] = NOISE_ALPHA * db + (1.0 - NOISE_ALPHA) * this.noiseFloor[b];
      }
      this.bucketSnrs[b] = Math.max(0, db - this.noiseFloor[b]);
    }

    var top1 = 0, top2 = 0, top3 = 0, top4 = 0;
    for (var b2 = 0; b2 < VOCAL_BUCKETS; b2++) {
      var vb = this.bucketSnrs[b2];
      if (vb > top1) { top4 = top3; top3 = top2; top2 = top1; top1 = vb; }
      else if (vb > top2) { top4 = top3; top3 = top2; top2 = vb; }
      else if (vb > top3) { top4 = top3; top3 = vb; }
      else if (vb > top4) { top4 = vb; }
    }
    var vocalSnrDb = (top1 + top2 + top3 + top4) * 0.25;

    // Hard physical noise rejection (traffic rumble, thud, clicks)
    if (vocalToRumble < 0.14 || vocalFormantShare < 0.12 || crestFactor > 6.8 || upperVocalShare < 0.008) {
      return { score: 0, isVoice: false, rms: rms, vocalToRumble: vocalToRumble, spectralFlatness: spectralFlatness, pitchCorr: 0, vocalSnrDb: vocalSnrDb };
    }

    // Human vocal cord pitch autocorrelation (85-380 Hz)
    var bestCorr = 0;
    var bestLag = 80;
    var M = 320;
    for (var lag = 42; lag <= 188; lag += 2) {
      var cross = 0, e0 = 0, e1 = 0;
      for (var mi = 0; mi < M; mi++) {
        var fa = this.hpFiltered[mi];
        var fb = this.hpFiltered[mi + lag];
        cross += fa * fb; e0 += fa * fa; e1 += fb * fb;
      }
      var corr = cross / (Math.sqrt(e0 * e1) + 1e-12);
      if (corr > bestCorr) { bestCorr = corr; bestLag = lag; }
    }

    var pitchScore = Math.max(0, Math.min(1, (bestCorr - 0.30) / 0.35));
    var structureScore = Math.max(0, Math.min(1, (0.52 - spectralFlatness) / 0.34));
    var snrScore = Math.max(0, Math.min(1, (vocalSnrDb - 5.0) / 13.0));
    var formantBalanceScore = Math.max(0, Math.min(1, (vocalToRumble - 0.22) / 0.90)) * Math.max(0, Math.min(1, vocalFormantShare / 0.38));

    var score = 0.35 * pitchScore + 0.25 * structureScore + 0.22 * snrScore + 0.18 * formantBalanceScore;
    var hasHarmonicVoice = bestCorr >= 0.38 && spectralFlatness < 0.48;
    var hasMidWordConsonant = this.inSpeech && structureScore >= 0.32 && snrScore >= 0.42 && zcr >= 0.11 && zcr <= 0.48;
    var isVoice = (hasHarmonicVoice || hasMidWordConsonant) && score >= this.threshold;

    return { score: score, isVoice: isVoice, rms: rms, vocalToRumble: vocalToRumble, spectralFlatness: spectralFlatness, pitchCorr: bestCorr, vocalSnrDb: vocalSnrDb };
  };

  HandyHumanVad.prototype.processSamples = function (inputSamples, inputSampleRate) {
    if (!inputSamples || inputSamples.length === 0) {
      return {
        speechPcm16k: null,
        inSpeech: this.inSpeech,
        speechStarted: false,
        speechEnded: false,
        maxScore: 0,
        lastMetrics: null,
        voicedFrames: 0,
        totalFrames: 0,
        voicedMs: 0,
        totalMs: 0,
        activeVoiceDetected: false
      };
    }

    var fromRate = inputSampleRate > 0 ? inputSampleRate : HANDY_SAMPLE_RATE;
    var resampled;
    if (fromRate === HANDY_SAMPLE_RATE) {
      resampled = inputSamples;
    } else {
      var ratio = fromRate / HANDY_SAMPLE_RATE;
      var outLen = Math.max(1, Math.floor(inputSamples.length / ratio));
      resampled = new Float32Array(outLen);
      for (var i = 0; i < outLen; i++) {
        var start = Math.floor(i * ratio);
        var end = Math.min(inputSamples.length, Math.floor((i + 1) * ratio));
        if (end <= start) end = Math.min(inputSamples.length, start + 1);
        var acc = 0;
        for (var ki = start; ki < end; ki++) acc += inputSamples[ki];
        resampled[i] = acc / (end - start);
      }
    }

    var neededCap = this.resampleCarryLen + resampled.length;
    if (neededCap > this.resampleCarry.length) {
      var grown = new Float32Array(Math.max(neededCap, this.resampleCarry.length * 2));
      grown.set(this.resampleCarry.subarray(0, this.resampleCarryLen), 0);
      this.resampleCarry = grown;
    }
    this.resampleCarry.set(resampled, this.resampleCarryLen);
    this.resampleCarryLen += resampled.length;

    var emittedChunks = [];
    var totalEmittedSamples = 0;
    var speechStarted = false;
    var speechEnded = false;
    var maxScore = 0;
    var lastMetrics = null;
    var totalFrames = 0;
    var voicedFrames = 0;

    var offset = 0;
    while (this.resampleCarryLen - offset >= HANDY_FRAME_SAMPLES) {
      var frame = this.resampleCarry.slice(offset, offset + HANDY_FRAME_SAMPLES);
      offset += HANDY_FRAME_SAMPLES;

      var slot = { samples: frame, emitted: false, voiced: false };
      this.frameBuffer.push(slot);
      while (this.frameBuffer.length > this.prefillFrames + 1) {
        this.frameBuffer.shift();
      }

      var metrics = this.scoreFrame512(frame);
      lastMetrics = metrics;
      if (metrics.score > maxScore) maxScore = metrics.score;
      slot.voiced = metrics.isVoice;
      totalFrames += 1;
      if (metrics.isVoice) voicedFrames += 1;

      if (!this.inSpeech && metrics.isVoice) {
        this.onsetCounter += 1;
        if (this.onsetCounter >= this.onsetFrames) {
          this.inSpeech = true;
          speechStarted = true;
          this.hangoverCounter = this.hangoverFrames;
          this.onsetCounter = 0;
          for (var b = 0; b < this.frameBuffer.length; b++) {
            var buf = this.frameBuffer[b];
            if (!buf.emitted) {
              buf.emitted = true;
              emittedChunks.push(buf.samples);
              totalEmittedSamples += buf.samples.length;
            }
          }
        }
      } else if (this.inSpeech && metrics.isVoice) {
        this.hangoverCounter = this.hangoverFrames;
        slot.emitted = true;
        emittedChunks.push(frame);
        totalEmittedSamples += frame.length;
      } else if (this.inSpeech && !metrics.isVoice) {
        if (this.hangoverCounter > 0) {
          this.hangoverCounter -= 1;
          slot.emitted = true;
          emittedChunks.push(frame);
          totalEmittedSamples += frame.length;
        } else {
          this.inSpeech = false;
          speechEnded = true;
        }
      } else {
        this.onsetCounter = 0;
      }
    }

    if (offset > 0) {
      var remaining = this.resampleCarryLen - offset;
      if (remaining > 0) {
        this.resampleCarry.copyWithin(0, offset, this.resampleCarryLen);
      }
      this.resampleCarryLen = remaining;
    }

    var speechPcm16k = null;
    if (totalEmittedSamples > 0) {
      speechPcm16k = new Float32Array(totalEmittedSamples);
      var writePos = 0;
      for (var ci = 0; ci < emittedChunks.length; ci++) {
        speechPcm16k.set(emittedChunks[ci], writePos);
        writePos += emittedChunks[ci].length;
      }
    }

    return {
      speechPcm16k: speechPcm16k,
      inSpeech: this.inSpeech,
      speechStarted: speechStarted,
      speechEnded: speechEnded,
      maxScore: maxScore,
      lastMetrics: lastMetrics,
      voicedFrames: voicedFrames,
      totalFrames: totalFrames,
      voicedMs: voicedFrames * 32,
      totalMs: totalFrames * 32,
      activeVoiceDetected: voicedFrames > 0
    };
  };

  function float32At16kToPcm16Base64(samples16k) {
    if (!samples16k || samples16k.length === 0) return '';
    var int16 = new Int16Array(samples16k.length);
    for (var i = 0; i < samples16k.length; i++) {
      var s = Math.max(-1, Math.min(1, samples16k[i]));
      int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    var bytes = new Uint8Array(int16.buffer);
    var binary = '';
    var CHUNK = 8192;
    for (var j = 0; j < bytes.length; j += CHUNK) {
      binary += String.fromCharCode.apply(null, bytes.subarray(j, Math.min(j + CHUNK, bytes.length)));
    }
    return (typeof btoa === 'function') ? btoa(binary) : Buffer.from(binary, 'binary').toString('base64');
  }

  var pteCachedSilent16kPcmB64 = '';
  function getPteSilent16kPcmBase64() {
    if (!pteCachedSilent16kPcmB64) {
      pteCachedSilent16kPcmB64 = float32At16kToPcm16Base64(new Float32Array(HANDY_FRAME_SAMPLES));
    }
    return pteCachedSilent16kPcmB64;
  }

  function encodePte16kPcmB64(samples, sampleRate) {
    if (!samples || samples.length === 0) return '';
    var sr = sampleRate > 0 ? sampleRate : HANDY_SAMPLE_RATE;
    if (sr === HANDY_SAMPLE_RATE) {
      return float32At16kToPcm16Base64(samples);
    }
    var ratio = sr / HANDY_SAMPLE_RATE;
    var outLen = Math.max(1, Math.floor(samples.length / ratio));
    var out = new Float32Array(outLen);
    for (var i = 0; i < outLen; i++) {
      var start = Math.floor(i * ratio);
      var end = Math.min(samples.length, Math.floor((i + 1) * ratio));
      if (end <= start) end = Math.min(samples.length, start + 1);
      var sum = 0;
      for (var k = start; k < end; k++) sum += samples[k];
      out[i] = sum / (end - start);
    }
    return float32At16kToPcm16Base64(out);
  }

  /**
   * 300-3300 Hz band-pass formant energy validator synced with Kawan Bicara.
   * Rejects low-frequency rumble/fan (<300 Hz) and ultrasonic hiss/clicks (>3300 Hz)
   * while remaining invariant across hardware sample rates (16k / 44.1k / 48k).
   */
  function analyzePteHumanVoiceBand(samples, sampleRate) {
    if (!samples || samples.length === 0) {
      return { rms: 0, voiceBandRms: 0, bandRatio: 0, approxFreqHz: 0, isHumanSpeech: false };
    }
    var sr = sampleRate > 0 ? sampleRate : HANDY_SAMPLE_RATE;
    var dt = 1.0 / sr;
    var rcHp = 1.0 / (2.0 * Math.PI * 300.0);
    var hpAlpha = rcHp / (rcHp + dt);
    var rcLp = 1.0 / (2.0 * Math.PI * 3300.0);
    var lpAlpha = dt / (rcLp + dt);

    var len = samples.length;
    var sumRawSq = 0;
    var sumBandSq = 0;
    var prevX = 0;
    var prevHp = 0;
    var prevLp = 0;
    var zc = 0;

    for (var i = 0; i < len; i++) {
      var x = samples[i];
      if (!Number.isFinite(x)) {
        return { rms: 0, voiceBandRms: 0, bandRatio: 0, approxFreqHz: 0, isHumanSpeech: false };
      }
      sumRawSq += x * x;
      var hp = hpAlpha * (prevHp + x - prevX);
      var lp = prevLp + lpAlpha * (hp - prevLp);
      sumBandSq += lp * lp;
      if (i > 0 && ((lp >= 0 && prevLp < 0) || (lp < 0 && prevLp >= 0))) {
        zc += 1;
      }
      prevX = x;
      prevHp = hp;
      prevLp = lp;
    }

    var rms = Math.sqrt(sumRawSq / len);
    var voiceBandRms = Math.sqrt(sumBandSq / len);
    var bandRatio = voiceBandRms / Math.max(rms, 1e-6);
    var approxFreqHz = ((zc / len) * sr) / 2.0;
    var isHumanSpeech = voiceBandRms >= 0.0022 && bandRatio >= 0.36 && approxFreqHz >= 180 && approxFreqHz <= 3800;

    return {
      rms: rms,
      voiceBandRms: voiceBandRms,
      bandRatio: bandRatio,
      approxFreqHz: approxFreqHz,
      isHumanSpeech: isHumanSpeech
    };
  }

  /**
   * Accumulates streaming Gemini Live `inputTranscription.text` deltas cleanly:
   * preserves subword joins ("educa" + "tion"), natural spaces ("Hello " + "world"),
   * cumulative prefix snapshots, and boundary overlap dedup without dropping words.
   */
  function appendIncrementalTranscript(existing, chunk) {
    var prev = String(existing || '');
    var nextRaw = String(chunk || '');
    if (!nextRaw || !nextRaw.trim()) return prev;

    var prevNorm = prev.replace(/[ \t]+/g, ' ').trim();
    var nextTrim = nextRaw.trim();
    if (!prevNorm) {
      return nextRaw.replace(/^\s+/, '').replace(/[ \t]{2,}/g, ' ');
    }

    var prevLower = prevNorm.toLowerCase();
    var nextLower = nextTrim.toLowerCase();

    // Cumulative full-utterance revision starting with previous text
    if (nextLower.indexOf(prevLower) === 0) {
      return nextRaw.replace(/^\s+/, '').replace(/[ \t]{2,}/g, ' ');
    }

    // Stale shorter echo of what is already transcribed
    if ((prevLower === nextLower && prevLower.length >= 6) ||
        (prevLower.indexOf(nextLower) === 0 && nextLower.length >= 12)) {
      return prev;
    }

    // Whole-word suffix-prefix boundary overlap (min length 3 chars so short particles aren't swallowed)
    var prevTokens = prevNorm.split(' ');
    var nextTokens = nextTrim.split(/\s+/);
    var maxOverlap = Math.min(prevTokens.length, nextTokens.length, 4);
    for (var ov = maxOverlap; ov >= 1; ov--) {
      var slicePrev = prevTokens.slice(prevTokens.length - ov).join(' ');
      var sliceNext = nextTokens.slice(0, ov).join(' ');
      if (slicePrev.length >= 3 && slicePrev.toLowerCase() === sliceNext.toLowerCase()) {
        var tail = nextTokens.slice(ov).join(' ');
        if (!tail) return prev;
        return (prevNorm + ' ' + tail).replace(/[ \t]{2,}/g, ' ');
      }
    }

    var joined = prev + nextRaw;
    return joined.replace(/^\s+/, '').replace(/[ \t]{2,}/g, ' ');
  }

  // --- PTE Hardware Mic Bridge & Gemini Multimodal Live ASR ---
  var pteHandyVad = new HandyHumanVad({ threshold: 0.45, prefillFrames: 15, hangoverFrames: 10, onsetFrames: 2 });
  var pteMicStream = null;
  var pteMediaSrcNode = null;
  var pteScriptProcessor = null;
  var pteWorkletNode = null;
  var pteSilentGainNode = null;
  var pteWorkletModuleReady = false;
  var pteMicBridgeSessionId = 0;
  var pteMicBridgeInitPromise = null;
  var pteNoiseCalibratedDuringPrep = false;

  var pteAsrWs = null;
  var pteAsrWsConnectingPromise = null;
  var pteAsrSetupComplete = false;
  var pteAsrPendingQueue = [];
  var pteSentAudioSinceEnd = false;
  var ptePreRollFrames = [];
  var pteGeminiRawTranscript = '';
  var pteAsrFlushTimer = null;
  var pteAsrFlushResolver = null;
  var pteAsrFallbackTimer = null;
  var ptePostSpeechAutoCloseTimer = null;
  var pteSpeechRecFallbackStarted = false;

  var pteSpeechOnsetTimestamp = 0;
  var pteSpeechOffsetTimestamp = 0;
  var pteVoicedDurationMs = 0;
  var ptePauseCount = 0;
  var pteHasUserSpoken = false;
  var pteLastSpeechActivityMs = 0;
  var pteVadMaxScoreObserved = 0;
  var pteTurnTelemetry = null;

  /**
   * Hangover-free acoustic-temporal Oral Fluency tracker.
   * Strips trailing hangover/silence from utterance span, distinguishes true active vocal frames
   * from plosive gaps (<250ms), natural breaths (250-699ms), hesitations (700-1999ms),
   * and breakdown pauses (>=2000ms), and NEVER counts post-speech trailing silence as a pause.
   */
  function createPteFluencyTracker() {
    var st = {
      elapsedAudioMs: 0,
      hasOnset: false,
      onsetAudioMs: 0,
      lastVocalAudioMs: 0,
      activeVoicedMs: 0,
      preOnsetVoicedMs: 0,
      pendingGapMs: 0,
      currentBurstMs: 0,
      burstDurationsMs: [],
      pauseDurationsMs: [],
      shortPausesCount: 0,
      hesitationPausesCount: 0,
      longPausesCount: 0,
      maxPauseMs: 0,
      audioFramesCount: 0,
      firstGrowthWallMs: 0,
      lastGrowthWallMs: 0,
      lastWordCount: 0,
      speechRecPausesMs: []
    };

    function reset() {
      st.elapsedAudioMs = 0;
      st.hasOnset = false;
      st.onsetAudioMs = 0;
      st.lastVocalAudioMs = 0;
      st.activeVoicedMs = 0;
      st.preOnsetVoicedMs = 0;
      st.pendingGapMs = 0;
      st.currentBurstMs = 0;
      st.burstDurationsMs = [];
      st.pauseDurationsMs = [];
      st.shortPausesCount = 0;
      st.hesitationPausesCount = 0;
      st.longPausesCount = 0;
      st.maxPauseMs = 0;
      st.audioFramesCount = 0;
      st.firstGrowthWallMs = 0;
      st.lastGrowthWallMs = 0;
      st.lastWordCount = 0;
      st.speechRecPausesMs = [];
    }

    function recordAudioFrame(opts) {
      if (!opts) return;
      var dt = Math.max(0, Number(opts.chunkMs) || 0);
      if (dt <= 0) return;
      st.audioFramesCount += 1;
      st.elapsedAudioMs += dt;
      var vMs = Math.min(dt, Math.max(0, Number(opts.voicedMs) || 0));
      var activeNow = Boolean(opts.isActiveVoice);
      var confirmed = Boolean(opts.confirmedSpeech);

      if (!st.hasOnset) {
        if (activeNow) {
          st.preOnsetVoicedMs += (vMs > 0 ? vMs : dt);
        } else if (!confirmed) {
          st.preOnsetVoicedMs = 0;
        }
        if (confirmed && (activeNow || st.preOnsetVoicedMs > 0)) {
          st.hasOnset = true;
          var preDur = Math.min(st.elapsedAudioMs, st.preOnsetVoicedMs > 0 ? st.preOnsetVoicedMs : dt);
          st.onsetAudioMs = Math.max(0, st.elapsedAudioMs - preDur);
          st.activeVoicedMs = preDur;
          st.currentBurstMs = preDur;
          st.lastVocalAudioMs = st.elapsedAudioMs;
          st.pendingGapMs = 0;
          st.preOnsetVoicedMs = 0;
        }
        return;
      }

      if (activeNow) {
        if (st.pendingGapMs >= 250) {
          var gapDur = Math.round(st.pendingGapMs);
          st.pauseDurationsMs.push(gapDur);
          if (gapDur > st.maxPauseMs) st.maxPauseMs = gapDur;
          if (gapDur >= 2000) st.longPausesCount += 1;
          else if (gapDur >= 700) st.hesitationPausesCount += 1;
          else st.shortPausesCount += 1;
          if (st.currentBurstMs > 0) st.burstDurationsMs.push(Math.round(st.currentBurstMs));
          st.currentBurstMs = 0;
        } else if (st.pendingGapMs > 0) {
          st.currentBurstMs += st.pendingGapMs;
        }
        st.pendingGapMs = 0;
        st.activeVoicedMs += (vMs > 0 ? vMs : dt);
        st.currentBurstMs += dt;
        st.lastVocalAudioMs = st.elapsedAudioMs;
      } else {
        st.pendingGapMs += dt;
      }
    }

    function recordTranscriptEvent(nowMs, wordCount) {
      var ts = Number(nowMs) || Date.now();
      var wc = Math.max(0, Number(wordCount) || 0);
      if (wc <= 0) return;
      if (!st.firstGrowthWallMs) {
        st.firstGrowthWallMs = ts;
        st.lastGrowthWallMs = ts;
        st.lastWordCount = wc;
      } else if (wc > st.lastWordCount) {
        var gap = ts - st.lastGrowthWallMs;
        if (gap >= 900) {
          st.speechRecPausesMs.push(Math.round(gap));
        }
        st.lastGrowthWallMs = ts;
        st.lastWordCount = wc;
      }
    }

    function getNoticeablePauseCount() {
      if (st.hasOnset) {
        return st.hesitationPausesCount + st.longPausesCount;
      }
      return st.speechRecPausesMs.length;
    }

    function finalize(fallbackWallSpanMs) {
      if (st.hasOnset && st.lastVocalAudioMs > st.onsetAudioMs) {
        var bursts = st.burstDurationsMs.slice();
        if (st.currentBurstMs > 0) bursts.push(Math.round(st.currentBurstMs));
        var spanMs = Math.max(250, st.lastVocalAudioMs - st.onsetAudioMs);
        var spanSec = Math.round((spanMs / 1000) * 100) / 100;
        var activeSec = Math.round((st.activeVoicedMs / 1000) * 100) / 100;
        var phonRatio = Math.min(1, Math.round((st.activeVoicedMs / spanMs) * 100) / 100);
        return {
          spanDurationSec: spanSec,
          activeSpeechSec: activeSec,
          phonationRatio: phonRatio,
          shortPausesCount: st.shortPausesCount,
          hesitationPausesCount: st.hesitationPausesCount,
          longPausesCount: st.longPausesCount,
          pausesCount: st.hesitationPausesCount + st.longPausesCount,
          maxPauseMs: st.maxPauseMs,
          pauseDurationsMs: st.pauseDurationsMs.slice(),
          burstDurationsMs: bursts,
          isAcousticTiming: true,
          measurementSource: 'acoustic_vad'
        };
      }
      if (st.firstGrowthWallMs > 0 && st.lastGrowthWallMs > st.firstGrowthWallMs) {
        var srSpanMs = Math.max(800, st.lastGrowthWallMs - st.firstGrowthWallMs);
        var srHes = 0;
        var srLong = 0;
        var srMax = 0;
        for (var si = 0; si < st.speechRecPausesMs.length; si++) {
          var sg = st.speechRecPausesMs[si];
          if (sg > srMax) srMax = sg;
          if (sg >= 2000) srLong += 1;
          else srHes += 1;
        }
        return {
          spanDurationSec: Math.round((srSpanMs / 1000) * 100) / 100,
          activeSpeechSec: undefined,
          phonationRatio: undefined,
          shortPausesCount: 0,
          hesitationPausesCount: srHes,
          longPausesCount: srLong,
          pausesCount: srHes + srLong,
          maxPauseMs: srMax,
          pauseDurationsMs: st.speechRecPausesMs.slice(),
          burstDurationsMs: [],
          isAcousticTiming: false,
          measurementSource: 'speech_rec_events'
        };
      }
      var rawSec = Math.max(1, (Number(fallbackWallSpanMs) || 1000) / 1000);
      return {
        spanDurationSec: Math.round(rawSec * 100) / 100,
        activeSpeechSec: undefined,
        phonationRatio: undefined,
        shortPausesCount: 0,
        hesitationPausesCount: 0,
        longPausesCount: 0,
        pausesCount: 0,
        maxPauseMs: 0,
        pauseDurationsMs: [],
        burstDurationsMs: [],
        isAcousticTiming: false,
        measurementSource: 'timer_fallback'
      };
    }

    return {
      reset: reset,
      recordAudioFrame: recordAudioFrame,
      recordTranscriptEvent: recordTranscriptEvent,
      getNoticeablePauseCount: getNoticeablePauseCount,
      finalize: finalize
    };
  }

  var pteFluencyTracker = createPteFluencyTracker();

  var PTE_WORKLET_CODE =
    'class PteVadCaptureProcessor extends AudioWorkletProcessor {\n' +
    '  constructor() {\n' +
    '    super();\n' +
    '    this._buf = new Float32Array(1024);\n' +
    '    this._pos = 0;\n' +
    '  }\n' +
    '  process(inputs) {\n' +
    '    var ch = inputs && inputs[0] && inputs[0][0];\n' +
    '    if (ch && ch.length) {\n' +
    '      var i = 0;\n' +
    '      while (i < ch.length) {\n' +
    '        var take = Math.min(ch.length - i, this._buf.length - this._pos);\n' +
    '        this._buf.set(ch.subarray(i, i + take), this._pos);\n' +
    '        this._pos += take;\n' +
    '        i += take;\n' +
    '        if (this._pos >= this._buf.length) {\n' +
    '          var copy = this._buf;\n' +
    '          this.port.postMessage(copy, [copy.buffer]);\n' +
    '          this._buf = new Float32Array(1024);\n' +
    '          this._pos = 0;\n' +
    '        }\n' +
    '      }\n' +
    '    }\n' +
    '    return true;\n' +
    '  }\n' +
    '}\n' +
    'try { registerProcessor("pte-vad-capture-worklet", PteVadCaptureProcessor); } catch (_) {}\n';

  function clearPteAsrTimers() {
    if (pteAsrFlushTimer) {
      clearTimeout(pteAsrFlushTimer);
      pteAsrFlushTimer = null;
    }
    if (pteAsrFallbackTimer) {
      clearTimeout(pteAsrFallbackTimer);
      pteAsrFallbackTimer = null;
    }
    if (ptePostSpeechAutoCloseTimer) {
      clearTimeout(ptePostSpeechAutoCloseTimer);
      ptePostSpeechAutoCloseTimer = null;
    }
    if (pteAsrFlushResolver) {
      var resFn = pteAsrFlushResolver;
      pteAsrFlushResolver = null;
      try { resFn(); } catch (_) {}
    }
  }

  function closePteAsrWsImmediate() {
    clearPteAsrTimers();
    pteAsrSetupComplete = false;
    pteAsrPendingQueue = [];
    pteSentAudioSinceEnd = false;
    pteAsrWsConnectingPromise = null;
    if (pteAsrWs) {
      try {
        pteAsrWs.onopen = null;
        pteAsrWs.onmessage = null;
        pteAsrWs.onerror = null;
        pteAsrWs.onclose = null;
        if (pteAsrWs.readyState < 2) {
          pteAsrWs.close(1000, 'pte_asr_reset');
        }
      } catch (_) {}
      pteAsrWs = null;
    }
  }

  function flushPendingPteAsrQueue() {
    if (!pteAsrWs || pteAsrWs.readyState !== 1 || !pteAsrSetupComplete) return;
    while (pteAsrPendingQueue.length > 0) {
      var item = pteAsrPendingQueue.shift();
      try {
        pteAsrWs.send(item);
      } catch (_) {}
    }
  }

  function enqueueOrSendPteAsrPayload(payloadStr) {
    if (!payloadStr) return false;
    if (pteAsrWs && pteAsrWs.readyState === 1 && pteAsrSetupComplete) {
      try {
        pteAsrWs.send(payloadStr);
        return true;
      } catch (_) {
        return false;
      }
    }
    if ((pteAsrWs && pteAsrWs.readyState <= 1) || pteAsrWsConnectingPromise) {
      if (pteAsrPendingQueue.length >= 64) {
        pteAsrPendingQueue.shift();
      }
      pteAsrPendingQueue.push(payloadStr);
      return true;
    }
    return false;
  }

  function sendOrQueuePteAsrPcm(b64pcm) {
    if (!b64pcm) return false;
    var ok = enqueueOrSendPteAsrPayload(JSON.stringify({
      realtimeInput: {
        audio: {
          mimeType: 'audio/pcm;rate=16000',
          data: b64pcm
        }
      }
    }));
    if (ok) pteSentAudioSinceEnd = true;
    return ok;
  }

  function sendOrQueuePteAsrStreamEnd(withTrailingSilence) {
    if (!pteSentAudioSinceEnd) return false;
    if (withTrailingSilence) {
      enqueueOrSendPteAsrPayload(JSON.stringify({
        realtimeInput: {
          audio: {
            mimeType: 'audio/pcm;rate=16000',
            data: getPteSilent16kPcmBase64()
          }
        }
      }));
    }
    var ok = enqueueOrSendPteAsrPayload(JSON.stringify({
      realtimeInput: {
        audioStreamEnd: true
      }
    }));
    pteSentAudioSinceEnd = false;
    return ok;
  }

  function schedulePtePostSpeechAutoClose() {
    if (ptePostSpeechAutoCloseTimer) return;
    if (state.timerState !== 'recording' || !pteHasUserSpoken || pteVoicedDurationMs < 450) return;
    // Pearson PTE 3-second post-speech auto-close (2.2s crisp turn close for Repeat Sentence)
    var silenceThresholdMs = state.mode === 'rs' ? 2200 : 3000;
    ptePostSpeechAutoCloseTimer = setTimeout(function () {
      ptePostSpeechAutoCloseTimer = null;
      if (state.timerState !== 'recording') return;
      if (pteHandyVad.isInSpeech()) return;
      var elapsedSilence = Date.now() - (pteLastSpeechActivityMs || Date.now());
      if (elapsedSilence >= silenceThresholdMs - 100) {
        stopRecordingAndEvaluate();
      } else {
        schedulePtePostSpeechAutoClose();
      }
    }, silenceThresholdMs);
  }

  function processPteMicAudioFrame(inputData, sampleRate) {
    if (!inputData || inputData.length === 0) return;
    if (state.timerState !== 'recording' && state.timerState !== 'preparing') return;

    var sr = sampleRate > 0 ? sampleRate : HANDY_SAMPLE_RATE;
    var vadRes = pteHandyVad.processSamples(inputData, sr);
    var bandInfo = analyzePteHumanVoiceBand(inputData, sr);

    // During prep, calibrate HandyHumanVad room noiseFloor silently without emitting audio
    if (state.timerState === 'preparing') {
      pteNoiseCalibratedDuringPrep = true;
      return;
    }

    if (vadRes.maxScore > pteVadMaxScoreObserved) {
      pteVadMaxScoreObserved = vadRes.maxScore;
    }

    var isGateOpen = Boolean(vadRes.inSpeech || bandInfo.isHumanSpeech);
    var isActiveVoiceFrame = Boolean(
      (typeof vadRes.voicedFrames === 'number' && vadRes.voicedFrames > 0) ||
      bandInfo.isHumanSpeech
    );

    // Update tactile mic meter UI
    if (typeof document !== 'undefined') {
      var fillEl = document.getElementById('fzPteMicMeterFill');
      if (fillEl) {
        var snr = (vadRes.lastMetrics && vadRes.lastMetrics.vocalSnrDb) || (bandInfo.isHumanSpeech ? 12 : 0);
        var pct = Math.min(100, Math.max(0, Math.round(snr * 6.5)));
        fillEl.style.width = pct + '%';
        fillEl.style.backgroundColor = isGateOpen ? '#10b981' : '#94a3b8';
      }
    }

    // Hangover-free acoustic-temporal cadence tracking (sample-rate exact ms)
    var exactChunkMs = (inputData.length / sr) * 1000;
    var chunkVoicedMs = (typeof vadRes.voicedMs === 'number' && vadRes.voicedMs > 0)
      ? Math.min(exactChunkMs, vadRes.voicedMs)
      : (bandInfo.isHumanSpeech ? exactChunkMs : 0);
    pteFluencyTracker.recordAudioFrame({
      chunkMs: exactChunkMs,
      voicedMs: chunkVoicedMs,
      isActiveVoice: isActiveVoiceFrame,
      confirmedSpeech: isGateOpen
    });

    if (vadRes.speechStarted || (bandInfo.isHumanSpeech && !pteHasUserSpoken)) {
      if (!pteSpeechOnsetTimestamp) pteSpeechOnsetTimestamp = Date.now();
      pteHasUserSpoken = true;
      pteLastSpeechActivityMs = Date.now();
      disarmSilenceWatchdog();
      if (ptePostSpeechAutoCloseTimer) {
        clearTimeout(ptePostSpeechAutoCloseTimer);
        ptePostSpeechAutoCloseTimer = null;
      }
    }
    if (isActiveVoiceFrame) {
      pteSpeechOffsetTimestamp = Date.now();
      pteLastSpeechActivityMs = Date.now();
      pteVoicedDurationMs += Math.round(chunkVoicedMs > 0 ? chunkVoicedMs : exactChunkMs);
      ptePauseCount = pteFluencyTracker.getNoticeablePauseCount();
      if (ptePostSpeechAutoCloseTimer) {
        clearTimeout(ptePostSpeechAutoCloseTimer);
        ptePostSpeechAutoCloseTimer = null;
      }
    } else if (isGateOpen && ptePostSpeechAutoCloseTimer) {
      clearTimeout(ptePostSpeechAutoCloseTimer);
      ptePostSpeechAutoCloseTimer = null;
    }
    if (vadRes.speechEnded) {
      // Do NOT advance pteSpeechOffsetTimestamp or increment ptePauseCount during trailing hangover silence!
      sendOrQueuePteAsrStreamEnd(true);
      schedulePtePostSpeechAutoClose();
    }

    // Zero-idle-noise 16kHz PCM streaming to Gemini Live
    if (vadRes.speechPcm16k && vadRes.speechPcm16k.length > 0) {
      ptePreRollFrames = [];
      sendOrQueuePteAsrPcm(float32At16kToPcm16Base64(vadRes.speechPcm16k));
    } else if (bandInfo.isHumanSpeech) {
      var b64Band = encodePte16kPcmB64(inputData, sr);
      if (b64Band) {
        ptePreRollFrames.push(b64Band);
        if (ptePreRollFrames.length >= 2) {
          for (var pf = 0; pf < ptePreRollFrames.length; pf++) {
            sendOrQueuePteAsrPcm(ptePreRollFrames[pf]);
          }
          ptePreRollFrames = [];
        }
      }
    } else {
      ptePreRollFrames = [];
      if (!vadRes.inSpeech && pteHasUserSpoken && !ptePostSpeechAutoCloseTimer && pteVoicedDurationMs >= 450) {
        if (pteSentAudioSinceEnd && Date.now() - (pteLastSpeechActivityMs || 0) >= 420) {
          sendOrQueuePteAsrStreamEnd(true);
        }
        schedulePtePostSpeechAutoClose();
      }
    }
  }

  function attachPteScriptProcessorFallback(srcNode, silentGain, sessionId) {
    if (sessionId !== pteMicBridgeSessionId || !pteAudioCtx || !srcNode) return;
    var procNode = pteAudioCtx.createScriptProcessor ? pteAudioCtx.createScriptProcessor(2048, 1, 1) : null;
    if (!procNode) return;
    procNode.onaudioprocess = function (evt) {
      if (sessionId !== pteMicBridgeSessionId) return;
      var inputData = evt.inputBuffer.getChannelData(0);
      processPteMicAudioFrame(inputData, pteAudioCtx ? pteAudioCtx.sampleRate : HANDY_SAMPLE_RATE);
    };
    srcNode.connect(procNode);
    procNode.connect(silentGain || pteAudioCtx.destination);
    pteScriptProcessor = procNode;
  }

  function initPteMicBridge() {
    if (typeof window === 'undefined' || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      return Promise.resolve(null);
    }
    if (pteMicStream && pteMicStream.active && (pteWorkletNode || pteScriptProcessor)) {
      return Promise.resolve(pteMicStream);
    }
    if (pteMicBridgeInitPromise) {
      return pteMicBridgeInitPromise;
    }

    var sessionId = ++pteMicBridgeSessionId;
    pteMicBridgeInitPromise = navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    }).then(function (stream) {
      if (sessionId !== pteMicBridgeSessionId) {
        try {
          var staleTracks = stream.getTracks();
          for (var st = 0; st < staleTracks.length; st++) staleTracks[st].stop();
        } catch (_) {}
        return null;
      }
      pteMicStream = stream;
      try {
        var AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          if (!pteAudioCtx || pteAudioCtx.state === 'closed') {
            pteAudioCtx = window.__fiezelSharedAudioContext || new AudioCtx();
            window.__fiezelSharedAudioContext = pteAudioCtx;
            pteWorkletModuleReady = false;
          }
          if (pteAudioCtx.state === 'suspended') {
            pteAudioCtx.resume().catch(function () {});
          }

          var srcNode = pteAudioCtx.createMediaStreamSource(stream);
          pteMediaSrcNode = srcNode;

          var silentGain = pteAudioCtx.createGain ? pteAudioCtx.createGain() : null;
          if (silentGain) {
            silentGain.gain.value = 0.00001;
            silentGain.connect(pteAudioCtx.destination);
            pteSilentGainNode = silentGain;
          }

          var canWorklet = Boolean(
            !window.__fiezelForceLegacyAudioFallback &&
            pteAudioCtx.audioWorklet &&
            typeof pteAudioCtx.audioWorklet.addModule === 'function' &&
            typeof AudioWorkletNode === 'function' &&
            typeof Blob === 'function' &&
            typeof URL !== 'undefined' &&
            typeof URL.createObjectURL === 'function'
          );

          if (canWorklet) {
            var loadWorklet = pteWorkletModuleReady
              ? Promise.resolve()
              : Promise.resolve().then(function () {
                  var blob = new Blob([PTE_WORKLET_CODE], { type: 'application/javascript' });
                  var url = URL.createObjectURL(blob);
                  return pteAudioCtx.audioWorklet.addModule(url).then(function () {
                    pteWorkletModuleReady = true;
                    try { URL.revokeObjectURL(url); } catch (_) {}
                  }, function (err) {
                    try { URL.revokeObjectURL(url); } catch (_) {}
                    throw err;
                  });
                });

            loadWorklet.then(function () {
              if (sessionId !== pteMicBridgeSessionId || !pteAudioCtx || !srcNode) return;
              try {
                var wNode = new AudioWorkletNode(pteAudioCtx, 'pte-vad-capture-worklet');
                wNode.port.onmessage = function (ev) {
                  if (sessionId !== pteMicBridgeSessionId) return;
                  var samples = ev && ev.data ? (ev.data instanceof Float32Array ? ev.data : new Float32Array(ev.data)) : null;
                  if (samples) {
                    processPteMicAudioFrame(samples, pteAudioCtx ? pteAudioCtx.sampleRate : HANDY_SAMPLE_RATE);
                  }
                };
                srcNode.connect(wNode);
                wNode.connect(silentGain || pteAudioCtx.destination);
                pteWorkletNode = wNode;
              } catch (_) {
                attachPteScriptProcessorFallback(srcNode, silentGain, sessionId);
              }
            }).catch(function () {
              attachPteScriptProcessorFallback(srcNode, silentGain, sessionId);
            });
          } else {
            attachPteScriptProcessorFallback(srcNode, silentGain, sessionId);
          }
        }
      } catch (e) {
        console.warn('[PTE MicBridge AudioCtx]', e);
      }
      pteMicBridgeInitPromise = null;
      return stream;
    }).catch(function (err) {
      pteMicBridgeInitPromise = null;
      console.warn('[PTE MicBridge getUserMedia]', err);
      return null;
    });

    return pteMicBridgeInitPromise;
  }

  function handlePteGeminiTranscriptChunk(chunk) {
    if (!chunk || !String(chunk).trim()) return;
    if (state.timerState !== 'recording' && state.timerState !== 'completed') return;
    disarmSilenceWatchdog();
    pteHasUserSpoken = true;
    if (pteAsrFallbackTimer) {
      clearTimeout(pteAsrFallbackTimer);
      pteAsrFallbackTimer = null;
    }
    pteGeminiRawTranscript = appendIncrementalTranscript(pteGeminiRawTranscript, chunk);
    var clean = pteGeminiRawTranscript.replace(/[ \t]+/g, ' ').trim();
    if (clean) {
      state.speechTranscript = clean;
      pteFluencyTracker.recordTranscriptEvent(Date.now(), clean.split(/\s+/).filter(Boolean).length);
      var liveEl = typeof document !== 'undefined' ? document.getElementById('fzPteLiveSpeechText') : null;
      if (liveEl) {
        liveEl.textContent = state.speechTranscript;
      }
    }
  }

  function maybeStartSpeechRecFallback() {
    if (state.timerState !== 'recording' || pteSpeechRecFallbackStarted) return;
    if (pteAsrWs && pteAsrWs.readyState === 1 && pteAsrSetupComplete) return;
    pteSpeechRecFallbackStarted = true;
    initPteSpeechRecognition();
  }

  function connectGeminiLiveAsr(onTranscriptChunk, onReady, onError) {
    if (pteAsrWs && pteAsrWs.readyState === 1 && pteAsrSetupComplete) {
      if (typeof onReady === 'function') {
        try { onReady(pteAsrWs); } catch (_) {}
      }
      return Promise.resolve(pteAsrWs);
    }
    if (pteAsrWsConnectingPromise) {
      return pteAsrWsConnectingPromise;
    }

    pteAsrSetupComplete = false;
    pteAsrPendingQueue = [];

    pteAsrWsConnectingPromise = fetchGeminiLiveWsEndpoint().then(function (sessionInfo) {
      if (!sessionInfo || !sessionInfo.endpoint) {
        pteAsrWsConnectingPromise = null;
        if (typeof onError === 'function') onError(new Error('No Gemini Live endpoint available'));
        return null;
      }
      var WsConstructor = (typeof window !== 'undefined' && window.WebSocket) || null;
      if (!WsConstructor) {
        pteAsrWsConnectingPromise = null;
        if (typeof onError === 'function') onError(new Error('WebSocket unsupported'));
        return null;
      }
      var ws = new WsConstructor(sessionInfo.endpoint);
      pteAsrWs = ws;

      ws.onopen = function () {
        try {
          ws.send(JSON.stringify({
            setup: {
              model: 'models/gemini-3.8-live',
              generationConfig: {
                responseModalities: ['AUDIO']
              },
              realtimeInputConfig: {
                automaticActivityDetection: {
                  disabled: false,
                  startOfSpeechSensitivity: 'START_SENSITIVITY_HIGH',
                  endOfSpeechSensitivity: 'END_SENSITIVITY_HIGH',
                  prefixPaddingMs: 200,
                  silenceDurationMs: 400
                },
                turnCoverage: 'TURN_INCLUDES_ONLY_ACTIVITY'
              },
              inputAudioTranscription: {
                languageCodes: ['en-US']
              },
              systemInstruction: {
                parts: [{
                  text: 'You are Pearson PTE Academic automated speech evaluator. Accurately transcribe user speech verbatim in real time with high lexical precision. Remain silent and do not speak.'
                }]
              }
            }
          }));
        } catch (err) {
          pteAsrWsConnectingPromise = null;
          if (typeof onError === 'function') onError(err);
        }
      };

      ws.onmessage = function (event) {
        var handleMsgText = function (rawText) {
          try {
            if (!rawText) return;
            var msg = JSON.parse(rawText);
            if (!msg) return;

            if (msg.setupComplete && !pteAsrSetupComplete) {
              pteAsrSetupComplete = true;
              pteAsrWsConnectingPromise = null;
              if (pteAsrFallbackTimer) {
                clearTimeout(pteAsrFallbackTimer);
                pteAsrFallbackTimer = null;
              }
              flushPendingPteAsrQueue();
              if (typeof onReady === 'function') onReady(ws);
            }

            if (msg.serverContent && msg.serverContent.inputTranscription && msg.serverContent.inputTranscription.text) {
              var chunk = msg.serverContent.inputTranscription.text;
              if (typeof onTranscriptChunk === 'function') {
                onTranscriptChunk(chunk);
              } else {
                handlePteGeminiTranscriptChunk(chunk);
              }
            }

            if (msg.serverContent && msg.serverContent.turnComplete && pteAsrFlushResolver) {
              var doneFn = pteAsrFlushResolver;
              pteAsrFlushResolver = null;
              if (pteAsrFlushTimer) {
                clearTimeout(pteAsrFlushTimer);
                pteAsrFlushTimer = null;
              }
              try { doneFn(); } catch (_) {}
            }
          } catch (_) {}
        };

        if (typeof event.data === 'string') {
          handleMsgText(event.data);
        } else if (typeof Blob !== 'undefined' && event.data instanceof Blob) {
          event.data.text().then(handleMsgText).catch(function () {});
        } else if (event.data instanceof ArrayBuffer) {
          try {
            handleMsgText(new TextDecoder().decode(event.data));
          } catch (_) {}
        }
      };

      ws.onerror = function (err) {
        console.warn('[PTE Gemini Live ASR ws.onerror]', err);
        pteAsrSetupComplete = false;
        pteAsrWsConnectingPromise = null;
        if (typeof onError === 'function') onError(err);
        maybeStartSpeechRecFallback();
      };

      ws.onclose = function () {
        if (pteAsrWs === ws) {
          pteAsrWs = null;
          pteAsrSetupComplete = false;
          pteAsrWsConnectingPromise = null;
        }
        if (pteAsrFlushResolver) {
          var closeDone = pteAsrFlushResolver;
          pteAsrFlushResolver = null;
          try { closeDone(); } catch (_) {}
        }
        if (state.timerState === 'recording' && (!state.speechTranscript || !state.speechTranscript.trim())) {
          maybeStartSpeechRecFallback();
        }
      };

      return ws;
    }).catch(function (err) {
      pteAsrWsConnectingPromise = null;
      if (typeof onError === 'function') onError(err);
      maybeStartSpeechRecFallback();
      return null;
    });

    return pteAsrWsConnectingPromise;
  }

  function prewarmPteCapturePipeline() {
    if (typeof window === 'undefined') return;
    pteNoiseCalibratedDuringPrep = false;
    pteHandyVad.reset();
    initPteMicBridge();
    if (!pteAsrWs || pteAsrWs.readyState >= 2) {
      connectGeminiLiveAsr(handlePteGeminiTranscriptChunk, null, function () {});
    }
  }

  function stopPteVadLoop() {
    if (typeof document !== 'undefined') {
      var fillEl = document.getElementById('fzPteMicMeterFill');
      if (fillEl) fillEl.style.width = '0%';
    }
  }

  function stopPteMicBridge() {
    pteMicBridgeSessionId += 1;
    pteMicBridgeInitPromise = null;
    stopPteVadLoop();
    if (pteWorkletNode) {
      try {
        pteWorkletNode.port.onmessage = null;
        pteWorkletNode.disconnect();
      } catch (_) {}
      pteWorkletNode = null;
    }
    if (pteScriptProcessor) {
      try {
        pteScriptProcessor.disconnect();
        pteScriptProcessor.onaudioprocess = null;
      } catch (_) {}
      pteScriptProcessor = null;
    }
    if (pteMediaSrcNode) {
      try { pteMediaSrcNode.disconnect(); } catch (_) {}
      pteMediaSrcNode = null;
    }
    if (pteSilentGainNode) {
      try { pteSilentGainNode.disconnect(); } catch (_) {}
      pteSilentGainNode = null;
    }
    if (pteMicStream) {
      try {
        var tracks = pteMicStream.getTracks();
        for (var t = 0; t < tracks.length; t++) tracks[t].stop();
      } catch (_) {}
      pteMicStream = null;
    }
  }

  function handleMicAction() {
    if (state.mode === 'rs' && state.timerState === 'idle') {
      playRsAudioAndListen();
      return;
    }
    if (state.timerState === 'idle') {
      var item = getActiveItem();
      var prepSec = (item && item.prepTimeSec) || (state.mode === 'di' ? 25 : 35);
      state.timerState = 'preparing';
      state.timerRemainingSec = prepSec;
      state.timerTotalSec = prepSec;
      state.silenceTriggered = false;
      prewarmPteCapturePipeline();
      renderHub();

      clearTimer();
      state.timerInterval = setInterval(function () {
        state.timerRemainingSec--;
        if (state.timerRemainingSec <= 0) {
          clearTimer();
          playPearsonBeep();
          startRecordingPhase();
        } else {
          renderHub();
        }
      }, 1000);
    } else if (state.timerState === 'preparing') {
      clearTimer();
      playPearsonBeep();
      startRecordingPhase();
    } else if (state.timerState === 'recording') {
      stopRecordingAndEvaluate();
    }
  }

  function clearTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
  }

  function initPteSpeechRecognition() {
    if (typeof window === 'undefined') return;
    var SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return;
    try {
      if (state.speechRecognizer) {
        try {
          state.speechRecognizer.onresult = null;
          state.speechRecognizer.onerror = null;
          state.speechRecognizer.onend = null;
          state.speechRecognizer.stop();
        } catch (_) {}
        state.speechRecognizer = null;
      }
      var recognizer = new SpeechRec();
      recognizer.lang = 'en-US';
      recognizer.interimResults = true;
      var isAndroid = /Android/i.test(navigator.userAgent || '');
      recognizer.continuous = !isAndroid;

      recognizer.onresult = function (event) {
        var finalText = '';
        var interimText = '';
        for (var i = 0; i < event.results.length; ++i) {
          var resItem = event.results[i];
          var alt = resItem && resItem[0];
          if (!alt) continue;
          if (resItem.isFinal) {
            finalText += (alt.transcript || '') + ' ';
            if (typeof alt.confidence === 'number' && isFinite(alt.confidence) && alt.confidence > 0) {
              if (!Array.isArray(state.speechConfidences)) state.speechConfidences = [];
              if (state.speechConfidences.length <= i) {
                state.speechConfidences.push(Math.min(0.99, Math.max(0.2, alt.confidence)));
              } else {
                state.speechConfidences[i] = Math.min(0.99, Math.max(0.2, alt.confidence));
              }
            }
          } else {
            interimText += (alt.transcript || '');
          }
        }
        var text = (finalText + interimText).replace(/\s+/g, ' ').trim();
        if (text) {
          disarmSilenceWatchdog();
          pteHasUserSpoken = true;
          pteFluencyTracker.recordTranscriptEvent(Date.now(), text.split(/\s+/).filter(Boolean).length);
          var geminiActiveAndHasText = Boolean(pteAsrWs && pteAsrWs.readyState === 1 && pteAsrSetupComplete && pteGeminiRawTranscript);
          if (!geminiActiveAndHasText) {
            state.speechTranscript = text;
            var liveEl = typeof document !== 'undefined' ? document.getElementById('fzPteLiveSpeechText') : null;
            if (liveEl) liveEl.textContent = text;
          }
        }
      };

      recognizer.onerror = function (err) {
        console.warn('[PTE SpeechRecognition err]', err && err.error);
      };

      recognizer.onend = function () {
        if (state.timerState === 'recording' && state.speechRecognizer === recognizer) {
          try { recognizer.start(); } catch (_) {}
        }
      };

      state.speechRecognizer = recognizer;
      recognizer.start();
    } catch (e) {
      console.warn('[PTE initSpeechRecognition]', e);
    }
  }

  function startRecordingPhase() {
    var item = getActiveItem();
    var recSec = (item && item.recordTimeSec) || (state.mode === 'rs' ? 15 : 40);
    clearPteAsrTimers();
    state.timerState = 'recording';
    state.timerRemainingSec = recSec;
    state.timerTotalSec = recSec;
    state.speechStartTime = Date.now();
    state.speechTranscript = '';
    state.silenceTriggered = false;
    state.pausesCount = 0;
    state.speechConfidence = 0;
    state.speechConfidences = [];

    // Reset Handy VAD while preserving ambient noiseFloor calibrated during prep
    pteHandyVad.reset({ preserveNoiseFloor: pteNoiseCalibratedDuringPrep });
    pteNoiseCalibratedDuringPrep = false;
    ptePreRollFrames = [];
    pteGeminiRawTranscript = '';
    pteSpeechRecFallbackStarted = false;
    pteSentAudioSinceEnd = false;
    pteSpeechOnsetTimestamp = 0;
    pteSpeechOffsetTimestamp = 0;
    pteVoicedDurationMs = 0;
    ptePauseCount = 0;
    pteHasUserSpoken = false;
    pteLastSpeechActivityMs = 0;
    pteVadMaxScoreObserved = 0;
    pteTurnTelemetry = null;
    pteFluencyTracker.reset();

    armSilenceWatchdog();

    // 1. Hardware microphone bridge with HandyHumanVad + AudioWorklet/ScriptProcessor
    initPteMicBridge();

    // 2. Gemini 3.8 Live WebSocket as primary Pearson ASR (no concurrent OS SpeechRecognition contention)
    var wsPromise = connectGeminiLiveAsr(handlePteGeminiTranscriptChunk, function () {
      if (pteAsrFallbackTimer) {
        clearTimeout(pteAsrFallbackTimer);
        pteAsrFallbackTimer = null;
      }
      console.log('[PTE Gemini Live ASR Connected and Ready]');
    }, function (err) {
      console.warn('[PTE Gemini Live ASR]', err);
      maybeStartSpeechRecFallback();
    });

    // 3. Automatic SpeechRecognition fallback ONLY if Gemini Live WS fails or does not complete setup within 1200ms
    if (!pteAsrWs || pteAsrWs.readyState !== 1 || !pteAsrSetupComplete) {
      pteAsrFallbackTimer = setTimeout(function () {
        pteAsrFallbackTimer = null;
        if (state.timerState === 'recording' && (!pteAsrWs || pteAsrWs.readyState !== 1 || !pteAsrSetupComplete)) {
          maybeStartSpeechRecFallback();
        }
      }, wsPromise ? 1200 : 100);
    }

    renderHub();

    clearTimer();
    state.timerInterval = setInterval(function () {
      state.timerRemainingSec--;
      if (state.timerRemainingSec <= 0) {
        clearTimer();
        stopRecordingAndEvaluate();
      } else {
        renderHub();
      }
    }, 1000);
  }

  function finalizeRecordingEvaluation(trueSpeechDurationSec) {
    closePteAsrWsImmediate();
    var transcript = (state.speechTranscript || '').trim();
    if (!transcript && typeof document !== 'undefined') {
      var manualEl = document.getElementById('fzPteManualSpeechInput');
      if (manualEl && manualEl.value && manualEl.value.trim()) {
        transcript = manualEl.value.trim();
        state.speechTranscript = transcript;
      }
    }
    evaluateSpeechResult(transcript, trueSpeechDurationSec, { isManual: false });
  }

  function stopRecordingAndEvaluate() {
    if (state.timerState === 'completed' || state.timerState === 'result') return;
    disarmSilenceWatchdog();
    stopPteVadLoop();
    clearTimer();
    state.timerState = 'completed';

    if (pteAsrFallbackTimer) {
      clearTimeout(pteAsrFallbackTimer);
      pteAsrFallbackTimer = null;
    }
    if (ptePostSpeechAutoCloseTimer) {
      clearTimeout(ptePostSpeechAutoCloseTimer);
      ptePostSpeechAutoCloseTimer = null;
    }

    // Hangover-free Pearson Speech Duration & Cadence Telemetry captured BEFORE tearing down bridge:
    var rawWallMs = Date.now() - state.speechStartTime;
    var telemetry = pteFluencyTracker.finalize(rawWallMs);
    if (telemetry.measurementSource === 'timer_fallback') {
      if (pteSpeechOnsetTimestamp > 0 && pteSpeechOffsetTimestamp >= pteSpeechOnsetTimestamp) {
        telemetry.spanDurationSec = Math.max(1, (pteSpeechOffsetTimestamp - pteSpeechOnsetTimestamp) / 1000);
      } else if (pteVoicedDurationMs > 0) {
        telemetry.spanDurationSec = Math.max(1, pteVoicedDurationMs / 1000);
      }
    }
    pteTurnTelemetry = telemetry;
    ptePauseCount = telemetry.pausesCount;
    var trueSpeechDurationSec = Math.max(telemetry.isAcousticTiming ? 0.6 : 1, telemetry.spanDurationSec || 1);

    stopPteMicBridge();

    if (state.speechRecognizer) {
      try {
        state.speechRecognizer.onresult = null;
        state.speechRecognizer.onerror = null;
        state.speechRecognizer.onend = null;
        state.speechRecognizer.stop();
      } catch (_) {}
      state.speechRecognizer = null;
    }

    var shouldFlushGeminiWs = Boolean(pteAsrWs && pteAsrWs.readyState === 1 && pteSentAudioSinceEnd);
    if (shouldFlushGeminiWs) {
      sendOrQueuePteAsrStreamEnd(true);
      renderHub();
      var finalized = false;
      var completeStop = function () {
        if (finalized) return;
        finalized = true;
        finalizeRecordingEvaluation(trueSpeechDurationSec);
      };
      pteAsrFlushResolver = completeStop;
      pteAsrFlushTimer = setTimeout(completeStop, 380);
      return;
    }

    finalizeRecordingEvaluation(trueSpeechDurationSec);
  }

  /**
   * Computes empirical ASR + acoustic-lexical confidence in [0, 0.99] from real telemetry.
   * Uses genuine SpeechRecognition alt.confidence scores when present, or acoustic/fluency
   * signals (speaking rate, lexical complexity, disfluencies, pauses, Handy VAD score).
   */
  function computePteEmpiricalConfidence(opts) {
    var o = opts || {};
    var text = String(o.transcript || '').trim();
    if (o.isEmpty || !text) return 0;

    var confList = Array.isArray(o.speechConfidences)
      ? o.speechConfidences.filter(function (c) { return typeof c === 'number' && isFinite(c) && c > 0 && c <= 1; })
      : [];
    if (confList.length > 0) {
      var sumConf = 0;
      for (var ci = 0; ci < confList.length; ci++) sumConf += confList[ci];
      var avgNative = sumConf / confList.length;
      return Math.round(Math.min(0.99, Math.max(0.35, avgNative)) * 1000) / 1000;
    }

    var tokens = text.split(/\s+/).filter(Boolean);
    var wordCount = tokens.length;
    if (wordCount === 0) return 0;

    var durationSec = Math.max(1, Number(o.durationSec) || 1);
    var wpm = (wordCount / durationSec) * 60;
    var rateScore;
    if (wpm >= 100 && wpm <= 168) {
      rateScore = 0.94;
    } else if (wpm >= 75 && wpm <= 195) {
      rateScore = 0.84;
    } else if (wpm >= 45 && wpm <= 230) {
      rateScore = 0.70;
    } else {
      rateScore = 0.52;
    }

    var totalCharLen = 0;
    for (var wi = 0; wi < wordCount; wi++) {
      totalCharLen += tokens[wi].replace(/[^a-zA-Z0-9']/g, '').length;
    }
    var avgWordLen = totalCharLen / wordCount;
    var lengthCoverage = Math.min(1, Math.max(0.35, (avgWordLen - 1.5) / 4.2));
    var completenessBoost = Math.min(1, wordCount / 14);
    var lexicalScore = 0.55 * lengthCoverage + 0.45 * (0.45 + 0.55 * completenessBoost);

    var disfluencyMatches = text.match(/\b(um+|uh+|er+|ah+|hmm+)\b/gi) || [];
    var pauseCount = Math.max(0, Number(o.pausesCount) || 0);
    var pauseRatio = pauseCount / Math.max(1, wordCount / 6);
    var fluencyStability = Math.max(0.35, 1.0 - (pauseRatio * 0.14 + disfluencyMatches.length * 0.09));

    var rawConfidence;
    if (!o.isManual && typeof o.vadMaxScore === 'number' && o.vadMaxScore > 0) {
      var acousticScore = Math.min(0.98, Math.max(0.45, 0.45 + o.vadMaxScore * 0.55));
      rawConfidence = 0.30 * acousticScore + 0.30 * rateScore + 0.22 * lexicalScore + 0.18 * fluencyStability;
    } else {
      rawConfidence = 0.38 * rateScore + 0.36 * lexicalScore + 0.26 * fluencyStability;
    }

    return Math.round(Math.min(0.98, Math.max(0.42, rawConfidence)) * 1000) / 1000;
  }

  function evaluateSpeechResult(transcript, durationSec, evalOpts) {
    var engine = getEngine();
    if (!engine) return;
    var item = getActiveItem();
    if (!item) return;

    var isEmpty = !transcript || !transcript.trim();
    var isManual = Boolean(evalOpts && evalOpts.isManual);
    var telemetry = (!isManual && pteTurnTelemetry) ? pteTurnTelemetry : null;
    var pauseCount = telemetry ? telemetry.pausesCount : (ptePauseCount || state.pausesCount || 0);
    state.pausesCount = pauseCount;

    var empConfidence = computePteEmpiricalConfidence({
      transcript: transcript,
      durationSec: durationSec,
      pausesCount: pauseCount,
      speechConfidences: state.speechConfidences,
      vadMaxScore: pteVadMaxScoreObserved,
      isEmpty: isEmpty,
      isManual: isManual
    });
    state.speechConfidence = empConfidence;

    var metrics = {
      durationSec: Math.max(telemetry && telemetry.isAcousticTiming ? 0.6 : 1, durationSec || 1),
      confidenceAvg: empConfidence,
      pausesCount: pauseCount,
      isManual: isManual,
      activeSpeechSec: telemetry ? telemetry.activeSpeechSec : undefined,
      phonationRatio: telemetry ? telemetry.phonationRatio : undefined,
      shortPausesCount: telemetry ? telemetry.shortPausesCount : undefined,
      hesitationPausesCount: telemetry ? telemetry.hesitationPausesCount : undefined,
      longPausesCount: telemetry ? telemetry.longPausesCount : undefined,
      maxPauseMs: telemetry ? telemetry.maxPauseMs : undefined,
      pauseDurationsMs: telemetry ? telemetry.pauseDurationsMs : undefined,
      burstDurationsMs: telemetry ? telemetry.burstDurationsMs : undefined,
      isAcousticTiming: telemetry ? telemetry.isAcousticTiming : false,
      measurementSource: isManual ? 'manual_text' : (telemetry ? telemetry.measurementSource : 'timer_fallback')
    };

    var res = null;
    if (state.mode === 'ra') {
      res = engine.evaluateReadAloud(item.text, transcript, metrics);
    } else if (state.mode === 'rs') {
      res = engine.evaluateRepeatSentence(item.sentence, transcript, metrics);
    } else if (state.mode === 'di') {
      res = engine.evaluateDescribeImage(item, transcript, metrics);
    } else if (state.mode === 'rl') {
      res = engine.evaluateRetellLecture(item, transcript, metrics);
    }

    if (res) {
      res.studentTranscript = transcript;
      res.durationSec = Math.round(durationSec * 10) / 10;
      if (isEmpty) {
        res.noSpeechDetected = true;
        res.pearsonScore = 10;
        res.passed = false;
        if (res.content) res.content.score = 0;
        if (res.fluency) res.fluency.score = 0;
        if (res.pronunciation) res.pronunciation.score = 0;
        state.showManualSpeechInput = true;
      }
      state.lastResult = res;
      state.timerState = 'result';
      reportBraincoreTelemetry(item.id, res.pearsonScore ? res.pearsonScore >= 42 : res.passed, Math.round(durationSec * 1000));
      updateLearnerEstimate(res.pearsonScore || Math.round((res.score / res.maxScore) * 90));
      renderHub();
    }
  }

  function toggleManualSpeechInput() {
    state.showManualSpeechInput = !state.showManualSpeechInput;
    renderHub();
  }

  function setManualSpeech(val) {
    state.speechTranscript = val;
  }

  function evaluateManualSpeech() {
    var ta = document.getElementById('fzPteManualSpeechInput');
    var text = (ta ? ta.value : (state.speechTranscript || '')).trim();
    if (!text) return;
    state.speechTranscript = text;
    state.speechConfidences = [];
    pteTurnTelemetry = null;
    var wordCount = text.split(/\s+/).filter(Boolean).length;
    var estimatedDuration = Math.max(3, Math.round(wordCount / 2.2));
    evaluateSpeechResult(text, estimatedDuration, { isManual: true });
  }

  function clearSpeechError() {
    state.speechErrorNotice = '';
    renderHub();
  }

  // Reading & Writing Handlers
  function selectRwFibOption(blankId, val) {
    state.rwFibSelections[blankId] = val;
  }

  function checkRwFib() {
    var engine = getEngine();
    var item = getActiveItem();
    if (!engine || !item) return;

    var evalRes = engine.evaluateReadingFib(item, state.rwFibSelections);
    state.activeDeepFeedback = {
      items: evalRes.blankResults.map(function (b) {
        return {
          id: b.id,
          correct: b.correct,
          isCorrect: b.isCorrect,
          feedback: b.deepFeedback
        };
      })
    };
    reportBraincoreTelemetry(item.id, evalRes.passed, 15000);
    renderHub();
  }

  function assignDdWord(word) {
    var item = getActiveItem();
    if (!item) return;
    var keys = Object.keys(item.correctAnswers || {});
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (!state.rDdAssignments[k]) {
        state.rDdAssignments[k] = word;
        var pIdx = state.rDdWordPool.indexOf(word);
        if (pIdx !== -1) state.rDdWordPool.splice(pIdx, 1);
        break;
      }
    }
    renderHub();
  }

  function clearDdBlank(k) {
    var existing = state.rDdAssignments[k];
    if (existing) {
      delete state.rDdAssignments[k];
      state.rDdWordPool.push(existing);
      renderHub();
    }
  }

  function checkReadingDd() {
    var engine = getEngine();
    var item = getActiveItem();
    if (!engine || !item) return;

    var evalRes = engine.evaluateReadingDragDrop(item, state.rDdAssignments);
    var keys = Object.keys(item.correctAnswers || {});
    state.activeDeepFeedback = {
      items: keys.map(function (k) {
        var r = evalRes.results[k] || {};
        return {
          id: k,
          correct: r.expected,
          isCorrect: r.isCorrect,
          feedback: r.feedback
        };
      })
    };
    reportBraincoreTelemetry(item.id, evalRes.passed, 15000);
    renderHub();
  }

  function moveRoParagraph(idx, delta) {
    var targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= state.roOrder.length) return;
    var temp = state.roOrder[idx];
    state.roOrder[idx] = state.roOrder[targetIdx];
    state.roOrder[targetIdx] = temp;
    renderHub();
  }

  function checkReorder() {
    var engine = getEngine();
    var item = getActiveItem();
    if (!engine || !item) return;

    var evalRes = engine.evaluateReorderParagraphs(item, state.roOrder);
    state.activeDeepFeedback = {
      reorderClues: item.deepFeedback
    };
    reportBraincoreTelemetry(item.id, evalRes.passed, 20000);
    renderHub();
  }

  function checkSwt() {
    var engine = getEngine();
    var item = getActiveItem();
    if (!engine || !item) return;

    var ta = document.getElementById('fzPteSwtInput');
    var text = ta ? ta.value : state.swtText;
    var evalRes = engine.evaluateSummarizeWrittenText(item, text);

    state.activeDeepFeedback = {
      generalFeedback: evalRes.feedback,
      modelSummary: evalRes.modelSummary
    };
    reportBraincoreTelemetry(item.id, evalRes.passed, 30000);
    renderHub();
  }

  function checkEssay() {
    var engine = getEngine();
    var item = getActiveItem();
    if (!engine || !item) return;

    var ta = document.getElementById('fzPteEssayInput');
    var text = ta ? ta.value : state.essayText;
    var evalRes = engine.evaluateWriteEssay(item, text);

    state.activeDeepFeedback = {
      generalFeedback: evalRes.feedback,
      modelSummary: item.nakulScaffold
    };
    reportBraincoreTelemetry(item.id, evalRes.passed, 60000);
    renderHub();
  }

  function checkSst() {
    var engine = getEngine();
    var item = getActiveItem();
    if (!engine || !item) return;

    var ta = document.getElementById('fzPteSstInput');
    var text = ta ? ta.value : state.sstText;
    var evalRes = engine.evaluateSummarizeSpokenText(item, text);

    state.activeDeepFeedback = {
      generalFeedback: evalRes.feedback,
      modelSummary: evalRes.modelSummary
    };
    reportBraincoreTelemetry(item.id, evalRes.passed, 30000);
    renderHub();
  }

  function setLfAnswer(blankId, val) {
    state.lfAnswers[blankId] = val;
  }

  function checkListeningFib() {
    var engine = getEngine();
    var item = getActiveItem();
    if (!engine || !item) return;

    var evalRes = engine.evaluateListeningFib(item, state.lfAnswers);
    state.activeDeepFeedback = {
      items: evalRes.blankResults.map(function (b) {
        return {
          id: b.id,
          correct: b.correct,
          isCorrect: b.isCorrect,
          spellingTip: b.spellingTip
        };
      })
    };
    reportBraincoreTelemetry(item.id, evalRes.passed, 15000);
    renderHub();
  }

  function toggleHiwWord(tokenIndex) {
    var pos = state.hiwSelectedIndices.indexOf(tokenIndex);
    if (pos === -1) {
      state.hiwSelectedIndices.push(tokenIndex);
    } else {
      state.hiwSelectedIndices.splice(pos, 1);
    }
    renderHub();
  }

  function checkHiw() {
    var engine = getEngine();
    var item = getActiveItem();
    if (!engine || !item) return;

    var evalRes = engine.evaluateHighlightIncorrectWords(item, state.hiwSelectedIndices);
    var errLines = [];
    evalRes.incorrectWords.forEach(function (err) {
      errLines.push('Spoken: "' + err.spoken + '" ➔ Displayed: "' + err.displayed + '"');
    });

    state.activeDeepFeedback = {
      generalFeedback: [
        'Correct Error Clicks: ' + evalRes.correctClicks + ' (+1 point each)',
        'False Alarms / Wrong Clicks: ' + evalRes.falseAlarms + ' (-1 point penalty each)',
        'Net Pearson Points: ' + evalRes.netScore + ' / ' + evalRes.maxScore
      ].concat(errLines)
    };
    reportBraincoreTelemetry(item.id, evalRes.passed, 20000);
    renderHub();
  }

  function submitWfd() {
    var engine = getEngine();
    if (!engine) return;
    var item = getActiveItem();
    if (!item) return;

    var ta = document.getElementById('fzPteDictationInput');
    var typed = ta ? ta.value : '';
    state.wfdText = typed;

    var res = engine.evaluateWriteFromDictation(item.sentence, typed, item.spellingChallenges);
    res.studentAnswer = typed;
    state.lastResult = res;
    state.timerState = 'result';
    reportBraincoreTelemetry(item.id, res.isTarget42Qualified, 8000, res.spellingMisconceptions);
    updateLearnerEstimate(res.pearsonScore);
    renderHub();
  }

  /**
   * Pipeline telemetry to Braincore.
   */
  function reportBraincoreTelemetry(itemId, isSuccess, durationMs, misconceptions) {
    if (typeof window === 'undefined') return;

    var pteSkill = 'pte_' + String(state.mode || 'general');
    var ok = Boolean(isSuccess);
    var ms = Math.max(500, Number(durationMs) || 6000);
    var pteQuestion = {
      id: String(itemId || 'pte_item'),
      type: 'pte',
      level: 'B2',
      skill: pteSkill,
      lessonSkill: pteSkill,
      target: String(itemId || pteSkill)
    };

    if (typeof window.__getFiezelState === 'function') {
      try {
        var rootState = window.__getFiezelState();
        if (rootState && !rootState.pte) rootState.pte = {};
      } catch (_) {}
    }

    if (typeof window.record === 'function') {
      try {
        window.record(pteQuestion, ok, ms, 0);
      } catch (e) {
        console.warn('[PTE record telemetry]', e);
      }
    }

    if (typeof window.updateMastery === 'function') {
      try {
        window.updateMastery('pte', itemId, ok, ms);
      } catch (e) {
        console.warn('[PTE updateMastery telemetry]', e);
      }
    }

    if (typeof window.bktRecord === 'function') {
      try {
        window.bktRecord({ id: itemId, lessonSkill: pteSkill, skill: pteSkill }, ok, 0.9, 1.0);
      } catch (e) {
        console.warn('[PTE bktRecord telemetry]', e);
      }
    }

    if (typeof window.misconceptionLedgerRecord === 'function') {
      try {
        if (Array.isArray(misconceptions) && misconceptions.length > 0) {
          misconceptions.forEach(function (m) {
            var miscId = String((m && (m.misconception || m.rule || (m.targetWord ? 'pte_spelling_' + m.targetWord : ''))) || 'pte_spelling_error');
            var diag = Object.assign({}, m || {}, { misconception: miscId, timing: 'normal' });
            window.misconceptionLedgerRecord('pte_session', pteQuestion, diag, false);
          });
        } else {
          window.misconceptionLedgerRecord('pte_session', pteQuestion, ok ? null : { misconception: 'pte_' + String(state.mode || 'general') + '_gap', timing: 'normal' }, ok);
        }
      } catch (e) {
        console.warn('[PTE misconception telemetry]', e);
      }
    }
  }

  function updateLearnerEstimate(latestScore) {
    var alpha = 0.25;
    state.overallEstimate = Math.round(state.overallEstimate * (1 - alpha) + latestScore * alpha);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('fz_pte_estimate', String(state.overallEstimate));
      }
    } catch (_) {}
  }

  if (typeof window !== 'undefined') {
    function autoTriggerPteFromUrl() {
      try {
        var sp = new URLSearchParams(window.location.search);
        var hash = window.location.hash;
        if (sp.has('pte') || hash === '#pte' || sp.get('view') === 'pte') {
          if (typeof window.go === 'function') {
            window.go('pte');
          } else {
            var appEl = document.getElementById('app');
            if (appEl) {
              mount(appEl);
            } else {
              setTimeout(autoTriggerPteFromUrl, 100);
            }
          }
        }
      } catch (_) {}
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', autoTriggerPteFromUrl);
    } else {
      setTimeout(autoTriggerPteFromUrl, 200);
    }
  }

  function unmount() {
    try { clearTimer(); } catch (_) {}
    try { disarmSilenceWatchdog(); } catch (_) {}
    try { stopPteAudio(); } catch (_) {}
    try { closePteAsrWsImmediate(); } catch (_) {}
    try { stopPteMicBridge(); } catch (_) {}
    if (state.speechRecognizer) {
      try {
        state.speechRecognizer.onresult = null;
        state.speechRecognizer.onerror = null;
        state.speechRecognizer.onend = null;
        if (typeof state.speechRecognizer.abort === 'function') state.speechRecognizer.abort();
        else if (typeof state.speechRecognizer.stop === 'function') state.speechRecognizer.stop();
      } catch (_) {}
      state.speechRecognizer = null;
    }
    state.timerState = 'idle';
    state.isAudioPlaying = false;
    state.isListening = false;
  }

  return {
    mount: mount,
    unmount: unmount,
    switchSection: switchSection,
    switchMode: switchMode,
    nextItem: nextItem,
    prevItem: prevItem,
    retryItem: retryItem,
    selectDay: selectDay,
    toggleTaskComplete: toggleTaskComplete,
    launchTask: launchTask,
    openVoiceStudio: openVoiceStudio,
    toggleTemplate: toggleTemplate,
    toggleEssayScaffold: toggleEssayScaffold,
    updateWfdCount: updateWfdCount,
    updateSwtCount: updateSwtCount,
    updateEssayCount: updateEssayCount,
    updateSstCount: updateSstCount,
    playPteAudio: playPteAudio,
    stopPteAudio: stopPteAudio,
    playAudioPrompt: playAudioPrompt,
    playRsAudioAndListen: playRsAudioAndListen,
    handleMicAction: handleMicAction,
    toggleGrammarGuide: toggleGrammarGuide,
    submitWfd: submitWfd,
    selectRwFibOption: selectRwFibOption,
    checkRwFib: checkRwFib,
    assignDdWord: assignDdWord,
    clearDdBlank: clearDdBlank,
    checkReadingDd: checkReadingDd,
    moveRoParagraph: moveRoParagraph,
    checkReorder: checkReorder,
    checkSwt: checkSwt,
    checkEssay: checkEssay,
    checkSst: checkSst,
    setLfAnswer: setLfAnswer,
    checkListeningFib: checkListeningFib,
    toggleHiwWord: toggleHiwWord,
    checkHiw: checkHiw,
    toggleManualSpeechInput: toggleManualSpeechInput,
    setManualSpeech: setManualSpeech,
    evaluateManualSpeech: evaluateManualSpeech,
    clearSpeechError: clearSpeechError,
    synthesizeGeminiLiveVoice: synthesizeGeminiLiveVoice,
    renderGuidedCoachCard: renderGuidedCoachCard,
    getHandyVad: function () { return pteHandyVad; },
    HandyHumanVad: HandyHumanVad,
    createPteFluencyTracker: createPteFluencyTracker,
    analyzePteHumanVoiceBand: analyzePteHumanVoiceBand,
    appendIncrementalTranscript: appendIncrementalTranscript,
    computePteEmpiricalConfidence: computePteEmpiricalConfidence,
    initPteSpeechRecognition: initPteSpeechRecognition,
    getState: function () { return state; },
    getBanks: function () { return BANKS; }
  };
});
