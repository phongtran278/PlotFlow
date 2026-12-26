# PF-CMS-06D-MEDIA-01 — Tenant-scoped media library and quotas

- Status: VERIFY
- Updated: 2026-12-26T13:27:47Z
- Branch: qa/direct-staging-deploy
- Source commit: d29bc17002b8aadd27ae6ccb406a61ba74e17b70
- PR: [#374](https://github.com/phongtran278/PlotFlow/pull/374), merged into `qa/direct-staging-deploy`
- Goal: Add independently gated staging-only tenant-scoped WebP media library with isolated storage prefixes (`tenants/{team_id}/projects/{project_id}/{asset_id}.webp`), per-team/project quotas, role enforcement, and bilingual Studio UI.
- Completed: Implemented migration `010_team_media.sql`, Azure tenant key validation, private `/v1/cms/admin/team-media/*` API, PostgreSQL repository, bilingual `TeamMediaStudio.jsx`, unit/API tests (`team-media.test.mjs`), PostgreSQL 17 RLS/role/quota integration test, and Chromium browser smoke (`team-media-browser-smoke.mjs`). Merged PR #374 into `qa/direct-staging-deploy`; post-merge CMS CI and `deploy-staging` succeeded (`deploy-production` skipped).
- Remaining: (1) Authorized CMS staging DB backup; (2) apply `009_team_access.sql` then `010_team_media.sql` transactionally via temporary private-network Azure job and delete job; (3) enable `CMS_TEAM_ACCESS_ENABLED=1` and `CMS_TEAM_MEDIA_ENABLED=1` on staging CMS Worker only; (4) run live synthetic QA (upload, idempotent retry, viewer read-only denial, cross-team denial, archive & quota release).
- Changed files: See PR [#374](https://github.com/phongtran278/PlotFlow/pull/374) (`010_team_media.sql`, `azure-media.js`, `team-media.js`, `team-media-repository.js`, `api.js`, `postgres.js`, `TeamMediaStudio.jsx`, `main.jsx`, `studio.css`, `team-media.test.mjs`, `postgres.integration.mjs`, `team-media-browser-smoke.mjs`, `cms-foundation-ci.yml`, `PLOTFLOW_CMS_PHASE_06D_TEAM_MEDIA.md`).
- Tests: Post-merge [CMS foundation checks 51953834553](https://github.com/phongtran278/PlotFlow/actions/runs/51953834553) success (71 unit/API, 13 disposable PostgreSQL 17 integration, 4 gateway, 3 Chromium fixtures). Post-merge [masterplan & browser regression + deploy-staging 51953834652](https://github.com/phongtran278/PlotFlow/actions/runs/51953834652) success (`deploy-production` skipped). Pre-merge PR checks [51953279046](https://github.com/phongtran278/PlotFlow/actions/runs/51953279046) and [51953279069](https://github.com/phongtran278/PlotFlow/actions/runs/51953279069) success.
- Staging: Code deployed at `d29bc17002b8aadd27ae6ccb406a61ba74e17b70`. Feature remains inactive (fails closed) because `CMS_TEAM_MEDIA_ENABLED` is unset and migrations `009`/`010` have not been applied.
- Production: `9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9` unchanged; no production deploy.
- Blockers: Azure DB backup/migrations (`009` and `010`) require operator Azure VNet access outside this VM; `CMS_TEAM_MEDIA_ENABLED=1` gated behind migration completion.
- Dependencies: Phase 06B (`005`–`008`, `CMS_CONFIG_ENABLED=1`, `CMS_MEDIA_ENABLED=1`) and Phase 06C (`009_team_access.sql`).
- Next action: Run authorized staging DB backup + apply `009_team_access.sql` and `010_team_media.sql` + enable `CMS_TEAM_ACCESS_ENABLED=1` and `CMS_TEAM_MEDIA_ENABLED=1` on `plotflow-cms-api-staging` + run live synthetic QA.
