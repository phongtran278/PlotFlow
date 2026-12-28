# PF-DESIGN-COMPONENT-01 — Shared project scope controls

- Status: VERIFY
- Updated: 2026-12-28T03:00:29Z
- Branch: task/PF-DESIGN-COMPONENT-01
- Source commit: 3588831c196f79d4b8f727d76cf56c8f7d632d40
- PR: #378 merged to staging. https://github.com/phongtran278/PlotFlow/pull/378
- Goal: One shared presentational scope selector for Overview, Detail and inventory fallback, preserving data ownership.
- Completed: Three callers use ProjectScopeControls; existing PFSelect, InventoryTabs, IDs, caller callbacks, disable states, CSS hooks and ordering preserved. Local 2/2 and full PR and post-merge CI passed. Exact staging release confirmed. Live Green Paradise zone switch to Vinh Ngoc and inventory switch to Chung succeeded in Overview; selection carried to Detail; restored Vinh Tien/Rieng. Saigon Park Overview and Detail inventory controls render; changing inventory triggered the existing confirmation guard; no confirmation accepted.
- Remaining: Verify Saigon Park inventory switch with an authorized synthetic fixture or explicitly cleared unsaved state; fallback workspace and cross-OS visual checks not independently exercised. Consolidate other component families separately.
- Changed files: app/src/product/ProjectScopeControls.jsx, app/src/App.jsx, app/src/product/OverviewWorkspace.jsx, app/src/product/ProjectInventoryWorkspace.jsx, app/tests/project-scope-component.test.mjs.
- Tests: Local source contract 2/2; PR CI 52212098907 success; staging regression and deploy 52212728030 success; production skipped; limited read-only live workflow verified.
- Staging: Verified release 3588831c196f79d4b8f727d76cf56c8f7d632d40; native confirmation on Saigon Park was not accepted (browser dismissal timed out). No Save/export actions executed.
- Production: Unchanged; no DB, access or infrastructure edits.
- Blockers: Full live confirmation-path acceptance pending; source and automated checks passed.
- Dependencies: Existing PFSelect, InventoryTabs, route callbacks and guards.
- Next action: Continue token contract staging verification and broader component inventory; no CMS integration before complete staging review.
