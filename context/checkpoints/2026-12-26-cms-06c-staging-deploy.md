# CMS Phase 06C staging merge and deploy handoff — 2026-12-26

Recorded: 2026-12-26T12:38:47Z (UTC). Immutable dated record; docs-only handoff.

## Refs observed
- `main`: `2ea5a0584bb5220a767ce686788eb5129458bd50`
- `qa/direct-staging-deploy`: `821e69d794bfd119184f51982dd7888684ddd0b5` (merge commit of PR [#368](https://github.com/phongtran278/PlotFlow/pull/368))
- `release/direct-production-deploy`: `9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9` (unchanged)

## What completed
- Reviewed PR [#368](https://github.com/phongtran278/PlotFlow/pull/368) (`PF-CMS-06C-ACCESS-01`) safety gates:
  - Double-gated in `services/cms-api/src/api.js` behind `CMS_TEAM_ACCESS_ENABLED === '1'` AND `repo.teamAccessReady()` (schema migration `009` check; fails closed).
  - Migration `services/cms-api/migrations/009_team_access.sql` runs in a transaction with strict DB/role/schema guards (`plotflow_cms_staging`, `plotflow_cms_staging_migrator`, absent `plotflow` namespace, requires `cms.mutation_receipts` and `cms.configuration_schema_version = 1`), RLS, fixed `search_path` `SECURITY DEFINER` functions, `REVOKE ALL FROM PUBLIC`, least-privilege `GRANT EXECUTE` to `plotflow_cms_staging_app`.
- Marked PR #368 ready and merged into `qa/direct-staging-deploy` (`821e69d794bfd119184f51982dd7888684ddd0b5`).
- Verified post-merge GitHub Actions:
  - [PlotFlow CMS foundation checks 51948245644](https://github.com/phongtran278/PlotFlow/actions/runs/51948245644) — `success`.
  - [PlotFlow masterplan and browser regression 51948245619](https://github.com/phongtran278/PlotFlow/actions/runs/51948245619) — `media` `success`, `deploy-staging` `success` (CMS Worker + staging UI Worker deployed & verified), `deploy-production` `skipped`.

## What was NOT run (still gated outside this environment)
- No live Azure PostgreSQL backup or migration `009_team_access.sql` execution (no Azure credentials in this VM).
- No Cloudflare Worker environment variable change (`CMS_TEAM_ACCESS_ENABLED=1` NOT set).
- No live synthetic non-owner QA, no real user grants, no Cloudflare Access policy change.
- No Engine or production changes.

## Exact next steps for the next AI or operator
1. Verify live dedicated CMS staging database backup & confirm migration `009` is not yet applied (and `005`–`008` are present).
2. Apply `services/cms-api/migrations/009_team_access.sql` from commit `821e69d794bfd119184f51982dd7888684ddd0b5` via authorized temporary private-network job on Azure; remove the temporary job after verification.
3. Set `CMS_TEAM_ACCESS_ENABLED=1` on the **staging** CMS Worker only (keeping `CMS_CONFIG_ENABLED=1`).
4. Run synthetic staging QA (owner, team_admin, project_admin, viewer, unknown verified email, email mismatch, expiry/cancel, downgrade/revoke, lost-reply retry, legacy CMS regression).
5. Record live results in `context/tasks/PF-CMS-06C-ACCESS-01.md` and a new dated checkpoint before planning Phase 06D (pagination/quotas, tenant-owned media keys/pipeline, Engine adapter gates) or production promotion.
