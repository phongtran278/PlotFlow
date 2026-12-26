# PF-CI-003 — Protected production State API release proposal

- Status: VERIFY
- Updated: 2026-12-26T02:14:22.656Z
- Branch: task/PF-CI-003
- Source commit: 1f8f6d0ccbf3147a812156d3a8811ddb1a0b79cd
- PR: Not opened; review only.
- Goal: Prepare a protected, explicitly dispatched build-once release path for the actual production State API, without affecting the running environment.
- Completed: PR #352 passed CI and merged into main (1f8f6d0ccbf3147a812156d3a8811ddb1a0b79cd); staging, production UI and legacy API source refs unchanged. Added proposed workflow and guard tests, exact approved source/config checks, credentialless artifact compilation and verification, gated protected release job and cutover runbook. Local five fixture tests and YAML parse passed.
- Remaining: Confirm GitHub CI and exact prebuilt no-bundle equality; configure dedicated protected environment without credentials or enablement, verify owner/branch protection; separately verify live config, staging acceptance, rollback and token scope; obtain specific deployment approval.
- Changed files: .github/workflows/state-api-production-release.yml, tools/production-state-api/, docs/operations/PRODUCTION_STATE_API_RELEASE.md, context/tasks/PF-CI-003.md, context/TASK_BOARD.md, context/CHECKPOINT.md, context/checkpoints/2026-12-26-protected-api-release.md, context/CHANGELOG.md.
- Tests: Five guard tests passed locally using reviewed config; GitHub full API tests, dry-run and artifact pending. PR #355 latest validation run 51879669584 passed; not merged into connected source.
- Staging: No changes; current source 2d1d4bfb96bb46fb2bbcabeea7b1d29aec1fcefa.
- Production: No changes; existing UI source 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9; API source 2aef5c2111cf8c76f48b207d86566fe0443d4b28; no deployment job invoked.
- Blockers: Review and CI; separate environment protection and explicit production approval, offline-to-live parity, isolated staging acceptance, rollback, dedicated credentials and controlled native-build cutover. Never widen existing UI environment or deploy from a PR.
- Dependencies: Exact reviewed canonical API source, Wrangler version aligned with existing workflow, GitHub environment approval, Cloudflare runtime validation.
- Next action: Review the PR candidate job and verify the dedicated environment is unarmed. Do not merge PR #355 or dispatch release without separate approval.

See [protected release runbook](../../docs/operations/PRODUCTION_STATE_API_RELEASE.md).
