# PF-CMS-06B-FIX-07 — Retry-safe legacy CMS creation

- Status: VERIFY
- Updated: 2026-12-26T02:16:39.204Z
- Branch: task/PF-CMS-06B-FIX-07
- Source commit: 42ee2054d0c047551de068f65f2d96d4443a0be4
- PR: https://github.com/phongtran278/PlotFlow/pull/358 (draft, stacked on #357)
- Goal: Resolve unknown create outcomes safely for Blog, Landing and Project Registry.
- Completed: Studio uses existing same-tab retry key helper for the three create routes, with localized ambiguous-outcome errors. Strict optional UUIDv4 key shared with configuration. Migration 007 proposes immutable creator/type/key receipts with typed foreign keys and payload hash; transaction-scoped advisory lock serializes retries, creation and receipt commit or roll back together. Replay checks current write rights, rejects mismatched input and returns current record without another revision/audit write.
- Remaining: Full PostgreSQL concurrency/actor-revocation CI on retargeted review; approved staging-only migration 006 then 007 before new Studio; media upload and update/publish/restore/transition unknown-outcome handling remain separate; remaining list/error/validation/release gates.
- Changed files: app/cms-admin/{configuration-create.mjs,ConfigurationStudio.jsx,main.jsx,LandingBuilder.jsx,ProjectRegistry.jsx}; services/cms-api/src/{create-receipt.js,configuration.js,api.js,postgres.js}; migration 007; API/DB tests, browser fixture and CI.
- Tests: 57/57 local Node tests, Vite build, Chromium synthetic lost-ack retry for all three editors, embedded PostgreSQL seven migrations (fixture database-name substitution only) with role/RLS, replay after later edit, failed transaction rollback and append-only receipt checks passed. Real PostgreSQL simultaneous writes and actor revocation tests added, pending full CI.
- Staging: Not deployed; no live data or migration.
- Production: Unchanged.
- Blockers: Full CI and separately authorized staging database migration/release.
- Dependencies: #357 head c62e325c86c1ac83c1afed605071b3d148b963e8; #356/#354/#353 (combined first three checks green).
- Next action: Review stacked candidates as one source for full CI; plan media retry separately because object storage and SQL differ; no automatic merge, migrate or deploy.

## Limits
Only keyed creates (same exact normalized payload) are protected. Existing unkeyed callers and natural uniqueness constraints remain unchanged. Session storage is per tab; landing section IDs are generated locally, so a recreated form after reload may have a different key. Receipt replay returns the current record, not a stale snapshot. Migration 007 requires 006 and must be applied only by an approved staging migrator before the new keyed UI is deployed; keyed creates fail closed if receipts are absent.
