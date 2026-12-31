# PF-CMS-06B-FIX-05 — Retry-safe team and project creation

- Status: VERIFY
- Updated: 2026-12-26T01:43:28.796Z
- Branch: task/PF-CMS-06B-FIX-05
- Source commit: 4a3a088311b6b0b3f0d35e3ff4c19b693833233e
- PR: https://github.com/phongtran278/PlotFlow/pull/356 (draft, stacked on #354)
- Goal: Prevent duplicate keyed tenant team creation after lost response; replay configuration project creation.
- Completed: Studio keeps random request key until acknowledgment; same tab/re-entered normalized details reuse key after reload. API validates UUIDv4; database unique indexes scope key by creator and team; replay checks current permissions and rejects changed input. Separate additive migration 006 proposed. Legacy unkeyed clients unchanged.
- Remaining: Full GitHub PostgreSQL concurrent tests on retargeted PR; review and separately approve migration 006 before deploying new Studio; other CMS mutations and media retry protection remain separate.
- Changed files: app/cms-admin/{main.jsx,ConfigurationStudio.jsx,configuration-create.mjs}; services/cms-api/src/{configuration.js,configuration-repository.js}; migration 006, tests and browser fixture; CMS CI and Phase 06B docs.
- Tests: 51/51 local Node tests; Vite build; Chromium synthetic response-loss team reload and project retry; embedded PostgreSQL six migrations with fixture DB-name substitution only, runtime role/RLS and sequential replay plus mismatch/duplicate-code checks passed. Added real PostgreSQL concurrent and cross-team tests; not yet run on stacked GitHub target.
- Staging: No deployment, live database access, or migration.
- Production: No changes.
- Blockers: Full CI and review; explicit staging migration/deployment approval.
- Dependencies: #354 head 2f8f2418c9814bc4b9358ed5f2365250d6600d87, #353 both GitHub workflows passed.
- Next action: Review stacked candidates and run full CI; only apply 006 with separately authorized staging rollout. Continue other editor conflicts and mutation retry coverage.

## Limits
This is keyed creation protection only. Browser session storage is per tab, not permanent. If storage is cleared or a different tab/device creates the same team, there is no deduplication by name. Existing unkeyed callers retain previous behavior. No live database or permission change was made.
