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

- Registered PF-CMS-06B-RELEASE-01 cumulative staging rollout readiness and [checkpoint](checkpoints/2026-12-26-cms-release-readiness.md). Final candidate CI and prior staging deployment verified; no migrations, live writes or production changes.

- Follow-up: staging-only rollout approved; dedicated CMS database confirmed, read-only Cloud Shell connection timed out. [Connectivity checkpoint](checkpoints/2026-12-26-cms-staging-connectivity.md) records pending backup, schema, deployment and acceptance. No application, database, provider setting or production changes.

- Later ref recheck: staging independently moved to `c8a4a956fb9c0d1384a21709ec0a2330d54243ef` (two overview auto-arrangement commits); candidate #361 is now 30 ahead / 2 behind. Preserve parallel work, reconcile and rerun CI before merge. Production unchanged and private database gate still blocked.

- Later rollout: recorded [CMS staging rollout and live QA](checkpoints/2026-12-26-cms-staging-rollout.md): authorized CMS-only backup and migrations 005–008 verified; #361 merged, CI/Worker/UI deploy success, staging-only configuration flag enabled and synthetic owner UI save/reload/restore/conflict verified. Non-owner live isolation and onboarding/activation remain gated. This docs PR is not production authorization.
