# Current checkpoint — PlotFlow

Recorded: 2026-12-26T10:55:00.082Z UTC. Scope: credentialless State API release rehearsal, not a product release.

| Ref | SHA | Observed state |
| --- | --- | --- |
| main | 2ea5a0584bb5220a767ce686788eb5129458bd50 | Protected workflow PR #359 merged; manual validate run succeeded |
| qa/direct-staging-deploy | 4d26e10992f9e3c2c9ef780bc2d6a8a0b2db4b43 | Independently advanced; read-only reference, not deployed by this task |
| release/direct-production-deploy | 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9 | Unchanged |
| fix/private-state-storage-guardrails-20261126 | 2aef5c2111cf8c76f48b207d86566fe0443d4b28 | Reviewed production State API source unchanged |

Read [TASK_BOARD.md](TASK_BOARD.md) and latest task records on their actual PR branches.

- [PF-CI-003](tasks/PF-CI-003.md): PR #359 merged into main; release deliberately unarmed. Historical record superseded by PF-CI-004.
- [PF-CI-004](tasks/PF-CI-004.md): [manual validation run 51937288123](https://github.com/phongtran278/PlotFlow/actions/runs/51937288123) passed all 52 CI tests and skipped production release; actual prebuilt artifact independently verified, 14 offline fixture tests, 2 negative artifact checks, 6 gate cases successful. See [rehearsal record](checkpoints/2026-12-26-release-rehearsal.md).
- [PF-CI-001](tasks/PF-CI-001.md) and [PF-CI-002](https://github.com/phongtran278/PlotFlow/pull/355): ownership plan and credentialless legacy-source validation; retain established native deployment route until explicit cutover is approved and live acceptance completed.
- [PF-CMS-06B](tasks/PF-CMS-06B.md): independently confirm latest CMS workstream and staging status; never bulk-promote.
- [PF-HANDOFF-001](tasks/PF-HANDOFF-001.md): portable task checkpoint.

Historical records: [CI ownership](checkpoints/2026-12-26-ci-build-ownership.md), [protected release](checkpoints/2026-12-26-protected-api-release.md). No production deploy, credential change, data migration or spending. Private live settings and recovery details stay outside public Git. Next: exact-candidate isolated live staging acceptance, then separate approval for production cutover.
