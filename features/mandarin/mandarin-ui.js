/**
 * features/mandarin/mandarin-ui.js
 *
 * FIEZEL MANDARIN ACADEMY UI & MODAL ENGINE (HSK 1 TO 6 COMPLETE)
 * 5-Step Interactive Lesson Player (Kosakata -> Grammar -> Percakapan & Shadowing -> Kuis -> AI Bicara),
 * Peta Jalur Belajar 192 Pelajaran (Level 0 + Level 1–8), Pelatih 4 Nada Pinyin,
 * Studio Goresan Hanzi Mi Zi Ge & 20 Radikal, 24 Can-Do Situasi Nyata Komunikatif,
 * Bank 192 Pola Tata Bahasa, 2.194 HSK Vocab Explorer, dan Pemilih Kursus 3 Bahasa.
 *
 * 100% Proprietary Clean Native FIEZEL Assets — Zero External Third-Party Branding.
 */

(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.FiezelMandarinUI = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function mt(k, fb, params) {
    var s;
    try {
      var I = (typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this)).FiezelI18n;
      s = I && I.t ? I.t(k, params) : undefined;
    } catch (_) {}
    if (s === undefined || s === k) s = fb == null ? k : fb;
    if (params) s = String(s).replace(/\{(\w+)\}/g, function (m, n) { return Object.prototype.hasOwnProperty.call(params, n) ? String(params[n]) : m; });
    return s;
  }

  function curLoc() {
    try {
      var I = (typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this)).FiezelI18n;
      return (I && typeof I.getLocale === 'function' && I.getLocale()) || 'id';
    } catch (_) { return 'id'; }
  }

  function pickM(en, id, th) {
    try {
      var g = (typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
      if (g && typeof g.FiezelLocPick === 'function') return g.FiezelLocPick(en, id, th);
    } catch (_) {}
    var l = curLoc();
    if (l === 'id') return id;
    if (l === 'th' && th) return th;
    return en;
  }

  function zhEnSidecar() {
    if (curLoc() === 'id') return null;
    try {
      var g = (typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
      return (g.FiezelEnData && g.FiezelEnData.mandarin) || null;
    } catch (_) { return null; }
  }

  function zhLessonView(raw) {
    if (!raw || curLoc() === 'id') return raw;
    var sc = zhEnSidecar();
    var ov = sc && sc.lessons && sc.lessons[String(raw.id || '')];
    if (!ov) return raw;
    var out = Object.assign({}, raw);
    if (ov.formula) out.grammarFormula = ov.formula;
    if (Array.isArray(raw.dialogue) && Array.isArray(ov.dialogue)) {
      out.dialogue = raw.dialogue.map(function (d, idx) {
        var tr = ov.dialogue[idx];
        var isMochi = d.speaker && d.speaker.indexOf('Mochi') >= 0;
        var sp = isMochi ? d.speaker : pickM('Student', d.speaker, mt('speaker.student', 'Student'));
        return Object.assign({}, d, { speaker: sp }, tr ? { id: tr } : {});
      });
    }
    if (Array.isArray(raw.quiz) && Array.isArray(ov.quiz)) {
      out.quiz = raw.quiz.map(function (q, qIdx) {
        var qOv = ov.quiz[qIdx];
        if (!qOv) return q;
        var qOut = Object.assign({}, q);
        if (qOv.prompt) qOut.prompt = qOv.prompt;
        if (qOv.explanation) qOut.explanation = qOv.explanation;
        if (qOv.reasoning) qOut.reasoningOperationId = qOv.reasoning;
        if (Array.isArray(q.distractors) && qOv.distractors) {
          qOut.distractors = q.distractors.map(function (dist) {
            var dOv = qOv.distractors[String(dist.option || '')];
            if (!dOv) return dist;
            return Object.assign({}, dist,
              dOv.whyFails ? { whyFailsId: dOv.whyFails, whyFails: dOv.whyFails } : {},
              dOv.misconception ? { misconceptionId: dOv.misconception, misconception: dOv.misconception } : {}
            );
          });
        }
        return qOut;
      });
    }
    if (ov.aiScenario && raw.aiSpeaking) {
      out.aiSpeaking = Object.assign({}, raw.aiSpeaking, { scenario: ov.aiScenario });
    }
    if (ov.scenario) out.scenario = ov.scenario;
    return out;
  }

  // Web Audio Synthesizer untuk 4 Kontur Nada Pinyin (55, 35, 214, 51)
  function playSynthesizedTone(toneNumber, baseFreq) {
    try {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      var ctx = window.__fiezelSharedAudioContext;
      if (!ctx || ctx.state === 'closed') {
        ctx = new AudioCtx();
        window.__fiezelSharedAudioContext = ctx;
      }
      if (ctx.state === 'suspended') {
        try { ctx.resume(); } catch (_) {}
      }
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();

      var f0 = baseFreq || 220; // Nada dasar A3
      var now = ctx.currentTime;
      var dur = 0.45;

      osc.type = 'sine';

      if (toneNumber === 1) {
        // Nada 1: Datar tinggi [55]
        osc.frequency.setValueAtTime(f0 * 1.5, now);
        osc.frequency.linearRampToValueAtTime(f0 * 1.5, now + dur);
      } else if (toneNumber === 2) {
        // Nada 2: Naik tinggi [35]
        osc.frequency.setValueAtTime(f0 * 1.15, now);
        osc.frequency.exponentialRampToValueAtTime(f0 * 1.5, now + dur);
      } else if (toneNumber === 3) {
        // Nada 3: Turun-Naik [214]
        osc.frequency.setValueAtTime(f0 * 1.1, now);
        osc.frequency.exponentialRampToValueAtTime(f0 * 0.85, now + dur * 0.5);
        osc.frequency.exponentialRampToValueAtTime(f0 * 1.35, now + dur);
        dur = 0.55;
      } else if (toneNumber === 4) {
        // Nada 4: Turun tajam [51]
        osc.frequency.setValueAtTime(f0 * 1.6, now);
        osc.frequency.exponentialRampToValueAtTime(f0 * 0.9, now + 0.35);
        dur = 0.35;
      } else {
        // Nada Netral: Ringan dan pendek
        osc.frequency.setValueAtTime(f0 * 1.2, now);
        dur = 0.18;
      }

      // Envelope ADSR halus
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.25, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + dur + 0.05);
    } catch (_) {}
  }

  function playZhSpeech(text) {
    try {
      var clean = String(text || '').trim();
      if (!clean) return;
      if (window.FiezelVoiceSay && typeof window.FiezelVoiceSay.say === 'function') {
        var res = window.FiezelVoiceSay.say(clean, { locale: 'zh-CN', speed: 0.88, contentType: 'word' });
        if (res && typeof res.catch === 'function') res.catch(function () {});
        return;
      }
      if (window.audio && typeof window.audio.play === 'function') {
        var p = window.audio.play(clean, { locale: 'zh-CN', speed: 0.88 });
        if (p && typeof p.catch === 'function') p.catch(function () {});
      }
    } catch (_) {}
  }

  function playToneAudio(text, tone) {
    if (tone) playSynthesizedTone(Number(tone));
    if (text) playZhSpeech(text);
  }

  // --- TOGGLE PINYIN & KARAOKE SWITCHES ---
  function togglesMarkup() {
    if (typeof FiezelMandarinPinyinEngine !== 'undefined' && FiezelMandarinPinyinEngine.renderDisplayToggleBar) {
      return FiezelMandarinPinyinEngine.renderDisplayToggleBar();
    }
    var pinyinOn = (localStorage.getItem('fz_zh_pinyin') !== '0');
    return '<div class="fz-zh-toggles-bar" style="display:flex;align-items:center;justify-content:space-between;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;padding:8px 14px;margin-bottom:14px;box-shadow:0 1px 3px rgba(0,0,0,0.02);">'
      + '<div style="display:flex;align-items:center;gap:8px;">'
      + '<span>' + ((typeof FiezelIcons !== 'undefined' && FiezelIcons.inline) ? FiezelIcons.inline('vocab', 16) : '') + '</span>'
      + '<span style="font-size:13px;font-weight:700;color:#0F172A;">Tampilkan Panduan Pinyin Bertanda Nada</span>'
      + '</div>'
      + '<button type="button" class="btn btn-sm" style="border-radius:8px;font-weight:800;font-size:12px;background:' + (pinyinOn ? '#FFE4E6;color:#BE123C;border:1px solid #FDA4AF;' : '#F1F5F9;color:#64748B;border:1px solid #CBD5E1;') + '" onclick="FiezelMandarinUI.togglePinyin()">'
      + (pinyinOn ? 'Aktif (On)' : 'Nonaktif (Off)')
      + '</button>'
      + '</div>';
  }

  function togglePinyin() {
    if (typeof FiezelMandarinPinyinEngine !== 'undefined' && FiezelMandarinPinyinEngine.togglePinyin) {
      var nextState = FiezelMandarinPinyinEngine.togglePinyin();
      localStorage.setItem('fz_zh_pinyin', nextState ? '1' : '0');
      return;
    }
    var cur = (localStorage.getItem('fz_zh_pinyin') !== '0');
    localStorage.setItem('fz_zh_pinyin', cur ? '0' : '1');
    if (_activeLesson && typeof setLessonStep === 'function') {
      setLessonStep(_activeStep || 1);
      return;
    }
    if (window.FiezelStage && typeof window.FiezelStage.isInteractiveActive === 'function' && window.FiezelStage.isInteractiveActive()) {
      return;
    }
    if (typeof window.render === 'function') window.render();
  }

  // =========================================================================
  // --- 1. MODAL 5-STEP LESSON PLAYER (KOSAKATA -> GRAMMAR -> PERCAKAPAN -> KUIS -> AI) ---
  // =========================================================================
  var _activeLesson = null;
  var _activeStep = 1;
  var _quizState = {};
  var _quizTelemetryRecorded = {};

  function emitMandarinBraincoreTelemetry(lesson, qIdx, quizItem, isOk, details) {
    try {
      var d = details || {};
      var ok = Boolean(isOk);
      var rawSkill = String((quizItem && quizItem.skill) || (lesson && lesson.skill) || 'zh_grammar_svo_aspect').trim();
      var skillKey = rawSkill.indexOf('zh_') === 0 ? rawSkill : ('zh_' + rawSkill);
      var ms = Math.max(500, Math.min(120000, Number(d.ms) || 3500));
      var lessonId = String((lesson && lesson.id) || 'zh_lesson');
      var recKey = lessonId + ':' + qIdx;
      var firstTime = !_quizTelemetryRecorded[recKey];

      var misconceptionCode = '';
      if (!ok && quizItem) {
        if (quizItem.type === 'reorder') {
          misconceptionCode = 'ERR_SVO_TIME_PLACE_POSITION';
        } else if (Array.isArray(quizItem.distractors) && typeof d.chosenIdx === 'number' && quizItem.options) {
          var chosenOpt = quizItem.options[d.chosenIdx];
          var hit = quizItem.distractors.find(function (dist) { return dist && dist.option === chosenOpt; });
          if (hit && hit.misconceptionId) misconceptionCode = String(hit.misconceptionId);
        }
        if (!misconceptionCode) misconceptionCode = 'zh_syntax_or_lexical_gap';
      }

      if (typeof window.updateMastery === 'function') {
        try { window.updateMastery('grammar', skillKey, ok, ms); } catch (_) {}
      }

      var qPayload = {
        id: String((quizItem && quizItem.id) || (lessonId + '_q' + qIdx)),
        type: (quizItem && quizItem.type === 'reorder') ? 'token-order' : 'grammar',
        level: 'A' + Math.min(6, Math.max(1, Number(lesson && lesson.level) || 1)),
        skill: skillKey,
        lessonSkill: skillKey,
        target: skillKey
      };
      if (d.userText) qPayload.__userTokenAnswer = String(d.userText);

      if (firstTime && typeof window.record === 'function') {
        _quizTelemetryRecorded[recKey] = true;
        try {
          window.record(qPayload, ok, ms, typeof d.chosenIdx === 'number' ? d.chosenIdx : -1);
        } catch (_) {}
      } else if (typeof window.bktRecord === 'function') {
        try {
          window.bktRecord(
            { lessonSkill: skillKey, skill: skillKey },
            ok,
            firstTime ? 1.0 : 0.55,
            (quizItem && quizItem.type === 'reorder') ? 1.2 : 1.0
          );
        } catch (_) {}
      }

      if (typeof window.misconceptionLedgerRecord === 'function') {
        try {
          window.misconceptionLedgerRecord(
            'mandarin_' + lessonId,
            qPayload,
            ok ? null : { misconception: misconceptionCode, timing: 'normal' },
            ok
          );
        } catch (_) {}
      }
    } catch (_) {}
  }

  function stopMandarinLessonVoice() {
    try {
      if (window.FiezelGrammarUpgrade && typeof window.FiezelGrammarUpgrade.stopActiveVoice === 'function') {
        window.FiezelGrammarUpgrade.stopActiveVoice();
      }
    } catch (_) {}
  }

  function openLessonPlayer(lessonId, initialStep) {
    stopMandarinLessonVoice();
    var currModule = (typeof FiezelMandarinCurriculum !== 'undefined') ? FiezelMandarinCurriculum : null;
    if (!currModule) return;

    var lesson = currModule.getLessonById(lessonId);
    if (!lesson) return;

    _activeLesson = lesson;
    _activeStep = initialStep || 1;
    _quizState = {};
    _quizTelemetryRecorded = {};

    renderLessonPlayerModal();
  }

  function setLessonStep(stepNum) {
    stopMandarinLessonVoice();
    if (stepNum < 1) stepNum = 1;
    if (stepNum > 5) stepNum = 5;
    _activeStep = stepNum;
    renderLessonPlayerModal();
  }

  function renderLessonPlayerModal() {
    if (!_activeLesson) return;
    var l = zhLessonView(_activeLesson);
    var step = _activeStep;

    var stepLabels = [
      { step: 1, label: mt('mandarin.step_1', '1. Vocabulary'), icon: ((typeof FiezelIcons !== 'undefined' && FiezelIcons.inline) ? FiezelIcons.inline('reading', 13) : '') },
      { step: 2, label: mt('mandarin.step_2', '2. Grammar'), icon: ((typeof FiezelIcons !== 'undefined' && FiezelIcons.inline) ? FiezelIcons.inline('compass', 13) : '') },
      { step: 3, label: mt('mandarin.step_3', '3. Conversation'), icon: ((typeof FiezelIcons !== 'undefined' && FiezelIcons.inline) ? FiezelIcons.inline('grammar', 13) : '') },
      { step: 4, label: mt('mandarin.step_4', '4. Quiz'), icon: ((typeof FiezelIcons !== 'undefined' && FiezelIcons.inline) ? FiezelIcons.inline('writing', 13) : '') },
      { step: 5, label: mt('mandarin.step_5', '5. AI Speaking'), icon: ((typeof FiezelIcons !== 'undefined' && FiezelIcons.inline) ? FiezelIcons.inline('mic', 13) : '') }
    ];

    var pillsHtml = '<div style="display:flex;align-items:center;gap:6px;overflow-x:auto;padding-bottom:8px;margin-bottom:14px;border-bottom:1px solid #F1F5F9;">'
      + stepLabels.map(function (s) {
        var isCur = (s.step === step);
        var isPassed = (s.step < step);
        return '<button type="button" onclick="FiezelMandarinUI.setLessonStep(' + s.step + ')" style="white-space:nowrap;font-size:11.5px;font-weight:700;padding:6px 10px;border-radius:20px;border:' + (isCur ? '1.5px solid #BE123C' : '1px solid #E2E8F0') + ';background:' + (isCur ? '#FFE4E6' : (isPassed ? '#F8FAFC' : '#FFFFFF')) + ';color:' + (isCur ? '#BE123C' : '#334155') + ';cursor:pointer;">'
          + s.icon + ' ' + s.label + (isPassed ? ' ✓' : '')
          + '</button>';
      }).join('')
      + '</div>';

    var bodyHtml = '';

    if (step === 1) {
      // Step 1: Vocabulary Cards
      var wordsList = (l.words || []).map(function (w, idx) {
        var hz = (typeof w === 'string') ? w : (w.hanzi || '');
        return '<div style="background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;padding:12px 14px;margin-bottom:8px;box-shadow:0 1px 3px rgba(0,0,0,0.02);display:flex;align-items:center;justify-content:space-between;">'
          + '<div>'
          + '<div style="font-size:18px;font-weight:800;color:#0F172A;font-family:var(--fz-font-cjk);">' + esc(hz) + '</div>'
          + '<div style="font-size:12px;color:#BE123C;font-weight:700;font-family:var(--fz-font-pinyin);margin-top:2px;">' + esc(mt('mandarin.word_item_prefix', 'Core Lesson Character #')) + (idx + 1) + '</div>'
          + '</div>'
          + '<button type="button" class="btn btn-sm" style="background:#FFF1F2;border:1px solid #FDA4AF;color:#BE123C;border-radius:8px;font-weight:700;font-size:12px;padding:6px 12px;cursor:pointer;" onclick="FiezelMandarinUI.playToneAudio(\'' + esc(hz) + '\')">' + esc(mt('mandarin.voice_btn', 'Audio')) + '</button>'
          + '</div>';
      }).join('');

      bodyHtml = '<div style="margin-bottom:14px;">'
        + '<h3 style="font-size:15px;font-weight:800;color:#0F172A;margin:0 0 6px 0;">' + esc(mt('mandarin.vocab_core_title', 'Core Lesson Vocabulary')) + '</h3>'
        + '<p style="font-size:12px;color:#475569;margin:0 0 12px 0;">' + esc(mt('mandarin.vocab_core_sub', 'Listen to standard Mandarin tone pronunciation and study each character form.')) + '</p>'
        + '<div>' + wordsList + '</div>'
        + '</div>';

    } else if (step === 2) {
      // Step 2: Grammar Focus + Interactive SVO Train & Measure-Word Visual Explorer
      bodyHtml = '<div style="margin-bottom:14px;">'
        + '<div style="background:#FFF1F2;border:1.5px solid #FDA4AF;border-radius:12px;padding:12px 14px;margin-bottom:12px;">'
        + '<span style="font-size:10px;font-weight:800;background:#BE123C;color:#FFFFFF;padding:2px 8px;border-radius:6px;">' + esc(mt('mandarin.grammar_badge', 'SYNTAX FORMULA')) + '</span>'
        + '<h3 style="font-size:16px;font-weight:800;color:#BE123C;margin:6px 0 4px 0;">' + esc(l.grammarTopic) + '</h3>'
        + '<div style="font-size:13px;font-weight:700;color:#0F172A;background:#FFFFFF;border:1px solid #FDA4AF;border-radius:8px;padding:8px 10px;margin-top:6px;font-family:monospace;">' + esc(l.grammarFormula) + '</div>'
        + '</div>'
        + '<div id="fzZhStep2SvoMount">' + buildZhSyntaxClassifierWidgetHtml() + '</div>'
        + '</div>';

    } else if (step === 3) {
      // Step 3: Dialogue Karaoke & Shadowing
      var dialogueTurns = (l.dialogue || []).map(function (d, idx) {
        var isMochi = d.speaker.indexOf('Mochi') >= 0;
        return '<div style="background:' + (isMochi ? '#FFF1F2' : '#F8FAFC') + ';border:1px solid ' + (isMochi ? '#FDA4AF' : '#E2E8F0') + ';border-radius:12px;padding:12px 14px;margin-bottom:10px;">'
          + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">'
          + '<strong style="font-size:12px;color:' + (isMochi ? '#BE123C' : '#0369A1') + ';font-weight:800;">' + esc(d.speaker) + '</strong>'
          + '<button type="button" class="btn btn-sm" style="background:#FFFFFF;border:1px solid #CBD5E1;border-radius:6px;font-size:11px;padding:2px 8px;cursor:pointer;" onclick="FiezelMandarinUI.playToneAudio(\'' + esc(d.hz) + '\')">' + esc(mt('mandarin.listen_line_btn', 'Listen')) + '</button>'
          + '</div>'
          + '<div style="font-size:16px;font-weight:800;color:#0F172A;font-family:var(--fz-font-cjk);margin-bottom:2px;">' + esc(d.hz) + '</div>'
          + '<div style="font-size:12px;color:#BE123C;font-family:var(--fz-font-pinyin);margin-bottom:2px;">' + esc(d.py) + '</div>'
          + '<div style="font-size:12px;color:#475569;">' + esc(d.id) + '</div>'
          + '</div>';
      }).join('');

      bodyHtml = '<div style="margin-bottom:14px;">'
        + '<h3 style="font-size:15px;font-weight:800;color:#0F172A;margin:0 0 4px 0;">' + esc(mt('mandarin.dialogue_title', 'Conversation with Xiao Mochi')) + '</h3>'
        + '<p style="font-size:12px;color:#475569;margin:0 0 10px 0;">' + esc(mt('mandarin.dialogue_sub', 'Follow the contextual dialogue and practice aloud with shadowing.')) + '</p>'
        + '<div>' + dialogueTurns + '</div>'
        + '</div>';

    } else if (step === 4) {
      // Step 4: Braincore Quiz
      var quizzes = l.quiz || [];
      var quizHtml = quizzes.map(function (q, qIdx) {
        var answered = _quizState[qIdx];
        var isReorder = (q.type === 'reorder');
        var isAnswered = (answered !== undefined);
        var isCorrect = false;
        var chosenWrong = null;
        var whyFailsText = mt('quiz.wrong-default', 'This choice does not fit the sentence context.');
        var misconceptionText = '';

        if (isReorder) {
          isCorrect = Boolean(isAnswered && answered && answered.isCorrect);
          if (isAnswered && !isCorrect) {
            var userBuilt = answered && answered.userText ? ('("' + answered.userText + '")') : '';
            whyFailsText = userBuilt
              ? (userBuilt + ' — ' + mt('mandarin.reorder_hint', 'Follow Subject + Time + Place + Verb + Object.'))
              : mt('mandarin.reorder_hint', 'Follow Subject + Time + Place + Verb + Object.');
            misconceptionText = mt('mandarin.reorder_pattern_hint', 'Place time and place expressions before the verb.');
          }
        } else {
          isCorrect = isAnswered && (answered === q.answerIndex);
          chosenWrong = (!isCorrect && isAnswered && q.options && q.distractors)
            ? q.distractors.find(function (d) { return d.option === q.options[answered]; })
            : null;
          whyFailsText = chosenWrong ? chosenWrong.whyFailsId : mt('quiz.wrong-default', 'This choice does not fit the sentence context.');
          misconceptionText = chosenWrong ? chosenWrong.misconceptionId : '';
        }

        var tutorFeedback = '';
        if (isAnswered) {
          if (isCorrect) {
            tutorFeedback = '<div style="margin-top:10px;font-size:12px;color:#16A34A;background:#F0FDF4;border:1px solid #BBF7D0;padding:10px 12px;border-radius:10px;">'
              + '<div style="display:flex;align-items:center;gap:6px;font-weight:800;font-size:12.5px;margin-bottom:3px;"><span>' + ((typeof FiezelIcons !== 'undefined' && FiezelIcons.inline) ? FiezelIcons.inline('star', 14) : '') + '</span> ' + mt('quiz.verdict-correct', 'Correct Answer!') + '</div>'
              + (isReorder && q.sentenceHz ? '<div style="font-weight:800;font-family:var(--fz-font-cjk);margin-bottom:4px;">' + esc(q.sentenceHz) + '</div>' : '')
              + '<div>' + esc(q.explanation || mt('quiz.verdict-correct', 'Correct!')) + '</div>'
              + '</div>';
          } else {
            tutorFeedback = '<div style="margin-top:10px;font-size:12px;color:#991B1B;background:#FEF2F2;border:1.5px solid #FECACA;padding:10px 12px;border-radius:10px;">'
              + '<div style="display:flex;align-items:center;gap:6px;font-weight:800;font-size:12.5px;color:#DC2626;margin-bottom:4px;"><span>' + ((typeof FiezelIcons !== 'undefined' && FiezelIcons.inline) ? FiezelIcons.inline('scholarship', 15) : '') + '</span> ' + esc(pickM('FIEZEL Tutor:', 'Tutor FIEZEL:', 'ติวเตอร์ FIEZEL:')) + '</div>'
              + '<div style="line-height:1.4;margin-bottom:4px;">' + esc(whyFailsText) + '</div>'
              + (misconceptionText ? '<div style="font-size:11px;color:#BE123C;font-weight:700;background:#FFF1F2;padding:3px 8px;border-radius:6px;display:inline-block;margin-top:4px;">' + esc(mt('mandarin.pattern_prefix', 'Pattern:')) + ' ' + esc(misconceptionText) + '</div>' : '')
              + (q.reasoningOperationId ? (function () {
                  var steps = q.reasoningOperationId.split(/\s*->\s*/);
                  return '<div style="margin-top:8px;padding-top:8px;border-top:1px dashed #FDA4AF;">'
                    + '<div style="font-size:11px;font-weight:800;color:#0F172A;margin-bottom:4px;">' + esc(mt('mandarin.logic_title', 'STEP-BY-STEP REASONING:')) + '</div>'
                    + steps.map(function (s, sIdx) {
                        return '<div style="font-size:11.5px;color:#475569;margin-bottom:2px;"><b>' + esc(mt('mandarin.step_word', 'Step')) + ' ' + (sIdx + 1) + ':</b> ' + esc(s) + '</div>';
                      }).join('')
                    + '</div>';
                })() : '')
              + '</div>';
          }
        }

        var interactiveBody = '';
        if (q.type === 'cloze') {
          interactiveBody = '<div style="font-size:15px;font-weight:800;color:#BE123C;margin-bottom:10px;font-family:var(--fz-font-cjk);">' + esc(q.sentence || '') + '</div>'
            + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">'
            + (q.options || []).map(function (opt, oIdx) {
              var isCor = (oIdx === q.answerIndex);
              var isSel = (answered === oIdx);
              var bg = isSel ? (isCor ? '#DCFCE7' : '#FEE2E2') : '#F8FAFC';
              var border = isSel ? (isCor ? '#16A34A' : '#DC2626') : '#E2E8F0';
              return '<button type="button" style="background:' + bg + ';border:1px solid ' + border + ';border-radius:8px;padding:8px;font-weight:700;font-size:13px;cursor:pointer;" onclick="FiezelMandarinUI.submitQuizAnswer(' + qIdx + ', ' + oIdx + ')">'
                + esc(opt)
                + '</button>';
            }).join('')
            + '</div>';
        } else {
          if (isCorrect) {
            interactiveBody = '<div style="background:#F0FDF4;border:1px solid #BBF7D0;border-radius:8px;padding:10px;font-size:15px;font-weight:800;color:#166534;font-family:var(--fz-font-cjk);">' + esc(q.sentenceHz || ((q.correctTokens || q.tokens || []).join(' '))) + '</div>';
          } else {
            interactiveBody = '<div class="mandarin-reorder-mount" data-qidx="' + qIdx + '" style="margin-top:4px;"></div>';
          }
        }

        return '<div style="background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;padding:12px 14px;margin-bottom:12px;box-shadow:0 1px 3px rgba(0,0,0,0.02);">'
          + '<div style="font-size:11px;font-weight:800;color:#BE123C;margin-bottom:4px;">Q #' + (qIdx + 1) + ' · ' + esc(isReorder ? mt('mandarin.q_reorder_badge', 'WORD ORDER') : mt('mandarin.q_cloze_badge', 'FILL IN BLANK')) + '</div>'
          + '<div style="font-size:13px;font-weight:700;color:#0F172A;margin-bottom:8px;">' + esc(q.prompt) + '</div>'
          + interactiveBody
          + tutorFeedback
          + '</div>';
      }).join('');

      bodyHtml = '<div style="margin-bottom:14px;">'
        + '<h3 style="font-size:15px;font-weight:800;color:#0F172A;margin:0 0 4px 0;">' + esc(mt('mandarin.quiz_eval_title', 'Comprehension Check Quiz')) + '</h3>'
        + '<p style="font-size:12px;color:#475569;margin:0 0 10px 0;">' + esc(mt('mandarin.quiz_eval_sub', 'Test your grasp of vocabulary and sentence patterns from this lesson.')) + '</p>'
        + '<div>' + quizHtml + '</div>'
        + '</div>';

    } else if (step === 5) {
      // Step 5: AI Speaking Roleplay with Xiao Mochi
      var ai = l.aiSpeaking || {};
      bodyHtml = '<div style="margin-bottom:14px;">'
        + '<div style="background:#FFF1F2;border:1.5px solid #FDA4AF;border-radius:14px;padding:14px;margin-bottom:12px;text-align:center;">'
        + '<div style="color:#BE123C;margin-bottom:6px;">' + ((typeof FiezelIcons !== 'undefined' && FiezelIcons.inline) ? FiezelIcons.inline('lantern', 32) : '') + '</div>'
        + '<h3 style="font-size:17px;font-weight:800;color:#BE123C;margin:0 0 4px 0;">Xiao Mochi (小麻薯)</h3>'
        + '<p style="font-size:12px;color:#475569;margin:0 0 10px 0;">' + esc(mt('mandarin.mochi_role', 'FIEZEL Mandarin AI Partner · Standard Beijing Putonghua')) + '</p>'
        + '<div style="background:#FFFFFF;border:1px solid #FDA4AF;border-radius:10px;padding:10px 12px;font-size:13.5px;font-weight:700;color:#0F172A;font-family:var(--fz-font-cjk);margin-bottom:10px;">'
        + '“' + esc(ai.openingLine || '你好！准备好练习了吗？') + '”'
        + '</div>'
        + '<div style="display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;">'
        + '<button type="button" class="btn btn-sm" style="background:#FFF1F2;border:1.5px solid #FDA4AF;color:#BE123C;border-radius:10px;font-weight:800;font-size:13px;padding:8px 14px;cursor:pointer;" onclick="FiezelMandarinUI.playToneAudio(\'' + esc(ai.openingLine || '你好') + '\')">▶ ' + esc(mt('mandarin.listen_opening_btn', 'Listen to Opening Line')) + '</button>'
        + '<button type="button" class="btn btn-sm" style="background:#0F172A;border:1.5px solid #0F172A;color:#FFFFFF;border-radius:10px;font-weight:800;font-size:13px;padding:8px 16px;cursor:pointer;" onclick="FiezelMandarinUI.openSpeakingModal(' + Math.min(6, Math.max(1, Number(l.level) || 1)) + ')">' + esc(pickM('Open Speaking Studio →', 'Buka Studio Bicara →', 'เปิดสตูดิโอฝึกพูด →')) + '</button>'
        + '</div>'
        + '</div>'
        + '<div style="background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;padding:12px 14px;margin-bottom:12px;">'
        + '<h4 style="font-size:13px;font-weight:700;color:#0F172A;margin:0 0 6px 0;">' + esc(mt('mandarin.mission_card_title', 'Speaking Mission:')) + '</h4>'
        + '<div style="font-size:12.5px;color:#334155;line-height:1.4;">' + esc(ai.scenario || l.scenario) + '</div>'
        + '</div>'
        + '</div>';
    }

    var footerHtml = '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;border-top:1px solid #F1F5F9;padding-top:12px;margin-top:14px;">'
      + (step > 1
        ? '<button type="button" class="btn btn-secondary" style="border-radius:10px;font-weight:700;padding:8px 16px;" onclick="FiezelMandarinUI.setLessonStep(' + (step - 1) + ')">' + esc(mt('mandarin.btn_prev_step', '← Previous')) + '</button>'
        : '<div></div>')
      + (step < 5
        ? '<button type="button" class="btn btn-primary" style="background:#BE123C;border-radius:10px;font-weight:800;padding:8px 20px;" onclick="FiezelMandarinUI.setLessonStep(' + (step + 1) + ')">' + esc(mt('mandarin.btn_next_step', 'Next Step')) + ' ' + (step + 1) + ' →</button>'
        : '<button type="button" class="btn btn-primary" style="background:#16A34A;border-radius:10px;font-weight:800;padding:8px 20px;" onclick="closeModal()">' + esc(mt('mandarin.btn_finish_lesson', 'Finish & Save Progress ✓')) + '</button>')
      + '</div>';

    var hasDistinctZhTitle = l.titleZh && String(l.titleZh).trim().toLowerCase() !== String(l.title || '').trim().toLowerCase();
    var modalHtml = '<div class="skill-help-panel fz-mandarin-modal-content" style="max-width:560px;margin:auto;max-height:85vh;overflow-y:auto;padding:8px 4px;">'
      + '<button type="button" class="modal-close-corner" onclick="(window.FiezelGrammarUpgrade&&window.FiezelGrammarUpgrade.stopActiveVoice&&window.FiezelGrammarUpgrade.stopActiveVoice());closeModal()" aria-label="' + esc(mt('common.tutup', 'Close')) + '"><i data-lucide="x"></i></button>'
      + '<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">'
      + '<span style="font-size:10px;font-weight:800;background:#FFE4E6;color:#BE123C;padding:2px 8px;border-radius:6px;">LEVEL ' + l.level + ' · ' + esc(mt('mandarin.chapter_word', 'UNIT')) + ' ' + l.num + '</span>'
      + '<span style="font-size:11px;color:#64748B;font-weight:700;">' + esc(l.durationLabel) + ' · +' + l.exp + ' EXP</span>'
      + '</div>'
      + '<h2 style="font-size:18px;font-weight:800;color:#0F172A;margin:2px 0 10px 0;">' + esc(l.title) + (hasDistinctZhTitle ? ' · <span style="font-family:var(--fz-font-cjk);color:#BE123C;">' + esc(l.titleZh) + '</span>' : '') + '</h2>'
      + pillsHtml
      + bodyHtml
      + footerHtml
      + '</div>';

    if (typeof window.openModal === 'function') window.openModal(modalHtml);

    if (step === 4 && typeof document !== 'undefined' && window.FiezelGrammarUpgrade && typeof window.FiezelGrammarUpgrade.renderTokenOrder === 'function') {
      var mounts = document.querySelectorAll('.mandarin-reorder-mount[data-qidx]');
      mounts.forEach(function (mountEl) {
        var idx = Number(mountEl.getAttribute('data-qidx'));
        var qObj = (l.quiz || [])[idx];
        if (!qObj) return;
        var correctToks = (Array.isArray(qObj.correctTokens) && qObj.correctTokens.length > 0)
          ? qObj.correctTokens
          : (Array.isArray(qObj.tokens) ? qObj.tokens : []);
        var widget = window.FiezelGrammarUpgrade.renderTokenOrder(
          {
            tokens: correctToks,
            distractors: Array.isArray(qObj.distractors) ? qObj.distractors : [],
            targetLang: 'zh',
            strictOrder: true
          },
          function (ok, details) {
            _quizState[idx] = {
              type: 'reorder',
              isCorrect: Boolean(ok),
              userText: (details && details.userText) || ''
            };
            emitMandarinBraincoreTelemetry(l, idx, qObj, Boolean(ok), {
              userText: (details && details.userText) || '',
              ms: (details && details.ms) || 4000
            });
            renderLessonPlayerModal();
          },
          { lang: 'zh' }
        );
        mountEl.innerHTML = '';
        mountEl.appendChild(widget);
      });
    }
  }

  function submitQuizAnswer(qIdx, oIdx) {
    _quizState[qIdx] = oIdx;
    var qObj = (_activeLesson && Array.isArray(_activeLesson.quiz)) ? _activeLesson.quiz[qIdx] : null;
    var isOk = Boolean(qObj && Number(oIdx) === Number(qObj.answerIndex));
    emitMandarinBraincoreTelemetry(_activeLesson, qIdx, qObj, isOk, { chosenIdx: Number(oIdx), ms: 3500 });
    renderLessonPlayerModal();
  }

  // =========================================================================
  // --- 2. MODAL PETA JALUR BELAJAR (192 PELAJARAN + LEVEL 0 FONDASI) ---
  // =========================================================================
  var _curriculumMapLevel = 1;

  function openCurriculumMapModal(initialLevel) {
    var currModule = (typeof FiezelMandarinCurriculum !== 'undefined') ? FiezelMandarinCurriculum : null;
    if (!currModule) return;

    if (initialLevel !== undefined) _curriculumMapLevel = initialLevel;
    renderCurriculumMapModal();
  }

  function setCurriculumMapLevel(lvl) {
    _curriculumMapLevel = lvl;
    renderCurriculumMapModal();
  }

  function renderCurriculumMapModal() {
    var currModule = (typeof FiezelMandarinCurriculum !== 'undefined') ? FiezelMandarinCurriculum : null;
    if (!currModule) return;

    var curLvl = _curriculumMapLevel;

    var levelTabs = [
      { lvl: 0, title: mt('mandarin.level-0-tab', 'Foundations (Lvl 0)') },
      { lvl: 1, title: 'Lvl 1 (HSK 1)' },
      { lvl: 2, title: 'Lvl 2 (HSK 2)' },
      { lvl: 3, title: 'Lvl 3 (HSK 3)' },
      { lvl: 4, title: 'Lvl 4 (HSK 4)' },
      { lvl: 5, title: 'Lvl 5 (HSK 5)' },
      { lvl: 6, title: 'Lvl 6 (HSK 5+)' },
      { lvl: 7, title: mt('mandarin.level-7-tab', 'Lvl 7 (Discourse)') },
      { lvl: 8, title: mt('mandarin.level-8-tab', 'Lvl 8 (Literature)') }
    ];

    var tabsHtml = '<div style="display:flex;align-items:center;gap:6px;overflow-x:auto;padding-bottom:8px;margin-bottom:14px;border-bottom:1px solid #F1F5F9;">'
      + levelTabs.map(function (tab) {
        var isAct = (tab.lvl === curLvl);
        return '<button type="button" onclick="FiezelMandarinUI.setCurriculumMapLevel(' + tab.lvl + ')" style="white-space:nowrap;font-size:11.5px;font-weight:700;padding:6px 12px;border-radius:20px;border:' + (isAct ? '1.5px solid #BE123C' : '1px solid #E2E8F0') + ';background:' + (isAct ? '#FFE4E6' : '#FFFFFF') + ';color:' + (isAct ? '#BE123C' : '#334155') + ';cursor:pointer;">'
          + tab.title
          + '</button>';
      }).join('')
      + '</div>';

    var contentHtml = '';

    if (curLvl === 0) {
      // Level 0 Foundation Units
      var units = currModule.getFoundation ? currModule.getFoundation() : [];
      var mSc = zhEnSidecar();
      var unitList = units.map(function (u) {
        var actionCall = "FiezelMandarinUI.openPinyinModal()";
        if (u.unit === 4) actionCall = "FiezelMandarinUI.openSandhiModal()";
        if (u.unit === 6) actionCall = "FiezelMandarinUI.openStrokeModal()";
        var uOv = (mSc && mSc.foundation && mSc.foundation[String(u.unit)]) || null;
        var uTitle = (uOv && uOv.title) ? uOv.title : u.title;
        var uDesc = (uOv && uOv.description) ? uOv.description : u.description;

        return '<div style="background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;padding:12px 14px;margin-bottom:10px;box-shadow:0 1px 3px rgba(0,0,0,0.02);display:flex;align-items:center;justify-content:space-between;">'
          + '<div>'
          + '<span style="font-size:10px;font-weight:800;background:#E0F2FE;color:#0369A1;padding:2px 6px;border-radius:4px;">UNIT ' + u.unit + '</span>'
          + '<h4 style="font-size:14px;font-weight:800;color:#0F172A;margin:4px 0 2px 0;">' + esc(uTitle) + '</h4>'
          + '<p style="font-size:12px;color:#64748B;margin:0;">' + esc(uDesc) + '</p>'
          + '</div>'
          + '<button type="button" class="btn btn-sm" style="background:#FFF1F2;border:1px solid #FDA4AF;color:#BE123C;border-radius:8px;font-weight:700;font-size:12px;padding:6px 12px;cursor:pointer;" onclick="' + actionCall + '">' + esc(mt('mandarin.btn-open-unit', 'Open Unit')) + '</button>'
          + '</div>';
      }).join('');

      contentHtml = '<div>' + unitList + '</div>';
    } else {
      // Levels 1 to 8 Lessons
      var lessons = currModule.getLessonsByLevel ? currModule.getLessonsByLevel(curLvl) : [];
      var unitPrefix = mt('mandarin.chapter_word', curLoc() === 'id' ? 'BAB' : 'UNIT');
      var lessonList = lessons.map(function (l) {
        var cardZh = l.titleZh && String(l.titleZh).trim().toLowerCase() !== String(l.title || '').trim().toLowerCase();
        return '<div style="background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;padding:12px 14px;margin-bottom:8px;box-shadow:0 1px 3px rgba(0,0,0,0.02);display:flex;align-items:center;justify-content:space-between;">'
          + '<div>'
          + '<div style="display:flex;align-items:center;gap:6px;margin-bottom:2px;">'
          + '<span style="font-size:10px;font-weight:800;background:#FFE4E6;color:#BE123C;padding:1px 6px;border-radius:4px;">' + esc(unitPrefix) + ' ' + l.num + '</span>'
          + '<span style="font-size:11px;color:#64748B;font-weight:700;">' + esc(l.durationLabel) + ' · +' + l.exp + ' EXP</span>'
          + '</div>'
          + '<h4 style="font-size:13.5px;font-weight:800;color:#0F172A;margin:0 0 2px 0;">' + esc(l.title) + (cardZh ? ' <span style="font-family:var(--fz-font-cjk);color:#BE123C;font-size:13px;">(' + esc(l.titleZh) + ')</span>' : '') + '</h4>'
          + '<p style="font-size:11.5px;color:#64748B;margin:0;">' + esc(mt('mandarin.label-grammar', 'Grammar')) + ': <b>' + esc(l.grammarTopic) + '</b></p>'
          + '</div>'
          + '<button type="button" class="btn btn-sm" style="background:#BE123C;color:#FFFFFF;border-radius:8px;font-weight:800;font-size:12px;padding:6px 14px;cursor:pointer;" onclick="FiezelMandarinUI.openLessonPlayer(\'' + l.id + '\')">' + esc(mt('mandarin.btn-study', 'Study')) + '</button>'
          + '</div>';
      }).join('');

      contentHtml = '<div>' + lessonList + '</div>';
    }

    var modalHtml = '<div class="skill-help-panel fz-mandarin-modal-content" style="max-width:580px;margin:auto;max-height:85vh;overflow-y:auto;padding:8px 4px;">'
      + '<button type="button" class="modal-close-corner" onclick="closeModal()" aria-label="' + esc(mt('common.tutup', 'Close')) + '"><i data-lucide="x"></i></button>'
      + '<span class="skill-badge" style="background:#FFE4E6;color:#BE123C;font-size:11px;font-weight:800;padding:3px 10px;border-radius:20px;">' + esc(mt('mandarin.badge-syllabus', 'FULL 192-CHAPTER SYLLABUS')) + '</span>'
      + '<h2 style="font-size:18px;font-weight:800;color:#0F172A;margin:6px 0 2px 0;">' + esc(mt('mandarin.roadmap-title', 'Mandarin Learning Path Map')) + '</h2>'
      + '<p style="font-size:12px;color:#64748B;margin:0 0 12px 0;">' + esc(mt('mandarin.roadmap-sub', 'Select a level to view structured lessons from foundation to mastery.')) + '</p>'
      + tabsHtml
      + contentHtml
      + '</div>';

    if (typeof window.openModal === 'function') window.openModal(modalHtml);
  }

  // =========================================================================
  // --- 3. MODAL PELATIH 4 NADA PINYIN + 5-LEVEL PITCH CONTOUR OSCILLATOR ---
  // =========================================================================
  var _zhPinyinLabState = {
    syllableIdx: 0, // 0=ma, 1=ba, 2=da, 3=shi
    activeTone: 1,  // 1, 2, 3, 4, 0
    quizPicked: null
  };

  var _zhSandhiLabState = {
    ruleIdx: 0,      // 0=3+3->2+3, 1=bu4+4->2+4, 2=yi1+4->2+4, 3=yi1+3->4+3
    applySandhi: true,
    quizPicked: null
  };

  var _zhForgeState = {
    familyIdx: 0, // 0=青, 1=马
    radIdx: 0,
    quizPicked: null
  };

  var _zhSvoState = {
    orderNatural: true,
    mwIdx: 0 // 0=张, 1=条, 2=本, 3=杯
  };

  function recordZhVisualTelemetry(skillKey, isOk, errCode) {
    emitMandarinBraincoreTelemetry(
      { id: 'zh_visual_' + skillKey, level: 1, skill: skillKey },
      0,
      { id: 'zh_vq_' + skillKey, skill: skillKey, type: 'cloze' },
      Boolean(isOk),
      { ms: 3000 }
    );
    if (!isOk && typeof window.misconceptionLedgerRecord === 'function') {
      try {
        window.misconceptionLedgerRecord(
          'mandarin_visual_lab',
          { id: 'zh_vq_' + skillKey, type: 'grammar', skill: skillKey, lessonSkill: skillKey },
          { misconception: errCode || 'zh_tone_or_radical_gap', timing: 'normal' },
          false
        );
      } catch (_) {}
    }
  }

  function buildPinyinModalInnerHtml() {
    var syls = [
      { base: 'ma', items: [
        { num: 1, py: 'mā', hz: '妈', m: pickM('Mother', 'Ibu', 'แม่'), code: '55', path: 'M 54 24 L 296 24', color: '#BE123C' },
        { num: 2, py: 'má', hz: '麻', m: pickM('Hemp / Numb', 'Rami / Kebas', 'ปอ / ชา'), code: '35', path: 'M 54 64 L 296 24', color: '#0284C7' },
        { num: 3, py: 'mǎ', hz: '马', m: pickM('Horse', 'Kuda', 'ม้า'), code: '214', path: 'M 54 84 Q 168 112 296 44', color: '#16A34A' },
        { num: 4, py: 'mà', hz: '骂', m: pickM('Scold', 'Memarahi', 'ดุ / ตำหนิ'), code: '51', path: 'M 54 24 L 296 104', color: '#D97706' },
        { num: 0, py: 'ma', hz: '吗', m: pickM('Question particle', 'Partikel tanya', 'คำลงท้ายคำถาม'), code: '0', path: 'M 150 66 L 200 66', color: '#64748B' }
      ]},
      { base: 'ba', items: [
        { num: 1, py: 'bā', hz: '八', m: pickM('Eight', 'Delapan', 'แปด'), code: '55', path: 'M 54 24 L 296 24', color: '#BE123C' },
        { num: 2, py: 'bá', hz: '拔', m: pickM('Pull out', 'Mencabut', 'ถอน'), code: '35', path: 'M 54 64 L 296 24', color: '#0284C7' },
        { num: 3, py: 'bǎ', hz: '把', m: pickM('Hold / Grasp', 'Menggenggam', 'จับถือ'), code: '214', path: 'M 54 84 Q 168 112 296 44', color: '#16A34A' },
        { num: 4, py: 'bà', hz: '爸', m: pickM('Father', 'Ayah', 'พ่อ'), code: '51', path: 'M 54 24 L 296 104', color: '#D97706' },
        { num: 0, py: 'ba', hz: '吧', m: pickM('Suggestion particle', 'Partikel ajakan', 'คำชวน'), code: '0', path: 'M 150 66 L 200 66', color: '#64748B' }
      ]},
      { base: 'da', items: [
        { num: 1, py: 'dā', hz: '搭', m: pickM('Take / Ride', 'Menumpangi', 'โดยสาร'), code: '55', path: 'M 54 24 L 296 24', color: '#BE123C' },
        { num: 2, py: 'dá', hz: '答', m: pickM('Answer', 'Menjawab', 'ตอบ'), code: '35', path: 'M 54 64 L 296 24', color: '#0284C7' },
        { num: 3, py: 'dǎ', hz: '打', m: pickM('Hit / Play', 'Memukul / Bermain', 'ตี / เล่น'), code: '214', path: 'M 54 84 Q 168 112 296 44', color: '#16A34A' },
        { num: 4, py: 'dà', hz: '大', m: pickM('Big / Large', 'Besar', 'ใหญ่'), code: '51', path: 'M 54 24 L 296 104', color: '#D97706' },
        { num: 0, py: 'de', hz: '的', m: pickM('Possessive particle', 'Partikel kepemilikan', 'ของ'), code: '0', path: 'M 150 66 L 200 66', color: '#64748B' }
      ]}
    ];
    var syl = syls[_zhPinyinLabState.syllableIdx] || syls[0];
    var cur = syl.items.find(function (x) { return x.num === _zhPinyinLabState.activeTone; }) || syl.items[0];

    var sylChips = '<div class="zh-vlab-chips">' + syls.map(function (s, idx) {
      var on = idx === _zhPinyinLabState.syllableIdx;
      return '<button type="button" class="zh-vlab-chip' + (on ? ' is-on' : '') + '" onclick="FiezelMandarinUI.setPinyinLabState({syllableIdx:' + idx + '})">' + s.base.toUpperCase() + '</button>';
    }).join('') + '</div>';

    var toneBtns = '<div class="zh-vlab-tone-row">' + syl.items.map(function (it) {
      var on = it.num === cur.num;
      return '<button type="button" class="zh-vlab-tone-btn' + (on ? ' is-on' : '') + '" style="' + (on ? 'border-color:' + it.color + ';background:#FFF1F2;' : '') + '" onclick="FiezelMandarinUI.selectPinyinTone(' + it.num + ', \'' + esc(it.hz) + '\')">'
        + '<span class="zh-vlab-hz">' + esc(it.hz) + '</span>'
        + '<span class="zh-vlab-py" style="color:' + it.color + ';">' + esc(it.py) + '</span>'
        + '<small>[' + it.code + ']</small>'
        + '</button>';
    }).join('') + '</div>';

    var chaoSvg = '<div class="zh-vlab-svg-card" data-testid="zh-pitch-contour-svg">'
      + '<svg viewBox="0 0 330 122" style="width:100%;height:auto;display:block;">'
      + [5, 4, 3, 2, 1].map(function (lv, idx) {
          var y = 24 + idx * 20;
          return '<line x1="44" y1="' + y + '" x2="306" y2="' + y + '" stroke="#E2E8F0" stroke-dasharray="3 3"/>'
            + '<text x="12" y="' + (y + 4) + '" font-size="9.5" font-weight="800" fill="#64748B">Lv ' + lv + '</text>';
        }).join('')
      + syl.items.map(function (it) {
          var on = it.num === cur.num;
          return '<path d="' + it.path + '" fill="none" stroke="' + it.color + '" stroke-width="' + (on ? '4.5' : '1.4') + '" opacity="' + (on ? '1' : '0.2') + '" stroke-linecap="round"/>';
        }).join('')
      + '</svg>'
      + '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:6px;border-top:1px solid #F1F5F9;">'
      + '<div><strong style="font-size:15px;color:#0F172A;font-family:var(--fz-font-cjk);">' + esc(cur.hz + ' (' + cur.py + ')') + '</strong> · <span style="font-size:12.5px;font-weight:700;color:#BE123C;">' + esc(cur.m) + '</span></div>'
      + '<button type="button" class="zh-vlab-play-btn fz-plain" onclick="FiezelMandarinUI.playToneAudio(\'' + esc(cur.hz) + '\', ' + cur.num + ')"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:4px;" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>[' + cur.code + ']</button>'
      + '</div></div>';

    var qOpts = [
      { txt: 'mǎ [214] · 马', ok: true, msg: pickM('Correct! Dipping contour [214] (mǎ) means Horse (马).', 'Tepat! Kontur mengayun turun-naik [214] (mǎ) berarti Kuda (马).', 'ถูกต้อง! เสียงตกแล้วขึ้น [214] (mǎ) หมายถึง ม้า (马)') },
      { txt: 'mā [55] · 妈', ok: false, code: 'ERR_ZH_TONE1_VS_TONE3', msg: pickM('mā [55] is high-flat Tone 1 meaning Mother (妈), not dipping [214].', 'mā [55] adalah Nada 1 datar tinggi yang berarti Ibu (妈), bukan mengayun [214].', 'mā [55] คือเสียง 1 ระดับสูงคงที่ หมายถึง แม่ (妈)') },
      { txt: 'mà [51] · 骂', ok: false, code: 'ERR_ZH_TONE4_VS_TONE3', msg: pickM('mà [51] drops sharply from 5 to 1 (Scold 骂), without rising back.', 'mà [51] menghunjam tajam 5 ke 1 (Memarahi 骂), tidak mengayun naik.', 'mà [51] ตกลงอย่างคมชัดจาก 5 ลง 1 (ดุ 骂)') }
    ];
    var pIdx = typeof _zhPinyinLabState.quizPicked === 'number' ? _zhPinyinLabState.quizPicked : -1;
    var pOpt = pIdx >= 0 ? qOpts[pIdx] : null;
    var quizHtml = '<div class="zh-vlab-quiz">'
      + '<div class="zh-vlab-quiz-q">' + esc(pickM('5-Level Pitch Check: Which syllable matches the dipping [214] curve for "Horse"?', 'Uji Kontur 5-Nada: Manakah suku kata berkontur mengayun [214] untuk makna "Kuda"?', 'ทดสอบระดับเสียง: พยางค์ใดตรงกับเส้นโค้ง [214] ที่แปลว่า "ม้า"?')) + '</div>'
      + '<div class="zh-vlab-quiz-opts">' + qOpts.map(function (o, oi) {
          var cls = 'zh-vlab-quiz-btn' + (pIdx === oi ? (o.ok ? ' is-ok' : ' is-err') : '');
          return '<button type="button" class="' + cls + '" onclick="FiezelMandarinUI.answerPinyinQuiz(' + oi + ')">' + esc(o.txt) + '</button>';
        }).join('') + '</div>'
      + (pOpt ? '<div class="zh-vlab-quiz-fb ' + (pOpt.ok ? 'is-ok' : 'is-err') + '">' + (pOpt.ok ? '✓ ' : '✗ ') + esc(pOpt.msg) + '</div>' : '')
      + '</div>';

    return sylChips + toneBtns + chaoSvg + quizHtml;
  }

  function openPinyinModal() {
    _zhPinyinLabState.quizPicked = null;
    var html = '<div class="skill-help-panel fz-mandarin-modal-content" style="max-width:540px;margin:auto;max-height:85vh;overflow-y:auto;padding:6px 2px;">'
      + '<button type="button" class="modal-close-corner" onclick="closeModal()" aria-label="' + esc(mt('common.tutup', 'Close')) + '"><i data-lucide="x"></i></button>'
      + '<span class="skill-badge" style="background:#FFE4E6;color:#BE123C;font-size:11px;font-weight:800;padding:3px 10px;border-radius:20px;">' + esc(mt('mandarin.badge-phonetics', 'MANDARIN PHONETICS')) + '</span>'
      + '<h2 style="font-size:18px;font-weight:800;margin:8px 0 4px 0;color:#0F172A;">' + esc(mt('mandarin.pinyin-title', '4 Core Pinyin Tones Trainer')) + '</h2>'
      + '<p style="font-size:12.5px;color:#475569;margin-bottom:10px;line-height:1.4;">' + esc(mt('mandarin.pinyin-sub', 'Mandarin is a tonal language. Changing the tone completely changes the word meaning.')) + '</p>'
      + '<div id="fzZhPinyinLabMount">' + buildPinyinModalInnerHtml() + '</div>'
      + '<button class="btn btn-primary" style="width:100%;border-radius:12px;font-weight:800;margin-top:14px;background:#BE123C;padding:10px;" onclick="closeModal()">' + esc(mt('mandarin.btn-done', 'Done')) + '</button>'
      + '</div>';

    if (typeof window.openModal === 'function') window.openModal(html);
  }

  function setPinyinLabState(patch) {
    if (patch && typeof patch === 'object') {
      Object.keys(patch).forEach(function (k) { _zhPinyinLabState[k] = patch[k]; });
    }
    var m = typeof document !== 'undefined' && document.getElementById('fzZhPinyinLabMount');
    if (m) m.innerHTML = buildPinyinModalInnerHtml();
  }

  function selectPinyinTone(num, hz) {
    _zhPinyinLabState.activeTone = num;
    playToneAudio(hz, num);
    setPinyinLabState({});
  }

  function answerPinyinQuiz(oi) {
    _zhPinyinLabState.quizPicked = oi;
    recordZhVisualTelemetry('zh_pinyin_chao_contour', oi === 0, oi === 1 ? 'ERR_ZH_TONE1_VS_TONE3' : 'ERR_ZH_TONE4_VS_TONE3');
    setPinyinLabState({});
  }

  // =========================================================================
  // --- 4. MODAL STUDIO GORESAN HANZI (MI ZI GE FORGE, YONGZI BAFA & RADIKAL) ---
  // =========================================================================
  var _strokeCurrentTab = 'forge';

  function openStrokeModal() {
    _strokeCurrentTab = 'forge';
    _zhForgeState.quizPicked = null;
    renderStrokeModalContent();
  }

  function switchStrokeTab(tab) {
    _strokeCurrentTab = tab;
    renderStrokeModalContent();
  }

  function setForgeState(patch) {
    if (patch && typeof patch === 'object') {
      Object.keys(patch).forEach(function (k) { _zhForgeState[k] = patch[k]; });
    }
    renderStrokeModalContent();
  }

  function answerForgeQuiz(oi) {
    _zhForgeState.quizPicked = oi;
    recordZhVisualTelemetry('zh_hanzi_radical_forge', oi === 0, oi === 1 ? 'ERR_ZH_RADICAL_SUN_VS_WATER' : 'ERR_ZH_RADICAL_SPEECH_VS_WATER');
    renderStrokeModalContent();
  }

  function buildZhForgeInnerHtml() {
    var families = [
      {
        core: '青 (qīng)',
        items: [
          { rad: '氵', rName: pickM('Water', 'Air', 'น้ำ'), hz: '清', py: 'qīng', m: pickM('Clear / Pure water', 'Air jernih', 'น้ำใสสะอาด') },
          { rad: '日', rName: pickM('Sun', 'Matahari', 'ดวงอาทิตย์'), hz: '晴', py: 'qíng', m: pickM('Sunny / Clear sky', 'Cuaca cerah', 'อากาศแจ่มใส') },
          { rad: '讠', rName: pickM('Speech', 'Ucapan', 'คำพูด'), hz: '请', py: 'qǐng', m: pickM('Please / Invite', 'Silakan / Mengundang', 'เชิญ / กรุณา') },
          { rad: '忄', rName: pickM('Heart', 'Perasaan', 'ความรู้สึก'), hz: '情', py: 'qíng', m: pickM('Emotion / Feeling', 'Perasaan / Kasih', 'ความรู้สึก') }
        ]
      },
      {
        core: '马 (mǎ)',
        items: [
          { rad: '女', rName: pickM('Female', 'Wanita', 'ผู้หญิง'), hz: '妈', py: 'mā', m: pickM('Mother', 'Ibu', 'แม่') },
          { rad: '口', rName: pickM('Mouth', 'Mulut/Tanya', 'ปาก/คำถาม'), hz: '吗', py: 'ma', m: pickM('Question particle', 'Partikel tanya', 'คำถาม') },
          { rad: '口×2', rName: pickM('Twin Mouths', 'Dua Mulut', 'สองปาก'), hz: '骂', py: 'mà', m: pickM('Scold', 'Memarahi', 'ดุ / ตำหนิ') }
        ]
      }
    ];
    var fam = families[_zhForgeState.familyIdx] || families[0];
    var rIdx = (_zhForgeState.radIdx < fam.items.length) ? _zhForgeState.radIdx : 0;
    var cur = fam.items[rIdx];
    var coreChar = fam.core.charAt(0);

    var famBtns = '<div class="zh-vlab-chips">' + families.map(function (f, fi) {
      return '<button type="button" class="zh-vlab-chip' + (fi === _zhForgeState.familyIdx ? ' is-on' : '') + '" onclick="FiezelMandarinUI.setForgeState({familyIdx:' + fi + ',radIdx:0})">' + esc(f.core) + '</button>';
    }).join('') + '</div>';

    var radBtns = '<div class="zh-vlab-chips">' + fam.items.map(function (it, ii) {
      return '<button type="button" class="zh-vlab-chip' + (ii === rIdx ? ' is-on' : '') + '" onclick="FiezelMandarinUI.setForgeState({radIdx:' + ii + '});FiezelMandarinUI.playToneAudio(\'' + esc(it.hz) + '\')">+ ' + esc(it.rad + ' (' + it.rName + ')') + '</button>';
    }).join('') + '</div>';

    var miziSvg = '<div class="zh-vlab-svg-card" data-testid="zh-mizige-forge-svg" style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;">'
      + '<svg viewBox="0 0 120 120" width="112" height="112" style="flex-shrink:0;background:#FFFDF9;border-radius:12px;">'
      + '<rect x="4" y="4" width="112" height="112" rx="8" fill="none" stroke="#BE123C" stroke-width="2.2"/>'
      + '<line x1="60" y1="4" x2="60" y2="116" stroke="#FDA4AF" stroke-dasharray="4 3"/>'
      + '<line x1="4" y1="60" x2="116" y2="60" stroke="#FDA4AF" stroke-dasharray="4 3"/>'
      + '<line x1="4" y1="4" x2="116" y2="116" stroke="#FECDD3" stroke-dasharray="3 4"/>'
      + '<line x1="116" y1="4" x2="4" y2="116" stroke="#FECDD3" stroke-dasharray="3 4"/>'
      + '<rect x="10" y="14" width="38" height="92" rx="6" fill="rgba(2,132,199,0.10)"/>'
      + '<rect x="50" y="14" width="60" height="92" rx="6" fill="rgba(190,18,60,0.08)"/>'
      + '<text x="60" y="82" text-anchor="middle" font-size="68" font-weight="800" fill="#0F172A" font-family="Noto Sans SC, PingFang SC, sans-serif">' + esc(cur.hz) + '</text>'
      + '</svg>'
      + '<div style="flex:1;min-width:170px;">'
      + '<div style="font-size:11px;font-weight:800;color:#0284C7;margin-bottom:3px;">' + esc(pickM('SEMANTIC RADICAL + PHONETIC CORE', 'RADIKAL MAKNA + INTI BUNYI', 'รากความหมาย + แกนเสียง')) + '</div>'
      + '<div style="font-size:16px;font-weight:800;color:#0F172A;margin-bottom:4px;"><span style="color:#0284C7;">' + esc(cur.rad) + '</span> + <span style="color:#BE123C;">' + esc(coreChar) + '</span> ➔ <strong style="font-size:20px;color:#BE123C;">' + esc(cur.hz) + ' (' + esc(cur.py) + ')</strong></div>'
      + '<div style="font-size:12.5px;color:#334155;margin-bottom:8px;">' + esc(cur.m) + '</div>'
      + '<button type="button" class="zh-vlab-play-btn" onclick="FiezelMandarinUI.playToneAudio(\'' + esc(cur.hz) + '\')"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:4px;" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>' + esc(cur.py) + '</button>'
      + '</div></div>';

    var fOpts = [
      { txt: '清 (氵+青)', ok: true, msg: pickM('Correct! Water radical 氵 + phonetic 青 forms 清 (clear water).', 'Tepat! Radikal air 氵 + fonetik 青 membentuk 清 (air jernih).', 'ถูกต้อง! รากน้ำ 氵 + เสียง 青 ได้เป็น 清 (น้ำใส)') },
      { txt: '晴 (日+青)', ok: false, msg: pickM('晴 uses Sun radical 日 for sunny weather, not water.', '晴 memakai radikal Matahari 日 (cuaca cerah), bukan air.', '晴 ใช้รากดวงอาทิตย์ 日 สำหรับอากาศแจ่มใส') },
      { txt: '请 (讠+青)', ok: false, msg: pickM('请 uses Speech radical 讠 ("please"), not water.', '请 memakai radikal Ucapan 讠 ("silakan"), bukan air.', '请 ใช้รากคำพูด 讠 แปลว่า กรุณา/เชิญ') }
    ];
    var pIdx = typeof _zhForgeState.quizPicked === 'number' ? _zhForgeState.quizPicked : -1;
    var pOpt = pIdx >= 0 ? fOpts[pIdx] : null;
    var qHtml = '<div class="zh-vlab-quiz">'
      + '<div class="zh-vlab-quiz-q">' + esc(pickM('Mi Zi Ge Radical Check: Which character means "Clear Water"?', 'Uji Rakitan Mi Zi Ge: Manakah karakter yang bermakna "Air Jernih"?', 'ทดสอบรากอักษร: ตัวอักษรใดหมายถึง "น้ำใสสะอาด"?')) + '</div>'
      + '<div class="zh-vlab-quiz-opts">' + fOpts.map(function (o, oi) {
          var cls = 'zh-vlab-quiz-btn' + (pIdx === oi ? (o.ok ? ' is-ok' : ' is-err') : '');
          return '<button type="button" class="' + cls + '" onclick="FiezelMandarinUI.answerForgeQuiz(' + oi + ')">' + esc(o.txt) + '</button>';
        }).join('') + '</div>'
      + (pOpt ? '<div class="zh-vlab-quiz-fb ' + (pOpt.ok ? 'is-ok' : 'is-err') + '">' + (pOpt.ok ? '✓ ' : '✗ ') + esc(pOpt.msg) + '</div>' : '')
      + '</div>';

    return famBtns + radBtns + miziSvg + qHtml;
  }

  function renderStrokeModalContent() {
    var strokes = [
      { name: 'Diǎn (点)', shape: '丶', desc: pickM('Slanted dot from top to bottom', 'Titik miring dari atas ke bawah', 'จุดเฉียงจากบนลงล่าง'), sample: '六 (Liù)' },
      { name: 'Héng (横)', shape: '一', desc: pickM('Flat horizontal stroke left to right', 'Garis horizontal datar kiri ke kanan', 'เส้นแนวนอนจากซ้ายไปขวา'), sample: '一 (Yī)' },
      { name: 'Shù (竖)', shape: '丨', desc: pickM('Straight vertical stroke', 'Garis vertikal tegak lurus', 'เส้นแนวตั้งตรง'), sample: '十 (Shí)' },
      { name: 'Piě (撇)', shape: '丿', desc: pickM('Sweeping curve down to the left', 'Goresan melengkung ke kiri bawah', 'ลากตวัดโค้งลงทางซ้าย'), sample: '人 (Rén)' },
      { name: 'Nà (捺)', shape: '乀', desc: pickM('Thick sweeping curve down to the right', 'Goresan melengkung tebal ke kanan bawah', 'ลากตวัดหนักลงทางขวา'), sample: '大 (Dà)' },
      { name: 'Tí (提)', shape: '㇀', desc: pickM('Quick upward stroke to the top right', 'Goresan menyodok cepat ke kanan atas', 'ตวัดเส้นขึ้นทางขวาบนอย่างเร็ว'), sample: '地 (Dì)' },
      { name: 'Zhé (折)', shape: '𠃍', desc: pickM('Turning stroke forming a sharp corner', 'Goresan berbelok menyudut', 'เส้นหักมุม'), sample: '口 (Kǒu)' },
      { name: 'Gōu (钩)', shape: '亅', desc: pickM('Stroke ending with a sharp hook', 'Goresan berujung kait tajam', 'เส้นที่มีตะขอปลาย'), sample: '小 (Xiǎo)' }
    ];

    var radicals = [
      { rad: '氵', name: 'Sān Diǎn Shuǐ', meaning: pickM('Water / Liquid', 'Air / Cairan', 'น้ำ / ของเหลว'), sample: pickM('河 (River), 海 (Sea)', '河 (Sungai), 海 (Laut)', '河 (แม่น้ำ), 海 (ทะเล)') },
      { rad: '亻', name: 'Dān Rén Páng', meaning: pickM('Person / Human', 'Manusia / Orang', 'คน / มนุษย์'), sample: pickM('你 (You), 他 (He)', '你 (Kamu), 他 (Dia)', '你 (คุณ), 他 (เขา)') },
      { rad: '讠', name: 'Yán Zì Páng', meaning: pickM('Speech / Language', 'Ucapan / Bahasa', 'คำพูด / ภาษา'), sample: pickM('说 (Speak), 话 (Word)', '说 (Bicara), 话 (Kata)', '说 (พูด), 话 (คำพูด)') },
      { rad: '口', name: 'Kǒu Zì Páng', meaning: pickM('Mouth / Oral action', 'Mulut / Aktivitas Mulut', 'ปาก / การกินพูด'), sample: pickM('吃 (Eat), 喝 (Drink)', '吃 (Makan), 喝 (Minum)', '吃 (กิน), 喝 (ดื่ม)') },
      { rad: '女', name: 'Nǚ Zì Páng', meaning: pickM('Woman / Female', 'Wanita / Keibuan', 'ผู้หญิง / มารดา'), sample: pickM('她 (She), 好 (Good)', '她 (Dia Pr), 好 (Baik)', '她 (เธอ), 好 (ดี)') },
      { rad: '木', name: 'Mù Zì Páng', meaning: pickM('Wood / Tree', 'Kayu / Tumbuhan', 'ไม้ / ต้นไม้'), sample: pickM('树 (Tree), 杯 (Cup)', '树 (Pohon), 杯 (Gelas)', '树 (ต้นไม้), 杯 (แก้ว)') },
      { rad: '心/忄', name: 'Xīn / Shù Xīn', meaning: pickM('Heart / Feeling', 'Hati / Perasaan', 'หัวใจ / ความรู้สึก'), sample: pickM('想 (Think/Miss), 快 (Fast)', '想 (Rindu), 快 (Cepat)', '想 (คิดถึง), 快 (เร็ว)') },
      { rad: '日', name: 'Rì Zì Páng', meaning: pickM('Sun / Time', 'Matahari / Waktu', 'ดวงอาทิตย์ / เวลา'), sample: pickM('明 (Bright), 早 (Morning)', '明 (Terang), 早 (Pagi)', '明 (สว่าง), 早 (เช้า)') }
    ];

    var isForge = (_strokeCurrentTab === 'forge');
    var isStrokes = (_strokeCurrentTab === 'strokes');
    var isRads = (_strokeCurrentTab === 'radicals');

    var tabToggle = '<div style="display:flex;gap:4px;background:#F1F5F9;border-radius:10px;padding:3px;margin-bottom:12px;">'
      + '<button type="button" class="btn btn-sm" style="flex:1;border-radius:8px;font-weight:800;font-size:11.5px;background:' + (isForge ? '#FFFFFF;color:#BE123C;box-shadow:0 1px 3px rgba(0,0,0,0.06);' : 'transparent;color:#64748B;') + '" onclick="FiezelMandarinUI.switchStrokeTab(\'forge\')">' + esc(pickM('Mi Zi Ge Forge', 'Rakitan 米字格', 'ประกอบอักษร 米字格')) + '</button>'
      + '<button type="button" class="btn btn-sm" style="flex:1;border-radius:8px;font-weight:800;font-size:11.5px;background:' + (isStrokes ? '#FFFFFF;color:#BE123C;box-shadow:0 1px 3px rgba(0,0,0,0.06);' : 'transparent;color:#64748B;') + '" onclick="FiezelMandarinUI.switchStrokeTab(\'strokes\')">' + esc(mt('mandarin.tab-strokes', '8 Core Strokes')) + '</button>'
      + '<button type="button" class="btn btn-sm" style="flex:1;border-radius:8px;font-weight:800;font-size:11.5px;background:' + (isRads ? '#FFFFFF;color:#BE123C;box-shadow:0 1px 3px rgba(0,0,0,0.06);' : 'transparent;color:#64748B;') + '" onclick="FiezelMandarinUI.switchStrokeTab(\'radicals\')">' + esc(mt('mandarin.tab-radicals', 'Essential Radicals')) + '</button>'
      + '</div>';

    var list = isForge
      ? buildZhForgeInnerHtml()
      : isStrokes
      ? strokes.map(function (s) {
        return '<div style="background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;padding:10px 12px;margin-bottom:8px;display:flex;align-items:center;justify-content:space-between;">'
          + '<div style="display:flex;align-items:center;gap:12px;">'
          + '<span style="font-size:24px;color:#BE123C;font-family:var(--fz-font-cjk);width:32px;text-align:center;">' + s.shape + '</span>'
          + '<div>'
          + '<strong style="font-size:13.5px;color:#0F172A;">' + esc(s.name) + '</strong>'
          + '<div style="font-size:11.5px;color:#475569;">' + esc(s.desc) + '</div>'
          + '</div>'
          + '</div>'
          + '<span style="font-size:12px;font-weight:700;color:#64748B;font-family:var(--fz-font-cjk);">' + esc(s.sample) + '</span>'
          + '</div>';
      }).join('')
      : radicals.map(function (r) {
        return '<div style="background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;padding:10px 12px;margin-bottom:8px;display:flex;align-items:center;justify-content:space-between;">'
          + '<div style="display:flex;align-items:center;gap:12px;">'
          + '<span style="font-size:22px;color:#0369A1;font-family:var(--fz-font-cjk);width:32px;text-align:center;">' + r.rad + '</span>'
          + '<div>'
          + '<strong style="font-size:13.5px;color:#0F172A;">' + esc(r.name) + ' · ' + esc(r.meaning) + '</strong>'
          + '<div style="font-size:11.5px;color:#475569;">' + esc(mt('mandarin.label-example', 'Example')) + ': ' + esc(r.sample) + '</div>'
          + '</div>'
          + '</div>'
          + '</div>';
      }).join('');

    var html = '<div class="skill-help-panel fz-mandarin-modal-content" style="max-width:540px;margin:auto;max-height:85vh;overflow-y:auto;padding:6px 2px;">'
      + '<button type="button" class="modal-close-corner" onclick="closeModal()" aria-label="' + esc(mt('common.tutup', 'Close')) + '"><i data-lucide="x"></i></button>'
      + '<span class="skill-badge" style="background:#FFE4E6;color:#BE123C;font-size:11px;font-weight:800;padding:3px 10px;border-radius:20px;">' + esc(mt('mandarin.badge-hanzi-anatomy', 'HANZI CHARACTER ANATOMY')) + '</span>'
      + '<h2 style="font-size:18px;font-weight:800;margin:8px 0 4px 0;color:#0F172A;">' + esc(mt('mandarin.stroke-title', 'Stroke & Radical Studio')) + '</h2>'
      + '<p style="font-size:12.5px;color:#475569;margin-bottom:12px;line-height:1.4;">' + esc(mt('mandarin.stroke-sub', 'Understanding strokes and radicals makes remembering and writing Hanzi characters accurately much easier.')) + '</p>'
      + tabToggle
      + '<div>' + list + '</div>'
      + '<button class="btn btn-primary" style="width:100%;border-radius:12px;font-weight:800;margin-top:14px;background:#BE123C;padding:10px;" onclick="closeModal()">' + esc(mt('mandarin.btn-done', 'Done')) + '</button>'
      + '</div>';

    if (typeof window.openModal === 'function') window.openModal(html);
  }

  // =========================================================================
  // --- 5. MODAL HUKUM SANDHI PERUBAHAN NADA (INTERACTIVE CURVE MORPH) ---
  // =========================================================================
  function setSandhiLabState(patch) {
    if (patch && typeof patch === 'object') {
      Object.keys(patch).forEach(function (k) { _zhSandhiLabState[k] = patch[k]; });
    }
    var m = typeof document !== 'undefined' && document.getElementById('fzZhSandhiMount');
    if (m) m.innerHTML = buildSandhiInnerHtml();
  }

  function playSandhiDemo(t1, t2, hz) {
    playSynthesizedTone(t1, 220);
    setTimeout(function () { playSynthesizedTone(t2, 220); }, 320);
    setTimeout(function () { playZhSpeech(hz); }, 680);
  }

  function buildSandhiInnerHtml() {
    var rules = [
      { hz: '你好', rawPy: 'nǐ + hǎo [3+3]', naturalPy: 'ní hǎo [2+3]', rawT: [3, 3], natT: [2, 3], rawPath1: 'M 36 74 Q 90 98 148 48', natPath1: 'M 36 66 L 148 24', path2: 'M 178 74 Q 232 98 294 44', note: pickM('Two Tone 3s in a row force the first syllable to rise into Tone 2 [35].', 'Dua Nada 3 berurutan membuat suku kata pertama otomatis naik menjadi Nada 2 [35].', 'เสียง 3 สองพยางค์ติดกัน พยางค์แรกจะพุ่งขึ้นเป็นเสียง 2 [35]') },
      { hz: '不是', rawPy: 'bù + shì [4+4]', naturalPy: 'bú shì [2+4]', rawT: [4, 4], natT: [2, 4], rawPath1: 'M 36 24 L 148 94', natPath1: 'M 36 66 L 148 24', path2: 'M 178 24 L 294 94', note: pickM('Before another Tone 4, 不 (bù) rebounds upward into Tone 2 (bú).', 'Di depan Nada 4 lainnya, 不 (bù) memantul naik menjadi Nada 2 (bú).', 'เมื่ออยู่หน้าเสียง 4 คำว่า 不 (bù) จะดีดขึ้นเป็นเสียง 2 (bú)') },
      { hz: '一个', rawPy: 'yī + gè [1+4]', naturalPy: 'yí gè [2+4]', rawT: [1, 4], natT: [2, 4], rawPath1: 'M 36 24 L 148 24', natPath1: 'M 36 66 L 148 24', path2: 'M 178 24 L 294 94', note: pickM('Before Tone 4, 一 (yī) shifts into rising Tone 2 (yí).', 'Sebelum Nada 4, 一 (yī) berubah menjadi Nada 2 naik (yí).', 'หน้าเสียง 4 คำว่า 一 (yī) จะเปลี่ยนเป็นเสียง 2 (yí)') },
      { hz: '一起', rawPy: 'yī + qǐ [1+3]', naturalPy: 'yì qǐ [4+3]', rawT: [1, 3], natT: [4, 3], rawPath1: 'M 36 24 L 148 24', natPath1: 'M 36 24 L 148 94', path2: 'M 178 74 Q 232 98 294 44', note: pickM('Before Tone 1, 2, or 3, 一 (yī) drops into falling Tone 4 (yì).', 'Sebelum Nada 1, 2, atau 3, 一 (yī) turun tegas menjadi Nada 4 (yì).', 'หน้าเสียง 1, 2 หรือ 3 คำว่า 一 (yī) จะตกลงเป็นเสียง 4 (yì)') }
    ];
    var r = rules[_zhSandhiLabState.ruleIdx] || rules[0];
    var sandhiOn = _zhSandhiLabState.applySandhi !== false;
    var activeT = sandhiOn ? r.natT : r.rawT;

    return '<div class="zh-vlab-chips">' + rules.map(function (it, idx) {
        return '<button type="button" class="zh-vlab-chip' + (idx === _zhSandhiLabState.ruleIdx ? ' is-on' : '') + '" onclick="FiezelMandarinUI.setSandhiLabState({ruleIdx:' + idx + '})">' + esc(it.hz + ' · ' + it.naturalPy.split(' ')[0]) + '</button>';
      }).join('') + '</div>'
      + '<div class="zh-vlab-chips">'
      + '<button type="button" class="zh-vlab-chip' + (!sandhiOn ? ' is-on' : '') + '" onclick="FiezelMandarinUI.setSandhiLabState({applySandhi:false})">' + esc(pickM('Raw Dictionary Tones', 'Nada Kamus Kaku', 'เสียงเดิมตามพจนานุกรม')) + '</button>'
      + '<button type="button" class="zh-vlab-chip' + (sandhiOn ? ' is-on' : '') + '" onclick="FiezelMandarinUI.setSandhiLabState({applySandhi:true})">' + esc(pickM('Natural Sandhi Active', 'Sandhi Alami Aktif', 'เปิดใช้กฎเปลี่ยนเสียงธรรมชาติ')) + '</button>'
      + '</div>'
      + '<div class="zh-vlab-svg-card" data-testid="zh-sandhi-morph-svg">'
      + '<svg viewBox="0 0 330 112" style="width:100%;height:auto;display:block;">'
      + '<line x1="24" y1="24" x2="306" y2="24" stroke="#E2E8F0" stroke-dasharray="3 3"/>'
      + '<line x1="24" y1="60" x2="306" y2="60" stroke="#E2E8F0" stroke-dasharray="3 3"/>'
      + '<line x1="24" y1="96" x2="306" y2="96" stroke="#E2E8F0" stroke-dasharray="3 3"/>'
      + '<line x1="164" y1="14" x2="164" y2="102" stroke="#CBD5E1"/>'
      + '<path d="' + r.rawPath1 + '" fill="none" stroke="#94A3B8" stroke-width="2" stroke-dasharray="4 4"/>'
      + '<path d="' + (sandhiOn ? r.natPath1 : r.rawPath1) + '" fill="none" stroke="' + (sandhiOn ? '#BE123C' : '#64748B') + '" stroke-width="4" stroke-linecap="round"/>'
      + '<path d="' + r.path2 + '" fill="none" stroke="#0284C7" stroke-width="4" stroke-linecap="round"/>'
      + '<text x="92" y="16" text-anchor="middle" font-size="11" font-weight="800" fill="#BE123C">' + esc(sandhiOn ? r.naturalPy : r.rawPy) + '</text>'
      + '</svg>'
      + '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:6px;border-top:1px solid #F1F5F9;">'
      + '<div style="font-size:12px;color:#334155;line-height:1.4;"><b>' + esc(r.hz) + ':</b> ' + esc(r.note) + '</div>'
      + '<button type="button" class="zh-vlab-play-btn" onclick="FiezelMandarinUI.playSandhiDemo(' + activeT[0] + ',' + activeT[1] + ',\'' + esc(r.hz) + '\')"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:4px;" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>' + esc(pickM('Play', 'Putar', 'ฟัง')) + '</button>'
      + '</div></div>';
  }

  function openSandhiModal() {
    var sandhiIntro = pickM(
      'In natural, fluent speech, adjacent tones automatically shift to keep tongue articulation smooth.',
      'Dalam percakapan alami yang mengalir cepat, nada suku kata tertentu otomatis berubah demi efisiensi artikulasi lidah.',
      'ในการสนทนาจริงที่ไหลลื่น เสียงวรรณยุกต์บางพยางค์จะเปลี่ยนอัตโนมัติเพื่อให้ออกเสียงได้สะดวกขึ้น'
    );
    var html = '<div class="skill-help-panel fz-mandarin-modal-content" style="max-width:540px;margin:auto;max-height:85vh;overflow-y:auto;padding:6px 2px;">'
      + '<button type="button" class="modal-close-corner" onclick="closeModal()" aria-label="' + esc(mt('common.tutup', 'Close')) + '"><i data-lucide="x"></i></button>'
      + '<span class="skill-badge" style="background:#FFE4E6;color:#BE123C;font-size:11px;font-weight:800;padding:3px 10px;border-radius:20px;">' + esc(mt('mandarin.badge-sandhi', 'DYNAMIC PHONETICS')) + '</span>'
      + '<h2 style="font-size:18px;font-weight:800;margin:8px 0 4px 0;color:#0F172A;">' + esc(mt('mandarin.sandhi-title', 'Tone Change Rules (Tone Sandhi)')) + '</h2>'
      + '<p style="font-size:12.5px;color:#475569;margin-bottom:12px;line-height:1.4;">' + esc(sandhiIntro) + '</p>'
      + '<div id="fzZhSandhiMount">' + buildSandhiInnerHtml() + '</div>'
      + '<button class="btn btn-primary" style="width:100%;border-radius:12px;font-weight:800;margin-top:14px;background:#BE123C;padding:10px;" onclick="closeModal()">' + esc(mt('mandarin.btn-done', 'Done')) + '</button>'
      + '</div>';

    if (typeof window.openModal === 'function') window.openModal(html);
  }

  // =========================================================================
  // --- 6. MODAL 24 CAN-DO SITUASI NYATA KOMUNIKATIF (INTERAKTIF & LENGKAP) ---
  // =========================================================================
  function openCanDoModal() {
    var candoScenarios = [
      { id: 'cd-1', hsk: 'HSK 1', hz: '点奶茶', py: 'Diǎn Nǎichá', title: pickM('Ordering Bubble Tea', 'Memesan Minuman Boba', 'สั่งชานมไข่มุก'), desc: pickM('Order milk tea with preferred sugar (半糖) and ice levels (去冰).', 'Bisa memesan teh susu boba dengan preferensi kadar gula (半糖) dan es (去冰).', 'สามารถสั่งชานมพร้อมเลือกระดับความหวาน (半糖) และน้ำแข็ง (去冰)') },
      { id: 'cd-2', hsk: 'HSK 1', hz: '问候介绍', py: 'Wènhòu Jièshào', title: pickM('Greetings & Self-Introduction', 'Salam & Perkenalan Diri', 'ทักทายและแนะนำตัว'), desc: pickM('Share your name, country, occupation, and greet others politely.', 'Bisa menyebutkan nama, asal negara, profesi, dan menyapa lawan bicara secara sopan.', 'สามารถบอกชื่อ ประเทศ อาชีพ และทักทายอย่างสุภาพ') },
      { id: 'cd-3', hsk: 'HSK 1', hz: '餐馆点菜', py: 'Cānguǎn Diǎncài', title: pickM('Ordering Food at a Restaurant', 'Pesan Makanan di Restoran', 'สั่งอาหารในร้าน'), desc: pickM('Request a menu, order favorite dishes, and ask for the check (买单).', 'Bisa meminta buku menu, memesan hidangan favorit, dan meminta bon pembayaran (买单).', 'สามารถขอดูเมนู สั่งอาหารจานโปรด และขอเช็กบิล (买单)') },
      { id: 'cd-4', hsk: 'HSK 2', hz: '问路打车', py: 'Wènlù Dǎchē', title: pickM('Asking Directions & Taking a Taxi', 'Tanya Arah & Naik Taksi', 'ถามทางและขึ้นแท็กซี่'), desc: pickM('Tell the driver your destination, left/right turns, and where to pull over (靠边停).', 'Bisa memberi tahu supir tujuan alamat, belokan kiri/kanan, dan tempat berhenti (靠边停).', 'บอกจุดหมายปลายทาง เลี้ยวซ้ายขวา และจุดจอด (靠边停) กับคนขับได้') },
      { id: 'cd-5', hsk: 'HSK 2', hz: '市场砍价', py: 'Shìchǎng Kǎnjià', title: pickM('Bargaining at the Market', 'Tawar-Menawar Belanja', 'ต่อรองราคาที่ตลาด'), desc: pickM('Ask prices, request a discount (便宜一点吧), and negotiate smoothly.', 'Bisa menanyakan harga, meminta diskon (便宜一点吧), dan menawar barang di pasar.', 'ถามราคา ขอลดราคา (便宜一点吧) และต่อรองอย่างเป็นธรรมชาติ') },
      { id: 'cd-6', hsk: 'HSK 2', hz: '乘坐地铁', py: 'Chéngzuò Dìtiě', title: pickM('Riding the MRT / Subway', 'Naik Kereta MRT / Subway', 'ขึ้นรถไฟใต้ดิน MRT'), desc: pickM('Read subway route maps, buy machine tickets, and transfer lines (换乘).', 'Bisa membaca peta jalur MRT, membeli tiket di mesin, dan berpindah jalur transit (换乘).', 'ดูแผนที่สายรถไฟ ซื้อตั๋วจากตู้ และเปลี่ยนสาย (换乘) ได้') },
      { id: 'cd-7', hsk: 'HSK 3', hz: '酒店入住', py: 'Jiǔdiàn Rùzhù', title: pickM('Hotel Room Check-in', 'Check-in Kamar Hotel', 'เช็กอินโรงแรม'), desc: pickM('Present your passport, confirm room reservation, and request WiFi password.', 'Bisa menunjukkan paspor, konfirmasi pesanan kamar, dan meminta kata sandi WiFi.', 'แสดงพาสปอร์ต ยืนยันการจอง และขอรหัส WiFi ได้') },
      { id: 'cd-8', hsk: 'HSK 3', hz: '看病买药', py: 'Kànbìng Mǎiyào', title: pickM('Doctor & Pharmacy Visit', 'Konsultasi Dokter & Apotek', 'พบแพทย์และซื้อยา'), desc: pickM('Describe flu, fever, and headache symptoms and understand dosage instructions.', 'Bisa menceritakan gejala flu, demam, sakit kepala, dan cara meminum dosis obat.', 'อธิบายอาการหวัด ไข้ ปวดศีรษะ และวิธีรับประทานยาได้') },
      { id: 'cd-9', hsk: 'HSK 3', hz: '银行开户', py: 'Yínháng Kāihù', title: pickM('Opening a Bank Account', 'Buka Rekening & Kartu Bank', 'เปิดบัญชีและบัตรธนาคาร'), desc: pickM('Fill out bank forms, activate a debit card, and link digital payment.', 'Bisa mengisi formulir bank, mengaktifkan kartu debit, dan menghubungkan pembayaran daring.', 'กรอกแบบฟอร์มธนาคาร เปิดใช้งานบัตร และเชื่อมระบบชำระเงินได้') },
      { id: 'cd-10', hsk: 'HSK 3', hz: '租房中介', py: 'Zūfáng Zhōngjiè', title: pickM('Renting an Apartment', 'Mencari Sewa Tempat Tinggal', 'ติดต่อเช่าที่พักอาศัย'), desc: pickM('Discuss monthly rent, home furnishings, and lease contract terms.', 'Bisa mendiskusikan biaya sewa bulanan, fasilitas perabotan rumah, dan menandatangani kontrak.', 'คุยเรื่องค่าเช่ารายเดือน เฟอร์นิเจอร์ และสัญญาเช่าได้') },
      { id: 'cd-11', hsk: 'HSK 3', hz: '退货换货', py: 'Tuìhuò Huànhuò', title: pickM('Returns & Exchanges', 'Retur & Tukar Barang Belanja', 'คืนและเปลี่ยนสินค้า'), desc: pickM('Explain product defects clearly and request a full refund or exchange.', 'Bisa menjelaskan alasan cacat barang pesanan dan meminta pengembalian dana penuh.', 'อธิบายตำหนิของสินค้าและขอคืนเงินหรือเปลี่ยนสินค้าได้') },
      { id: 'cd-12', hsk: 'HSK 4', hz: '职场面试', py: 'Zhíchǎng Miànshì', title: pickM('Professional Job Interview', 'Wawancara Kerja Profesional', 'สัมภาษณ์งานระดับมืออาชีพ'), desc: pickM('Present career history, specialized skills, and motivation cleanly.', 'Bisa memaparkan riwayat karir, keahlian khusus, dan motivasi bergabung ke perusahaan.', 'นำเสนอประวัติการทำงาน ทักษะเฉพาะทาง และแรงจูงใจได้อย่างชัดเจน') },
      { id: 'cd-13', hsk: 'HSK 4', hz: '商务谈判', py: 'Shāngwù Tánpàn', title: pickM('Business Deal Negotiation', 'Negosiasi Penawaran Bisnis', 'เจรจาข้อตกลงทางธุรกิจ'), desc: pickM('Negotiate wholesale prices, shipping deadlines, and partnership terms.', 'Bisa mendiskusikan harga grosir, batas waktu pengiriman kargo, dan klausul kerja sama.', 'ต่อรองราคาส่ง กำหนดเวลาจัดส่ง และเงื่อนไขความร่วมมือได้') },
      { id: 'cd-14', hsk: 'HSK 4', hz: '机场登机', py: 'Jīchǎng Dēngjī', title: pickM('Airport Check-in & Boarding', 'Check-in & Bagasi Pesawat', 'เช็กอินสนามบินและขึ้นเครื่อง'), desc: pickM('Confirm departure gate, baggage weight limit, and passport/visa inspection.', 'Bisa memeriksa nomor pintu keberangkatan, batas berat bagasi, dan paspor visa.', 'ตรวจสอบประตูขึ้นเครื่อง น้ำหนักกระเป๋า และเอกสารเดินทางได้') },
      { id: 'cd-15', hsk: 'HSK 4', hz: '快递收发', py: 'Kuàidì Shōufā', title: pickM('Parcel Pickup & Delivery', 'Pengiriman & Pengambilan Paket Ekspedisi', 'รับและส่งพัสดุ'), desc: pickM('Use smart parcel locker codes (快递柜) and schedule courier pickup.', 'Bisa memasukkan kode loker pintar (快递柜) dan menjadwalkan kurir penjemputan.', 'ใช้รหัสตู้รับพัสดุ (快递柜) และนัดหมายพนักงานขนส่งได้') },
      { id: 'cd-16', hsk: 'HSK 4', hz: '家电报修', py: 'Jiādiàn Bàoxiū', title: pickM('Reporting AC & Internet Repairs', 'Lapor Perbaikan AC & Internet', 'แจ้งซ่อมแอร์และอินเทอร์เน็ต'), desc: pickM('Contact repair technicians and schedule an apartment service visit.', 'Bisa menghubungi teknisi perbaikan dan menjadwalkan kunjungan servis ke apartemen.', 'ติดต่อช่างซ่อมบำรุงและนัดหมายเวลาเข้าซ่อมที่ห้องพักได้') },
      { id: 'cd-17', hsk: 'HSK 5', hz: '学术交流', py: 'Xuéshù Jiāoliú', title: pickM('Academic Seminars & Discussion', 'Diskusi Forum Ilmiah & Seminar', 'การเสวนาทางวิชาการ'), desc: pickM('Present research hypotheses, methodology, and answer audience questions.', 'Bisa memaparkan hipotesis penelitian, metodologi riset, dan menjawab pertanyaan audiens.', 'นำเสนอสมมติฐาน ระเบียบวิธีวิจัย และตอบคำถามผู้ฟังได้') },
      { id: 'cd-18', hsk: 'HSK 5', hz: '文化节庆', py: 'Wénhuà Jiéqìng', title: pickM('Lunar New Year Traditions', 'Tradisi Perayaan Tahun Baru Imlek', 'ประเพณีวันตรุษจีน'), desc: pickM('Explain festive greetings, family reunion dinners, and red envelopes.', 'Bisa menjelaskan makna ucapan selamat tahun baru, tradisi makan bersama, dan amplop merah.', 'อธิบายความหมายคำอวยพร มื้อค่ำรวมญาติ และซองอั่งเปาได้') },
      { id: 'cd-19', hsk: 'HSK 5', hz: '环保倡议', py: 'Huánbǎo Chàngyì', title: pickM('Environmental Sustainability', 'Kampanye Peduli Lingkungan Hidup', 'การรณรงค์รักษ์สิ่งแวดล้อม'), desc: pickM('Discuss recycling waste sorting and steps to cut carbon footprints.', 'Bisa berdiskusi mengenai pemilahan sampah daur ulang dan langkah pengurangan jejak karbon.', 'แลกเปลี่ยนความเห็นเรื่องการแยกขยะรีไซเคิลและการลดคาร์บอนฟุตพรินต์') },
      { id: 'cd-20', hsk: 'HSK 5', hz: '医疗急救', py: 'Yīliáo Jíjiù', title: pickM('Medical Emergencies & Ambulance', 'Situasi Darurat Medis & Ambulans', 'เหตุฉุกเฉินทางการแพทย์และรถพยาบาล'), desc: pickM('Report accident locations and patient vital condition to 120 dispatch.', 'Bisa melaporkan lokasi darurat kecelakaan dan kondisi vital pasien ke nomor 120.', 'แจ้งจุดเกิดเหตุฉุกเฉินและอาการผู้ป่วยแก่สายด่วน 120 ได้') },
      { id: 'cd-21', hsk: 'HSK 6', hz: '商务签约', py: 'Shāngwù Qiānyuē', title: pickM('Commercial Contract Signing', 'Penandatanganan Kontrak Dagang', 'การลงนามสัญญาทางการค้า'), desc: pickM('Confirm legal clauses, default penalties, and bilateral agreement terms.', 'Bisa mengonfirmasi klausul hukum, penalti wanprestasi, dan legalitas perjanjian bilateral.', 'ยืนยันข้อกฎหมาย ค่าปรับกรณีผิดสัญญา และความถูกต้องของข้อตกลงได้') },
      { id: 'cd-22', hsk: 'HSK 6', hz: '文史鉴赏', py: 'Wénshǐ Jiànshǎng', title: pickM('Classical Literature & Poetry', 'Apresiasi Sastra & Puisi Klasik', 'การชื่นชมวรรณคดีและกวีนิพนธ์คลาสสิก'), desc: pickM('Discuss Tang Dynasty poetic metaphors and four-character Chengyu idioms.', 'Bisa mendiskusikan metafora puisi Dinasti Tang dan filosofi peribahasa Chengyu empat karakter.', 'วิจารณ์อุปมาในบทกวีราชวงศ์ถังและสุภาษิตจีนสี่พยางค์ได้อย่างลึกซึ้ง') },
      { id: 'cd-23', hsk: 'HSK 6', hz: '哲学思辨', py: 'Zhéxué Sībiàn', title: pickM('Philosophical Discourse', 'Diskursus Dialektika Kehidupan', 'บทสนทนาเชิงปรัชญาชีวิต'), desc: pickM('Debate abstract concepts of fulfillment and human existence fluently.', 'Bisa berargumentasi secara abstrak mengenai makna kebahagiaan dan hakikat eksistensi manusia.', 'อภิปรายแนวคิดนามธรรมเรื่องความสุขและความหมายของการดำรงอยู่ได้') },
      { id: 'cd-24', hsk: 'HSK 6', hz: '外交礼仪', py: 'Wàijiāo Lǐyí', title: pickM('International Diplomatic Protocol', 'Protokoler Diplomasi Antarbangsa', 'พิธีการทูตระหว่างประเทศ'), desc: pickM('Use elevated formal register to welcome state guests and delegations.', 'Bisa menggunakan ragam bahasa formal tinggi untuk menyambut tamu kenegaraan dan delegasi.', 'ใช้ภาษาทางการระดับสูงเพื่อต้อนรับแขกบ้านแขกเมืองและคณะทูต') }
    ];

    var list = candoScenarios.map(function (c, cIdx) {
      var hskNum = parseInt(String(c.hsk || '1').replace(/\D+/g, ''), 10) || 1;
      return '<div style="background:#FFFFFF;border:1px solid #E2E8F0;border-radius:14px;padding:12px 14px;margin-bottom:8px;box-shadow:0 1px 3px rgba(0,0,0,0.02);">'
        + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">'
        + '<span style="font-size:10px;font-weight:800;background:#E0F2FE;color:#0369A1;padding:2px 8px;border-radius:6px;">' + c.hsk + '</span>'
        + '<strong style="font-size:14px;color:#BE123C;font-family:var(--fz-font-cjk);">' + esc(c.hz) + ' · ' + esc(c.py) + '</strong>'
        + '</div>'
        + '<h4 style="font-size:13.5px;font-weight:700;color:#0F172A;margin:2px 0 3px 0;">' + esc(c.title) + '</h4>'
        + '<p style="font-size:12px;color:#334155;margin:0 0 8px 0;line-height:1.4;">' + esc(c.desc) + '</p>'
        + '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">'
        + '<button type="button" class="zh-vlab-play-btn" onclick="FiezelMandarinUI.playToneAudio(\'' + esc(c.hz) + '\')">▶ ' + esc(c.hz) + '</button>'
        + '<button type="button" class="btn btn-sm fz-plain" style="background:#0F172A;border:1px solid #0F172A;color:#FFFFFF;border-radius:8px;font-weight:750;font-size:11.5px;padding:5px 12px;cursor:pointer;" onclick="FiezelMandarinUI.openSpeakingModal(' + hskNum + ',' + cIdx + ')">' + esc(mt('mandarin.btn-pronounce', 'Speaking Practice')) + ' →</button>'
        + '</div>'
        + '</div>';
    }).join('');

    var html = '<div class="skill-help-panel fz-mandarin-modal-content" style="max-width:540px;margin:auto;max-height:80vh;overflow-y:auto;padding:6px 2px;">'
      + '<button type="button" class="modal-close-corner" onclick="closeModal()" aria-label="' + esc(mt('common.tutup', 'Close')) + '"><i data-lucide="x"></i></button>'
      + '<span class="skill-badge" style="background:#FFE4E6;color:#BE123C;font-size:11px;font-weight:800;padding:3px 10px;border-radius:20px;">' + esc(mt('mandarin.badge-cando', 'COMMUNICATIVE SCENARIOS')) + '</span>'
      + '<h2 style="font-size:18px;font-weight:800;margin:8px 0 4px 0;color:#0F172A;">' + esc(mt('mandarin.cando-title', '24 Real-Life Conversation Can-Dos')) + '</h2>'
      + '<p style="font-size:12.5px;color:#475569;margin-bottom:12px;line-height:1.4;">' + esc(mt('mandarin.cando-sub', 'Practical communication skills for everyday life situations (HSK 1 to HSK 6).')) + '</p>'
      + '<div>' + list + '</div>'
      + '<button class="btn btn-primary" style="width:100%;border-radius:12px;font-weight:800;margin-top:14px;background:#BE123C;padding:10px;" onclick="closeModal()">' + esc(mt('mandarin.btn-done', 'Done')) + '</button>'
      + '</div>';

    if (typeof window.openModal === 'function') window.openModal(html);
  }

  // =========================================================================
  // --- 7. MODAL HSK VOCABULARY EXPLORER (2.194 KATA LENGKAP TANPA TRUNCATION) ---
  // =========================================================================
  var _vocabFilterLevel = 0; // 0 = all
  var _vocabSearchQuery = '';

  function openHskVocabModal() {
    _vocabFilterLevel = 0;
    _vocabSearchQuery = '';
    renderHskVocabModal();
  }

  function filterVocabByLevel(lvl) {
    _vocabFilterLevel = lvl;
    renderHskVocabModal();
  }

  function filterVocab(q) {
    _vocabSearchQuery = q || '';
    renderHskVocabModal();
  }

  function renderHskVocabModal() {
    var vModule = (typeof FiezelMandarinVocabBank !== 'undefined') ? FiezelMandarinVocabBank : null;
    var words = vModule ? vModule.getAll() : [];

    // Filter by level
    if (_vocabFilterLevel > 0) {
      words = words.filter(function (w) { return w.level === _vocabFilterLevel; });
    }

    // Filter by query
    if (_vocabSearchQuery.trim()) {
      var q = _vocabSearchQuery.trim().toLowerCase();
      words = words.filter(function (w) {
        return (w.hanzi && w.hanzi.indexOf(q) >= 0) ||
          (w.pinyin && w.pinyin.toLowerCase().indexOf(q) >= 0) ||
          (w.enMeaning && w.enMeaning.toLowerCase().indexOf(q) >= 0) ||
          (w.idMeaning && w.idMeaning.toLowerCase().indexOf(q) >= 0);
      });
    }

    var lvlTabs = [
      { lvl: 0, label: mt('mandarin.tab-all', 'All') },
      { lvl: 1, label: 'HSK 1' },
      { lvl: 2, label: 'HSK 2' },
      { lvl: 3, label: 'HSK 3' },
      { lvl: 4, label: 'HSK 4' },
      { lvl: 5, label: 'HSK 5' },
      { lvl: 6, label: 'HSK 6' }
    ];

    var tabsHtml = '<div style="display:flex;align-items:center;gap:6px;overflow-x:auto;padding-bottom:6px;margin-bottom:10px;">'
      + lvlTabs.map(function (tab) {
        var isAct = (tab.lvl === _vocabFilterLevel);
        return '<button type="button" onclick="FiezelMandarinUI.filterVocabByLevel(' + tab.lvl + ')" style="white-space:nowrap;font-size:11px;font-weight:700;padding:4px 10px;border-radius:16px;border:' + (isAct ? '1.5px solid #BE123C' : '1px solid #E2E8F0') + ';background:' + (isAct ? '#FFE4E6' : '#FFFFFF') + ';color:' + (isAct ? '#BE123C' : '#334155') + ';cursor:pointer;">'
          + tab.label
          + '</button>';
      }).join('')
      + '</div>';

    var searchInput = '<div style="margin-bottom:12px;">'
      + '<input type="text" placeholder="' + esc(mt('mandarin.hsk-search-ph', 'Search Hanzi, Pinyin, or meaning...')) + '" value="' + esc(_vocabSearchQuery) + '" oninput="FiezelMandarinUI.filterVocab(this.value)" style="width:100%;box-sizing:border-box;border:1px solid #CBD5E1;border-radius:10px;padding:8px 12px;font-size:13px;outline:none;" />'
      + '</div>';

    // Render cards (showing up to 80 per view with fast scroll)
    var mSc = zhEnSidecar();
    var exMap = mSc && mSc.vocabExamples;
    var cards = words.slice(0, 80).map(function (w) {
      var exTrans = curLoc() === 'id'
        ? (w.example && w.example.id)
        : ((exMap && exMap[String(w.id || '')]) || (w.example && w.example.en) || '');
      return '<div class="fz-vocab-card" style="background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;padding:10px 12px;margin-bottom:8px;box-shadow:0 1px 3px rgba(0,0,0,0.02);display:flex;align-items:center;justify-content:space-between;">'
        + '<div style="display:flex;align-items:center;gap:12px;">'
        + '<div style="min-width:44px;text-align:center;">'
        + '<div style="font-size:20px;font-weight:800;color:#0F172A;font-family:var(--fz-font-cjk);">' + esc(w.hanzi) + '</div>'
        + '<div style="font-size:11px;color:#BE123C;font-family:var(--fz-font-pinyin);font-weight:700;">' + esc(w.pinyin) + '</div>'
        + '</div>'
        + '<div>'
        + '<div style="font-size:12.5px;font-weight:700;color:#0F172A;">' + esc(curLoc() === 'id' ? w.idMeaning : (w.enMeaning || w.idMeaning)) + '</div>'
        + (w.example && w.example.hz
          ? '<div style="font-size:11.5px;color:#64748B;font-family:var(--fz-font-cjk);">' + esc(w.example.hz) + (exTrans ? ' · <span style="font-family:sans-serif;">' + esc(exTrans) + '</span>' : '') + '</div>'
          : '')
        + '</div>'
        + '</div>'
        + '<button type="button" class="btn btn-sm" style="background:#F8FAFC;border:1px solid #CBD5E1;border-radius:8px;padding:4px 8px;font-size:11px;font-weight:700;cursor:pointer;" onclick="FiezelMandarinUI.playToneAudio(\'' + esc(w.hanzi) + '\')"></button>'
        + '</div>';
    }).join('');

    var countBadge = '<div style="font-size:11.5px;color:#64748B;margin-bottom:10px;">' + esc(mt('mandarin.hsk-showing', 'Showing {shown} of {total} words', { shown: Math.min(words.length, 80), total: words.length })) + '</div>';

    var html = '<div class="skill-help-panel fz-mandarin-modal-content" style="max-width:540px;margin:auto;max-height:85vh;overflow-y:auto;padding:6px 2px;">'
      + '<button type="button" class="modal-close-corner" onclick="closeModal()" aria-label="' + esc(mt('common.tutup', 'Close')) + '"><i data-lucide="x"></i></button>'
      + '<span class="skill-badge" style="background:#FFE4E6;color:#BE123C;font-size:11px;font-weight:800;padding:3px 10px;border-radius:20px;">' + esc(mt('mandarin.badge-hsk-dict', 'COMPLETE HSK DICTIONARY')) + '</span>'
      + '<h2 style="font-size:18px;font-weight:800;margin:6px 0 2px 0;color:#0F172A;">HSK Vocab Explorer (生词宝库)</h2>'
      + '<p style="font-size:12px;color:#475569;margin-bottom:10px;">' + esc(mt('mandarin.hsk-search-ph', 'Search Hanzi, Pinyin, or meaning...')) + '</p>'
      + tabsHtml
      + searchInput
      + countBadge
      + '<div>' + cards + '</div>'
      + '</div>';

    if (typeof window.openModal === 'function') window.openModal(html);
  }

  // =========================================================================
  // --- 8. MODAL BANK TATA BAHASA + SVO TRAIN & MEASURE WORDS LAB ---
  // =========================================================================
  function setSvoWidgetState(patch) {
    if (patch && typeof patch === 'object') {
      Object.keys(patch).forEach(function (k) { _zhSvoState[k] = patch[k]; });
    }
    if (typeof document !== 'undefined') {
      var m1 = document.getElementById('fzZhGrammarSvoMount');
      if (m1) m1.innerHTML = buildZhSyntaxClassifierWidgetHtml();
      var m2 = document.getElementById('fzZhStep2SvoMount');
      if (m2) m2.innerHTML = buildZhSyntaxClassifierWidgetHtml();
    }
  }

  function buildZhSyntaxClassifierWidgetHtml() {
    var nat = _zhSvoState.orderNatural !== false;
    var cars = nat
      ? [
          ['我 (S)', '#DBEAFE', '#1E3A8A'],
          ['今天 (Time)', '#FEF3C7', '#92400E'],
          ['在图书馆 (Place)', '#DCFCE7', '#166534'],
          ['看书 (Verb+O)', '#FFE4E6', '#9F1239']
        ]
      : [
          ['我 (S)', '#DBEAFE', '#1E3A8A'],
          ['看书 (Verb+O)', '#FEE2E2', '#991B1B'],
          ['在图书馆 ✗', '#FEE2E2', '#991B1B'],
          ['今天 ✗', '#FEE2E2', '#991B1B']
        ];

    var mws = [
      { mw: '张 (zhāng)', obj: '一张桌子', py: 'yì zhāng zhuōzi', desc: pickM('Flat surfaces (table, paper, ticket, bed)', 'Benda berpermukaan datar (meja, kertas, tiket)', 'วัตถุแบนเรียบ (โต๊ะ กระดาษ ตั๋ว)') },
      { mw: '条 (tiáo)', obj: '一条鱼', py: 'yì tiáo yú', desc: pickM('Long & flexible shapes (fish, river, road, pants)', 'Benda panjang & lentur (ikan, sungai, jalan, celana)', 'วัตถุยาวโค้งงอได้ (ปลา แม่น้ำ ถนน)') },
      { mw: '本 (běn)', obj: '一本书', py: 'yì běn shū', desc: pickM('Bound volumes (books, magazines, dictionaries)', 'Benda terjilid (buku, majalah, kamus)', 'สิ่งพิมพ์เข้าเล่ม (หนังสือ นิตยสาร)') },
      { mw: '杯 (bēi)', obj: '一杯茶', py: 'yì bēi chá', desc: pickM('Cup / glass containers (tea, coffee, water)', 'Takaran gelas / cangkir (teh, kopi, air)', 'ภาชนะแก้วหรือถ้วย (ชา กาแฟ น้ำ)') }
    ];
    var curMw = mws[_zhSvoState.mwIdx || 0] || mws[0];

    return '<div class="zh-vlab-svg-card" data-testid="zh-svo-classifier-lab">'
      + '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;margin-bottom:8px;">'
      + '<span style="font-size:11px;font-weight:800;color:#BE123C;">' + esc(pickM('GOLDEN MANDARIN WORD ORDER', 'KERETA URUTAN KATA MANDARIN', 'ลำดับคำภาษาจีนมาตรฐาน')) + '</span>'
      + '<div class="zh-vlab-chips" style="margin:0;">'
      + '<button type="button" class="zh-vlab-chip' + (nat ? ' is-on' : '') + '" onclick="FiezelMandarinUI.setSvoWidgetState({orderNatural:true})">✓ S + Time + Place + V</button>'
      + '<button type="button" class="zh-vlab-chip' + (!nat ? ' is-on' : '') + '" onclick="FiezelMandarinUI.setSvoWidgetState({orderNatural:false})">⚠️ ' + esc(pickM('Test Wrong Order', 'Uji Jebakan Urutan', 'ลองลำดับที่ผิด')) + '</button>'
      + '</div></div>'
      + '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin-bottom:6px;">'
      + cars.map(function (c) {
          return '<span style="background:' + c[1] + ';color:' + c[2] + ';padding:5px 9px;border-radius:8px;font-size:12px;font-weight:800;">' + esc(c[0]) + '</span>';
        }).join('<span style="color:#94A3B8;font-weight:800;">➔</span>')
      + '</div>'
      + '<div style="font-size:11.5px;color:' + (nat ? '#166534' : '#991B1B') + ';font-weight:700;margin-bottom:10px;">'
      + esc(nat
          ? pickM('✓ Correct: Time (今天) & Place (在图书馆) ALWAYS stand BEFORE the action (看书)!', '✓ Tepat: Waktu (今天) & Tempat (在图书馆) WAJIB berada SEBELUM kata kerja (看书)!', '✓ ถูกต้อง: เวลา (今天) และสถานที่ (在图书馆) ต้องวางไว้หน้ากริยา (看书) เสมอ!')
          : pickM('✗ Trap: Placing location/time at the end mirrors English/Indonesian, which is ungrammatical in Mandarin.', '✗ Jebakan: Menaruh tempat/waktu di belakang kata kerja adalah pola Indonesia/Inggris yang salah di Mandarin.', '✗ กับดัก: การวางสถานที่และเวลาไว้ท้ายประโยคผิดหลักไวยากรณ์จีน'))
      + '</div>'
      + '<div style="padding-top:8px;border-top:1px dashed #E2E8F0;">'
      + '<div style="font-size:11px;font-weight:800;color:#0284C7;margin-bottom:6px;">' + esc(pickM('VISUAL MEASURE WORDS (量词)', 'GEOMETRI KATA BANTU BILANGAN (量词)', 'ลักษณนามตามรูปทรง (量词)')) + '</div>'
      + '<div class="zh-vlab-chips">' + mws.map(function (m, mi) {
          return '<button type="button" class="zh-vlab-chip' + ((_zhSvoState.mwIdx || 0) === mi ? ' is-on' : '') + '" onclick="FiezelMandarinUI.setSvoWidgetState({mwIdx:' + mi + '});FiezelMandarinUI.playToneAudio(\'' + esc(m.obj) + '\')">' + esc(m.mw) + '</button>';
        }).join('') + '</div>'
      + '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">'
      + '<div><strong style="font-size:14px;color:#0F172A;font-family:var(--fz-font-cjk);">' + esc(curMw.obj) + '</strong> <span style="font-size:12px;color:#BE123C;font-weight:700;">(' + esc(curMw.py) + ')</span><div style="font-size:11.5px;color:#475569;">' + esc(curMw.desc) + '</div></div>'
      + '<button type="button" class="zh-vlab-play-btn" onclick="FiezelMandarinUI.playToneAudio(\'' + esc(curMw.obj) + '\')"></button>'
      + '</div></div></div>';
  }

  function openGrammarModal() {
    var gModule = (typeof FiezelMandarinGrammarBank !== 'undefined') ? FiezelMandarinGrammarBank : null;
    var patterns = gModule ? gModule.getAll() : [];

    var gSc = zhEnSidecar();
    var gMap = gSc && gSc.patterns;
    var cards = patterns.slice(0, 30).map(function (g) {
      var ov = (curLoc() !== 'id' && gMap && gMap[String(g.id || '')]) || null;
      var formulaTxt = (ov && ov.formula) ? ov.formula : g.formula;
      var expTxt = curLoc() === 'id' ? g.explanationId : ((ov && ov.explanation) || g.explanationEn || g.explanation?.whyCorrect || g.explanationId);
      var exTrans = (g.examples && g.examples[0])
        ? (curLoc() === 'id' ? g.examples[0].id : ((ov && ov.exampleEn) || g.examples[0].en || ''))
        : '';
      return '<div class="fz-grammar-card" style="background:#FFFFFF;border:1px solid #E2E8F0;border-radius:14px;padding:12px 14px;margin-bottom:10px;box-shadow:0 1px 3px rgba(0,0,0,0.02);">'
        + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">'
        + '<span style="font-size:10px;font-weight:800;background:#E0F2FE;color:#0369A1;padding:2px 8px;border-radius:6px;">LEVEL ' + g.level + '</span>'
        + '<strong style="font-size:14px;color:#BE123C;font-weight:800;">' + esc(g.title) + '</strong>'
        + '</div>'
        + '<div style="font-size:12.5px;font-weight:700;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:6px 10px;color:#0F172A;font-family:monospace;margin:6px 0;">'
        + esc(formulaTxt)
        + '</div>'
        + '<p style="font-size:12px;color:#334155;margin:0 0 6px 0;line-height:1.4;">' + esc(expTxt) + '</p>'
        + (g.examples && g.examples[0]
          ? '<div style="font-size:12px;color:#BE123C;font-family:var(--fz-font-cjk);margin-bottom:2px;">' + esc(g.examples[0].hz) + '</div>'
            + (exTrans ? '<div style="font-size:11.5px;color:#64748B;">' + esc(exTrans) + '</div>' : '')
          : '')
        + '</div>';
    }).join('');

    var html = '<div class="skill-help-panel fz-mandarin-modal-content" style="max-width:540px;margin:auto;max-height:85vh;overflow-y:auto;padding:6px 2px;">'
      + '<button type="button" class="modal-close-corner" onclick="closeModal()" aria-label="' + esc(mt('common.tutup', 'Close')) + '"><i data-lucide="x"></i></button>'
      + '<span class="skill-badge" style="background:#FFE4E6;color:#BE123C;font-size:11px;font-weight:800;padding:3px 10px;border-radius:20px;">' + esc(mt('mandarin.badge-syntax', 'SYNTAX & FORMULAS')) + '</span>'
      + '<h2 style="font-size:18px;font-weight:800;margin:6px 0 2px 0;color:#0F172A;">' + esc(mt('mandarin.grammar-title', 'Grammar Bank (192 Patterns)')) + '</h2>'
      + '<p style="font-size:12px;color:#475569;margin-bottom:10px;">' + esc(mt('mandarin.grammar-sub', 'Sentence structures, verb aspects, and contrastive explanations.')) + '</p>'
      + '<div id="fzZhGrammarSvoMount" style="margin-bottom:12px;">' + buildZhSyntaxClassifierWidgetHtml() + '</div>'
      + '<div>' + cards + '</div>'
      + '<button class="btn btn-primary" style="width:100%;border-radius:12px;font-weight:800;margin-top:14px;background:#BE123C;padding:10px;" onclick="closeModal()">' + esc(mt('mandarin.btn-done', 'Done')) + '</button>'
      + '</div>';

    if (typeof window.openModal === 'function') window.openModal(html);
  }

  // =========================================================================
  // --- 8B. STUDIO TĪNGLÌ (听力 LISTENING) & KǑUYǓ (口语 SPEAKING) TWO-STAGE ---
  // =========================================================================
  var ZH_TINGLI_BANK = [
    { hsk: 1, ctx: 'Kedai Minuman Boba', script: '女：你好，我要一杯珍珠奶茶，半糖去冰。\n男：好的，一共十五块。', py: 'Nǚ: Nǐ hǎo, wǒ yào yì bēi zhēnzhū nǎichá, bàntáng qùbīng.\nNán: Hǎo de, yígòng shíwǔ kuài.', tr: 'Wanita: Halo, saya pesan segelas teh susu boba, gula setengah dan tanpa es.\nPria: Baik, totalnya 15 yuan.', q: 'Bagaimana pesanan minuman wanita tersebut?', qEn: 'How did the woman order her drink?', opts: ['半糖去冰 (Gula setengah, tanpa es)', '全糖多冰 (Gula penuh, banyak es)', '热咖啡不加糖 (Kopi panas tanpa gula)', '两杯绿茶 (Dua gelas teh hijau)'], ans: 0, why: 'Dalam dialog wanita menyebut “半糖去冰” (bàntáng qùbīng = setengah gula, tanpa es).' },
    { hsk: 1, ctx: 'Perkenalan Kampus', script: '男：你是哪国人？\n女：我是印度尼西亚人，现在在北京学汉语。', py: 'Nán: Nǐ shì nǎ guó rén?\nNǚ: Wǒ shì Yìndùníxīyà rén, xiànzài zài Běijīng xué Hànyǔ.', tr: 'Pria: Kamu berasal dari negara mana?\nWanita: Saya orang Indonesia, sekarang belajar bahasa Mandarin di Beijing.', q: 'Apa yang sedang dilakukan wanita itu di Beijing?', qEn: 'What is the woman doing in Beijing now?', opts: ['学汉语 (Belajar bahasa Mandarin)', '教英语 (Mengajar bahasa Inggris)', '在医院工作 (Bekerja di rumah sakit)', '看朋友 (Mengunjungi teman)'], ans: 0, why: 'Kalimat kunci “现在在北京学汉语” menyatakan ia sedang belajar bahasa Mandarin di Beijing.' },
    { hsk: 2, ctx: 'Stasiun Kereta Cepat', script: '女：去上海的高铁几点开？\n男：上午十点半开，我们现在去检票口吧。', py: 'Nǚ: Qù Shànghǎi de gāotiě jǐ diǎn kāi?\nNán: Shàngwǔ shí diǎn bàn kāi, wǒmen xiànzài qù jiǎnpiàokǒu ba.', tr: 'Wanita: Kereta cepat ke Shanghai berangkat jam berapa?\nPria: Berangkat pukul 10.30 pagi, ayo kita ke pintu pemeriksaan tiket sekarang.', q: 'Pukul berapa kereta cepat menuju Shanghai berangkat?', qEn: 'What time does the high-speed train to Shanghai depart?', opts: ['上午十点半 (10.30 pagi)', '早上八点 (08.00 pagi)', '下午两点半 (14.30 siang)', '晚上九点 (21.00 malam)'], ans: 0, why: 'Pria menjawab tegas “上午十点半开” (berangkat pukul 10.30 pagi).' },
    { hsk: 2, ctx: 'Belanja di Pasar', script: '女：这件红色的外套多少钱？\n男：两百块，今天打八折，一百六十块。', py: 'Nǚ: Zhè jiàn hóngsè de wàitào duōshao qián?\nNán: Liǎngbǎi kuài, jīntiān dǎ bā zhé, yìbǎi liùshí kuài.', tr: 'Wanita: Berapa harga jaket merah ini?\nPria: 200 yuan, hari ini diskon 20% (bayar 80%), jadi 160 yuan.', q: 'Berapa harga jaket merah setelah diskon hari ini?', qEn: 'How much is the red jacket after today\'s discount?', opts: ['一百六十块 (160 yuan)', '两百块 (200 yuan)', '八十块 (80 yuan)', '一百二十块 (120 yuan)'], ans: 0, why: 'Dalam bahasa Mandarin “打八折” berarti membayar 80% dari harga asli (200 × 0,8 = 160 yuan).' },
    { hsk: 3, ctx: 'Check-in Hotel', script: '男：您好，我预订了三晚标准间，这是我的护照。\n女：查到了，您的房间在八楼，早餐在二楼餐厅。', py: 'Nán: Nín hǎo, wǒ yùdìng le sān wǎn biāozhǔnjiān, zhè shì wǒ de hùzhào.\nNǚ: Chá dào le, nín de fángjiān zài bā lóu, zǎocān zài èr lóu cāntīng.', tr: 'Pria: Halo, saya memesan kamar standar untuk tiga malam, ini paspor saya.\nWanita: Sudah ditemukan, kamar Anda di lantai 8 dan sarapan di restoran lantai 2.', q: 'Di lantai berapa lokasi sarapan tamu hotel tersebut?', qEn: 'On which floor is breakfast served for the hotel guest?', opts: ['二楼 (Lantai 2)', '八楼 (Lantai 8)', '三楼 (Lantai 3)', '一楼大厅 (Lobi lantai 1)'], ans: 0, why: 'Kamar berada di lantai 8 (八楼), sedangkan lokasi sarapan di lantai 2 (早餐在二楼餐厅).' },
    { hsk: 4, ctx: 'Wawancara Kerja', script: '女：你为什么想申请我们公司的市场部？\n男：因为我有三年跨国电商经验，而且很喜欢数据分析。', py: 'Nǚ: Nǐ wèishénme xiǎng shēnqǐng wǒmen gōngsī de shìchǎngbù?\nNán: Yīnwèi wǒ yǒu sān nián kuàguó diànshāng jīngyàn, érqiě hěn xǐhuan shùjù fēnxī.', tr: 'Wanita: Mengapa Anda melamar ke divisi pemasaran perusahaan kami?\nPria: Karena saya memiliki pengalaman 3 tahun di e-commerce lintas negara dan menyukai analisis data.', q: 'Apa keunggulan utama pelamar tersebut?', qEn: 'What is the applicant\'s main background strength?', opts: ['三年跨国电商经验 (3 tahun pengalaman e-commerce lintas negara)', '五年银行财务经验 (5 tahun pengalaman keuangan bank)', '刚毕业没有工作经验 (Baru lulus belum berpengalaman)', '擅长建筑设计 (Ahli desain arsitektur)'], ans: 0, why: 'Pelamar menyebutkan “我有三年跨国电商经验” (3 tahun pengalaman e-commerce lintas negara).' },
    { hsk: 5, ctx: 'Seminar Lingkungan', script: '男：为了减少城市碳排放，越来越多市民选择地铁和共享单车出行。\n女：没错，绿色出行不仅环保，还能缓解早高峰堵车。', py: 'Nán: Wèile jiǎnshǎo chéngshì tànpáifàng, yuèláiyuè duō shìmín xuǎnzé dìtiě hé gòngxiǎng dānchē chūxíng.\nNǚ: Méicuò, lǜsè chūxíng bùjǐn huánbǎo, hái néng huǎnjiě zǎogāofēng dǔchē.', tr: 'Pria: Demi menekan emisi karbon kota, kian banyak warga memilih MRT dan sepeda berbagi.\nWanita: Tepat, transportasi hijau tak hanya ramah lingkungan, tapi juga mengurai macet jam sibuk pagi.', q: 'Apa manfaat tambahan transportasi hijau menurut pembicara wanita?', qEn: 'What additional benefit of green commuting does the woman highlight?', opts: ['缓解早高峰堵车 (Mengurai kemacetan jam sibuk pagi)', '降低住房租金 (Menurunkan harga sewa hunian)', '增加私家车销量 (Meningkatkan penjualan mobil pribadi)', '缩短工作时间 (Memangkas jam kerja kantor)'], ans: 0, why: 'Konstruksi “不仅…还能…” menegaskan manfaat kedua: “缓解早高峰堵车” (mengurai kemacetan pagi).' },
    { hsk: 6, ctx: 'Negosiasi Kontrak Dagang', script: '女：关于违约责任这一条，我们建议补充不可抗力条款，以保障双方权益。\n男：同意，法务部修改后我们明天正式签约。', py: 'Nǚ: Guānyú wéiyuē zérèn zhè yì tiáo, wǒmen jiànyì bǔchōng bùkěkànglì tiáokuǎn, yǐ bǎozhàng shuāngfāng quányì.\nNán: Tóngyì, fǎwùbù xiūgǎi hòu wǒmen míngtiān zhèngshì qiānyuē.', tr: 'Wanita: Terkait pasal wanprestasi, kami menyarankan penambahan klausul kahar (force majeure) demi melindungi hak kedua pihak.\nPria: Setuju, setelah direvisi divisi hukum, besok kita tanda tangani resmi.', q: 'Klausul apa yang disepakati untuk ditambahkan sebelum penandatanganan?', qEn: 'Which clause did both parties agree to add before signing?', opts: ['不可抗力条款 (Klausul kahar / force majeure)', '独家代理条款 (Klausul keagenan eksklusif)', '提前解约罚金 (Denda pemutusan dini)', '免税运输协议 (Perjanjian pengiriman bebas pajak)'], ans: 0, why: 'Pembicara wanita mengusulkan “补充不可抗力条款” dan pembicara pria menyetujui (“同意”).' }
  ];

  var ZH_KOUYU_BANK = [
    { hsk: 1, tag: '点奶茶 · Pesan Minuman', mission: pickM('Order one cup of bubble milk tea with half sugar and no ice.', 'Pesan satu gelas teh susu boba dengan gula setengah dan tanpa es.', 'สั่งชานมไข่มุกหวานน้อยไม่ใส่น้ำแข็ง 1 แก้ว'), hz: '你好，我要一杯珍珠奶茶，半糖去冰。', py: 'Nǐ hǎo, wǒ yào yì bēi zhēnzhū nǎichá, bàntáng qùbīng.', tr: 'Halo, saya mau segelas teh susu boba, setengah gula tanpa es.', keys: ['你好', '一杯', '奶茶', '半糖'] },
    { hsk: 1, tag: '问候介绍 · Perkenalan', mission: pickM('Greet politely, state your nationality, and say you are studying Mandarin.', 'Sapa dengan sopan, sebutkan asal Indonesia, dan sedang belajar bahasa Mandarin.', 'ทักทายและแนะนำตัวว่ามาจากอินโดนีเซียและกำลังเรียนภาษาจีน'), hz: '大家好，我是印尼人，我在学汉语。', py: 'Dàjiā hǎo, wǒ shì Yìnní rén, wǒ zài xué Hànyǔ.', tr: 'Halo semuanya, saya orang Indonesia, saya sedang belajar bahasa Mandarin.', keys: ['好', '我是', '学', '汉语'] },
    { hsk: 2, tag: '问路打车 · Naik Taksi', mission: pickM('Ask the driver to go to the airport and stop by the entrance.', 'Minta pengemudi taksi mengantar ke bandara dan berhenti di tepi pintu masuk.', 'บอกคนขับแท็กซี่ให้ไปส่งที่สนามบินและจอดข้างทางเข้า'), hz: '师傅，请去机场，在门口靠边停。', py: 'Shīfu, qǐng qù jīchǎng, zài ménkǒu kàobiān tíng.', tr: 'Pak Supir, tolong ke bandara, berhenti menepi di depan pintu masuk.', keys: ['请', '机场', '门口', '停'] },
    { hsk: 3, tag: '酒店入住 · Check-in Hotel', mission: pickM('Tell the receptionist you reserved a room and ask for the WiFi password.', 'Beri tahu resepsionis bahwa Anda sudah memesan kamar dan tanyakan sandi WiFi.', 'แจ้งพนักงานต้อนรับว่าจองห้องไว้แล้วและขอรหัส WiFi'), hz: '您好，我预订了房间，请问无线网密码是多少？', py: 'Nín hǎo, wǒ yùdìng le fángjiān, qǐngwèn wúxiànwǎng mìmǎ shì duōshao?', tr: 'Halo, saya sudah memesan kamar, boleh tanya apa kata sandi WiFi-nya?', keys: ['预订', '房间', '请问', '密码'] },
    { hsk: 4, tag: '职场面试 · Wawancara Kerja', mission: pickM('Introduce your teamwork experience and enthusiasm for the role.', 'Sampaikan pengalaman kerja tim dan antusiasme Anda melamar posisi ini.', 'แนะนำประสบการณ์ทำงานเป็นทีมและความตั้งใจในการสมัครงาน'), hz: '我很重视团队合作，希望能为公司创造价值。', py: 'Wǒ hěn zhòngshì tuánduì hézuò, xīwàng néng wèi gōngsī chuàngzào jiàzhí.', tr: 'Saya sangat mengutamakan kerja sama tim dan berharap dapat memberi nilai tambah bagi perusahaan.', keys: ['团队', '合作', '希望', '公司'] },
    { hsk: 5, tag: '环保倡议 · Lingkungan', mission: pickM('Encourage taking public transit to reduce urban carbon emissions.', 'Ajak menggunakan transportasi umum demi mengurangi emisi karbon perkotaan.', 'รณรงค์ให้ใช้ขนส่งสาธารณะเพื่อลดการปล่อยคาร์บอนในเมือง'), hz: '我们应该多坐公共交通，共同减少碳排放。', py: 'Wǒmen yīnggāi duō zuò gōnggòng jiāotōng, gòngtóng jiǎnshǎo tànpáifàng.', tr: 'Kita sebaiknya lebih sering naik transportasi umum untuk bersama-sama menekan emisi karbon.', keys: ['应该', '交通', '减少', '排放'] },
    { hsk: 6, tag: '商务签约 · Kontrak Dagang', mission: pickM('Express readiness for long-term mutually beneficial cooperation.', 'Ungkapkan kesiapan menjalin kemitraan jangka panjang yang saling menguntungkan.', 'แสดงความพร้อมในการร่วมมือระยะยาวที่เอื้อประโยชน์ร่วมกัน'), hz: '期待双方携手合作，实现互利共赢的长远发展。', py: 'Qīdài shuāngfāng xiéshǒu hézuò, shíxiàn hùlì gòngyíng de chángyuǎn fāzhǎn.', tr: 'Kami menantikan kerja sama erat kedua pihak demi mewujudkan kemajuan jangka panjang yang saling menguntungkan.', keys: ['期待', '合作', '互利', '发展'] }
  ];

  var _zhListeningState = { hsk: 0, idx: 0, replays: 0, unlocked: false, playing: false, playToken: 0, activeAudio: null, picked: null, rate: 0.88, startedAt: 0 };
  var _zhSpeakingState = { hsk: 0, idx: 0, status: '', transcript: '', score: null, passed: null, recording: false, audioUrl: '', startedAt: 0 };
  var _zhMediaRecorder = null;
  var _zhAudioChunks = [];

  function zhPinyinEnabled() {
    try { return localStorage.getItem('fz_zh_pinyin') !== '0'; } catch (_) { return true; }
  }

  function zhRenderTextWithOptionalRuby(hzText) {
    var clean = String(hzText || '');
    if (!zhPinyinEnabled()) return esc(clean);
    try {
      if (typeof FiezelMandarinPinyinEngine !== 'undefined' && typeof FiezelMandarinPinyinEngine.rubyHtml === 'function') {
        return FiezelMandarinPinyinEngine.rubyHtml(clean);
      }
    } catch (_) {}
    return esc(clean);
  }

  function zhFilteredBank(bank, hsk) {
    var lv = Number(hsk) || 0;
    if (!lv) return bank;
    var rows = bank.filter(function (x) { return Number(x.hsk) === lv; });
    return rows.length ? rows : bank;
  }

  function zhScanMochiStage() {
    setTimeout(function () {
      try {
        if (window.FiezelMochiCompanion && typeof window.FiezelMochiCompanion.scan === 'function') {
          window.FiezelMochiCompanion.scan();
        }
      } catch (_) {}
    }, 40);
  }

  function stopZhListeningAudio() {
    _zhListeningState.playToken = (_zhListeningState.playToken || 0) + 1;
    _zhListeningState.playing = false;
    if (_zhListeningState.activeAudio) {
      try {
        _zhListeningState.activeAudio.pause();
        _zhListeningState.activeAudio.src = '';
      } catch (_) {}
      _zhListeningState.activeAudio = null;
    }
    try {
      if (window.FiezelVoiceSay && typeof window.FiezelVoiceSay.stop === 'function') {
        window.FiezelVoiceSay.stop();
      }
    } catch (_) {}
    try {
      if (window.FiezelMochiCompanion && typeof window.FiezelMochiCompanion.stopSpeechSync === 'function') {
        window.FiezelMochiCompanion.stopSpeechSync();
      }
    } catch (_) {}
  }

  function closeZhStudioModal() {
    stopZhListeningAudio();
    if (typeof window.closeModal === 'function') window.closeModal();
  }

  function buildZhLsTopbarHtml(mode, hsk, curIdx, total) {
    var levels = [0, 1, 2, 3, 4, 5, 6];
    var pyOn = zhPinyinEnabled();
    var fnFilter = mode === 'listening' ? 'FiezelMandarinUI.setZhListeningLevel' : 'FiezelMandarinUI.setZhSpeakingLevel';
    var fnTogglePy = mode === 'listening' ? 'FiezelMandarinUI.toggleZhStudioPinyin(\'listening\')' : 'FiezelMandarinUI.toggleZhStudioPinyin(\'speaking\')';
    var titleBadge = mode === 'listening' ? '听力' : '口语';
    return '<div class="zh-ls-topbar">'
      + '<div class="zh-ls-topbar-left">'
      + '<button type="button" class="zh-ls-close-btn fz-plain" onclick="FiezelMandarinUI.closeZhStudioModal()" aria-label="' + esc(mt('common.tutup', 'Close')) + '"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button>'
      + '<span class="zh-ls-brand-pill">' + titleBadge + '</span>'
      + '<span class="zh-ls-counter">' + (curIdx + 1) + ' / ' + Math.max(1, total) + '</span>'
      + '</div>'
      + '<div class="zh-ls-topbar-right">'
      + '<select class="zh-ls-lvl-select" aria-label="HSK Level" onchange="' + fnFilter + '(Number(this.value))">'
      + levels.map(function (lv) {
          var on = Number(hsk || 0) === lv;
          var lbl = lv === 0 ? pickM('All HSK', 'Semua HSK', 'HSK ทั้งหมด') : ('HSK ' + lv);
          return '<option value="' + lv + '"' + (on ? ' selected' : '') + '>' + esc(lbl) + '</option>';
        }).join('')
      + '</select>'
      + '<button type="button" class="zh-ls-py-chip fz-plain' + (pyOn ? ' is-on' : '') + '" onclick="' + fnTogglePy + '">拼音 ' + (pyOn ? 'ON' : 'OFF') + '</button>'
      + '</div>'
      + '</div>';
  }

  function renderZhListeningModal() {
    var rows = zhFilteredBank(ZH_TINGLI_BANK, _zhListeningState.hsk);
    if (_zhListeningState.idx >= rows.length || _zhListeningState.idx < 0) _zhListeningState.idx = 0;
    var item = rows[_zhListeningState.idx];
    var isAnswered = typeof _zhListeningState.picked === 'number';
    var letters = ['A', 'B', 'C', 'D'];
    var pyOn = zhPinyinEnabled();
    var qPrompt = curLoc() === 'id' ? item.q : (item.qEn || item.q);

    var optsHtml = item.opts.map(function (optStr, oi) {
      var m = optStr.match(/^([^\(]+)(?:\((.+)\))?$/);
      var hzPart = m ? m[1].trim() : optStr;
      var trPart = (m && m[2]) ? m[2].trim() : '';
      var cls = 'zh-ls-opt-btn fz-plain';
      if (isAnswered) {
        if (oi === item.ans) cls += ' is-correct';
        else if (oi === _zhListeningState.picked) cls += ' is-wrong';
      }
      var isLocked = !_zhListeningState.unlocked || _zhListeningState.playing || isAnswered;
      var dis = isLocked ? ' disabled aria-disabled="true"' : '';
      return '<button type="button" class="' + cls + '"' + dis + ' onclick="FiezelMandarinUI.answerZhListening(' + oi + ')">'
        + '<span class="zh-ls-opt-badge">' + letters[oi] + '</span>'
        + '<span class="zh-ls-opt-copy">'
        + '<span class="zh-ls-opt-hz">' + zhRenderTextWithOptionalRuby(hzPart) + '</span>'
        + (isAnswered && trPart ? '<small class="zh-ls-opt-tr">' + esc(trPart) + '</small>' : '')
        + '</span>'
        + '</button>';
    }).join('');

    var fbHtml = '';
    if (isAnswered) {
      var ok = _zhListeningState.picked === item.ans;
      fbHtml = '<div class="zh-ls-feedback ' + (ok ? 'is-ok' : 'is-err') + '">'
        + '<div class="zh-ls-fb-head">'
        + '<strong>' + (ok ? '✓ ' + esc(pickM('Accurate comprehension!', 'Pemahaman dialog tepat!', 'เข้าใจบทสนทนาได้ถูกต้อง!')) : '✗ ' + esc(pickM('Review the key cue below', 'Perhatikan petunjuk dialog berikut', 'ตรวจสอบคำสำคัญด้านล่าง'))) + '</strong>'
        + '<button type="button" class="zh-ls-next-btn fz-plain" onclick="FiezelMandarinUI.nextZhListening()">' + esc(pickM('Next →', 'Soal Berikutnya →', 'ข้อถัดไป →')) + '</button>'
        + '</div>'
        + '<p class="zh-ls-fb-why">' + esc(item.why) + '</p>'
        + '<div class="zh-ls-script-box">'
        + '<div class="zh-ls-script-hz">' + esc(item.script).replace(/\n/g, '<br>') + '</div>'
        + (pyOn ? '<div class="zh-ls-script-py">' + esc(item.py).replace(/\n/g, '<br>') + '</div>' : '')
        + '<div class="zh-ls-script-tr">' + esc(item.tr).replace(/\n/g, '<br>') + '</div>'
        + '</div>'
        + '</div>';
    }

    var playLabel = _zhListeningState.playing
      ? pickM('Playing…', 'Memutar…', 'กำลังเล่น…')
      : pickM('Play Dialogue', 'Putar Dialog', 'ฟังบทสนทนา');
    var html = '<div class="zh-ls-studio-shell" data-testid="zh-tingli-studio">'
      + buildZhLsTopbarHtml('listening', _zhListeningState.hsk, _zhListeningState.idx, rows.length)
      + '<div class="zh-ls-studio-grid">'
      + '<aside class="zh-ls-stage-card' + (_zhListeningState.playing ? ' is-playing' : '') + '" id="zhLsStageCard">'
      + '<div class="zh-ls-mochi-slot fsl-mascot-slot"><fiezel-mascot class="fsl-mascot zh-ls-mochi"></fiezel-mascot></div>'
      + '<div class="zh-ls-hero-controls">'
      + '<div class="zh-ls-ctx-pill">HSK ' + item.hsk + ' · ' + esc(item.ctx) + '</div>'
      + '<div class="zh-ls-audio-bar">'
      + '<button type="button" class="zh-ls-play-hero fz-plain' + (_zhListeningState.playing ? ' is-playing' : '') + '" onclick="FiezelMandarinUI.playZhListeningCurrent()"><svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">' + (_zhListeningState.playing ? '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>' : '<polygon points="6 4 20 12 6 20 6 4"/>') + '</svg><span>' + esc(playLabel) + '</span><span class="zh-ls-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>' + (_zhListeningState.replays > 0 ? '<small>' + _zhListeningState.replays + '×</small>' : '') + '</button>'
      + '<button type="button" class="zh-ls-speed-btn fz-plain" onclick="FiezelMandarinUI.cycleZhListeningRate()">' + (_zhListeningState.rate < 0.95 ? '0.88×' : '1.0×') + '</button>'
      + '</div>'
      + '</div>'
      + '</aside>'
      + '<div class="zh-ls-work-card">'
      + '<h3 class="zh-ls-question">' + esc(qPrompt) + '</h3>'
      + '<div class="zh-ls-opts-grid">' + optsHtml + '</div>'
      + fbHtml
      + '</div>'
      + '</div>'
      + '</div>';

    var existing = typeof document !== 'undefined' && document.querySelector('[data-testid="zh-tingli-studio"]');
    if (existing && existing.parentElement) {
      existing.outerHTML = html;
    } else if (typeof window.openModal === 'function') {
      window.openModal(html);
    }
    zhScanMochiStage();
  }

  function openListeningModal(initialHsk) {
    stopZhListeningAudio();
    _zhListeningState.hsk = Number(initialHsk) || 0;
    _zhListeningState.idx = 0;
    _zhListeningState.replays = 0;
    _zhListeningState.unlocked = false;
    _zhListeningState.picked = null;
    _zhListeningState.startedAt = Date.now();
    renderZhListeningModal();
  }

  function setZhListeningLevel(lv) {
    stopZhListeningAudio();
    _zhListeningState.hsk = Number(lv) || 0;
    _zhListeningState.idx = 0;
    _zhListeningState.replays = 0;
    _zhListeningState.unlocked = false;
    _zhListeningState.picked = null;
    _zhListeningState.startedAt = Date.now();
    renderZhListeningModal();
  }

  function cycleZhListeningRate() {
    _zhListeningState.rate = _zhListeningState.rate < 0.95 ? 1.0 : 0.88;
    if (_zhListeningState.activeAudio) {
      try { _zhListeningState.activeAudio.playbackRate = _zhListeningState.rate; } catch (_) {}
    }
    renderZhListeningModal();
  }

  function syncZhOptionsDomState() {
    if (typeof document === 'undefined') return;
    var stage = document.getElementById('zhLsStageCard');
    if (stage && stage.classList) stage.classList.toggle('is-playing', !!_zhListeningState.playing);
    var isAnswered = typeof _zhListeningState.picked === 'number';
    var isLocked = !_zhListeningState.unlocked || _zhListeningState.playing || isAnswered;
    var btns = document.querySelectorAll('.zh-ls-opt-btn');
    for (var i = 0; i < btns.length; i++) {
      btns[i].disabled = isLocked;
      if (isLocked) btns[i].setAttribute('aria-disabled', 'true');
      else btns[i].removeAttribute('aria-disabled');
    }
  }

  function playZhListeningCurrent() {
    if (_zhListeningState.playing) {
      stopZhListeningAudio();
      renderZhListeningModal();
      return;
    }
    var rows = zhFilteredBank(ZH_TINGLI_BANK, _zhListeningState.hsk);
    var item = rows[_zhListeningState.idx] || rows[0];
    if (!item) return;

    stopZhListeningAudio();
    var myToken = _zhListeningState.playToken;
    _zhListeningState.playing = true;
    _zhListeningState.replays += 1;
    renderZhListeningModal();

    var spoken = String(item.script || '').replace(/^[男女][:：]\s*/gm, '').replace(/\n+/g, '。 ');
    var pinyinLipScript = String(item.py || spoken);

    var finishPlayback = function () {
      if (_zhListeningState.playToken !== myToken) return;
      _zhListeningState.playing = false;
      _zhListeningState.unlocked = true;
      _zhListeningState.activeAudio = null;
      try {
        if (window.FiezelMochiCompanion && typeof window.FiezelMochiCompanion.stopSpeechSync === 'function') {
          window.FiezelMochiCompanion.stopSpeechSync();
        }
      } catch (_) {}
      renderZhListeningModal();
    };

    try {
      if (window.FiezelVoiceSay && typeof window.FiezelVoiceSay.say === 'function') {
        Promise.resolve(window.FiezelVoiceSay.say(spoken, { locale: 'zh-CN', speed: _zhListeningState.rate, suppressSubtitles: true }))
          .then(function () {
            // Re-anchor Mochi vowel sync with Pinyin if FiezelVoiceSay overwrite occurred
            finishPlayback();
          })
          .catch(function () { finishPlayback(); });
        try {
          if (window.FiezelMochiCompanion && typeof window.FiezelMochiCompanion.startSpeechSync === 'function') {
            window.FiezelMochiCompanion.startSpeechSync(pinyinLipScript, 'zh', 0, null, true);
          }
        } catch (_) {}
        return;
      }
    } catch (_) {}
    finishPlayback();
  }

  function answerZhListening(oi) {
    if (!_zhListeningState.unlocked || _zhListeningState.playing || typeof _zhListeningState.picked === 'number') return;
    stopZhListeningAudio();
    var rows = zhFilteredBank(ZH_TINGLI_BANK, _zhListeningState.hsk);
    var item = rows[_zhListeningState.idx] || rows[0];
    if (!item) return;
    _zhListeningState.picked = oi;
    var ok = (oi === item.ans);
    var ms = Math.max(800, Date.now() - (_zhListeningState.startedAt || Date.now()));
    var skillKey = 'zh_tingli_hsk' + (item.hsk || 1);
    recordZhVisualTelemetry(skillKey, ok, ok ? '' : 'ERR_ZH_LISTENING_CUE');
    try { if (typeof window.updateMastery === 'function') window.updateMastery('listening', skillKey, ok, ms); } catch (_) {}
    try { if (typeof window.bktRecord === 'function') window.bktRecord({ lessonSkill: skillKey, skill: skillKey }, ok, 1.0); } catch (_) {}
    try { if (typeof window.pawReact === 'function') window.pawReact(ok ? 'correct' : 'wrong'); } catch (_) {}
    renderZhListeningModal();
  }

  function nextZhListening() {
    stopZhListeningAudio();
    var rows = zhFilteredBank(ZH_TINGLI_BANK, _zhListeningState.hsk);
    _zhListeningState.idx = (_zhListeningState.idx + 1) % Math.max(1, rows.length);
    _zhListeningState.replays = 0;
    _zhListeningState.unlocked = false;
    _zhListeningState.picked = null;
    _zhListeningState.startedAt = Date.now();
    renderZhListeningModal();
  }

  function renderZhSpeakingModal() {
    var rows = zhFilteredBank(ZH_KOUYU_BANK, _zhSpeakingState.hsk);
    if (_zhSpeakingState.idx >= rows.length || _zhSpeakingState.idx < 0) _zhSpeakingState.idx = 0;
    var item = rows[_zhSpeakingState.idx];
    var pyOn = zhPinyinEnabled();
    var hasSr = typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);

    var fbHtml = '';
    if (_zhSpeakingState.passed !== null) {
      var ok = !!_zhSpeakingState.passed;
      fbHtml = '<div class="zh-ls-feedback ' + (ok ? 'is-ok' : 'is-err') + '">'
        + '<div class="zh-ls-fb-head">'
        + '<strong>' + (ok ? '✓ ' + esc(pickM('Clear Mandarin expression!', 'Cakupan kata kunci Mandarin tepat!', 'สื่อสารภาษาจีนได้ชัดเจน!')) : '↻ ' + esc(pickM('Try including the key words below', 'Coba sertakan kata kunci utama berikut', 'ลองออกเสียงคำสำคัญอีกครั้ง'))) + '</strong>'
        + '<button type="button" class="zh-ls-next-btn fz-plain" onclick="FiezelMandarinUI.nextZhSpeaking()">' + esc(pickM('Next Scenario →', 'Situasi Berikutnya →', 'สถานการณ์ถัดไป →')) + '</button>'
        + '</div>'
        + (_zhSpeakingState.transcript ? '<div class="zh-ls-transcript"><b>' + esc(pickM('Heard:', 'Terdengar:', 'ที่ได้ยิน:')) + '</b> ' + esc(_zhSpeakingState.transcript) + '</div>' : '')
        + '<p class="zh-ls-fb-why">' + esc(pickM('Target keywords: ', 'Kata kunci target: ', 'คำสำคัญ: ')) + item.keys.join(' · ') + '</p>'
        + '</div>';
    }

    var html = '<div class="zh-ls-studio-shell" data-testid="zh-kouyu-studio">'
      + buildZhLsTopbarHtml('speaking', _zhSpeakingState.hsk, _zhSpeakingState.idx, rows.length)
      + '<div class="zh-ls-studio-grid">'
      + '<aside class="zh-ls-stage-card' + (_zhSpeakingState.recording ? ' is-playing' : '') + '" id="zhKsStageCard">'
      + '<div class="zh-ls-mochi-slot fsl-mascot-slot"><fiezel-mascot class="fsl-mascot"></fiezel-mascot></div>'
      + '<div class="zh-ls-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>'
      + '<div class="zh-ls-ctx-pill">HSK ' + item.hsk + ' · ' + esc(item.tag) + '</div>'
      + '<div class="zh-ls-audio-bar">'
      + '<button type="button" class="zh-ls-play-hero is-soft fz-plain" onclick="FiezelMandarinUI.playZhSpeakingSample()"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg><span>' + esc(pickM('Listen to Native Model', 'Dengar Contoh Native', 'ฟังเสียงต้นฉบับ')) + '</span></button>'
      + '</div>'
      + '</aside>'
      + '<div class="zh-ls-work-card">'
      + '<div class="zh-ls-question-box">'
      + '<span class="zh-ls-kicker">' + esc(pickM('SPEAKING MISSION', 'MISI BICARA MANDARIN', 'ภารกิจฝึกพูดภาษาจีน')) + '</span>'
      + '<h3 class="zh-ls-question">' + esc(item.mission) + '</h3>'
      + '</div>'
      + '<div class="zh-ls-target-card">'
      + '<div class="zh-ls-target-hz">' + zhRenderTextWithOptionalRuby(item.hz) + '</div>'
      + (pyOn ? '<div class="zh-ls-target-py">' + esc(item.py) + '</div>' : '')
      + '<div class="zh-ls-target-tr">' + esc(item.tr) + '</div>'
      + '</div>'
      + '<div class="zh-ls-speak-actions">'
      + (hasSr ? '<button type="button" class="zh-ls-mic-btn fz-plain" onclick="FiezelMandarinUI.startZhSpeechRecognition()"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><line x1="12" y1="19" x2="12" y2="22"/></svg><span>' + esc(pickM('Start Speaking (zh-CN)', 'Mulai Bicara Mandarin', 'เริ่มพูดภาษาจีน')) + '</span></button>' : '')
      + '<button type="button" class="zh-ls-rec-btn fz-plain" onclick="FiezelMandarinUI.toggleZhSelfRecord()">' + esc(_zhSpeakingState.recording ? pickM('Stop Recording', 'Hentikan Rekaman', 'หยุดบันทึก') : pickM('Record & Self-Listen', 'Rekam & Dengar Ulang', 'บันทึกและฟังซ้ำ')) + '</button>'
      + '</div>'
      + '<div class="zh-ls-status-line">' + esc(_zhSpeakingState.status || pickM('Listen to the model above, then speak clearly in Mandarin.', 'Dengarkan contoh di kiri, lalu ucapkan kalimat Mandarin dengan jelas.', 'ฟังตัวอย่างด้านซ้ายแล้วลองพูดภาษาจีน')) + '</div>'
      + (_zhSpeakingState.audioUrl ? '<audio controls src="' + esc(_zhSpeakingState.audioUrl) + '" style="width:100%;height:38px;margin-top:4px;"></audio>' : '')
      + fbHtml
      + '</div>'
      + '</div>'
      + '</div>';

    var existing = typeof document !== 'undefined' && document.querySelector('[data-testid="zh-kouyu-studio"]');
    if (existing && existing.parentElement) {
      existing.outerHTML = html;
    } else if (typeof window.openModal === 'function') {
      window.openModal(html);
    }
    zhScanMochiStage();
  }

  function openSpeakingModal(initialHsk) {
    _zhSpeakingState.hsk = Number(initialHsk) || 0;
    _zhSpeakingState.idx = 0;
    _zhSpeakingState.status = '';
    _zhSpeakingState.transcript = '';
    _zhSpeakingState.passed = null;
    _zhSpeakingState.recording = false;
    _zhSpeakingState.audioUrl = '';
    _zhSpeakingState.startedAt = Date.now();
    renderZhSpeakingModal();
  }

  function setZhSpeakingLevel(lv) {
    _zhSpeakingState.hsk = Number(lv) || 0;
    _zhSpeakingState.idx = 0;
    _zhSpeakingState.status = '';
    _zhSpeakingState.transcript = '';
    _zhSpeakingState.passed = null;
    _zhSpeakingState.startedAt = Date.now();
    renderZhSpeakingModal();
  }

  function toggleZhStudioPinyin(mode) {
    var next = zhPinyinEnabled() ? '0' : '1';
    try { localStorage.setItem('fz_zh_pinyin', next); } catch (_) {}
    try { if (typeof FiezelMandarinPinyinEngine !== 'undefined' && FiezelMandarinPinyinEngine.applyDisplayPrefs) FiezelMandarinPinyinEngine.applyDisplayPrefs(); } catch (_) {}
    if (mode === 'listening') renderZhListeningModal();
    else renderZhSpeakingModal();
  }

  function playZhSpeakingSample() {
    var rows = zhFilteredBank(ZH_KOUYU_BANK, _zhSpeakingState.hsk);
    var item = rows[_zhSpeakingState.idx] || rows[0];
    if (!item) return;
    var stage = typeof document !== 'undefined' && document.getElementById('zhKsStageCard');
    if (stage && stage.classList) stage.classList.add('is-playing');
    playZhSpeech(item.hz);
    setTimeout(function () { if (stage && stage.classList) stage.classList.remove('is-playing'); }, 1800);
  }

  function startZhSpeechRecognition() {
    var SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SR) {
      _zhSpeakingState.status = pickM('Speech recognition is unavailable in this browser; use Record & Self-Listen.', 'Pengenalan ucapan tidak tersedia di peramban ini; gunakan Rekam & Dengar Ulang.', 'เบราว์เซอร์นี้ไม่รองรับการรู้จำเสียง');
      renderZhSpeakingModal();
      return;
    }
    var rows = zhFilteredBank(ZH_KOUYU_BANK, _zhSpeakingState.hsk);
    var item = rows[_zhSpeakingState.idx] || rows[0];
    _zhSpeakingState.recording = true;
    _zhSpeakingState.status = pickM('Listening to your Mandarin speech...', 'Mendengarkan ucapan Mandarinmu...', 'กำลังฟังเสียงพูดภาษาจีนของคุณ...');
    renderZhSpeakingModal();
    try {
      var rec = new SR();
      rec.lang = 'zh-CN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = function (ev) {
        var text = String((ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript) || '').trim();
        var hits = (item.keys || []).filter(function (k) { return text.indexOf(k) >= 0; }).length;
        var ok = hits >= Math.max(1, Math.ceil((item.keys || []).length * 0.5));
        _zhSpeakingState.recording = false;
        _zhSpeakingState.transcript = text;
        _zhSpeakingState.passed = ok;
        _zhSpeakingState.status = pickM('Response captured.', 'Respons berhasil ditangkap.', 'รับเสียงพูดเรียบร้อยแล้ว');
        var skillKey = 'zh_kouyu_hsk' + (item.hsk || 1);
        var ms = Math.max(900, Date.now() - (_zhSpeakingState.startedAt || Date.now()));
        recordZhVisualTelemetry(skillKey, ok, ok ? '' : 'ERR_ZH_SPEAKING_COVERAGE');
        try { if (typeof window.updateMastery === 'function') window.updateMastery('speaking', skillKey, ok, ms); } catch (_) {}
        try { if (typeof window.bktRecord === 'function') window.bktRecord({ lessonSkill: skillKey, skill: skillKey }, ok, 0.8); } catch (_) {}
        try { if (typeof window.pawReact === 'function') window.pawReact(ok ? 'correct' : 'wrong'); } catch (_) {}
        renderZhSpeakingModal();
      };
      rec.onerror = function (err) {
        _zhSpeakingState.recording = false;
        _zhSpeakingState.status = pickM('Microphone error: ', 'Kendala mikrofon: ', 'ไมโครโฟนขัดข้อง: ') + ((err && err.error) || 'unavailable');
        renderZhSpeakingModal();
      };
      rec.onend = function () {
        if (_zhSpeakingState.recording) {
          _zhSpeakingState.recording = false;
          renderZhSpeakingModal();
        }
      };
      rec.start();
    } catch (_) {
      _zhSpeakingState.recording = false;
      renderZhSpeakingModal();
    }
  }

  async function toggleZhSelfRecord() {
    if (_zhSpeakingState.recording && _zhMediaRecorder) {
      try { _zhMediaRecorder.stop(); } catch (_) {}
      _zhSpeakingState.recording = false;
      renderZhSpeakingModal();
      return;
    }
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no_mic');
      var stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      _zhAudioChunks = [];
      _zhMediaRecorder = new MediaRecorder(stream);
      _zhMediaRecorder.ondataavailable = function (e) { if (e.data && e.data.size > 0) _zhAudioChunks.push(e.data); };
      _zhMediaRecorder.onstop = function () {
        try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
        var blob = new Blob(_zhAudioChunks, { type: 'audio/webm' });
        _zhSpeakingState.audioUrl = URL.createObjectURL(blob);
        _zhSpeakingState.recording = false;
        _zhSpeakingState.status = pickM('Recording ready — compare your tones with the native model.', 'Rekaman siap — bandingkan kontur nadamu dengan contoh native.', 'บันทึกเสร็จแล้ว ลองเทียบเสียงกับต้นฉบับ');
        renderZhSpeakingModal();
      };
      _zhMediaRecorder.start();
      _zhSpeakingState.recording = true;
      _zhSpeakingState.status = pickM('Recording... tap Stop when finished.', 'Merekam suara... ketuk Hentikan setelah selesai.', 'กำลังบันทึกเสียง...');
      renderZhSpeakingModal();
    } catch (_) {
      _zhSpeakingState.recording = false;
      _zhSpeakingState.status = pickM('Microphone access is unavailable on this device.', 'Akses mikrofon belum tersedia pada perangkat ini.', 'ไม่สามารถเข้าถึงไมโครโฟนได้');
      renderZhSpeakingModal();
    }
  }

  function nextZhSpeaking() {
    var rows = zhFilteredBank(ZH_KOUYU_BANK, _zhSpeakingState.hsk);
    _zhSpeakingState.idx = (_zhSpeakingState.idx + 1) % Math.max(1, rows.length);
    _zhSpeakingState.status = '';
    _zhSpeakingState.transcript = '';
    _zhSpeakingState.passed = null;
    _zhSpeakingState.audioUrl = '';
    _zhSpeakingState.startedAt = Date.now();
    renderZhSpeakingModal();
  }

  // =========================================================================
  // --- 9. RENDER LAUNCH CARDS DI DASHBOARD MANDARIN ---
  // =========================================================================
  function renderLatihanCards() {
    var cards = [
      {
        cls: 'zh-listening-card',
        glyph: '听',
        action: "FiezelMandarinUI.openListeningModal()",
        title: mt('mandarin.card-listening-title', 'Tīnglì (Listening)'),
        note: mt('mandarin.card-listening-note', '听力 · HSK 1–6 audio studio')
      },
      {
        cls: 'zh-speaking-card',
        glyph: '说',
        action: "FiezelMandarinUI.openSpeakingModal()",
        title: mt('mandarin.card-speaking-title', 'Kǒuyǔ (Speaking)'),
        note: mt('mandarin.card-speaking-note', '口语 · HSK 1–6 speaking studio')
      },
      {
        cls: 'zh-tone-card',
        glyph: '调',
        action: "FiezelMandarinUI.openPinyinModal()",
        title: mt('mandarin.card-pinyin-title', 'Pīnyīn (Tones)'),
        note: mt('mandarin.card-pinyin-note', '声调 · 4 tones & contours')
      },
      {
        cls: 'zh-stroke-card',
        glyph: '画',
        action: "FiezelMandarinUI.openStrokeModal()",
        title: mt('mandarin.card-stroke-title', 'Bǐhuà (Strokes)'),
        note: mt('mandarin.card-stroke-note', '笔画 · Hanzi strokes')
      },
      {
        cls: 'zh-sandhi-card',
        glyph: '变',
        action: "FiezelMandarinUI.openSandhiModal()",
        title: mt('mandarin.card-sandhi-title', 'Biàndiào (Tone Sandhi)'),
        note: mt('mandarin.card-sandhi-note', '变调 · tone change rules')
      },
      {
        cls: 'zh-cando-card',
        glyph: '景',
        action: "FiezelMandarinUI.openCanDoModal()",
        title: mt('mandarin.card-cando-title', 'Shíjǐng (Can-Do)'),
        note: mt('mandarin.card-cando-note', '实景 · 24 speaking situations')
      },
      {
        cls: 'zh-vocab-card',
        glyph: '词',
        action: "go('vocab')",
        title: mt('mandarin.card-vocab-title', 'Shēngcí (Vocabulary)'),
        note: mt('mandarin.card-vocab-note', '生词 · 2,194 words')
      },
      {
        cls: 'zh-grammar-card',
        glyph: '法',
        action: "go('grammar')",
        title: mt('mandarin.card-grammar-title', 'Yǔfǎ (Grammar)'),
        note: mt('mandarin.card-grammar-note', '语法 · 192 SVO patterns')
      },
      {
        cls: 'zh-mochi-card',
        glyph: '伴',
        action: "go('chat')",
        title: mt('mandarin.card-mochi-title', 'Xiao Mochi (Speaking)'),
        note: mt('mandarin.card-mochi-note', '小麻薯 · Speaking Partner')
      },
      {
        cls: 'zh-reading-card',
        glyph: '读',
        action: "go('reading')",
        title: mt('mandarin.card-reading-title', 'Yuèdú (Reading)'),
        note: mt('mandarin.card-reading-note', '阅读 · reading comprehension')
      },
      {
        cls: 'zh-writing-card',
        glyph: '写',
        action: "go('writing')",
        title: mt('mandarin.card-writing-title', 'Xiězì (Writing)'),
        note: mt('mandarin.card-writing-note', '汉字 · character writing')
      },
      {
        cls: 'zh-library-card',
        glyph: '馆',
        action: "go('library')",
        title: mt('mandarin.card-library-title', 'Túshūguǎn (Library)'),
        note: mt('mandarin.card-library-note', '图书 · reading library')
      }
    ];

    return cards.map(function (c) {
      return '<button type="button" class="launch-card ' + c.cls + '" onclick="' + c.action + '" aria-label="' + esc(c.title) + '">'
        + '<span class="launch-icon zh-glyph" aria-hidden="true">' + c.glyph + '</span>'
        + '<span><small>' + esc(c.note) + '</small><b>' + esc(c.title) + '</b></span>'
        + '<i data-lucide="arrow-up-right"></i>'
        + '</button>';
    }).join('');
  }

  // =========================================================================
  // --- 10. PEMILIH KURSUS 3 BAHASA (MINIMALIS: BENDERA SVG + NAMA BAHASA) ---
  // =========================================================================
  function courseFlagSvg(courseId) {
    if (courseId === 'zh') {
      return '<svg class="fz-course-flag-svg" viewBox="0 0 80 60" width="86" height="64" aria-hidden="true" focusable="false">'
        + '<g transform="rotate(-12 40 30)">'
        + '<path d="M6 12C24 4 48 20 74 10V48C48 58 24 42 6 50Z" fill="#D92D20"/>'
        + '<path d="M24 19.5L26.3 26.4L33.5 26.4L27.7 30.6L29.9 37.5L24 33.3L18.1 37.5L20.3 30.6L14.5 26.4L21.7 26.4Z" fill="#FFFFFF"/>'
        + '<circle cx="39" cy="19.5" r="2.6" fill="#FFFFFF"/>'
        + '<circle cx="44" cy="24.5" r="2.6" fill="#FFFFFF"/>'
        + '<circle cx="44" cy="31.5" r="2.6" fill="#FFFFFF"/>'
        + '<circle cx="39" cy="36.5" r="2.6" fill="#FFFFFF"/>'
        + '</g>'
        + '</svg>';
    }
    if (courseId === 'ja') {
      return '<svg class="fz-course-flag-svg" viewBox="0 0 80 60" width="86" height="64" aria-hidden="true" focusable="false">'
        + '<g transform="rotate(-12 40 30)">'
        + '<path d="M6 12C24 4 48 20 74 10V48C48 58 24 42 6 50Z" fill="#D47488" fill-opacity="0.42"/>'
        + '<circle cx="40" cy="30" r="13.5" fill="#BE123C"/>'
        + '</g>'
        + '</svg>';
    }
    return '<svg class="fz-course-flag-svg" viewBox="0 0 80 60" width="86" height="64" aria-hidden="true" focusable="false">'
      + '<g transform="rotate(-12 40 30)">'
      + '<defs><clipPath id="fzCourseFlagEnClip"><path d="M6 12C24 4 48 20 74 10V48C48 58 24 42 6 50Z"/></clipPath></defs>'
      + '<g clip-path="url(#fzCourseFlagEnClip)">'
      + '<rect x="4" y="4" width="72" height="52" fill="#1D4ED8"/>'
      + '<polygon points="4,2 14,2 76,50 76,58 66,58 4,10" fill="#FFFFFF"/>'
      + '<polygon points="76,2 66,2 4,50 4,58 14,58 76,10" fill="#FFFFFF"/>'
      + '<rect x="33" y="4" width="14" height="52" fill="#FFFFFF"/>'
      + '<rect x="4" y="23" width="72" height="14" fill="#FFFFFF"/>'
      + '<rect x="36" y="4" width="8" height="52" fill="#DC2626"/>'
      + '<rect x="4" y="26" width="72" height="8" fill="#DC2626"/>'
      + '</g>'
      + '</g>'
      + '</svg>';
  }

  function openCoursePickerModal() {
    var cur = (typeof window.activeTargetLang === 'function') ? window.activeTargetLang() : 'en';

    var courses = [
      { id: 'en', name: mt('bahasa.en', 'English') },
      { id: 'ja', name: mt('bahasa.ja', 'Japanese') },
      { id: 'zh', name: mt('bahasa.zh', 'Mandarin') }
    ];

    var checkSvg = '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.3 6.6 11.4 12.6 4.8"/></svg>';
    var closeSvg = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';

    var listHtml = courses.map(function (c) {
      var isAct = (c.id === cur);
      return '<button type="button" class="fz-course-option-card' + (isAct ? ' active is-active' : '') + '" data-course-id="' + c.id + '" role="option" aria-selected="' + (isAct ? 'true' : 'false') + '" onclick="FiezelMandarinUI.switchCourse(\'' + c.id + '\')">'
        + '<span class="fz-course-opt-main">'
        + '<span class="fz-course-opt-flag">' + courseFlagSvg(c.id) + '</span>'
        + '<span class="fz-course-opt-name">' + esc(c.name) + '</span>'
        + '</span>'
        + '<span class="fz-course-opt-check" aria-hidden="true">' + (isAct ? checkSvg : '') + '</span>'
        + '</button>';
    }).join('');

    var html = '<div class="fz-course-picker-sheet" role="listbox" aria-label="' + esc(mt('bahasa.judul', 'Course language')) + '">'
      + '<div class="fz-course-picker-head">'
      + '<h2 class="fz-course-picker-title">' + esc(mt('bahasa.judul', 'Course language')) + '</h2>'
      + '<button type="button" class="fz-course-picker-close" onclick="closeModal()" aria-label="' + esc(mt('common.tutup', 'Close')) + '">' + closeSvg + '</button>'
      + '</div>'
      + '<div class="fz-course-picker-list">' + listHtml + '</div>'
      + '</div>';

    if (typeof window.openModal === 'function') window.openModal(html);
  }

  async function switchCourse(nextCourse) {
    if (typeof window.closeModal === 'function') window.closeModal();
    if (typeof window.setTargetLangPreference === 'function') {
      await window.setTargetLangPreference(nextCourse);
    } else {
      localStorage.setItem('fz_target_course', nextCourse);
    }
    if (typeof window.render === 'function') window.render();
  }

  return {
    togglesMarkup: togglesMarkup,
    togglePinyin: togglePinyin,
    openPinyinModal: openPinyinModal,
    setPinyinLabState: setPinyinLabState,
    selectPinyinTone: selectPinyinTone,
    answerPinyinQuiz: answerPinyinQuiz,
    openStrokeModal: openStrokeModal,
    switchStrokeTab: switchStrokeTab,
    setForgeState: setForgeState,
    answerForgeQuiz: answerForgeQuiz,
    openSandhiModal: openSandhiModal,
    setSandhiLabState: setSandhiLabState,
    playSandhiDemo: playSandhiDemo,
    openCanDoModal: openCanDoModal,
    openListeningModal: openListeningModal,
    closeZhStudioModal: closeZhStudioModal,
    stopZhListeningAudio: stopZhListeningAudio,
    setZhListeningLevel: setZhListeningLevel,
    cycleZhListeningRate: cycleZhListeningRate,
    playZhListeningCurrent: playZhListeningCurrent,
    answerZhListening: answerZhListening,
    nextZhListening: nextZhListening,
    openSpeakingModal: openSpeakingModal,
    setZhSpeakingLevel: setZhSpeakingLevel,
    toggleZhStudioPinyin: toggleZhStudioPinyin,
    playZhSpeakingSample: playZhSpeakingSample,
    startZhSpeechRecognition: startZhSpeechRecognition,
    toggleZhSelfRecord: toggleZhSelfRecord,
    nextZhSpeaking: nextZhSpeaking,
    openHskVocabModal: openHskVocabModal,
    filterVocabByLevel: filterVocabByLevel,
    filterVocab: filterVocab,
    openGrammarModal: openGrammarModal,
    setSvoWidgetState: setSvoWidgetState,
    renderLatihanCards: renderLatihanCards,
    openCoursePickerModal: openCoursePickerModal,
    openCourseModal: openCoursePickerModal,
    switchCourse: switchCourse,
    playToneAudio: playToneAudio,
    openLessonPlayer: openLessonPlayer,
    setLessonStep: setLessonStep,
    submitQuizAnswer: submitQuizAnswer,
    openCurriculumMapModal: openCurriculumMapModal,
    setCurriculumMapLevel: setCurriculumMapLevel
  };
});
