# Current checkpoint — PlotFlow

Recorded: 2026-12-26T13:27:47Z (UTC). Scope: CMS Phase 06D tenant-scoped media staging merge & deploy handoff; docs-only update on review branch.

## Observed GitHub refs before this review PR

| Ref | SHA | Observed state |
| --- | --- | --- |
| main | 7670e48f18ef9b7e2f8e3b17cb19c6c4ef1a3b7f | PF-CI-005 (#370), PF-CI-006 (#371), and Phase 06C handoff (#372) merged |
| qa/direct-staging-deploy | d29bc17002b8aadd27ae6ccb406a61ba74e17b70 | CMS Phase 06D PR #374 merged; CMS CI & staging deploy succeeded (06C & 06D both double-gated OFF pending Azure migrations 009+010 and flags) |
| release/direct-production-deploy | 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9 | Unchanged; no production deploy |

Public CI results and ownership: [CI ownership runbook](../docs/operations/CI_BUILD_OWNERSHIP.md). GitHub builds/tests and deploys verified UI and staging CMS bundles. Legacy-named State API is bound to production UI, not isolated staging; retain its established route until tested replacement and approval. External settings and live acceptance require authorized verification; no database migration, flag change, or real user grant was executed in this handoff.

## Task continuation

Start at [TASK_BOARD.md](TASK_BOARD.md); read latest record on actual task branch/PR:
- [PF-CMS-06D-MEDIA-01](tasks/PF-CMS-06D-MEDIA-01.md): PR [#374](https://github.com/phongtran278/PlotFlow/pull/374) merged into `qa/direct-staging-deploy` (`d29bc17`); post-merge [CMS CI 51953834553](https://github.com/phongtran278/PlotFlow/actions/runs/51953834553) and [regression + deploy-staging 51953834652](https://github.com/phongtran278/PlotFlow/actions/runs/51953834652) succeeded (`deploy-production` skipped). **Remaining:** authorized staging DB backup, apply `009_team_access.sql` then `010_team_media.sql`, enable `CMS_TEAM_ACCESS_ENABLED=1` and `CMS_TEAM_MEDIA_ENABLED=1` on staging CMS Worker, run live synthetic QA.
- [PF-CMS-06C-ACCESS-01](tasks/PF-CMS-06C-ACCESS-01.md): PR [#368](https://github.com/phongtran278/PlotFlow/pull/368) merged into `qa/direct-staging-deploy` (`821e69d`); post-merge [CMS CI 51948245644](https://github.com/phongtran278/PlotFlow/actions/runs/51948245644) and [regression + deploy-staging 51948245619](https://github.com/phongtran278/PlotFlow/actions/runs/51948245619) succeeded.
- [PF-CMS-06B](tasks/PF-CMS-06B.md): PR [#361](https://github.com/phongtran278/PlotFlow/pull/361) merged (`50c99f8`); rollout handoff PR [#363](https://github.com/phongtran278/PlotFlow/pull/363) open (draft).
- [PF-CI-001](tasks/PF-CI-001.md): build ownership and outstanding production API cutover gates; PR #352 merged.
- [PF-CI-002](https://github.com/phongtran278/PlotFlow/pull/355): credentialless State API validation on legacy source, [run 51822560781](https://github.com/phongtran278/PlotFlow/actions/runs/51822560781) succeeded; do not merge or deploy before production-impact approval.
- [PF-CI-003](tasks/PF-CI-003.md): protected release proposal; PR #359 merged into `main`, unarmed until production cutover approval.
- [PF-CI-005](tasks/PF-CI-005.md) & [PF-CI-006](tasks/PF-CI-006.md): **DONE** — PR #370 (`07f57194`) and PR #371 (`1cc853a9`) merged into `main`; `plotflow-state-api-rehearsal-deploy` deleted (`HTTP 404`); no production dispatch.
- [PF-HANDOFF-001](tasks/PF-HANDOFF-001.md): checkpoint tooling; PR #348 merged into main.

Dated record: [CMS Phase 06D staging deploy handoff](checkpoints/2026-12-26-cms-06d-staging-deploy.md), [CI board sync & PR hygiene](checkpoints/2026-12-26-ci-board-sync-and-pr-hygiene.md), and [CMS Phase 06C staging deploy handoff](checkpoints/2026-12-26-cms-06c-staging-deploy.md). Previous records: [CI build ownership](checkpoints/2026-12-26-ci-build-ownership.md), [State API validation](checkpoints/2026-12-26-state-api-validation.md), [protected release](checkpoints/2026-12-26-protected-api-release.md), [Production API Wrangler upgrade](checkpoints/2026-12-26-production-api-wrangler-upgrade.md), [task handoff](checkpoints/2026-12-25-task-handoff.md). Next: run authorized staging-only backup, apply `009_team_access.sql` and `010_team_media.sql`, enable `CMS_TEAM_ACCESS_ENABLED=1` and `CMS_TEAM_MEDIA_ENABLED=1` on staging CMS Worker, and execute synthetic QA. Do not alter production, Engine, or real Access grants.

## 2026-12-26 follow-up — isolated artifact rehearsal

PR #359 merged: main 2ea5a0584bb5220a767ce686788eb5129458bd50. Credentialless run [51937288123](https://github.com/phongtran278/PlotFlow/actions/runs/51937288123) passed; deployment skipped. See prior offline review [#369](https://github.com/phongtran278/PlotFlow/pull/369). [PF-CI-005](tasks/PF-CI-005.md) is a branch-only rehearsal using the existing candidate without another build; a separate Worker has no real storage/auth. Live upload remains gated, not completed. No production change was authorized.

Dated: [Isolated artifact rehearsal](checkpoints/2026-12-26-isolated-artifact-rehearsal.md).

Milestone: [run 51938733199](https://github.com/phongtran278/PlotFlow/actions/runs/51938733199) passed credentialless cross-run artifact verification and no-bundle dry-run; deploy skipped. Draft [PR #370](https://github.com/phongtran278/PlotFlow/pull/370), task handoff CI passed. Dedicated environment restricted to one task branch, with no secrets or variables. Live deploy awaits owner approval of isolated credential. See [milestone](checkpoints/2026-12-26-isolated-artifact-rehearsal-ci.md).

Live milestone: [run 51944227093](https://github.com/phongtran278/PlotFlow/actions/runs/51944227093) verified exact artifact and Cloudflare confirmed active isolated version, but deploy command exited nonzero; independent [smoke-only run 51944732400](https://github.com/phongtran278/PlotFlow/actions/runs/51944732400) passed all 5 checks. Token revoked and deploy job removed. GitHub stale entries await reauthentication; no production changes. See [live result](checkpoints/2026-12-26-isolated-artifact-rehearsal-live.md). Do not consider production pipeline green or merge this one-off workflow.

Follow-up milestone: upgraded isolated rehearsal workflow to `wrangler@4.177.0` (Node `>= 22.19.0`) with sanitized dry-run error classification (`6d1f73be`); [run 51946794930](https://github.com/phongtran278/PlotFlow/actions/runs/51946794930) passed both `verify` (artifact reuse, no rebuild) and `smoke-only` (5/5 live checks). Repository-level secrets verified free of rehearsal keys; environment secret cleanup requires owner reauthentication (API 403). Production/staging refs unchanged. See [Wrangler fix checkpoint](checkpoints/2026-12-26-isolated-artifact-rehearsal-wrangler-fix.md).

## 2026-12-28 — Design System refactor (staging only)

Recorded 2026-12-28T02:55:01Z. [Dated checkpoint](checkpoints/2026-12-28-design-system-refactor.md).

- [#377](https://github.com/phongtran278/PlotFlow/pull/377): exact staging release c39b55d91b50234da0347c19c8b48446f367cec4 deployed (run 52211860877), independent Chrome test confirmed that both project Detail editors match five viewport widths; production job skipped.
- [#378](https://github.com/phongtran278/PlotFlow/pull/378): one shared project scope composition, merged to staging at `3588831c`; post-merge staging deploy run `52212728030` **SUCCESS** (`deploy-production` skipped). Live QA pending.
- [#379](https://github.com/phongtran278/PlotFlow/pull/379): canonical grid token contract, merged to staging at `e71e81d2`; post-merge staging deploy run `52213561724` **SUCCESS** (`deploy-production` skipped). Live QA pending.
- [#382](https://github.com/phongtran278/PlotFlow/pull/382) (`PF-DESIGN-SHELL-01`): migrated `WorkspaceNav.css`, `InventoryTabs.css`, and `PlotFlowWorkspaceControls.css` to canonical `plotflow-tokens.css` variables with `:focus-visible` and reduced-motion guards + contract test `workspace-shell-tokens.test.mjs`; merged to staging at `7a8040f5`, post-merge staging deploy run `52243372029` **SUCCESS** (`deploy-production` skipped).
- [#383](https://github.com/phongtran278/PlotFlow/pull/383) (`PF-DESIGN-DETAIL-TOKENS-01`): added `--pf-brand-accent-hover` to `plotflow-tokens.css`, aliased all `--pf-detail-*` variables in `DetailHomeLanguage.css` and primary action button tones in `buttonToneRefinement.css` to canonical tokens with `:focus-visible` and reduced-motion guards + contract test `detail-workspace-tokens.test.mjs`; PR CI `52243967292` **PASS**, merged to staging at `5b4f7f99` (post-merge verify `52244779675` hit transient edge cache race after `media` PASS; unified rollout covered by #385).
- [#385](https://github.com/phongtran278/PlotFlow/pull/385) (`PF-DESIGN-OVERVIEW-TOKENS-01`): added `--pf-dialog-backdrop` to `plotflow-tokens.css`, bound `InventorySourceDialog.css`, `OverviewHandoverTabs.css`, and `OverviewFinalPolish.css` to canonical tokens (zero raw hex colors, zero Overview JS changes) + contract test `overview-dialog-tokens.test.mjs`; merged to staging at `7e0ffa9b`, post-merge staging deploy run `52246529514` **SUCCESS** (`deploy-production` skipped).
- [#387](https://github.com/phongtran278/PlotFlow/pull/387) (`PF-DESIGN-PRIMITIVES-01`): bound `PlotFlowControls.css` (primary hover, checkbox, switch, segmented control) and `ProductShell.css` chrome/surfaces (hub canvas, active filter, sticky Detail chrome, empty poster framing; `.tone-*` swatches preserved) to canonical tokens with `:focus-visible` coverage + contract test `workspace-primitives-tokens.test.mjs`; merged to staging at `0d837a3e`, post-merge staging deploy run `52251163289` **SUCCESS** (`deploy-production` skipped).
- [#389](https://github.com/phongtran278/PlotFlow/pull/389) (`PF-DESIGN-LANDING-OVERVIEW-01`): bound `Button.css` (preserving Liquid Glass & Material 3 homepage variants) and `OverviewWorkspace.css` (stage surfaces, header controls, coverage/warning panel + `:focus-visible`) to canonical tokens, and verified `ProjectLanding.css` keeps raw hex scoped strictly to `--pf-project-tone` + contract test `landing-overview-tokens.test.mjs` (14/14 total Design System contract tests PASS); PR CI `52252454212` **PASS**, merged to staging at `98b3a1f1`. See [Waves 6-8 checkpoint](checkpoints/2026-12-28-design-system-waves-6-8.md).
- Next: confirm staging deploy of `98b3a1f1` and execute live staging QA across Saigon Park and Green Paradise (all 8 Design System waves) before integrating approved shared renderers into CMS template registry/preview. No production or database rollout in this workstream.
