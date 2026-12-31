# PF-CMS-06D-MEDIA-01 — Tenant-scoped media library and quotas

- Status: IN_PROGRESS
- Updated: 2026-12-26T13:15:00Z
- Branch: task/PF-CMS-06D-MEDIA-01
- Source commit: pending
- PR: pending
- Goal: Add independently gated staging-only tenant-scoped WebP media library with isolated storage prefixes, per-team/project quotas, role enforcement, and bilingual Studio UI.
- Completed: Migration `010_team_media.sql`, Azure tenant key validation, `team-media.js`, `team-media-repository.js`, `api.js`/`postgres.js` integration, bilingual `TeamMediaStudio.jsx`, unit/API tests, PostgreSQL 17 integration tests, Chromium browser smoke, CI workflow update, and architecture doc.
- Remaining: Run local tests/build, open PR against `qa/direct-staging-deploy`, verify full GitHub Actions CI passes, merge double-gated OFF if green, and update portable AI handoff on `main`. Live activation awaits authorized Azure DB migrations `009` + `010` and staging flag `CMS_TEAM_MEDIA_ENABLED=1`.
- Changed files: `010_team_media.sql`, `azure-media.js`, `team-media.js`, `team-media-repository.js`, `api.js`, `postgres.js`, `TeamMediaStudio.jsx`, `main.jsx`, `studio.css`, `team-media.test.mjs`, `postgres.integration.mjs`, `team-media-browser-smoke.mjs`, `cms-foundation-ci.yml`, `PLOTFLOW_CMS_PHASE_06D_TEAM_MEDIA.md`.
- Tests: Pending local run and GitHub Actions CI.
- Staging: Not yet merged; double-gated OFF (`CMS_TEAM_MEDIA_ENABLED=1` and migration `010` required).
- Production: Unchanged.
- Blockers: Live staging activation requires authorized Azure PostgreSQL migrations `009` and `010` plus `CMS_TEAM_MEDIA_ENABLED=1`.
- Dependencies: Phase 06B (`005`–`008`), Phase 06C (`009_team_access.sql`), `CMS_CONFIG_ENABLED=1`, `CMS_MEDIA_ENABLED=1`.
- Next action: Run local unit tests and Admin build, push branch, open PR against `qa/direct-staging-deploy`, verify CI passes.
