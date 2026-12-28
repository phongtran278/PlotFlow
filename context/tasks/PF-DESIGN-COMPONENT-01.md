# PF-DESIGN-COMPONENT-01 — Shared project scope controls

- Status: VERIFY
- Updated: 2026-12-28T02:47:21Z
- Branch: task/PF-DESIGN-COMPONENT-01
- Source commit: f333a54215bde4cb80f51a28c28a270e1c3576d3
- PR: #378 https://github.com/phongtran278/PlotFlow/pull/378
- Goal: Extract one reusable scope selector for Overview, Detail and the inventory fallback without changing selection, permissions or persistence.
- Completed: Three callers now render ProjectScopeControls using existing PFSelect and InventoryTabs; preserves DOM hooks, order, zone/inventory IDs and disabled state. Component does not own data, routes, network or saves. Existing fallback labels now use the same translation keys. Prior #377 passed CI and merged at c39b55d91b50234da0347c19c8b48446f367cec4; staging rollout pending.
- Remaining: Full CI/browser regression, verify preceding grid fix on live staging, then stage-only integration and verify both project views and inventory selectors. Do not merge to production.
- Changed files: app/src/product/ProjectScopeControls.jsx, app/src/App.jsx, app/src/product/OverviewWorkspace.jsx, app/src/product/ProjectInventoryWorkspace.jsx, app/tests/project-scope-component.test.mjs, task record.
- Tests: Local Node source contract 2/2 passed. Full app build and runtime interaction not yet verified.
- Staging: This component candidate not deployed.
- Production: Unchanged; no data, permissions or infrastructure writes.
- Blockers: CI and live staging acceptance pending.
- Dependencies: Existing PFSelect and InventoryTabs; route callbacks; grid fix #377.
- Next action: Open review PR to qa/direct-staging-deploy, verify diff and wait for CI.

## Broader audit (separate PRs)
- Existing Design System includes PFButton/PFSelect and CSS tokens. Public landing Button and workspace PFButton have deliberately different surfaces; consolidate shared semantics only after baseline tests, preserving material/style variants.
- Grid specimen documents tablet 768–1199 and 4/8/4 placement, while runtime uses 861–1199 and 3/5 placement, with a separate Overview mobile breakpoint at 760. Overview has a gap in shared grid coverage for 761–860. Audit and test viewport thresholds before standardizing.
- InventoryTabs.css currently owns both buttons and Overview header placement; split placement into its page owner only when cascade parity is tested.
- Need component ownership ledger, visual regression matrix (desktop/tablet/mobile; Overview/Detail; both projects; collapsed/setup states), shared template registry with versioned validated IDs; CMS activation and visual builder are separate after staging acceptance.
