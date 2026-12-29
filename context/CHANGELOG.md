# Context changelog
This records public-safe context changes, not application releases.

## 2026-12-19 — GitHub-first Context Foundation
- Added AI protocol, product-only identity, context index, architecture/design references, decisions, checkpoint and roadmap.
- Recorded actual audited refs and GitHub Actions results; distinguished CI deployment success from independent live QA.
- Added first immutable [checkpoint](checkpoints/2026-12-19-context-foundation.md).
- No source/config/data changes; no deployment. Pending review. GitHub metadata is authoritative for PR/merge state.

## 2026-12-25 — Task-level handoff
- Added board, isolated task records and template; seeded CMS Phase 06B from GitHub source/CI evidence without asserting live acceptance.
- Added one-command reviewed task checkpoint commit/push and read-only PR check, plus fixture tests.
- Updated agent and handoff protocols. No application, deployment or database changes; review PR and CI are authoritative.

## 2026-12-26 — Single-owner build and release review
- Registered PF-CI-001 and [CI ownership runbook](../docs/operations/CI_BUILD_OWNERSHIP.md), citing verified GitHub Actions release jobs and maintaining distinct environment ownership.
- Documented legacy production API exception, preview behavior, safe cutover gates and Azure/education eligibility review. Docs-only review; no application code, workflow or data changes.

- Follow-up: registered PF-CI-002 review PR #355, cited successful credentialless production API compile and artifact; appended [validation checkpoint](checkpoints/2026-12-26-state-api-validation.md). No new production release authorized.

- PR #352 merged into main; unchanged deployment refs verified. Added PF-CI-003 protected release proposal and [checkpoint](checkpoints/2026-12-26-protected-api-release.md). Review-only workflow; no production or database change.
- PF-CI-005: added isolated branch-only rehearsal workflow to reuse the verified artifact from run 51937288123; isolated Worker created with no bindings or Git build link. Credentialless verification only until a dedicated protected environment is approved. No production or shared staging changes.

- PF-CI-005 milestone: GitHub artifact reuse/no-bundle dry-run succeeded (run 51938733199); deployment intentionally skipped. Isolated branch-only environment created without secrets/variables; task handoff CI succeeded. Live test remains gated.

- PF-CI-005 live milestone: verified candidate uploaded to isolated Worker; Wrangler CLI nonzero but separate 5/5 HTTP smoke checks passed (run 51944732400). Dedicated token revoked, deploy workflow disarmed, no real data or production changes. Cleanup and post-upload diagnostics remain before official cutover.

- PF-CI-005 Wrangler fix: documented Cloudflare Sep 2026 `/workers/subdomain` HTTP 403/10000 behavior for single-Worker tokens on older Wrangler; upgraded rehearsal workflow to `wrangler@4.177.0` with Node >= 22.19.0 guard and sanitized dry-run classifier (`6d1f73be`). Run 51946794930 passed both `verify` (artifact reuse, no rebuild) and `smoke-only` (5/5). Repo-level secrets clean; environment secret cleanup requires owner UI reauthentication (API 403). No production or staging changes.

## 2026-12-26 — CMS Phase 06C staging merge & handoff
- Merged PR [#368](https://github.com/phongtran278/PlotFlow/pull/368) (`PF-CMS-06C-ACCESS-01`) into `qa/direct-staging-deploy` at `821e69d794bfd119184f51982dd7888684ddd0b5`.
- Verified post-merge [CMS CI 51948245644](https://github.com/phongtran278/PlotFlow/actions/runs/51948245644) and [regression + deploy-staging 51948245619](https://github.com/phongtran278/PlotFlow/actions/runs/51948245619) succeeded; `deploy-production` skipped.
- Code is double-gated OFF (`CMS_TEAM_ACCESS_ENABLED=1` and schema migration `009` check). No database migration, flag change, real grant, Engine, or production change executed.
- Registered `PF-CMS-06C-ACCESS-01` on `TASK_BOARD.md`, updated `CHECKPOINT.md`, added [task record](tasks/PF-CMS-06C-ACCESS-01.md) and immutable [checkpoint](checkpoints/2026-12-26-cms-06c-staging-deploy.md).

## 2026-12-26 — Production State API Wrangler 4.177.0 upgrade (PF-CI-006)
- Added PF-CI-006 production State API workflow upgrade (`wrangler@4.177.0`, Node `>= 22.19.0` check, sanitized failure classification) and [checkpoint](checkpoints/2026-12-26-production-api-wrangler-upgrade.md). Verified via PR #371 credentialless `candidate` and `handoff` CI; no production dispatch.
- Merged PR #370 (`07f57194`) and PR #371 (`1cc853a9`) into `main`; verified `plotflow-state-api-rehearsal-deploy` deleted (`HTTP 404`); marked `PF-CI-005` and `PF-CI-006` `DONE`; closed 7 superseded non-CMS PRs (`#369, #355, #182, #111, #116, #115, #78`, branches preserved). Recorded in [hygiene checkpoint](checkpoints/2026-12-26-ci-board-sync-and-pr-hygiene.md).

## 2026-12-26 — CMS Phase 06D tenant-scoped media staging merge & handoff
- Merged PR [#374](https://github.com/phongtran278/PlotFlow/pull/374) (`PF-CMS-06D-MEDIA-01`) into `qa/direct-staging-deploy` at `d29bc17002b8aadd27ae6ccb406a61ba74e17b70`.
- Verified post-merge [CMS CI 51953834553](https://github.com/phongtran278/PlotFlow/actions/runs/51953834553) and [regression + deploy-staging 51953834652](https://github.com/phongtran278/PlotFlow/actions/runs/51953834652) succeeded (`deploy-production` skipped).
- Feature is double-gated OFF (`CMS_TEAM_MEDIA_ENABLED=1` and schema migration `010` check). No database migration, flag change, real grant, Engine, or production change executed.
- Registered `PF-CMS-06D-MEDIA-01` on `TASK_BOARD.md`, updated `CHECKPOINT.md`, added [task record](tasks/PF-CMS-06D-MEDIA-01.md) and immutable [checkpoint](checkpoints/2026-12-26-cms-06d-staging-deploy.md).

## 2026-12-28 — Design System refactor checkpoint
- Registered all 8 Design System foundation waves (`#377, #378, #379, #382, #383, #385, #387, #389`) plus CMS builder waves 9–10:
  - Wave 9 `PF-DESIGN-CMS-BUILDER-01` (#391): shared `landingTemplates.mjs`, 1-click starter templates, drag-and-drop section reordering in `LandingBuilder.jsx`, tokenized `studio.css`; merged to staging `29489d1f`, post-merge CMS CI `52278982419` & staging deploy `52278982449` **SUCCESS**.
  - Wave 10 `PF-DESIGN-CMS-PREVIEW-01` (#393): shared `LandingLivePreview.jsx/.css` (Desktop/Mobile `390px` toggle, 100% tokenized, XSS-safe JSX, sanitized `brandColor`) integrated side-by-side into `LandingBuilder.jsx`; merged to staging `932f88b2`, post-merge CMS CI `52284061232` & staging deploy `52284061260` **SUCCESS**.
  - Wave 11 `PF-DESIGN-DETAIL-PARITY-01` (#395): locked 12-col/8-col/4-col grid across Detail preview & setup modes, stabilized `.round1-canvas` 9-col track, removed vertical toolbar bounce, and tokenized all remaining raw hex overrides in `DetailExperience.css`, `DetailModeRecovery.css`, and `EmptyWorkspaceEnhancer.css`; merged to staging `4115e5b2`, staging deploy `52301375056` **SUCCESS**, visual QA verified **0px diff** across Saigon Park & Green Paradise at `1440×900`.
  - Wave 12 `PF-DESIGN-OVERVIEW-POLISH-01` (#397): fixed Overview button clipping, Connector hex overflow, mid-word wrap on Artwork check labels, empty-state CTA button styling, and missing EN/VI translations; merged to staging `8c96895f`, post-merge staging deploy `52431477167` **SUCCESS**.
  - Homepage revert `PF-DESIGN-HOME-REVERT-01` (#399): deleted experimental `app/site/material-home.css` and `VITE_PLOTFLOW_MATERIAL_HOME` flag per owner request to restore classic homepage on staging; merged to staging `ed0c413a`, post-merge staging deploy `52460028812` **SUCCESS**.
  - Wave 13 `PF-DESIGN-OVERVIEW-HEADER-01` (#401): tightened handover select width to hug content, unified Scope bar baselines, and refined Overview command bar spacing & left/right grouping; merged to staging `5b8ba76e`, post-merge staging deploy `52462449390` **SUCCESS**.
  - Wave 14 `PF-DESIGN-APPLE-TOOLBAR-01` (#403): applied Apple HIG single-CTA hierarchy (`Nhập căn` -> `secondary`, `Xuất` sole primary), contextual progressive disclosure for drawing stroke & auto-reset controls, and concentric radii; merged to staging `78ddf7d8`.
  - Wave 15 `PF-DESIGN-TOOLBAR-ALIGN-01` (#406): aligned Overview command bar full width while removing 2 legacy `!important` locks; merged to staging `5b231dae`, post-merge staging deploy `52469103251` **SUCCESS**.
  - Wave 16 `PF-DESIGN-TOOLBAR-ALIGN-02` (#411): kept Overview scope label single-line and flushed View/Export controls right (`margin-inline-start: auto` in `OverviewControlRailRuntime.css`); PR CI `52494078823` **PASS**, merged to staging `b8b3bccd`.
- See [Waves 6-8 checkpoint](checkpoints/2026-12-28-design-system-waves-6-8.md) and [Waves 9-10 checkpoint](checkpoints/2026-12-28-design-system-cms-waves-9-10.md).
- Review-only context; no application or production deployment changes in this handoff PR.

## 2026-12-29 — High-rise CMS staging QA and marker drag handoff
- Registered blueprint, configured workspace, inventory, plan persistence and direct marker drag workstreams; linked exact PRs, staging release and CI evidence.
- Recorded synthetic live draft creation and saved hierarchy propagation to private Overview/Detail; separated pending live inventory/plan writes and engine/export from verified behavior.
- Added [dated checkpoint](checkpoints/2026-12-29-cms-high-rise-staging-qa.md). Docs-only review; no application or deployment change in this PR.

- Follow-up: [marker drag CI milestone](checkpoints/2026-12-29-cms-plan-drag-ci.md) records both checks passed on exact head; staging merge not performed.
