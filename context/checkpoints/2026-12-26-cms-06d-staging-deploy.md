# CMS Phase 06D tenant-scoped media staging deploy handoff — 2026-12-26

Recorded: 2026-12-26T13:27:47Z (UTC). Immutable dated record; docs-only handoff.

## Refs observed
- `main`: `7670e48` (before this docs-only handoff PR)
- `qa/direct-staging-deploy`: `d29bc17002b8aadd27ae6ccb406a61ba74e17b70` (merge commit of PR [#374](https://github.com/phongtran278/PlotFlow/pull/374))
- `release/direct-production-deploy`: `9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9` (unchanged)

## What completed
- Implemented **Phase 06D (`PF-CMS-06D-MEDIA-01`)** on `task/PF-CMS-06D-MEDIA-01`:
  - Additive migration `services/cms-api/migrations/010_team_media.sql` (strict DB/role/schema guards, `ENABLE ROW LEVEL SECURITY` + `REVOKE ALL` from `PUBLIC` and `plotflow_cms_staging_app`, `SECURITY DEFINER` functions with fixed `search_path`, serialized per-team quota lock: 500 assets / 100 MiB per team, 200 assets per project).
  - Tenant-isolated Azure storage key validation `tenants/{team_id}/projects/{project_id}/{asset_id}.webp` in `services/cms-api/src/azure-media.js` (legacy `images/{id}.webp` untouched).
  - Private authenticated routes under `/v1/cms/admin/team-media/...` (double-gated OFF behind `CMS_TEAM_MEDIA_ENABLED=1`, `CMS_CONFIG_ENABLED=1`, `CMS_MEDIA_ENABLED=1`, and schema `010` readiness).
  - Bilingual `app/cms-admin/TeamMediaStudio.jsx` (EN/VI) with quota summary, WebP upload, filter, copy ID, archive, and read-only mode.
  - Full test coverage: `team-media.test.mjs`, PostgreSQL 17 integration test in `postgres.integration.mjs`, and `team-media-browser-smoke.mjs` in Chromium.
- Merged PR [#374](https://github.com/phongtran278/PlotFlow/pull/374) into `qa/direct-staging-deploy` (`d29bc17002b8aadd27ae6ccb406a61ba74e17b70`).
- Verified post-merge GitHub Actions:
  - [PlotFlow CMS foundation checks 51953834553](https://github.com/phongtran278/PlotFlow/actions/runs/51953834553) — `success`.
  - [PlotFlow masterplan and browser regression 51953834652](https://github.com/phongtran278/PlotFlow/actions/runs/51953834652) — `media` `success`, `deploy-staging` `success` (CMS Worker + staging UI Worker deployed & verified), `deploy-production` `skipped`.

## What was NOT run (still gated outside this VM)
- No live Azure PostgreSQL backup or migrations `009_team_access.sql` / `010_team_media.sql` execution (no Azure credentials in this VM).
- No Cloudflare Worker env var change (`CMS_TEAM_ACCESS_ENABLED=1` and `CMS_TEAM_MEDIA_ENABLED=1` NOT set yet).
- No live synthetic QA, no real user grants, no Engine or production changes.

## Exact next steps for the next AI or operator
1. Backup `plotflow_cms_staging` and verify `009` and `010` are not yet applied.
2. Apply `services/cms-api/migrations/009_team_access.sql` then `services/cms-api/migrations/010_team_media.sql` from commit `d29bc17002b8aadd27ae6ccb406a61ba74e17b70` via temporary private-network Azure job; delete temporary job after verification.
3. Enable `CMS_TEAM_ACCESS_ENABLED=1` and `CMS_TEAM_MEDIA_ENABLED=1` on `plotflow-cms-api-staging` (staging only).
4. Execute synthetic staging QA for Phase 06C (invitations, roles, revocation, audit) and Phase 06D (upload, retry reuse, viewer read-only denial, cross-team denial, archive & quota release).
5. Record live acceptance evidence in `context/tasks/PF-CMS-06C-ACCESS-01.md` and `context/tasks/PF-CMS-06D-MEDIA-01.md`.
