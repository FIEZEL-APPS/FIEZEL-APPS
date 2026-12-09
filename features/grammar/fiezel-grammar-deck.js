/**
 * FIEZEL Interactive Grammar Deck & Rule Formatter
 * Extracted from app.js (Phase 1 Modularization) to isolate the interactive
 * slide-card carousel, quick-formula grid, equation chip visualizer, and
 * delegation handlers while keeping global compatibility shims.
 */
(function (root) {
  'use strict';

  function _esc(v) {
    if (typeof root.esc === 'function') return root.esc(v);
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function _t(key, fallback) {
    try {
      if (root.FiezelI18n && typeof root.FiezelI18n.t === 'function') {
        return root.FiezelI18n.t(key, fallback);
      }
    } catch (_) {}
    return fallback;
  }

  function formatMemoryTipForDisplay(txt) {
    if (!txt) return '';
    let s = String(txt).trim();
    s = s.replace(/\u{1F4A1}\s*/gu, '');
    s = s.replace(/\u27A1\uFE0F?/gu, '\u2192');
    s = s.replace(/\b(Trik cepat|Tips cepat|Tips|Trik ingat|Catatan):/gi, '<strong>$1:</strong>');
    s = s.replace(/\[\[(.*?)\]\]/g, '<small class="muted" style="display:block;margin-top:8px;margin-bottom:2px;font-size:0.85em;line-height:1.2">$1</small>');
    return `<span>${s}</span>`;
  }

  function formatRuleForDisplay(txt) {
    if (!txt) return '';
    let s = String(txt);
    s = s.replace(/&lt;br\s*\/?&gt;/gi, '<br>');
    s = s.replace(/&lt;b&gt;/gi, '<b>').replace(/&lt;\/b&gt;/gi, '</b>');
    s = s.replace(/&lt;strong&gt;/gi, '<strong>').replace(/&lt;\/strong&gt;/gi, '</strong>');
    s = s.replace(/&lt;i&gt;/gi, '<i>').replace(/&lt;\/i&gt;/gi, '</i>');
    s = s.replace(/&lt;em&gt;/gi, '<em>').replace(/&lt;\/em&gt;/gi, '</em>');
    s = s.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\u{1F4A1}/gu, '<i data-lucide="zap" style="width:14px;height:14px;display:inline-block;vertical-align:-2px;color:#D97706"></i>');
    s = s.replace(/\u27A1\uFE0F?/gu, '\u2192');
    s = s.replace(/\s*[—–]\s*/g, ', ');
    return s;
  }

  function parseGrammarRuleDeck(rawTxt) {
    if (!rawTxt) return null;
    let s = String(rawTxt);
    s = s.replace(/&lt;br\s*\/?&gt;|<br\s*\/?>/gi, '\n');
    s = s.replace(/&lt;(?:b|strong)&gt;|<(?:b|strong)>/gi, '\u0001BO\u0002')
         .replace(/&lt;\/(?:b|strong)&gt;|<\/(?:b|strong)>/gi, '\u0001BC\u0002');
    s = s.replace(/&lt;(?:i|em)&gt;|<(?:i|em)>/gi, '\u0001IO\u0002')
         .replace(/&lt;\/(?:i|em)&gt;|<\/(?:i|em)>/gi, '\u0001IC\u0002');
    s = s.replace(/\*\*(.*?)\*\*/g, '\u0001BO\u0002$1\u0001BC\u0002');
    s = s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&rarr;/g, '\u2192').replace(/&amp;/g, '&');
    s = s.replace(/[\u{1F4A1}\u274C\u2705]/gu, '').replace(/\u27A1\uFE0F?/gu, '\u2192').replace(/\s*[—–]\s*/g, ', ');
    const stripMarks = x => String(x || '').replace(/\u0001(?:BO|BC|IO|IC)\u0002/g, '').trim();

    const lines = s.split(/\n+/).map(l => l.trim()).filter(Boolean);
    const rumusIdx = lines.findIndex(l => /^(?:RUMUS\s+KILAT|QUICK\s+FORMULA|สูตรลัด)\s*:?$/i.test(stripMarks(l)));
    let preLines = rumusIdx >= 0 ? lines.slice(0, rumusIdx) : lines.slice();
    const postLines = rumusIdx >= 0 ? lines.slice(rumusIdx + 1) : [];

    const formulas = postLines.map(line => {
      const clean = line.replace(/^(?:\d+[.)]|•|-)\s*/, '').trim();
      const arrowMatch = clean.match(/^(.+?)\s*(?:\u2192|->)\s*(.+)$/);
      if (arrowMatch) return { when: arrowMatch[1].trim(), use: arrowMatch[2].trim() };
      return { when: '', use: clean };
    }).filter(f => stripMarks(f.use).length > 0);

    let headline = '';
    if (preLines.length >= 2 && /:\s*$/.test(stripMarks(preLines[0])) && stripMarks(preLines[0]).length <= 72) {
      headline = stripMarks(preLines[0]).replace(/:\s*$/, '').trim();
      preLines = preLines.slice(1);
    }

    if (preLines.length === 1 && stripMarks(preLines[0]).length > 135 && !/\s\+\s/.test(preLines[0])) {
      const rawParts = preLines[0].split(/(?<=[.!?])\s+(?=(?:\u0001[A-Z]+\u0002)*[A-ZÀ-Ü\u201C"0-9])/);
      if (rawParts.length >= 2) {
        const merged = [];
        for (const p of rawParts) {
          if (/^(?:\u0001[A-Z]+\u0002)*(?:Contoh|Example|ตัวอย่าง)\b/i.test(p.trim()) && merged.length) {
            merged[merged.length - 1] += ' ' + p.trim();
          } else {
            merged.push(p.trim());
          }
        }
        preLines = merged;
      }
    }

    const cards = preLines.map(line => {
      let cur = line.replace(/^(?:\d+[.)]|•|-)\s*/, '').trim();
      const exParts = [];
      const tailEx = cur.match(/\s*(?:Contoh(?:nya)?|Example(?:s)?|ตัวอย่าง(?:เช่น)?)\s*:\s*(.+)$/i);
      if (tailEx) {
        exParts.push(tailEx[1].trim().replace(/[.]+$/, ''));
        cur = cur.slice(0, tailEx.index).trim();
      }
      cur = cur.replace(/\s*\((?:contoh|example|ตัวอย่าง)\s*:\s*([^)]+)\)/gi, (_, inner) => {
        if (inner && inner.trim()) exParts.push(inner.trim());
        return '';
      }).replace(/\s+\./g, '.').trim();

      let title = '';
      let body = cur;
      const colonIdx = cur.indexOf(':');
      if (colonIdx > 2) {
        const candTitle = stripMarks(cur.slice(0, colonIdx));
        const rest = cur.slice(colonIdx + 1).trim();
        if (candTitle.length <= 64 && stripMarks(rest).length >= 5) {
          title = candTitle.replace(/^Kalau\s+/i, '');
          title = title.charAt(0).toUpperCase() + title.slice(1);
          body = rest;
        }
      }
      return { title, body, example: exParts.join(' \u2022 ') };
    }).filter(c => stripMarks(c.body).length > 0 || stripMarks(c.example).length > 0);

    let equation = null;
    if (!formulas.length && cards.length === 1 && !cards[0].title) {
      const plain = stripMarks(cards[0].body);
      if (/\s\+\s/.test(plain) && plain.split(/\s\+\s/).length >= 2 && plain.length <= 170) {
        let mainEq = plain;
        let eqNote = '';
        const noteM = mainEq.match(/\s*\(([^)]{10,})\)\s*[.]*$/);
        if (noteM) {
          eqNote = noteM[1].trim();
          mainEq = mainEq.slice(0, noteM.index).trim();
        }
        const tokens = mainEq.split(/\s*(\+|\u2194|=|\/)\s*/).map(t => t.trim()).filter(Boolean);
        if (tokens.length >= 3) {
          equation = { tokens, note: eqNote, example: cards[0].example };
        }
      }
    }
    return { headline, formulas, cards, equation };
  }

  function renderDeckRichChunk(chunk) {
    let out = _esc(String(chunk || ''));
    out = out.replace(/\u0001BO\u0002/g, '<strong>').replace(/\u0001BC\u0002/g, '</strong>')
             .replace(/\u0001IO\u0002/g, '<em>').replace(/\u0001IC\u0002/g, '</em>');
    out = out.replace(/(^|[\s(])(?:\u201C([^"\u201D]{1,28})\u201D|"([^"]{1,28})")/g, (m, pre, q1, q2) => {
      const val = q1 || q2 || '';
      if (!val || /<\/?(?:strong|em)>/.test(val)) return m;
      return `${pre}<code class="fz-gdeck-chip">${val}</code>`;
    });
    return out;
  }

  function renderStructuredGrammarDeck(rawTxt, opts = {}) {
    const parsed = parseGrammarRuleDeck(rawTxt);
    if (!parsed) return '';
    const themeCls = opts.theme === 'dark' ? ' is-dark' : '';
    const lblQuick = _esc(_t('grammar.tab-quick-formula', 'Quick Formula'));
    const lblSlides = _esc(_t('grammar.tab-examples', 'Example Cards'));
    const lblEx = _esc(_t('grammar.example-tag', 'Example'));

    if (parsed.equation) {
      const chipsHtml = parsed.equation.tokens.map(tok => (
        /^(\+|\u2194|=|\/)$/.test(tok)
          ? `<span class="fz-gdeck-op">${_esc(tok)}</span>`
          : `<span class="fz-gdeck-token">${_esc(tok)}</span>`
      )).join('');
      return `<div class="fz-gdeck${themeCls}"><div class="fz-gdeck-eq">${chipsHtml}</div>${parsed.equation.note ? `<p class="fz-gdeck-note">${_esc(parsed.equation.note)}</p>` : ''}${parsed.equation.example ? `<div class="fz-gdeck-ex"><span class="fz-gdeck-ex-tag">${lblEx}</span><span class="fz-gdeck-ex-body">${renderDeckRichChunk(parsed.equation.example)}</span></div>` : ''}</div>`;
    }

    const hasFormulas = parsed.formulas.length > 0;
    const hasSlides = parsed.cards.length > 0;
    const multiSlides = parsed.cards.length > 1;
    const dualMode = hasFormulas && hasSlides;

    const formulasHtml = hasFormulas ? `<div class="fz-gdeck-pane${dualMode ? ' is-active' : ''}" data-gdeck-pane="formula"><div class="fz-gdeck-fgrid">${parsed.formulas.map(f => (
      f.when
        ? `<div class="fz-gdeck-frow"><span class="fz-gdeck-fwhen">${renderDeckRichChunk(f.when)}</span><div class="fz-gdeck-fuse"><i data-lucide="arrow-right"></i><span>${renderDeckRichChunk(f.use)}</span></div></div>`
        : `<div class="fz-gdeck-frow is-note"><div class="fz-gdeck-fuse"><span>${renderDeckRichChunk(f.use)}</span></div></div>`
    )).join('')}</div></div>` : '';

    let slidesHtml = '';
    if (hasSlides) {
      if (!multiSlides && !dualMode) {
        const c = parsed.cards[0];
        return `<div class="fz-gdeck${themeCls}"><div class="fz-gdeck-single">${c.title ? `<div class="fz-gdeck-ctitle">${_esc(c.title)}</div>` : ''}${c.body ? `<p class="fz-gdeck-cbody">${renderDeckRichChunk(c.body)}</p>` : ''}${c.example ? `<div class="fz-gdeck-ex"><span class="fz-gdeck-ex-tag">${lblEx}</span><span class="fz-gdeck-ex-body">${renderDeckRichChunk(c.example)}</span></div>` : ''}</div></div>`;
      }
      const total = parsed.cards.length;
      const cardsMarkup = parsed.cards.map((c, idx) => `<article class="fz-gdeck-slide" data-slide-idx="${idx}"><div class="fz-gdeck-shead">${total > 1 ? `<span class="fz-gdeck-scount">${idx + 1}/${total}</span>` : ''}${c.title ? `<strong class="fz-gdeck-ctitle">${_esc(c.title)}</strong>` : ''}</div>${c.body ? `<p class="fz-gdeck-cbody">${renderDeckRichChunk(c.body)}</p>` : ''}${c.example ? `<div class="fz-gdeck-ex"><span class="fz-gdeck-ex-tag">${lblEx}</span><span class="fz-gdeck-ex-body">${renderDeckRichChunk(c.example)}</span></div>` : ''}</article>`).join('');
      const navMarkup = total > 1 ? `<div class="fz-gdeck-nav"><button type="button" class="fz-gdeck-arrow" data-gdeck-dir="-1" aria-label="Previous" disabled><i data-lucide="chevron-left"></i></button><div class="fz-gdeck-dots">${parsed.cards.map((_, idx) => `<button type="button" class="fz-gdeck-dot${idx === 0 ? ' is-active' : ''}" data-gdeck-goto="${idx}" aria-label="Slide ${idx + 1}"></button>`).join('')}</div><button type="button" class="fz-gdeck-arrow" data-gdeck-dir="1" aria-label="Next"><i data-lucide="chevron-right"></i></button></div>` : '';
      slidesHtml = `<div class="fz-gdeck-pane${!dualMode ? ' is-active' : ''}" data-gdeck-pane="slides">${parsed.headline ? `<div class="fz-gdeck-headline">${_esc(parsed.headline)}</div>` : ''}<div class="fz-gdeck-track">${cardsMarkup}</div>${navMarkup}</div>`;
    }

    const tabsHtml = dualMode ? `<div class="fz-gdeck-tabs" role="tablist"><button type="button" role="tab" aria-selected="true" class="fz-gdeck-tab is-active" data-gdeck-tab="formula"><i data-lucide="zap"></i><span>${lblQuick}</span></button><button type="button" role="tab" aria-selected="false" class="fz-gdeck-tab" data-gdeck-tab="slides"><i data-lucide="layers"></i><span>${lblSlides} (${parsed.cards.length})</span></button></div>` : '';

    return `<div class="fz-gdeck${themeCls}">${tabsHtml}${formulasHtml}${slidesHtml}</div>`;
  }

  (function bindGrammarDeckDelegation() {
    if (typeof document === 'undefined' || typeof document.addEventListener !== 'function' || root.__fzGrammarDeckBound) return;
    root.__fzGrammarDeckBound = true;
    const syncCarouselUi = (pane) => {
      const track = pane?.querySelector('.fz-gdeck-track');
      if (!track) return;
      const slides = [...track.querySelectorAll('.fz-gdeck-slide')];
      if (slides.length <= 1) return;
      const w = track.clientWidth || 1;
      const idx = Math.max(0, Math.min(slides.length - 1, Math.round(track.scrollLeft / w)));
      pane.querySelectorAll('.fz-gdeck-dot').forEach((d, i) => d.classList.toggle('is-active', i === idx));
      const prev = pane.querySelector('[data-gdeck-dir="-1"]');
      const next = pane.querySelector('[data-gdeck-dir="1"]');
      if (prev) prev.disabled = idx <= 0;
      if (next) next.disabled = idx >= slides.length - 1;
    };
    document.addEventListener('click', (e) => {
      const tabBtn = e.target.closest?.('[data-gdeck-tab]');
      if (tabBtn) {
        e.stopPropagation();
        const deck = tabBtn.closest('.fz-gdeck');
        if (!deck) return;
        const target = tabBtn.getAttribute('data-gdeck-tab');
        deck.querySelectorAll('[data-gdeck-tab]').forEach(b => {
          const on = b.getAttribute('data-gdeck-tab') === target;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        deck.querySelectorAll('[data-gdeck-pane]').forEach(p => {
          p.classList.toggle('is-active', p.getAttribute('data-gdeck-pane') === target);
        });
        return;
      }
      const dirBtn = e.target.closest?.('[data-gdeck-dir]');
      if (dirBtn) {
        e.stopPropagation();
        const pane = dirBtn.closest('[data-gdeck-pane]');
        const track = pane?.querySelector('.fz-gdeck-track');
        if (!track) return;
        const slides = [...track.querySelectorAll('.fz-gdeck-slide')];
        const w = track.clientWidth || 1;
        const cur = Math.round(track.scrollLeft / w);
        const nextIdx = Math.max(0, Math.min(slides.length - 1, cur + Number(dirBtn.getAttribute('data-gdeck-dir') || 0)));
        track.scrollTo({ left: nextIdx * w, behavior: 'smooth' });
        setTimeout(() => syncCarouselUi(pane), 220);
        return;
      }
      const dotBtn = e.target.closest?.('[data-gdeck-goto]');
      if (dotBtn) {
        e.stopPropagation();
        const pane = dotBtn.closest('[data-gdeck-pane]');
        const track = pane?.querySelector('.fz-gdeck-track');
        if (!track) return;
        const nextIdx = Number(dotBtn.getAttribute('data-gdeck-goto') || 0);
        track.scrollTo({ left: nextIdx * (track.clientWidth || 1), behavior: 'smooth' });
        setTimeout(() => syncCarouselUi(pane), 220);
      }
    });
    document.addEventListener('scroll', (e) => {
      if (e.target?.classList?.contains?.('fz-gdeck-track')) {
        syncCarouselUi(e.target.closest('[data-gdeck-pane]'));
      }
    }, true);
  }());

  const api = {
    formatMemoryTipForDisplay,
    formatRuleForDisplay,
    parseGrammarRuleDeck,
    renderDeckRichChunk,
    renderStructuredGrammarDeck
  };

  root.FiezelGrammarDeck = api;
  root.formatMemoryTipForDisplay = formatMemoryTipForDisplay;
  root.formatRuleForDisplay = formatRuleForDisplay;
  root.parseGrammarRuleDeck = parseGrammarRuleDeck;
  root.renderDeckRichChunk = renderDeckRichChunk;
  root.renderStructuredGrammarDeck = renderStructuredGrammarDeck;
})(typeof self !== 'undefined' ? self : globalThis);
