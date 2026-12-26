# Checkpoint — 2026-12-26 Production State API Wrangler Upgrade (PF-CI-006)

- Recorded: 2026-12-26 (UTC)
- Task ID: `PF-CI-006`
- Branch: `task/PF-CI-006` (branched from `origin/main` at `2ea5a0584bb5220a767ce686788eb5129458bd50`)
- Source commit: `8e520fd6fb83809ea16bafc41bb2f2fa186f93a7`
- Scope: Review-only workflow upgrade for `.github/workflows/state-api-production-release.yml`; no production dispatch, no staging/data change, no merge.

## Summary of change

- Pinned workflow-level `WRANGLER_VERSION: '4.177.0'` (upgraded from `4.102.0`), addressing the documented Cloudflare Wrangler regression where Worker-scoped tokens (`Individual Workers — Editor`) could fail post-deploy on `/workers/subdomain` with HTTP 403 / error `10000` after activating the Worker version.
- Added explicit Node.js `>= 22.19.0` runtime verification before invoking `wrangler@4.177.0` in both `candidate` and `release` jobs, matching Wrangler `4.177.0` `engines.node`.
- Added `WRANGLER_HIDE_BANNER: 'true'` and temp log cleanup (`rm -f`) in both jobs.
- Added sanitized failure classification in the `release` publish step so failures emit only an allowlisted category, numeric HTTP status, and numeric Cloudflare error code while withholding and deleting raw Wrangler output.
- Preserved all existing fail-closed guards (`workflow_dispatch`, `refs/heads/main`, environment `plotflow-state-api-production-release`, explicit approval gates, and exact SHA-256 candidate artifact verification without rebuilding).

## Local verification (pre-PR)

- `git diff --check`: passed (exit 0).
- `node app/tools/check-secrets.mjs`: passed (265 text files checked, exit 0).
- `bash -n` on all 6 `run: |` shell blocks in `.github/workflows/state-api-production-release.yml`: all 6 passed.

## Protected refs unchanged

- `origin/main`: `2ea5a0584bb5220a767ce686788eb5129458bd50`
- `origin/qa/direct-staging-deploy`: `4d26e10992f9e3c2c9ef780bc2d6a8a0b2db4b43`
- `origin/fix/private-state-storage-guardrails-20261126`: `2aef5c2111cf8c76f48b207d86566fe0443d4b28`
- `origin/release/direct-production-deploy`: `9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9`

## Boundaries

- Review PR only; `release` job cannot execute on pull requests and remains strictly gated to approved `workflow_dispatch` on `main`.
- Follow-up to `PF-CI-005` (draft PR #370); independent branch from `main` so each PR stays single-scope.
