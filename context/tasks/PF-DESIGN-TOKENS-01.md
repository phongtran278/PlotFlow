# PF-DESIGN-TOKENS-01 — Shared workspace grid contract

- Status: VERIFY
- Updated: 2026-12-28T02:50:05Z
- Branch: task/PF-DESIGN-TOKENS-01
- Source commit: c0b757021141df2ca77258679cad62a711e3853c
- PR: #379 https://github.com/phongtran278/PlotFlow/pull/379
- Goal: Canonical grid track counts, spans and spacing in plotflow-tokens.css, with runtime and Design System preview sharing the values. Preserve existing geometry.
- Completed: Runtime now consumes shared count/span tokens; substituting the new variable definitions produces identical original WorkspaceDesignSystem.css source. The catalog reads the same token values from CSS, verifies valid span sums, and shows logical Detail spans (desktop 3/6/3, tablet 3/5, mobile full width). Documents narrow Overview breakpoint and Detail margin debt instead of claiming parity.
- Remaining: CI and post-merge staging visual verification; map mobile/ tablet layout inconsistencies separately, then template registry and CMS integration. No production promotion.
- Changed files: app/src/styles/plotflow-tokens.css, app/src/product/WorkspaceDesignSystem.css, app/src/design-system/workspaceGridContract.mjs, app/src/design-system/PlotFlowControlSpecimens.jsx, app/tests/workspace-grid-parity.test.mjs, task checkpoint.
- Tests: Local Node source-contract tests 3/3 passed; resolved runtime CSS matches baseline byte-for-byte; malformed span token rejection covered. No actual local browser build run.
- Staging: Candidate not deployed. Prior grid fix #377 staged merge c39b55d91b50234da0347c19c8b48446f367cec4 awaits live verification.
- Production: Unchanged; no data/access/infrastructure edits.
- Blockers: CI and staging acceptance pending; no automatic CMS activation.
- Dependencies: Existing runtime media queries, CSS tokens, #377, #378 is independent.
- Next action: Open independent review PR, verify CI and only integrate sequentially after grid and component acceptance.
