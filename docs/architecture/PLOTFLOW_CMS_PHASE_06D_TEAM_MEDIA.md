# Phase 06D — Tenant-scoped media library and quotas

Review candidate; staging-only. Extends Phase 06B/06C tenant configuration and team access with isolated per-team/per-project private media storage and enforced storage quotas. Does not alter legacy editorial media (`images/<uuid>.webp`), Engine, or production.

## Architecture and isolation
- **Storage key isolation:** Tenant assets are stored strictly under `tenants/{team_id}/projects/{project_id}/{asset_id}.webp` inside the private staging container, validated in both SQL (`CHECK` constraint) and `azure-media.js`. Legacy editorial keys (`images/{id}.webp`) remain untouched and separate.
- **No public API:** All tenant media routes live under `/v1/cms/admin/team-media/...` and require verified Cloudflare Access identity plus active team/project authorization. Responses use `cache-control: private, no-store`, `x-content-type-options: nosniff`, `x-robots-tag: noindex, nofollow`, and `content-security-policy: default-src 'none'; sandbox`.
- **Role matrix (enforced in PostgreSQL `SECURITY DEFINER` functions with `ENABLE ROW LEVEL SECURITY` and zero app table privileges):**
  - Read (`GET` list / `GET|HEAD` asset): platform `owner`, active `team_admin` of the team, or active `member` with any active grant (`project_admin`, `designer`, `viewer`) on the project.
  - Write (`POST` upload / `POST` archive): platform `owner`, active `team_admin`, or active `project_admin` on the project. `designer` and `viewer` are read-only (`403 team_media_forbidden`).
  - Cross-team / revoked members receive `404 team_media_not_found`.
- **Quotas (serialized per team via `SELECT ... FROM cms.teams FOR UPDATE`):**
  - Max 500 active assets per team
  - Max 100 MiB (104,857,600 bytes) active storage per team
  - Max 200 active assets per project
  - Max 3 MiB per canonical WebP asset (max 1920 px edge, pixel-decoded server-side)
  - Archiving hides an asset and immediately releases its quota while retaining the private object for safety/audit.
- **Idempotent retry:** Deterministic `asset_id` derived from `(team_id, project_id, name, alt, category, sha256)` allows safe retries without duplicating blobs or quota.

## Feature gates (fail closed)
Requires ALL of:
1. `CMS_ENV=staging`, `CMS_ENABLED=1`, `CMS_CONFIG_ENABLED=1`, `CMS_MEDIA_ENABLED=1`
2. `CMS_TEAM_MEDIA_ENABLED=1` (off by default)
3. Configured media store (`azureMediaConfigured(env)` or test store)
4. Migration `010_team_media.sql` applied (`cms.team_media_schema_version = 1`)

## Release gates
1. CI unit/API tests, disposable PostgreSQL 17 RLS/role/quota integration tests, Admin Vite build, and Chromium browser smoke pass.
2. Separately authorized staging DB backup and sequential migration `009_team_access.sql` then `010_team_media.sql` on `plotflow_cms_staging` as `plotflow_cms_staging_migrator`.
3. Enable `CMS_TEAM_MEDIA_ENABLED=1` on staging CMS Worker only and run synthetic QA. No production or Engine changes.
