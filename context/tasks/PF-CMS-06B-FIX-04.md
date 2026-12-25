# PF-CMS-06B-FIX-04 — Blog admin pagination and totals

- Status: VERIFY
- Updated: 2026-12-25T17:32:59.023Z
- Branch: task/PF-CMS-06B-FIX-04
- Source commit: 0dc09e03cc52b9024fb30a6a505317b5ea297032
- PR: https://github.com/phongtran278/PlotFlow/pull/354 (draft, stacked on #353)
- Goal: Make blog draft records reachable beyond the old 100-row cap and report accurate dashboard totals.
- Completed: Added bounded page parameter, 50-row pages with deterministic ordering, one-SQL-snapshot full counts, bilingual page navigation, stale-response guard, and safe refresh after acknowledged mutation. Legacy no-page API retained for compatibility.
- Remaining: Review and retarget after #353 is approved and integrated; run full GitHub PostgreSQL/CI and authenticated staging acceptance; public blog, other list caps, idempotency, other editors' conflict recovery, constraint errors and release gates remain separate tasks.
- Changed files: app/cms-admin/main.jsx; services/cms-api/src/{api.js,postgres.js}; services/cms-api/tests/{api.test.mjs,postgres.integration.mjs}; services/cms-api/tools/browser-smoke.mjs.
- Tests: 48/48 local Node tests, Vite CMS build, Chromium synthetic fixture (105 records over 3 pages, dashboard total 105/63/42, saved write with failed list refresh, reload 106/63/43), embedded PostgreSQL SQL fixture (105 records, 63 published, deterministic complete traversal and empty page) passed. Added real PostgreSQL CI regression; full CI on stacked target not yet run.
- Staging: Unchanged; no authenticated live verification.
- Production: Unchanged.
- Blockers: Review and independent full CI pending.
- Dependencies: Combined review #353 head dcda6fb4e2d9f2c9a0032b70a9c63dfd343a34ba; CMS workflow run 51822326757 passed; broader masterplan/browser workflow was still running at this checkpoint.
- Next action: Review #353 and #354, run complete CI after retargeting, verify staging only with approval.

## Scope
Offset paging describes the current list at each request; concurrent updates can reorder records across pages, so refresh returns to page 1. No schema migration, public blog change, or database write beyond disposable test fixtures.
