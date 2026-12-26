# PF-CI-001 — Single-owner CI and deployment

- Status: VERIFY
- Updated: 2026-12-26T01:48:06.348Z
- Branch: task/PF-CI-001
- Source commit: 18636a54bcd2228d8170a08b498cf1936cc8f1e5
- PR: [#352](https://github.com/phongtran278/PlotFlow/pull/352), review into main.
- Goal: Use GitHub Actions for build/test and verified releases, Cloudflare for UI/API runtime, preserve all current environments and data; plan eligible supplemental benefits and suitable Azure storage/database.
- Completed: Audited public workflow sources at staging/production refs, confirmed successful UI and isolated State API deployment jobs, and documented ownership, native build configuration policy (including retiring unnecessary native PR previews without disabling the legacy production route) and safe cutover gates. Follow-up [PF-CI-002 PR #355](https://github.com/phongtran278/PlotFlow/pull/355) successfully compiled a validation-only production-targeted State API candidate in GitHub Actions.
- Remaining: Verify external build settings and running deployments via authorized dashboard; complete the protected production State API release path and isolated staging acceptance (PF-CI-002); assess separate Pages targets and further duplicate-test optimization; review authorized private billing/eligibility and dependency evidence before any Azure change or provisioning.
- Changed files: docs/operations/CI_BUILD_OWNERSHIP.md; context/TASK_BOARD.md, context/tasks/PF-CI-001.md, context/CHECKPOINT.md, context/checkpoints/2026-12-26-ci-build-ownership.md, context/CHANGELOG.md, context/DECISIONS.md.
- Tests: Existing GitHub runs 51813293370 (staging UI/CMS), 49748583136 (isolated State API), 50436604083 (production UI), 51813293395 (CMS foundation) succeeded. Handoff CI passed at prior head 18636a54; production State API validation-only run [51822560781](https://github.com/phongtran278/PlotFlow/actions/runs/51822560781) passed. Latest checkpoint CI to be rechecked.
- Staging: Public CI source 2d1d4bfb96bb46fb2bbcabeea7b1d29aec1fcefa; external deployment status must be confirmed separately. No new staging release from this review branch.
- Production: Public CI source 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9; the production UI binding is the legacy-named State API. No new production release from this review branch.
- Blockers: Production State API needs a separately validated and approved replacement deploy route before disabling native builds. Azure resource/eligibility audit and cost approval required before new services or migration.
- Dependencies: Existing branch-specific workflows and environments, approved provider dashboard access, existing data contracts and storage runbooks.
- Next action: Review this docs-only PR, verify latest handoff CI and continue [PF-CI-002](https://github.com/phongtran278/PlotFlow/pull/355). Do not change existing production deployment, permissions or data until cutover is explicitly approved.

See [CI ownership runbook](../../docs/operations/CI_BUILD_OWNERSHIP.md). This public record intentionally excludes private provider dashboard evidence; confirm actual external settings independently.
