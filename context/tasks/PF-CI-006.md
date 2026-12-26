# PF-CI-006 — Upgrade production State API release workflow to Wrangler 4.177.0

- Status: IN_PROGRESS
- Updated: 2026-12-26T12:36:50.809Z
- Branch: task/PF-CI-006
- Source commit: 956a620ae3f0142214db6e63ef24fcf92904c9a3
- PR: Opening draft PR against main
- Goal: Upgrade `.github/workflows/state-api-production-release.yml` from `wrangler@4.102.0` to `wrangler@4.177.0` with Node `>= 22.19.0` runtime checks and sanitized publish failure classification, validated via credentialless `candidate` CI on a draft PR without touching production, staging, or live data.
- Completed: Upgraded `.github/workflows/state-api-production-release.yml` (`8e520fd6`), verified local `git diff --check`, `node app/tools/check-secrets.mjs` (265 files), and `bash -n` on all 6 shell blocks; added immutable checkpoint and board/changelog entries.
- Remaining: Push branch, open draft PR to `main`, verify `Production State API release candidate` (`candidate` PASS, `release` skipped) and `PlotFlow task handoff` CI pass, then update task record to `VERIFY`.
- Changed files: `.github/workflows/state-api-production-release.yml`, `context/checkpoints/2026-12-26-production-api-wrangler-upgrade.md`, `context/TASK_BOARD.md`, `context/CHECKPOINT.md`, `context/CHANGELOG.md`, `context/tasks/PF-CI-006.md`
- Tests: Local `git diff --check`, `node app/tools/check-secrets.mjs` (265 files), `bash -n` (6/6 blocks) passed; GitHub Actions PR CI pending.
- Staging: Not modified or deployed (`origin/qa/direct-staging-deploy` unchanged at `4d26e10992f9e3c2c9ef780bc2d6a8a0b2db4b43`).
- Production: Not modified or deployed (`origin/release/direct-production-deploy` unchanged at `9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9`; `release` job cannot run on PRs).
- Blockers: None; merge and any future production release require explicit owner approval.
- Dependencies: Follow-up to `PF-CI-005` (draft PR #370); independent branch from `origin/main` (`2ea5a0584bb5220a767ce686788eb5129458bd50`).
- Next action: Open draft PR against `main` and observe `candidate` and `handoff` workflow runs.
