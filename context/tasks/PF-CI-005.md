# PF-CI-005 — Isolated State API artifact rehearsal

- Status: IN_PROGRESS
- Updated: 2026-12-26T12:00:58Z
- Branch: task/PF-CI-005
- Source commit: a1a91fcf17ec7f3eca635b66b04ca53f9ae96b46
- PR: #370 (draft)
- Goal: Rehearse the GitHub-built State API artifact on a separate Cloudflare Worker without production, shared staging, or real data changes.
- Completed: Verified original artifact again (run 51944227093). Owner-approved Individual Workers Editor scoped only to rehearsal Worker uploaded exact prebuilt bundle. Cloudflare dashboard shows active version fba084db, 100% traffic, Ready, Wrangler/API token. Wrangler CLI exited nonzero after Cloudflare deployment; original workflow smoke step skipped. Token revoked and confirmed absent from Cloudflare token list. Removed deploy job from branch; only independent credentialless smoke-only job and optional dry-run remain.
- Remaining: Run five smoke checks against already active isolated version; remove stale GitHub secrets and gate after reauthentication if possible; confirm final refs.
- Changed files: .github/workflows/state-api-isolated-rehearsal.yml; task/board/checkpoint/changelog documentation.
- Tests: GitHub run 51944227093 verify passed; deploy step failed after real upload, as confirmed in Cloudflare dashboard. Original smoke test skipped. New workflow local YAML/Bash/JS checks passed, no cloud deployment job or upload-token reference remains.
- Staging: Shared staging not changed; isolated Worker created with only template code. No real credentials or bindings connected.
- Production: Rechecked main 2ea5a0584bb5220a767ce686788eb5129458bd50, actual legacy API source 2aef5c2111cf8c76f48b207d86566fe0443d4b28, production UI 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9, and shared staging 4d26e10992f9e3c2c9ef780bc2d6a8a0b2db4b43 unchanged. No production deploy, cutover, native build setting change or migration performed.
- Blockers: GitHub UI requires reauthentication to remove the now-revoked token secret and gate variable. Cloudflare token revoked; branch workflow has no upload path. URL secret temporarily retained for smoke-only job. Distinct post-deploy CLI failure remains undiagnosed; do not broaden scope or retry deployment.
- Dependencies: Candidate run 51937288123, artifact 17907604525 (seven-day retention); reviewed source 2aef5c2111cf8c76f48b207d86566fe0443d4b28; workflow 2ea5a0584bb5220a767ce686788eb5129458bd50; prior draft PR #369.
- Next action: Inspect smoke-only run (no deployment) and record each result. Remove leftover environment secrets/gate after GitHub reauthentication if available. Do not merge one-off workflow to main.

## Guardrails

A successful rehearsal tests artifact reuse, Cloudflare runtime and fail-closed access only. No production credentials, routes, Azure/Postgres bindings, migration, or shared staging changes. The five live smoke tests intentionally reject synthetic project state reads and writes. Full authorized live database integration is a separate task. Do not merge this one-off branch to main merely to run the rehearsal.
