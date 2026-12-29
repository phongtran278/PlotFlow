# PF-CMS-PLAN-DRAG-01 — Direct manipulation of floorplan markers

- Status: VERIFY
- Updated: 2026-12-29T10:22:00Z
- Branch: task/PF-CMS-PLAN-DRAG-01
- Source commit: 72c4d90b5ab2a35f941d838fb0eab224f42a7c2e
- PR: #414 (draft)
- Goal: Add direct marker drag in the private configuration workspace; preserve click-to-open Detail, keyboard access, scoped permissions and explicit versioned save. Staging only.
- Completed: Staging deploy run 52495770167 verified successful; manual staging QA with an isolated synthetic project confirmed starter high-rise draft creation, v1 to v2 editing, and updated hierarchy label in both Overview and Detail after reload. Existing release ref unchanged. Implemented pointer-captured marker drag with bounded percent coordinates, transient preview, cancellation and click-to-Detail preservation; no API or schema edits.
- Remaining: Verify CI Admin browser fixture, PostgreSQL and browser regression; after review, deploy only to staging and repeat synthetic live inventory/plan acceptance.
- Changed files: ConfiguredPlanPreview.jsx/css, planMarkerGeometry.mjs, plan-marker-geometry.test.mjs, existing CMS browser smoke and CMS CI workflow.
- Tests: Local marker geometry and existing configured-workspace adapter 8/8 passed; browser-smoke syntax and git diff --check passed. Added isolated fixture drag, cancel, save/reload and viewer checks; full CI pending.
- Staging: 29689c3fb0a640bb3b93bcf22e9e7669b2fb9316; no live inventory or plan writes in this session yet.
- Production: release/direct-production-deploy 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9; no production changes.
- Blockers: Live end-to-end inventory/plan QA needs synthetic CSV and image available to the browser file chooser. Public engine, vector and artwork export are separate work.
- Dependencies: PRs #405, #407, #410, #412; scoped plan bindings and inventory version contract.
- Next action: Verify PR #414 checks on exact head; correct failures before any staging merge.
