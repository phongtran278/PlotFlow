# PF-DESIGN-TOKENS-01 — Shared workspace grid contract

- Status: VERIFY
- Updated: 2026-12-28T03:00:29Z
- Branch: task/PF-DESIGN-TOKENS-01
- Source commit: e71e81d2424df275e93de859e6dca79fb5bfd736
- PR: #379 merged to staging. https://github.com/phongtran278/PlotFlow/pull/379
- Goal: Canonical track counts/spans and spacing in plotflow-tokens.css, with runtime and Design System preview sharing values.
- Completed: Runtime consumes shared tokens; replacing variable references with their defined values exactly reproduced old runtime source. Catalog reads and validates same tokens, shows logical Detail spans, and documents known narrow-screen spacing/breakpoint debt. Candidate included #378 stage base with zero overlapping files. PR CI 52212794652 passed at exact head 5b8fbb9a6422331e6b2f8b08b8028b5ee5aeb788; merged to staging.
- Remaining: Verify post-merge deployment and release marker, compare staging DOM grid positions, review catalog at correct source; follow up Overview/Detail breakpoints and other components before CMS integration.
- Changed files: app/src/styles/plotflow-tokens.css, app/src/product/WorkspaceDesignSystem.css, app/src/design-system/workspaceGridContract.mjs, app/src/design-system/PlotFlowControlSpecimens.jsx, app/tests/workspace-grid-parity.test.mjs.
- Tests: Local source-contract 3/3 passed and runtime source-equivalence established; PR CI 52212794652 success; live verification pending.
- Staging: Merged at e71e81d2424df275e93de859e6dca79fb5bfd736, deployment pending at record time.
- Production: Unchanged; no DB, permissions or infrastructure writes.
- Blockers: Post-merge live verification pending.
- Dependencies: #377 grid live acceptance, #378 component CI/staging verification with confirmation-path limitation.
- Next action: Confirm exact staging deploy and compare runtime geometry + design catalog. Do not publish or integrate CMS until full component review.
