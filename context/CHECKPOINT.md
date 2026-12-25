# Current checkpoint — PlotFlow

Recorded: 2026-12-25T17:27:15.552Z (UTC). Scope: CI ownership review; not a product release.

## Observed GitHub refs before this review PR

| Ref | SHA | Observed state |
| --- | --- | --- |
| main | 25f5ba8b324fd920f7a70ffd94a0cee4751e8d36 | Task handoff PR #348 merged |
| qa/direct-staging-deploy | 2d1d4bfb96bb46fb2bbcabeea7b1d29aec1fcefa | CMS Phase 06B PR #346 merged; GitHub staging deploy successful |
| release/direct-production-deploy | 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9 | GitHub production UI deploy successful |

Public CI results and ownership: [CI ownership runbook](../docs/operations/CI_BUILD_OWNERSHIP.md). GitHub builds/tests and deploys verified UI bundles. Legacy-named State API is bound to production UI, not isolated staging; retain its established route until tested replacement and approval. External settings and live acceptance require authorized verification; no source or data migration in this PR.

## Task continuation

Start at [TASK_BOARD.md](TASK_BOARD.md); read latest record on actual task branch/PR:
- [PF-CI-001](tasks/PF-CI-001.md): build ownership and outstanding production API cutover gates.
- [PF-CMS-06B](tasks/PF-CMS-06B.md): independently verify current branch, migration, activation and live acceptance.
- [PF-HANDOFF-001](tasks/PF-HANDOFF-001.md): checkpoint tooling; PR #348 merged into main.

Dated record: [CI build ownership](checkpoints/2026-12-26-ci-build-ownership.md). Previous [handoff history](checkpoints/2026-12-25-task-handoff.md) remains unchanged. Next: review docs PR and CI, then separately scope production API cutover and Azure read-only audit. Do not infer production approval or data migration.
