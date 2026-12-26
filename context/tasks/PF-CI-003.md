# PF-CI-003 — Protected production State API release proposal

- Status: VERIFY
- Updated: 2026-12-26T02:18:12.967Z
- Branch: task/PF-CI-003
- Source commit: 1e557903f1cd387c97d094d0746ef254dd2784d4
- PR: [#359](https://github.com/phongtran278/PlotFlow/pull/359); review only, not merged.
- Goal: Prepare a protected, explicitly dispatched build-once release path for the actual production State API, without affecting the running environment.
- Completed: PR #352 passed handoff CI and merged into main (1f8f6d0ccbf3147a812156d3a8811ddb1a0b79cd); staging, production UI and legacy API source refs unchanged. Added proposed workflow and guard tests, exact approved source/config checks, credentialless artifact compilation and verification, gated protected release job and cutover runbook. Local tests and GitHub candidate CI succeeded. Dedicated environment setup was verified separately in the authorized dashboard; no credentials, enablement or production dispatch. Verify external settings again before any release.
- Remaining: Review PR #359 and current head checks before merge; separately verify live config, isolated staging acceptance, rollback and token scope; obtain specific deployment approval before any cutover or release.
- Changed files: .github/workflows/state-api-production-release.yml, tools/production-state-api/, docs/operations/PRODUCTION_STATE_API_RELEASE.md, context/tasks/PF-CI-003.md, context/TASK_BOARD.md, context/CHECKPOINT.md, context/checkpoints/2026-12-26-protected-api-release.md, context/CHANGELOG.md.
- Tests: Five guard tests passed locally using reviewed config. GitHub [candidate run 51882541901](https://github.com/phongtran278/PlotFlow/actions/runs/51882541901) passed full API tests, compile, no-bundle byte comparison and artifact upload; protected deployment job skipped. [Handoff run 51882541839](https://github.com/phongtran278/PlotFlow/actions/runs/51882541839) passed. PR #355 [validation run 51879669584](https://github.com/phongtran278/PlotFlow/actions/runs/51879669584) passed; not merged into connected source. Check latest PR head CI before merge.
- Staging: No changes; current source 2d1d4bfb96bb46fb2bbcabeea7b1d29aec1fcefa.
- Production: No changes to deployment refs; existing UI source 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9; API source 2aef5c2111cf8c76f48b207d86566fe0443d4b28; no deployment job invoked. Live functional acceptance is a separate gate.
- Blockers: Review and approval to merge PR #359; explicit separate production approval, offline-to-live parity, isolated staging acceptance, rollback, dedicated credentials and controlled native-build cutover. Never widen existing UI environment or deploy from a PR.
- Dependencies: Exact reviewed canonical API source, Wrangler version aligned with existing workflow, GitHub environment approval, Cloudflare runtime validation.
- Next action: Review PR #359 checks and scope; obtain approval before merge. Keep dedicated environment unarmed. Do not merge PR #355 or dispatch release without separate approval.

See [protected release runbook](../../docs/operations/PRODUCTION_STATE_API_RELEASE.md).
