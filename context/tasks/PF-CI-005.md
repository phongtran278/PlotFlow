# PF-CI-005 — Isolated State API artifact rehearsal

- Status: VERIFY
- Updated: 2026-12-26T12:23:34.340Z
- Branch: task/PF-CI-005
- Source commit: 21ad71af4d8ca477d0d040a3453c9aa90fac959a
- PR: #370 (draft)
- Goal: Rehearse the GitHub-built State API artifact on a separate Cloudflare Worker without production, shared staging, or real data changes.
- Completed: Owner-approved Worker-only token uploaded exact GitHub-built artifact (run 51944227093, original artifact SHA verified). Cloudflare dashboard showed fba084db, Ready, 100% traffic, Wrangler/API token; Wrangler CLI returned nonzero so original smoke skipped. Token revoked and absent from list. Removed deploy job and upload-token references from branch. Identified documented Cloudflare Sep 2026 cause (older Wrangler calls account-level /workers/subdomain post-deploy with HTTP 403/10000 on single-Worker Editor tokens; fixed in latest Wrangler per Cloudflare Sep 22, 2026 update). Upgraded rehearsal workflow to Wrangler 4.177.0 with Node >= 22.19.0 guard and sanitized dry-run error classifier (commit 6d1f73be). Re-verified via run 51946794930: verify (artifact reuse, no rebuild) and smoke-only (5/5 live checks) both succeeded. Verified no rehearsal secrets at repo level.
- Remaining: Owner must remove stale entries inside GitHub environment plotflow-state-api-rehearsal-deploy via UI after reauthentication (API returned HTTP 403 for this integration). Optional before production cutover: explicitly approve one fresh single-Worker upload test using Wrangler 4.177.0 to confirm exit code 0 end-to-end. No further deployment or merge authorized.
- Changed files: .github/workflows/state-api-isolated-rehearsal.yml; context/tasks/PF-CI-005.md; context/checkpoints/2026-12-26-isolated-artifact-rehearsal-wrangler-fix.md; context/CHECKPOINT.md; context/TASK_BOARD.md; context/CHANGELOG.md.
- Tests: Run 51946794930 verify (22s, Wrangler 4.177.0 --no-bundle --dry-run on reused artifact 17907604525, zero rebuild, byte-identical cmp) and smoke-only (5s, 5/5 live checks: /health 200, /diagnostics 200 all flags false, synthetic state GET/PUT 503 preview_state_disabled, unknown route 404) both succeeded. Handoff CI 51946801220 succeeded. Local bash -n, classifier regex test, git diff --check, and check-secrets.mjs passed. Historical runs 51944227093 (deploy nonzero after upload) and 51944732400 (5/5 smoke) retained.
- Staging: Shared staging untouched. Separate Cloudflare Worker now running verified candidate, with no real storage/auth; five smoke checks passed twice. No production routes or real data tested.
- Production: Final refs unchanged: main 2ea5a0584bb5220a767ce686788eb5129458bd50, actual legacy API source 2aef5c2111cf8c76f48b207d86566fe0443d4b28, production UI 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9, shared staging 4d26e10992f9e3c2c9ef780bc2d6a8a0b2db4b43. No production deploy, cutover, native build setting change or migration performed.
- Blockers: Integration token lacks environments/secrets permission (HTTP 403) and GitHub UI requires owner reauthentication to remove stale entries in plotflow-state-api-rehearsal-deploy. Historical run 51944227093 withheld raw Wrangler logs, so the documented /workers/subdomain 403/10000 root cause is not yet live-reproduced on our account with a fresh token.
- Dependencies: Candidate run 51937288123, artifact 17907604525 (expires 2027-01-02T10:52:40Z); reviewed source 2aef5c2111cf8c76f48b207d86566fe0443d4b28; workflow 2ea5a0584bb5220a767ce686788eb5129458bd50; prior draft PR #369.
- Next action: Owner deletes unused entries in plotflow-state-api-rehearsal-deploy (PLOTFLOW_REHEARSAL_DEPLOY_TOKEN, PLOTFLOW_REHEARSAL_ACCOUNT_ID, PLOTFLOW_REHEARSAL_ENABLED; keep PLOTFLOW_REHEARSAL_URL only until final smoke checks finish). Keep PR #370 draft; do not deploy production or merge without explicit approval.

## Guardrails

A successful rehearsal tests artifact reuse, Cloudflare runtime and fail-closed access only. No production credentials, routes, Azure/Postgres bindings, migration, or shared staging changes. The five live smoke tests intentionally reject synthetic project state reads and writes. Full authorized live database integration is a separate task. Do not merge this one-off branch to main merely to run the rehearsal.


## Agent-to-agent handoff — read this before taking another action

This task is the State API CI/CD ownership and isolated deployment rehearsal, **not** the CMS Phase 06C/Azure workstream. PR #370 is a draft; do not merge it as a release.

### Evidence to retrieve first

| Evidence | What it proves |
| --- | --- |
| [PR #370](https://github.com/phongtran278/PlotFlow/pull/370) and branch `task/PF-CI-005` | Actual review scope and current source. Re-check HEAD before changes. |
| [Candidate run 51937288123](https://github.com/phongtran278/PlotFlow/actions/runs/51937288123) | Original CI-built artifact, source and workflow SHA; download only if still available. Artifact ID 17907604525, bundle SHA256 `d36e7b0558cb7640cdabe43547bcc46dd411c5dff7b9f12c6e20f96d9b8dd58f`. It expires 2027-01-02 10:52 UTC; verify actual availability and integrity. |
| [Credentialless verification 51938733199](https://github.com/phongtran278/PlotFlow/actions/runs/51938733199) | Download/manifest/checksums and --no-bundle dry-run byte comparison; no cloud deployment. |
| [One-time deployment 51944227093](https://github.com/phongtran278/PlotFlow/actions/runs/51944227093), deploy job 160601571011 | GitHub verify passed but Wrangler returned a nonzero exit. Cloudflare independently showed version fba084db Ready, 100% traffic, uploaded by Wrangler/API token. The raw failure detail was deliberately not published. Do not claim the cause is known. |
| [Independent smoke-only run 51944732400](https://github.com/phongtran278/PlotFlow/actions/runs/51944732400) | 5/5 real isolated HTTP checks passed; no second upload, no build or real database access. |
| [Dated live record](../checkpoints/2026-12-26-isolated-artifact-rehearsal-live.md) | Sanitized milestone, exact environment/ref observations and scope limitations. |

### Safe continuation checklist

1. Read `AGENTS.md`, the latest branch checkpoint and PR metadata. Reconcile with current GitHub refs and active Cloudflare versions; do not assume these historical observations are current.
2. Review the one-time deploy workflow at commit `a1a91fcf17ec7f3eca635b66b04ca53f9ae96b46`. The current workflow (`.github/workflows/state-api-isolated-rehearsal.yml`) intentionally has **no cloud deploy job**, no upload secret references and does not trigger on ordinary handoff docs edits. Its two deliberate branch-only paths are credentialless verification (`[verify-rehearsal]`) and smoke-only (`[run-isolated-smoke-only]`), triggered by reviewed workflow-file changes. Neither is production release authorization.
3. Diagnose the Wrangler post-upload failure from official Cloudflare/Wrangler documentation, the historical run and isolated Worker evidence. Distinguish completed upload, subsequent deployment/rollout, route configuration, CLI exit and smoke acceptance. Exact cause remains unknown; do not invent it or blindly re-upload. If another live write is necessary, obtain explicit owner approval first, use a time-limited token scoped solely to the existing isolated Worker `plotflow-state-api-rehearsal`, and retain only sanitized numeric error codes or narrowly allowlisted diagnostic categories (never raw credentials or private data in public GitHub logs). Do not broaden permissions to work around an error.
4. Clean up only the dedicated GitHub environment `plotflow-state-api-rehearsal-deploy` after authorized reauthentication: obsolete `PLOTFLOW_REHEARSAL_DEPLOY_TOKEN`, `PLOTFLOW_REHEARSAL_ACCOUNT_ID`, and gate `PLOTFLOW_REHEARSAL_ENABLED`. The Cloudflare token is already revoked; do not try to recover or reuse it. The URL secret `PLOTFLOW_REHEARSAL_URL` is needed by smoke-only; remove it only after any authorized follow-up checks are complete, or coordinate a new safe configuration. Verify cleanup actually persisted. Never inspect/change production or shared staging credentials.
5. Prefer verified artifact reuse with pinned checksum, rather than building the same revision twice. If the artifact expired, stop and obtain a fresh credentialless candidate from the explicitly reviewed source/CI workflow. Do not treat a new candidate as the old one.
6. Production acceptance requires a fully successful isolated deploy command plus runtime smoke evidence, reviewed production configuration, rollback plan and distinct owner approval. The existing 5/5 results establish runtime behavior only. Production and shared staging must not be changed in this handoff.
7. Update this task record and checkpoint with exact new evidence, test results, what's still blocked and a concrete next action before changing agents or running out of context. Keep PR #370 draft unless separately reviewed and explicitly authorized.

### Completion criteria for the follow-up

- Explain the post-upload nonzero exit with reproducible, sanitized evidence, or explicitly record why it remains unverified.
- Demonstrate an authorized isolated no-bundle deployment with an unambiguously successful CI exit and live checks; no real data, no broad token, no duplicate app build.
- Confirm revoked/unused test credentials and gate entries are cleaned up; record any reauthentication blocker rather than bypassing it.
- Confirm no production or shared staging changes and preserve the handoff. Production release is a separate decision.
