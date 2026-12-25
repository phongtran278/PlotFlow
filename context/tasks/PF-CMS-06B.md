# PF-CMS-06B — Tenant-scoped Configuration Studio

- Status: VERIFY
- Updated: 2026-12-25T17:01:15.076Z
- Branch: qa/direct-staging-deploy
- Source commit: 2d1d4bfb96bb46fb2bbcabeea7b1d29aec1fcefa
- PR: [#346](https://github.com/phongtran278/PlotFlow/pull/346), merged into staging source
- Goal: Tenant-scoped typed configuration drafts, isolation and versioned restore; staging only
- Completed: GitHub confirms PR #346 merged; its scope includes team/project roles, RLS, immutable config revisions, typed Studio controls and disposable fixtures.
- Remaining: Reconcile source with actual staging deployment; verify RLS/API/UI behavior, migration 005 and feature flag status; assess remaining onboarding/revocation and tenant-aware media boundaries per runbook.
- Changed files: See PR #346 Files changed and [Phase 06B runbook](https://github.com/phongtran278/PlotFlow/blob/2d1d4bfb96bb46fb2bbcabeea7b1d29aec1fcefa/docs/architecture/PLOTFLOW_CMS_PHASE_06B_TENANT_CONFIGURATION.md).
- Tests: GitHub observed success at source SHA in [CMS foundation run 51813293395](https://github.com/phongtran278/PlotFlow/actions/runs/51813293395) (API, disposable PostgreSQL isolation/concurrent writes, gateway, Admin build/browser fixture) and [browser regression run 51813293370](https://github.com/phongtran278/PlotFlow/actions/runs/51813293370). No tests rerun for this handoff.
- Staging: Source merge and CI verified; live Worker/database, migration, feature flag and authenticated synthetic-tenant acceptance not independently verified.
- Production: Release ref observed 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9; live production not independently verified. No release approval is implied.
- Blockers: Migration, flag enablement, real grants and live rollout require separate operator/owner approval; do not infer them from green CI.
- Dependencies: Phase 06A contract and Phase 06B rollout gates; tenant-aware onboarding/assets and Engine activation are outside this phase.
- Next action: Read the current staging source/runbook and PR #346 checks; confirm the current authorized task, then audit actual code and acceptance gaps without modifying/deploying live resources.

## Evidence boundaries

This checkpoint records GitHub evidence, not a claim that CMS is live. If continuing work, establish a distinct task ID/branch for each scoped follow-up.
