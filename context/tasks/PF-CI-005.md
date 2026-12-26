# PF-CI-005 — Isolated State API artifact rehearsal

- Status: VERIFY
- Updated: 2026-12-26T12:02:17Z
- Branch: task/PF-CI-005
- Source commit: 558207b5e47ba06815da726fd0691f27ed7936fa
- PR: #370 (draft)
- Goal: Rehearse the GitHub-built State API artifact on a separate Cloudflare Worker without production, shared staging, or real data changes.
- Completed: Owner-approved Worker-only token uploaded exact GitHub-built artifact (run 51944227093, original artifact SHA verified). Cloudflare dashboard showed fba084db, Ready, 100% traffic, Wrangler/API token; Wrangler CLI returned nonzero so original smoke skipped. Token revoked and absent from list. Removed deploy job and upload-token references from branch, leaving optional dry-run and smoke-only workflow. Independent run 51944732400 passed 5/5 live smoke checks against the deployed isolated API.
- Remaining: Diagnose Wrangler post-upload nonzero exit in a separate explicitly approved isolated investigation before production use; clean up leftover GitHub environment entries after reauthentication. No further deployment or merge authorized.
- Changed files: .github/workflows/state-api-isolated-rehearsal.yml; task/board/checkpoint/changelog documentation.
- Tests: Run 51944227093 verify succeeded; deployment job red despite active Cloudflare version; smoke-only run 51944732400 succeeded with /health 200, /diagnostics 200 and all auth/storage flags false, synthetic state GET 503 and PUT 503 (preview_state_disabled), unknown route 404; all bodies matched. Handoff CI 51944738840 succeeded. Local YAML/Bash/JS checks passed. No app rebuild during live rehearsal.
- Staging: Shared staging untouched. Separate Cloudflare Worker now running verified candidate, with no real storage/auth; five smoke checks passed. No production routes or real data tested.
- Production: Final refs unchanged: main 2ea5a0584bb5220a767ce686788eb5129458bd50, actual legacy API source 2aef5c2111cf8c76f48b207d86566fe0443d4b28, production UI 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9, shared staging 4d26e10992f9e3c2c9ef780bc2d6a8a0b2db4b43. No production deploy, cutover, native build setting change or migration performed.
- Blockers: GitHub UI requires reauthentication to remove stale environment entries; Cloudflare token already revoked and branch workflow contains no upload path (gate value may remain 1 but is unused). Wrangler CLI nonzero cause not retained by sanitized deploy log; cannot call new pipeline fully green.
- Dependencies: Candidate run 51937288123, artifact 17907604525 (seven-day retention); reviewed source 2aef5c2111cf8c76f48b207d86566fe0443d4b28; workflow 2ea5a0584bb5220a767ce686788eb5129458bd50; prior draft PR #369.
- Next action: On owner approval, investigate the post-upload CLI error without giving broader token authority; reauthenticate GitHub and delete unused rehearsal environment entries. Use the verified 5/5 smoke run as evidence of runtime acceptance, not CI deployment success. Keep PR #370 draft; no production cutover.

## Guardrails

A successful rehearsal tests artifact reuse, Cloudflare runtime and fail-closed access only. No production credentials, routes, Azure/Postgres bindings, migration, or shared staging changes. The five live smoke tests intentionally reject synthetic project state reads and writes. Full authorized live database integration is a separate task. Do not merge this one-off branch to main merely to run the rehearsal.
