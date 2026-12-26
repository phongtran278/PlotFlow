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


## 2026-12-26 follow-up — isolated artifact rehearsal

PR #359 merged: main 2ea5a0584bb5220a767ce686788eb5129458bd50. Credentialless run [51937288123](https://github.com/phongtran278/PlotFlow/actions/runs/51937288123) passed; deployment skipped. See prior offline review [#369](https://github.com/phongtran278/PlotFlow/pull/369). [PF-CI-005](tasks/PF-CI-005.md) is a branch-only rehearsal using the existing candidate without another build; a separate Worker has no real storage/auth. Live upload remains gated, not completed. No production change was authorized.

Dated: [Isolated artifact rehearsal](checkpoints/2026-12-26-isolated-artifact-rehearsal.md).

Milestone: [run 51938733199](https://github.com/phongtran278/PlotFlow/actions/runs/51938733199) passed credentialless cross-run artifact verification and no-bundle dry-run; deploy skipped. Draft [PR #370](https://github.com/phongtran278/PlotFlow/pull/370), task handoff CI passed. Dedicated environment restricted to one task branch, with no secrets or variables. Live deploy awaits owner approval of isolated credential. See [milestone](checkpoints/2026-12-26-isolated-artifact-rehearsal-ci.md).

Live milestone: [run 51944227093](https://github.com/phongtran278/PlotFlow/actions/runs/51944227093) verified exact artifact and Cloudflare confirmed active isolated version, but deploy command exited nonzero; independent [smoke-only run 51944732400](https://github.com/phongtran278/PlotFlow/actions/runs/51944732400) passed all 5 checks. Token revoked and deploy job removed. GitHub stale entries await reauthentication; no production changes. See [live result](checkpoints/2026-12-26-isolated-artifact-rehearsal-live.md). Do not consider production pipeline green or merge this one-off workflow.

Follow-up milestone: upgraded isolated rehearsal workflow to `wrangler@4.177.0` (Node `>= 22.19.0`) with sanitized dry-run error classification (`6d1f73be`); [run 51946794930](https://github.com/phongtran278/PlotFlow/actions/runs/51946794930) passed both `verify` (artifact reuse, no rebuild) and `smoke-only` (5/5 live checks). Repository-level secrets verified free of rehearsal keys; environment secret cleanup requires owner reauthentication (API 403). Production/staging refs unchanged. See [Wrangler fix checkpoint](checkpoints/2026-12-26-isolated-artifact-rehearsal-wrangler-fix.md).
