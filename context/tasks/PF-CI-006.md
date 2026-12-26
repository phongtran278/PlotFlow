# PF-CI-006 — Upgrade production State API release workflow to Wrangler 4.177.0

- Status: VERIFY
- Updated: 2026-12-26T13:00:20.940Z
- Branch: task/PF-CI-006
- Source commit: f3c54a9191b1747d04283f71c6927903582210f6
- PR: https://github.com/phongtran278/PlotFlow/pull/371 (draft, base `main`)
- Goal: Upgrade `.github/workflows/state-api-production-release.yml` from `wrangler@4.102.0` to `wrangler@4.177.0` with Node `>= 22.19.0` runtime checks and sanitized publish failure classification, validated via credentialless `candidate` CI on a draft PR without touching production, staging, or live data.
- Completed: Upgraded `.github/workflows/state-api-production-release.yml` (`8e520fd6`); added immutable checkpoint `context/checkpoints/2026-12-26-production-api-wrangler-upgrade.md` and board/changelog entries (`956a620a`); opened draft PR #371; verified credentialless `candidate` build and `handoff` check both PASS on GitHub Actions while `release` is skipped.
- Remaining: Owner review and explicit approval before merging PR #371 (and PR #370 for PF-CI-005); no production dispatch authorized.
- Changed files: `.github/workflows/state-api-production-release.yml`, `context/checkpoints/2026-12-26-production-api-wrangler-upgrade.md`, `context/TASK_BOARD.md`, `context/CHECKPOINT.md`, `context/CHANGELOG.md`, `context/tasks/PF-CI-006.md`
- Tests: Local `git diff --check`, `node app/tools/check-secrets.mjs` (265 files), `bash -n` (6/6 blocks) passed. GitHub Actions PR #371: `Test and prepare exact production API candidate` PASS (run `51948742533`, 26s, artifact `17912471440` / `plotflow-production-state-api-candidate-51948742533-1`, 172449 bytes, expires `2027-01-02T12:37:41Z`); `Owner-approved production State API deployment` skipped; `handoff` PASS (run `51948742506`, 17s).
- Staging: Untouched by this task (`origin/qa/direct-staging-deploy` observed at `821e69d794bfd119184f51982dd7888684ddd0b5`, no staging workflow triggered by PF-CI-006).
- Production: Untouched (`origin/release/direct-production-deploy` unchanged at `9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9`; `origin/main` unchanged at `2ea5a0584bb5220a767ce686788eb5129458bd50`; `origin/fix/private-state-storage-guardrails-20261126` unchanged at `2aef5c2111cf8c76f48b207d86566fe0443d4b28`; `release` job skipped on PR).
- Blockers: Owner review/approval required before merge; separate owner-only GitHub UI cleanup remains for stale secrets/vars in `plotflow-state-api-rehearsal-deploy` from PF-CI-005.
- Dependencies: Follow-up to `PF-CI-005` (draft PR #370); independent branch from `origin/main` (`2ea5a0584bb5220a767ce686788eb5129458bd50`).
- Next action: Await owner review on draft PR #371 (and PR #370); do not merge or dispatch production until explicitly approved.
