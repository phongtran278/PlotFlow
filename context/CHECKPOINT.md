# Current checkpoint — PlotFlow

Recorded: 2026-12-26T12:38:47Z (UTC). Scope: CMS Phase 06C staging merge & deploy handoff; docs-only update on review branch.

## Observed GitHub refs before this review PR

| Ref | SHA | Observed state |
| --- | --- | --- |
| main | 2ea5a0584bb5220a767ce686788eb5129458bd50 | PF-CI-003 PR #359 merged |
| qa/direct-staging-deploy | 821e69d794bfd119184f51982dd7888684ddd0b5 | CMS Phase 06C PR #368 merged; CMS CI & staging deploy succeeded (feature remains double-gated OFF pending migration 009 + flag) |
| release/direct-production-deploy | 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9 | Unchanged; no production deploy |

Public CI results and ownership: [CI ownership runbook](../docs/operations/CI_BUILD_OWNERSHIP.md). GitHub builds/tests and deploys verified UI and staging CMS bundles. Legacy-named State API is bound to production UI, not isolated staging; retain its established route until tested replacement and approval. External settings and live acceptance require authorized verification; no database migration, flag change, or real user grant was executed in this handoff.

## Task continuation

Start at [TASK_BOARD.md](TASK_BOARD.md); read latest record on actual task branch/PR:
- [PF-CMS-06C-ACCESS-01](tasks/PF-CMS-06C-ACCESS-01.md): PR [#368](https://github.com/phongtran278/PlotFlow/pull/368) merged into `qa/direct-staging-deploy` (`821e69d`); post-merge [CMS CI 51948245644](https://github.com/phongtran278/PlotFlow/actions/runs/51948245644) and [regression + deploy-staging 51948245619](https://github.com/phongtran278/PlotFlow/actions/runs/51948245619) succeeded. **Remaining:** authorized staging DB backup, apply `009_team_access.sql`, enable `CMS_TEAM_ACCESS_ENABLED=1` on staging CMS Worker, run live synthetic non-owner QA.
- [PF-CMS-06B](tasks/PF-CMS-06B.md): PR [#361](https://github.com/phongtran278/PlotFlow/pull/361) merged (`50c99f8`); rollout handoff PR [#363](https://github.com/phongtran278/PlotFlow/pull/363) open (draft).
- [PF-CI-001](tasks/PF-CI-001.md): build ownership and outstanding production API cutover gates; PR #352 merged.
- [PF-CI-002](https://github.com/phongtran278/PlotFlow/pull/355): credentialless State API validation on legacy source, [run 51822560781](https://github.com/phongtran278/PlotFlow/actions/runs/51822560781) succeeded; do not merge or deploy before production-impact approval.
- [PF-CI-003](tasks/PF-CI-003.md): protected release proposal; CI and unarmed environment verification required. No production dispatch.
- [PF-HANDOFF-001](tasks/PF-HANDOFF-001.md): checkpoint tooling; PR #348 merged into main.

Dated record: [CMS Phase 06C staging deploy handoff](checkpoints/2026-12-26-cms-06c-staging-deploy.md). Previous records: [CI build ownership](checkpoints/2026-12-26-ci-build-ownership.md), [State API validation](checkpoints/2026-12-26-state-api-validation.md), [protected release](checkpoints/2026-12-26-protected-api-release.md), [task handoff](checkpoints/2026-12-25-task-handoff.md). Next: run authorized staging-only backup, migration `009_team_access.sql`, enable `CMS_TEAM_ACCESS_ENABLED=1`, and execute synthetic QA. Do not alter production, Engine, or real Access grants.
