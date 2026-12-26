# PF-CI-005 — Isolated State API artifact rehearsal

- Status: IN_PROGRESS
- Updated: 2026-12-26T11:05:03Z
- Branch: task/PF-CI-005
- Source commit: 2ea5a0584bb5220a767ce686788eb5129458bd50
- PR: Draft review (find by task ID)
- Goal: Rehearse the GitHub-built State API artifact on a separate Cloudflare Worker without production, shared staging, or real data changes.
- Completed: Verified the existing candidate from run 51937288123, its full checksums, source SHA, workflow SHA and bundle SHA. Created a standalone Cloudflare rehearsal Worker, with no Git build connection, variables, or storage bindings. Added branch-only isolated workflow with separate environment gate, explicit run marker, and no-bundle verification.
- Remaining: Credentialless branch CI; separate narrowly scoped Worker token and protected environment approval/configuration; actual no-bundle upload and five live smoke checks; disarm/revoke rehearsal token; verify production refs/deployment unchanged.
- Changed files: .github/workflows/state-api-isolated-rehearsal.yml; task/board/checkpoint/changelog documentation.
- Tests: Local YAML parse, shell syntax, original seven-file checksum list, pinned candidate verification, bundle SHA and both isolated config assertions passed. The previous offline runtime rehearsal is recorded in PR #369. Live deployment not yet run.
- Staging: Shared staging not changed; isolated Worker created with only template code. No real credentials or bindings connected.
- Production: Actual legacy API and UI refs unchanged at start; no production release, cutover, native build setting change or data migration authorized.
- Blockers: Dedicated isolated Worker-only credential and environment authorization pending; do not use the production deployment token or an account-wide token.
- Dependencies: Candidate run 51937288123, artifact 17907604525 (seven-day retention); reviewed source 2aef5c2111cf8c76f48b207d86566fe0443d4b28; workflow 2ea5a0584bb5220a767ce686788eb5129458bd50; prior draft PR #369.
- Next action: Verify branch-only credentialless CI. Only with approved isolated token, configure separate environment restricted to task/PF-CI-005; trigger explicit rehearsal, inspect smoke results, and disarm. Stop if candidate has expired or deployment identity differs.

## Guardrails

A successful rehearsal tests artifact reuse, Cloudflare runtime and fail-closed access only. No production credentials, routes, Azure/Postgres bindings, migration, or shared staging changes. The five live smoke tests intentionally reject synthetic project state reads and writes. Full authorized live database integration is a separate task. Do not merge this one-off branch to main merely to run the rehearsal.
