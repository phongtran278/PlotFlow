# PF-DESIGN-OVERVIEW-TOKENS-01 — Bind Overview commandbar, polish controls, and InventorySourceDialog to canonical tokens

- Status: VERIFY
- Updated: 2026-12-28T07:11:00Z
- Branch: task/PF-DESIGN-OVERVIEW-TOKENS-01
- Source commit: a10a74b4d394e6b5675a71d85342ffd189b3de2f
- PR: Opening against `qa/direct-staging-deploy`
- Goal: Remove remaining raw hex colors and duplicated font/spacing literals in `OverviewHandoverTabs.css`, `OverviewFinalPolish.css`, and `InventorySourceDialog.css` by binding them to canonical `plotflow-tokens.css` variables (including new `--pf-dialog-backdrop`), with zero Overview runtime JS changes.
- Completed: Added `--pf-dialog-backdrop` to `plotflow-tokens.css`; bound `InventorySourceDialog.css`, `OverviewHandoverTabs.css`, and `OverviewFinalPolish.css` to canonical tokens (zero raw hex colors); added contract test `app/tests/overview-dialog-tokens.test.mjs`.
- Remaining: Observe GitHub Actions CI (`PlotFlow masterplan and browser regression`) on staging PR, merge to `qa/direct-staging-deploy`, and verify live staging across Saigon Park and Green Paradise.
- Changed files: `app/src/styles/plotflow-tokens.css`, `app/src/product/InventorySourceDialog.css`, `app/src/product/OverviewHandoverTabs.css`, `app/src/product/OverviewFinalPolish.css`, `app/tests/overview-dialog-tokens.test.mjs`, `context/tasks/PF-DESIGN-OVERVIEW-TOKENS-01.md`
- Tests: Local 10/10 Design System contract tests PASS (`overview-dialog-tokens`, `detail-workspace-tokens`, `workspace-shell-tokens`, `workspace-grid-parity`, `project-scope-component`), `git diff --check` PASS, `node app/tools/check-secrets.mjs` (311 files) PASS; full GitHub Actions build + Chromium browser regression pending on PR.
- Staging: PR targets `qa/direct-staging-deploy` (`5b4f7f99`); no deployment until CI passes and merged.
- Production: Untouched (`release/direct-production-deploy` remains `9c1808c7`; no database or Azure changes).
- Blockers: None.
- Dependencies: Built on merged staging Design System waves `#377`, `#378`, `#379`, `#382`, and `#383`.
- Next action: Open staging PR against `qa/direct-staging-deploy` and watch CI checks pass.
