# PF-CI-003 — Protected production State API release proposal

- Status: BLOCKED
- Updated: 2026-12-26T02:50:32.741Z
- Branch: task/PF-CI-003
- Source commit: 7624e28fa77fb5ac49ed5784d87451a505e5f3f9
- PR: [#359](https://github.com/phongtran278/PlotFlow/pull/359); open, ready for review, not merged.
- Goal: Prepare a protected, explicitly dispatched build-once release path for the actual production State API, without affecting the running environment.
- Completed: PR #352 passed handoff CI and merged into main (1f8f6d0ccbf3147a812156d3a8811ddb1a0b79cd); staging, production UI and legacy API source refs unchanged. Added proposed workflow and guard tests, exact approved source/config checks, credentialless artifact compilation and verification, gated protected release job and cutover runbook. Local tests and GitHub candidate CI succeeded. Dedicated environment setup was verified separately in the authorized dashboard; no credentials, enablement or production dispatch. Verify external settings again before any release.
- Remaining: Explicit merge authorization and latest head CI review; rehearse the exact candidate in an isolated staging target using synthetic data only; verify live configuration, rollback, token scope and dedicated protection; separate production cutover approval.
- Changed files: .github/workflows/state-api-production-release.yml, tools/production-state-api/, docs/operations/PRODUCTION_STATE_API_RELEASE.md, context/tasks/PF-CI-003.md, context/TASK_BOARD.md, context/CHECKPOINT.md, context/checkpoints/2026-12-26-protected-api-release.md, context/CHANGELOG.md.
- Tests: [Candidate run 51882942175](https://github.com/phongtran278/PlotFlow/actions/runs/51882942175) passed 47 API regression tests and 5 release guard tests, credentialless compile, no-bundle byte equality and artifact upload. Release job skipped. [Handoff run 51882942213](https://github.com/phongtran278/PlotFlow/actions/runs/51882942213) passed. PR #355 remains unmerged.
- Staging: No changes; source 2d1d4bfb96bb46fb2bbcabeea7b1d29aec1fcefa; earlier isolated API deployment recorded in run 49748583136. Source comparison confirms staging and production API entry, auth and PostgreSQL module blobs differ, despite same dependency lockfile. Current staging acceptance cannot establish parity of the reviewed production candidate. Do not overwrite shared staging or use live production data as a fixture.
- Production: No changes to deployment refs; existing UI source 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9; API source 2aef5c2111cf8c76f48b207d86566fe0443d4b28; no deployment job invoked. Live functional acceptance is a separate gate.
- Blockers: Merge pending explicit authorization; exact candidate isolated staging acceptance, live binding parity, recovery plan, dedicated credentials and controlled native-build cutover pending. No live release approved.
- Dependencies: Exact reviewed canonical API source, Wrangler version aligned with existing workflow, GitHub environment approval, Cloudflare runtime validation.
- Next action: Reconfirm current PR head checks and obtain explicit approval for PR #359 merge. Review authorized provider dashboard and prepare separate exact-candidate staging rehearsal; no release or native build changes until all gates pass. Do not merge PR #355.

See [protected release runbook](../../docs/operations/PRODUCTION_STATE_API_RELEASE.md).
