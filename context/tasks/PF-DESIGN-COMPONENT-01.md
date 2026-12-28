# PF-DESIGN-COMPONENT-01 — Shared project scope controls

- Status: IN_PROGRESS
- Updated: 2026-12-28T02:46:04Z
- Branch: task/PF-DESIGN-COMPONENT-01
- Source commit: c39b55d91b50234da0347c19c8b48446f367cec4
- PR: Not opened
- Goal: Extract one shared project scope selector for Overview, Detail and the inventory fallback without altering data selection, permission or saving semantics.
- Completed: Audited current staging components. Three renderers independently construct the same zone select and inventory controls; existing PFSelect and InventoryTabs are canonical primitives. Prior grid fix #377 passed CI and merged to staging; live rollout pending.
- Remaining: Extract shared composition, add regression coverage, run CI and stage-only acceptance. Broader controls/design token consolidation and CMS integration are distinct follow-ups.
- Changed files: This checkpoint only.
- Tests: Not run yet.
- Staging: Grid change merged; this component change not deployed.
- Production: No change.
- Blockers: None known; no candidate deploy until tests and preceding grid acceptance.
- Dependencies: PFSelect, InventoryTabs, existing route callbacks, PF-DESIGN-GRID-01.
- Next action: Extract presentational component and update only its three existing callers.
