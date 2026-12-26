# Current checkpoint — PlotFlow

Recorded: 2026-12-26T02:14:22.656Z (UTC). Scope: CI ownership review; not a product release.

## Observed GitHub refs before this review PR

| Ref | SHA | Observed state |
| --- | --- | --- |
| main | 1f8f6d0ccbf3147a812156d3a8811ddb1a0b79cd | CI ownership PR #352 merged |
| qa/direct-staging-deploy | 2d1d4bfb96bb46fb2bbcabeea7b1d29aec1fcefa | CMS Phase 06B PR #346 merged; GitHub staging deploy successful |
| release/direct-production-deploy | 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9 | GitHub production UI deploy successful |

Public CI results and ownership: [CI ownership runbook](../docs/operations/CI_BUILD_OWNERSHIP.md). GitHub builds/tests and deploys verified UI bundles. Legacy-named State API is bound to production UI, not isolated staging; retain its established route until tested replacement and approval. External settings and live acceptance require authorized verification; no source or data migration in this PR.

## Task continuation

Start at [TASK_BOARD.md](TASK_BOARD.md); read latest record on actual task branch/PR:
- [PF-CI-001](tasks/PF-CI-001.md): build ownership and outstanding production API cutover gates; PR #352 merged.
- [PF-CI-002](https://github.com/phongtran278/PlotFlow/pull/355): credentialless State API validation on legacy source, [run 51822560781](https://github.com/phongtran278/PlotFlow/actions/runs/51822560781) succeeded; do not merge or deploy before production-impact approval.
- [PF-CI-003](tasks/PF-CI-003.md): protected release proposal; CI and unarmed environment verification required. No production dispatch.
- [PF-CMS-06B](tasks/PF-CMS-06B.md): independently verify current branch, migration, activation and live acceptance.
- [PF-HANDOFF-001](tasks/PF-HANDOFF-001.md): checkpoint tooling; PR #348 merged into main.

Dated record: [CI build ownership](checkpoints/2026-12-26-ci-build-ownership.md). Previous [handoff history](checkpoints/2026-12-25-task-handoff.md) remains unchanged. Follow-up: [State API validation checkpoint](checkpoints/2026-12-26-state-api-validation.md). [Protected release checkpoint](checkpoints/2026-12-26-protected-api-release.md). Next: validate review workflow, private environment protection, live bindings, isolated staging and rollback. Azure private operational/billing evidence belongs outside the public repository. Do not infer production approval or data migration.

## CMS cumulative review — 2026-12-26

[PF-CMS-06B-RELEASE-01](tasks/PF-CMS-06B-RELEASE-01.md): [#361](https://github.com/phongtran278/PlotFlow/pull/361) final candidate checks passed, unmerged. Prior #346 staging deployment confirmed by GitHub; authenticated Admin lacked Configuration navigation. Backup, staged migration/flag and live synthetic acceptance remain gated. See [dated evidence](checkpoints/2026-12-26-cms-release-readiness.md). This does not change the separately gated production API work above.

Follow-up: Staging-only rollout authorized. Dedicated CMS database verified in Azure, but the existing Cloud Shell read-only connection timed out. No SQL, migration, merge, flag, firewall or production change. Resume only with existing authorized private-network PostgreSQL access and verified CMS-only backup. [Connectivity checkpoint](checkpoints/2026-12-26-cms-staging-connectivity.md).

- Later ref recheck: staging independently moved to `c8a4a956fb9c0d1384a21709ec0a2330d54243ef` (two overview auto-arrangement commits); candidate #361 is now 30 ahead / 2 behind. Preserve parallel work, reconcile and rerun CI before merge. Production unchanged and private database gate still blocked.


## CMS staging rollout — later 2026-12-26 (supersedes earlier CMS blockers)

[PF-CMS-06B-RELEASE-01](tasks/PF-CMS-06B-RELEASE-01.md): authorized CMS-only backup verified, migrations 005–008 committed and post-checked, temporary private-network job deleted. #361 merged to staging at `50c99f8bf6cfdc836a17a7caf9c4c9f6d56d4eef`; [CMS 51919242528](https://github.com/phongtran278/PlotFlow/actions/runs/51919242528) and [staging deploy 51919242499](https://github.com/phongtran278/PlotFlow/actions/runs/51919242499) passed. Live staging flag enabled, independent synthetic high/low configurations, save/reload, revision restore and conflict resolution verified in owner UI. No production/Engine or real grants. Subsequent staging commits are Auto Layout-only, retain CMS lineage. Do not rerun migrations. Live non-owner isolation/receipt replay and full onboarding/activation remain gated; see [dated rollout record](checkpoints/2026-12-26-cms-staging-rollout.md). #363 remains docs-only review.
