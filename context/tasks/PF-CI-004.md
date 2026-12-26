# PF-CI-004 — Validate merged State API release workflow

- Status: VERIFY
- Updated: 2026-12-26T10:55:35.379Z
- Branch: task/PF-CI-004
- Source commit: d4ce131e5cfc3eaeb97d744f8e918fa9e654ee93
- PR: [#369](https://github.com/phongtran278/PlotFlow/pull/369); evidence-only draft, not merged.
- Goal: Execute the merged workflow in validate-only mode and verify the exact prebuilt artifact with synthetic data without affecting live environments.
- Completed: PR #359 merged into main at 2ea5a0584bb5220a767ce686788eb5129458bd50. Manual workflow_dispatch validate mode passed, production release job skipped. Independently downloaded and verified the artifact, exercised the compiled module with synthetic data, rejected tampered bundle/wrong source, and rehearsed shell release-gate conditions locally. Evidence recorded in dated checkpoint and reusable isolated test example.
- Remaining: Authenticated exact-candidate live acceptance against a separate isolated target, real binding parity and rollback evidence, dedicated credentials and approved production transition. No shared staging overwrite.
- Changed files: context/tasks/PF-CI-004.md, context/TASK_BOARD.md, context/CHECKPOINT.md, context/CHANGELOG.md, context/checkpoints/2026-12-26-release-rehearsal.md, docs/operations/examples/rehearse-state-api-bundle.test.mjs. No runtime or workflow changes.
- Tests: [Run 51937288123](https://github.com/phongtran278/PlotFlow/actions/runs/51937288123) succeeded: 47 API and 5 release guard tests; artifact SHA checks and no-bundle comparison passed. 14 exact-bundle local fixture tests, 2 real artifact negative checks and 6 synthetic gate cases passed. No production job or live database calls.
- Staging: Shared staging advanced independently to 4d26e10992f9e3c2c9ef780bc2d6a8a0b2db4b43 as observed; not modified or deployed by this task; exact-candidate Cloudflare rehearsal still outstanding.
- Production: UI source 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9; State API source 2aef5c2111cf8c76f48b207d86566fe0443d4b28; confirmed unchanged. No publication or data migration. Production live functionality not tested by this task.
- Blockers: Live isolated acceptance and rollback, runtime config/credential verification, distinct explicit cutover approval; keep native builds unchanged until approved and verified.
- Dependencies: PR #359, successful run 51937288123 and its time-limited artifact, separate safe test target, protected release environment.
- Next action: Review evidence-only PR, plan/confirm isolated candidate target and authorized fixture data, test actual Cloudflare deployment without touching shared environments. Do not merge PR #355 or activate production.

See [dated evidence](../checkpoints/2026-12-26-release-rehearsal.md).
