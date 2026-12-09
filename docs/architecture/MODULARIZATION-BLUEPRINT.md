# FIEZEL Modularization Blueprint (Phase 1 Completed & Phases 2–4 Roadmap)

> Established in build `m025-834` to progressively decompose legacy monoliths (`app.js` and `style.css`) into domain-isolated modules without breaking backward-compatible `window.*` callers, Service Worker precaching, or VM-based CI unit gates.

## 1. Current Baseline Metrics (After Phase 1)

| Artifact | Before Phase 1 | After Phase 1 (`m025-834`) | Delta | Enforced Ceiling (`tests/modular-architecture-guard-test.js`) |
| --- | ---: | ---: | ---: | ---: |
| `app.js` | 28,403 lines | 24,995 lines | -3,408 lines (-12.0%) | `<= 25,500` lines |
| `style.css` | 14,335 lines | 13,127 lines | -1,208 lines (-8.4%) | `<= 13,500` lines |
| `features/grammar/fiezel-grammar-deck.js` | (embedded in `app.js`) | 282 lines | Extracted | Required + precached |
| `features/social/fiezel-social-ui.js` | (embedded in `app.js`) | 3,397 lines | Extracted | Required + precached |
| `features/japanese/story-reader.css` | (embedded in `style.css`) | 1,211 lines | Extracted | Required + precached |

## 2. Phase 1 Architecture & Bridge Pattern (`self.__fzAppBridge`)

Legacy scripts loaded via `<script defer>` share globals cleanly, while isolated VM test harnesses sometimes evaluate only `app.js` or a subset of `features/**/*.js`. Every extracted JS module obeys four invariants:

1. **Dedicated App Bridge (`self.__fzAppBridge` at `app.js:24566`)**:
   - Exposes live state getters/setters (`getState()`, `getModalOpen()`, `getCachedOwnerMessages()`, `getOwnerMessagesUnreadCount()`, `getFallbackLearnerName()`, `getSocialProfileCache()`, `setSocialProfileCache()`, `getSocialRequestCount()`, `setSocialRequestCount()`, `getUniversalLeaderboardLastSyncAt()`, `setUniversalLeaderboardLastSyncAt()`) plus domain helper forwarders (`$`, `esc`, `t`, `card`, `shell`, `save`, `go`, `render`, `openModal`, `closeModal`, `showToast`, etc.).
   - Prevents brittle duplicate copies of mutable module-level `let` variables across file boundaries.
2. **Safe Standalone Call-Site Guards in `app.js`**:
   - External call sites in `app.js` into extracted UI modules use `typeof fn === 'function'` guards (e.g. `socialHomeMarkup`, `studentRegistrationMarkup`, `refreshNotifBadge`, `notifTimeLabel`, `onlineView`, `updateTopbarClassState`, `learnerClassCode`) or delegating fallbacks (`FiezelGrammarDeck`), ensuring single-file VM unit tests on `app.js` never throw `ReferenceError`.
3. **Global Compatibility Exports**:
   - Interactive HTML markup rendered via `innerHTML` uses inline `onclick="..."` handlers. `features/social/fiezel-social-ui.js` exports `root.FiezelSocialUi` and mirrors all 152 top-level handlers onto `root.*` (`window`/`self`).
4. **Precache & Non-Blocking Shell CSS Rules (`AGENTS.md` §0-C)**:
   - Extracted stylesheets (`features/japanese/story-reader.css`) MUST load in `index.html` using `media="print" data-fz-shell-css onload="this.onload=null;this.media='all';this.dataset.fzShellReady='1'"` (with `<noscript>` fallback) AND be listed in `sw.js` `ASSETS`.

## 3. Extraction Checklist for Future Agents (Phases 2–4)

Never create a wrapper CSS/JS "patch file" (`*-patch.css`, `fiezel-3.css`). Instead, carve clean domain slices using these verified entrypoints:

### Phase 2 — Learning Views (JS)
- **Writing UI (`function writing(` starting at `app.js:16651`)** -> target `features/writing/fiezel-writing-ui.js`
  - Pre-check: preserve `writingPromptPool`, `writingExamTask`, and `window.__fiezelAudit` hooks.
  - Guard `writing()` call inside `renderInner()` with `typeof writing === 'function'` or namespace `self.FiezelWritingUi`.
- **Reading UI (`function reading(` starting at `app.js:18499`)** -> target `features/reading/fiezel-reading-ui.js`
  - Pre-check: update `reading-surface` / `th-content-overlay-test.js` if any regex asserts direct presence in `app.js`.

### Phase 3 — Stylesheet Domain Isolation (CSS)
- **Onboarding Wizard CSS (`.fiezel-ob` starting at `style.css:1889`)** -> target `features/onboarding/onboarding.css`
  - Verify `tests/critical-surface-protection-test.js`, `tests/contrast-test.js`, and `tests/css-keyframe-uniq-test.js`.
- **Quiz Feedback Sheet CSS (`.feedback-sheet` starting at `style.css:8906`)** -> target `features/grammar/feedback-sheet.css` (or merge into existing `features/grammar/grammar-upgrade.css` per Zero-Patch-CSS rule!).

### Phase 4 — Core Quiz Orchestrator (`quizLoop` starting at `app.js:20666`)
- High-coupling core (touches BKT, IRT, OLM, Mochi SOS, Feedback Sheet, Sound SFX).
- Extract ONLY after Phases 2–3 settle, passing telemetry callbacks explicitly through `self.__fzAppBridge` and running the full Playwright + VM regression battery.

## 4. Known Coupling Gotchas Discovered During Phase 1
- **`tests/th-ui-leak-test.js` Fallback Poisoning**: `fallbackLiterals(text)` exempts matched fallback strings per file (`t(key, 'Fallback')`). Extracting a module that previously held `t('common.sapaan-netral', 'Murid')` can uncover previously masked hardcoded string literals elsewhere in `app.js` (e.g. `app.js:5859`, fixed cleanly to `t('common.sapaan-netral','Murid')`). Always run `node tests/th-ui-leak-test.js` immediately after any JS slice.
- **`tests/id-golden-snapshot-test.js`**: Extracts template literal internals across `app.js` and `features/**/*.js`. Any structural refactor changing interpolation expressions (even without changing Indonesian copy) requires reviewing every diff and regenerating baseline consciously via `node tests/id-golden-snapshot-test.js --write-baseline` in the same commit.
- **`tests/reset-side-state-test.js`**: Parses `for(const k of [BKT_KEY, ...])` with `.split(',')`. Never add comma-containing inline comments inside that array literal, and keep `UNIV_RANK_NOTIFS_KEY` and `SOCIAL_MASTERED_KEY` declared in `app.js`.
