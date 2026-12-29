# PF-CMS-PLAN-DRAG-01 — Direct manipulation of floorplan markers

- Status: IN_PROGRESS
- Updated: 2026-12-29T10:18:00Z
- Branch: task/PF-CMS-PLAN-DRAG-01
- Source commit: 29689c3fb0a640bb3b93bcf22e9e7669b2fb9316
- PR: Not opened
- Goal: Add direct marker drag in the private configuration workspace; preserve click-to-open Detail, keyboard access, scoped permissions and explicit versioned save. Staging only.
- Completed: Staging deploy run 52495770167 verified successful; manual staging QA with an isolated synthetic project confirmed starter high-rise draft creation, v1 to v2 editing, and updated hierarchy label in both Overview and Detail after reload. Existing release ref unchanged.
- Remaining: Implement pointer drag for markers, bounded coordinates and cancellation; add fixture coverage including save/reload, click and viewer behavior. Verify CI and repeat live inventory/plan test.
- Changed files: Task record only.
- Tests: Manual staging configuration-only QA passed; prior PR #412 fixture persistence tests are not a substitute for new live read/write verification.
- Staging: 29689c3fb0a640bb3b93bcf22e9e7669b2fb9316; no live inventory or plan writes in this session yet.
- Production: release/direct-production-deploy 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9; no production changes.
- Blockers: Live end-to-end inventory/plan QA needs synthetic CSV and image available to the browser file chooser. Public engine, vector and artwork export are separate work.
- Dependencies: PRs #405, #407, #410, #412; scoped plan bindings and inventory version contract.
- Next action: Implement and test direct marker manipulation in the existing canonical plan component.
