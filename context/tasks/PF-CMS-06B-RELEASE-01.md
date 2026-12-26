# PF-CMS-06B-RELEASE-01 — Cumulative CMS staging acceptance

- Status: BLOCKED
- Updated: 2026-12-26 (staging connectivity attempt)
- Branch: task/PF-CMS-06B-RELEASE-01
- Source commit: 41e40667397939d23e2eb7d77c590784ad1c20c1
- PR: [Cumulative candidate #361](https://github.com/phongtran278/PlotFlow/pull/361); [release handoff #363](https://github.com/phongtran278/PlotFlow/pull/363), docs-only.
- Goal: Reconcile the cumulative CMS candidate and complete gated staging-only activation; no Engine or production change.
- Completed: Verified #346 merge and successful staging Worker/UI deploy run 51813293370, #361 exact head, ancestry (30 commits ahead, zero behind current staging), 57 scoped CMS/docs files (candidate head 9940263a2e0bb6def7180078406c03ec961d64f5), final CMS CI and general regression successful. Authenticated staging Admin loaded legacy editorial modules; Project Configuration not visible, activation not established.
- Remaining: Approved backup and recoverability check, read-only migration state, apply only missing 005–008 in order, candidate #361 merge and staging pipeline, enable flag, synthetic acceptance and rollback checks.
- Changed files: Release handoff documentation only; application changes remain on candidate #361.
- Tests: [CMS foundation 51886808081](https://github.com/phongtran278/PlotFlow/actions/runs/51886808081) both jobs success, [masterplan/browser 51886808064](https://github.com/phongtran278/PlotFlow/actions/runs/51886808064) media/browser passed, deploy jobs skipped on PR; prior staging run 51813293370 successfully deployed Worker/UI. Read-only authenticated Admin UI check; no live writes.
- Staging: 2d1d4bfb96bb46fb2bbcabeea7b1d29aec1fcefa; #361 not merged. Configuration navigation absent; actual migration and flag states not independently verified. Read-only provider verification confirmed the separate CMS database, but standard Cloud Shell could not connect.
- Production: 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9 unchanged, no production action.
- Blockers: Staging-only operator approval obtained. Dedicated CMS staging database existence and private connectivity requirements verified in Azure; the existing Cloud Shell session's read-only PostgreSQL query timed out. No SQL was executed, recoverable CMS-only backup and actual migration/role state remain unverified. No real grants, network/security changes, or new resources.
- Dependencies: #361 includes #353/#354/#356/#357/#358/#360; do not merge those separately, nor unrelated CI production work.
- Next action: Obtain an existing authorized private-network PostgreSQL session with scoped migration-role access and secure durable backup destination; verify binding/backup/role/schema and resume checklist. Do not merge or enable configuration until these gates pass.

## Staging-only release checklist
1. Reverify current staging and exact candidate head; if either moved, compare and re-run required CI. Confirm actual CMS Worker and binding target only dedicated CMS staging database, app role and staging-only host.
2. Verify recoverable CMS-only backup with authorized migrator; record safe metadata only. With read-only checks verify database name, expected migrator role, absent Engine schema, markers and full definitions/permissions of any existing tables/indexes. Stop on partial or unexpected schema, wrong role, access block, or cost.
3. Apply only the unapplied exact reviewed 005 (configuration tables/RLS), 006 (nullable retry IDs and unique indexes), 007 (create receipts), 008 (mutation receipts) scripts transactionally in order, with verification between each. Do not rerun an already applied migration or execute against production/Engine. Retain prior code compatibility and do not change external permissions/firewall.
4. Only after schema readiness and review, merge #361 once into staging (leave child/parent review PRs untouched until confirmed). Verify resulting diff preserves current staging changes. Monitor the existing GitHub Actions staging owner, CMS and UI deployment and exact release marker. No duplicate native build or production job.
5. Enable CMS_CONFIG_ENABLED=1 on staging CMS Worker only; verify login/owner, existing CMS features, independent low/high-rise synthetic drafts, save/reload, conflict/restore, receipt replay and rejected wrong team/project. Don't create actual user grants or touch existing project records. Live slow Azure storage and competing upload checks only on explicitly authorized synthetic media. Keep all tests clearly marked. If legacy CMS regresses, disable configuration flag and restore the prior compatible staging Worker; leave additive schema/receipts intact. Don't delete backups or real records.
6. Record exact observed results, never treat successful source CI as live acceptance. Release to production is a separate task.

## Later ref recheck (same date)
After the private-network attempt, staging moved independently to `c8a4a956fb9c0d1384a21709ec0a2330d54243ef` (2 commits ahead of the originally audited staging ref; overview auto-arrangement/I18n changes). Candidate #361 remains `9940263a2e0bb6def7180078406c03ec961d64f5`, now 30 ahead and 2 behind staging relative to the old merge base. Production remains unchanged. Preserve the parallel staging changes; re-evaluate ancestry, reconcile candidate on current staging and rerun CI before any eventual merge. The private database and backup gates still block rollout. No staging code was modified by this release task.
