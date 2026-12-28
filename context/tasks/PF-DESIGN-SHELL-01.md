# PF-DESIGN-SHELL-01 — Bind shared workspace shell, inventory tabs, and picker controls to canonical tokens

- Status: VERIFY
- Updated: 2026-12-28T06:50:00Z
- Branch: task/PF-DESIGN-SHELL-01
- Source commit: 6ff06aa87a013ba15848a58a2dd5e990c0d254da
- PR: Opening against `qa/direct-staging-deploy`
- Goal: Migrate canonical shared shell navigation (`WorkspaceNav.css`), shared inventory tab master (`InventoryTabs.css`), and animated dropdown picker (`PlotFlowWorkspaceControls.css`) from hardcoded colors/radii/fonts to `plotflow-tokens.css` variables, adding `:focus-visible` keyboard focus rings and reduced-motion guards so updating one token updates all projects consistently.
- Completed: Replaced all raw hex colors, radii, spacing, shadow, font-family, and transition literals in `WorkspaceNav.css`, `InventoryTabs.css`, and `PlotFlowWorkspaceControls.css` with canonical `plotflow-tokens.css` tokens; added `:focus-visible` rings (`var(--pf-state-focus)`) and `prefers-reduced-motion` guards; added `app/tests/workspace-shell-tokens.test.mjs`.
- Remaining: Observe GitHub Actions CI (`PlotFlow masterplan and browser regression`) on staging PR; verify live staging appearance across Saigon Park & Green Paradise after merge.
- Changed files: `app/src/product/WorkspaceNav.css`, `app/src/product/InventoryTabs.css`, `app/src/design-system/PlotFlowWorkspaceControls.css`, `app/tests/workspace-shell-tokens.test.mjs`, `context/tasks/PF-DESIGN-SHELL-01.md`
- Tests: Local `node --test app/tests/workspace-shell-tokens.test.mjs app/tests/workspace-grid-parity.test.mjs app/tests/project-scope-component.test.mjs` (7/7 PASS), `git diff --check` PASS, `node app/tools/check-secrets.mjs` (311 files) PASS; full GitHub Actions build + Chromium browser regression pending on PR.
- Staging: PR targets `qa/direct-staging-deploy` (`e71e81d2`); no deployment until reviewed and merged.
- Production: Untouched (`release/direct-production-deploy` not targeted; no database or Azure changes).
- Blockers: None.
- Dependencies: Built on merged staging Design System waves `#377` (`PF-DESIGN-GRID-01`), `#378` (`PF-DESIGN-COMPONENT-01`), and `#379` (`PF-DESIGN-TOKENS-01`).
- Next action: Open staging PR against `qa/direct-staging-deploy` and watch CI checks pass.
