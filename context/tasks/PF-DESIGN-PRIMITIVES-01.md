# PF-DESIGN-PRIMITIVES-01 — Bind PlotFlowControls and ProductShell chrome to canonical tokens

- Status: VERIFY
- Updated: 2026-12-28T07:44:00Z
- Branch: task/PF-DESIGN-PRIMITIVES-01
- Source commit: 12683b4239d4538a0b265b055ff7961ca9bf1baf
- PR: Opening against `qa/direct-staging-deploy`
- Goal: Eliminate remaining raw hex colors in `PlotFlowControls.css` and `ProductShell.css` chrome/surface rules by binding them to canonical `plotflow-tokens.css` variables, and extend `:focus-visible` keyboard focus rings to checkboxes, switches, and project hub filter buttons.
- Completed: Bound `PlotFlowControls.css` (primary button hover, checkbox, switch, segmented control) and `ProductShell.css` (project hub canvas, filter active state, sticky Detail chrome, empty poster framing) to canonical `plotflow-tokens.css` tokens while preserving `.tone-*` decorative card swatches; added `:focus-visible` rings; added contract test `app/tests/workspace-primitives-tokens.test.mjs`.
- Remaining: Observe GitHub Actions CI (`PlotFlow masterplan and browser regression`) on staging PR, merge to `qa/direct-staging-deploy`, and verify live staging across Saigon Park and Green Paradise.
- Changed files: `app/src/design-system/PlotFlowControls.css`, `app/src/product/ProductShell.css`, `app/tests/workspace-primitives-tokens.test.mjs`, `context/tasks/PF-DESIGN-PRIMITIVES-01.md`
- Tests: Local 12/12 Design System contract tests PASS (`workspace-primitives-tokens`, `overview-dialog-tokens`, `detail-workspace-tokens`, `workspace-shell-tokens`, `workspace-grid-parity`, `project-scope-component`), `git diff --check` PASS, `node app/tools/check-secrets.mjs` (311 files) PASS; full GitHub Actions build + Chromium browser regression pending on PR.
- Staging: PR targets `qa/direct-staging-deploy` (`7e0ffa9b`, verified deploy `52246529514` SUCCESS); no deployment until CI passes and merged.
- Production: Untouched (`release/direct-production-deploy` remains `9c1808c7`; no database or Azure changes).
- Blockers: None.
- Dependencies: Built on merged staging Design System waves `#377`, `#378`, `#379`, `#382`, `#383`, and `#385`.
- Next action: Open staging PR against `qa/direct-staging-deploy` and watch CI checks pass.
