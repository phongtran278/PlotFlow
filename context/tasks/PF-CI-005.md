# PF-CI-005 — Isolated State API artifact rehearsal

- Status: IN_PROGRESS
- Updated: 2026-12-26T11:56:37Z
- Branch: task/PF-CI-005
- Source commit: 42a93bc88076d7d06a3e358afbac41309acdafc3
- PR: #370 (draft)
- Goal: Rehearse the GitHub-built State API artifact on a separate Cloudflare Worker without production, shared staging, or real data changes.
- Completed: Created a standalone Cloudflare rehearsal Worker without a Git connection or real bindings. Downloaded and verified the exact original candidate via GitHub Actions run 51938733199; pinned SHA and no-bundle dry-run, including byte comparison, passed. Isolated GitHub environment created, restricted to exactly task/PF-CI-005 (one branch, zero tags), with zero secrets and variables. Deployment job skipped as designed.
- Remaining: Run isolated upload and five live smoke checks, disarm environment, revoke short-lived token, verify production and shared staging refs remain unchanged.
- Changed files: .github/workflows/state-api-isolated-rehearsal.yml; task/board/checkpoint/changelog documentation.
- Tests: Local YAML and Bash syntax, seven original checksums, pinned bundle SHA and isolated config assertions passed. GitHub isolated verification run 51938733199 succeeded; deployment skipped. Task handoff CI run 51938747339 succeeded. No live API upload or smoke checks yet; prior offline runtime rehearsal PR #369.
- Staging: Shared staging not changed; isolated Worker created with only template code. No real credentials or bindings connected.
- Production: Rechecked main 2ea5a0584bb5220a767ce686788eb5129458bd50, actual legacy API source 2aef5c2111cf8c76f48b207d86566fe0443d4b28, production UI 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9, and shared staging 4d26e10992f9e3c2c9ef780bc2d6a8a0b2db4b43 unchanged. No production deploy, cutover, native build setting change or migration performed.
- Blockers: None for isolated rehearsal. Owner approved dedicated test-only credential; no production permission, route, or data access. Environment gate is armed only for the one-time rehearsal.
- Dependencies: Candidate run 51937288123, artifact 17907604525 (seven-day retention); reviewed source 2aef5c2111cf8c76f48b207d86566fe0443d4b28; workflow 2ea5a0584bb5220a767ce686788eb5129458bd50; prior draft PR #369.
- Next action: Inspect the GitHub Actions run triggered by this explicit marker; report deployment and smoke results separately, then immediately disarm and revoke the isolated credential. Do not retry with broader permissions.

## Guardrails

A successful rehearsal tests artifact reuse, Cloudflare runtime and fail-closed access only. No production credentials, routes, Azure/Postgres bindings, migration, or shared staging changes. The five live smoke tests intentionally reject synthetic project state reads and writes. Full authorized live database integration is a separate task. Do not merge this one-off branch to main merely to run the rehearsal.
