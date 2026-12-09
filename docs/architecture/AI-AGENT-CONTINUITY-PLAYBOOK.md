# FIEZEL AI-Agent Continuity & Engineering Playbook

> Standardized operational runbook for autonomous and human contributors maintaining FIEZEL in ongoing production.

## 1. Non-Negotiable Architecture Rules Before Editing
1. **Always Work in a Clean Worktree** (`AGENTS.md` §12):
   ```powershell
   git worktree add ../fiezel-<topic>-<id> -b <type>/<topic>-m025-XXX origin/main
   ```
   Never leave unmerged feature edits in the root workspace or leave stale worktrees after merge (`git worktree remove` + delete merged branch).
2. **Respect Protected Surfaces** (`AGENTS.md` §0):
   - Auth/Onboarding/PWA/CI changes without explicit task scope trigger `A10 Regression Watcher` failure.
   - CI & workflow edits require `ci` in scope + `[ALLOW-PROTECTED: ci]`.
   - Refactors removing `>500` lines across monoliths or dead tooling require `[ALLOW-MASS-DELETE]`.
3. **Never Grow Monoliths**:
   - New features (>80 lines of UI or styling) MUST go into `features/<domain>/...` and wire through `index.html` + `sw.js` `ASSETS` + `self.__fzAppBridge` rather than being appended directly to `app.js` or `style.css`.
   - Automated ceiling enforced in CI: `app.js <= 25,500` lines and `style.css <= 13,500` lines (`tests/modular-architecture-guard-test.js`).

## 2. Standard Development & Verification Flow
1. **Check Open PR Queue & Build Number First**:
   Ensure zero build number collision before touching `BUILD-VERSION.json`, and close/rebase any abandoned PRs you own before opening a new one.
2. **Verify Workers & Ecosystem State Before Merging**:
   ```bash
   node tools/verify-workers.mjs --preflight --target=all
   node tools/github-ecosystem-audit.mjs --github
   ```
3. **Register Every New Gate Test**:
   Any new `tests/*-test.js` file MUST be invoked inside `.github/workflows/quality.yml` (`tests/gate-registry-test.js` fails otherwise).
4. **Release Build Bump (`Hexa-Sync`)**:
   ```bash
   node tools/bump-build.mjs "<type(scope): concise summary>"
   node tools/bump-build.mjs --check
   ```
   Confirm all 6 points print `Selaras` (`BUILD-VERSION.json`, `sw.js`, `core-config.js`, `fiezel-diag-panel.js`, `kurikulum.html`, `misi.html`).
5. **Local Pre-PR Gate Sweep**:
   Run changed domain tests + core structural gates:
   - `node tests/modular-architecture-guard-test.js`
   - `node tests/worker-unified-verification-test.js`
   - `node tests/precache-covers-shell-test.js`
   - `node tests/gate-registry-test.js`
   - `node tests/th-ui-leak-test.js`
   - `node tests/id-golden-snapshot-test.js`
   - `node tests/critical-surface-protection-test.js`
   - `node tests/collateral-scope-guard-test.js`
   - `node tools/fiezel-guardians.mjs a9 && node tools/fiezel-guardians.mjs a10 && node tools/fiezel-guardians.mjs a11 && node tools/fiezel-guardians.mjs a13`
6. **Clean Handoff Dossier**:
   Write `docs/handoffs/FIEZEL-M025XXX-<TOPIC>-HANDOFF.md` documenting changes, empirical verification output, and remaining follow-up work.

## 3. Ad-Hoc Script & Binary Hygiene
- Place temporary audit scripts ONLY inside your agent scratch folder during work; **never commit one-off debugging probes or binary image dumps** (like `.rig-debug/` or dated `verify-prod-m025-*.mjs`) into `tools/` or repo root unless permanently wired into CI or `package.json`.
- Always delete unused PR branches after squash/merge so open PR count stays near `0` and GitHub Actions capacity stays clean.

## 4. Branch Protection & Deploy Verification
- `main` enforces **10 required status checks** with `strict: true` and `enforce_admins: true` (`quality`, `A6`–`A14`, `Auto PR Review & Invariant Audit`, `MASTER-only authority`).
- After PR merge, watch `FIEZEL Deploy Site` (and `Deploy API Worker` / `Deploy Owner Worker` if worker code changed) until `success`, then run:
  ```bash
  node tools/verify-workers.mjs --live --target=all
  node tools/github-ecosystem-audit.mjs --github
  ```
