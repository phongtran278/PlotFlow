# PF-CI-001 — Single-owner CI and deployment

- Status: VERIFY
- Updated: 2026-12-25T17:29:04.762Z
- Branch: task/PF-CI-001
- Source commit: a44170bac394a3bd19136002be690a28cdd1a735
- PR: [#352](https://github.com/phongtran278/PlotFlow/pull/352), draft review into main.
- Goal: Use GitHub Actions for build/test and verified releases, Cloudflare for UI/API runtime, preserve all current environments and data; plan eligible supplemental benefits and suitable Azure storage/database.
- Completed: Audited public workflow sources at staging/production refs, confirmed successful UI and isolated State API deployment jobs, and documented ownership, native build configuration policy (including retiring unnecessary native PR previews without disabling the legacy production route) and safe cutover gates.
- Remaining: Verify external build settings and running deployments via authorized dashboard; prepare separately reviewed and tested production State API replacement; assess separate Pages targets and further duplicate-test optimization; validate Azure and benefit eligibility without provisioning.
- Changed files: docs/operations/CI_BUILD_OWNERSHIP.md; context/TASK_BOARD.md, context/tasks/PF-CI-001.md, context/CHECKPOINT.md, context/checkpoints/2026-12-26-ci-build-ownership.md, context/CHANGELOG.md, context/DECISIONS.md.
- Tests: Existing GitHub runs 51813293370 (staging UI/CMS), 49748583136 (isolated State API), 50436604083 (production UI), 51813293395 (CMS foundation) succeeded. Handoff PR CI pending.
- Staging: Public CI source 2d1d4bfb96bb46fb2bbcabeea7b1d29aec1fcefa; external deployment status must be confirmed separately. No new staging release from this review branch.
- Production: Public CI source 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9; the production UI binding is the legacy-named State API. No new production release from this review branch.
- Blockers: Production State API needs a separately validated and approved replacement deploy route before disabling native builds. Azure resource/eligibility audit and cost approval required before new services or migration.
- Dependencies: Existing branch-specific workflows and environments, approved provider dashboard access, existing data contracts and storage runbooks.
- Next action: Review this docs-only PR and verify handoff CI; continue the legacy API cutover as a separate scoped task without changing existing production deployment or data until explicitly approved.

See [CI ownership runbook](../../docs/operations/CI_BUILD_OWNERSHIP.md). This public record intentionally excludes private provider dashboard evidence; confirm actual external settings independently.
