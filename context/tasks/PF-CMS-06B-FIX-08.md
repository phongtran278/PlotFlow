# PF-CMS-06B-FIX-08 — Retry-safe CMS media and updates

- Status: VERIFY
- Updated: 2026-12-26T02:21:56.526Z
- Branch: task/PF-CMS-06B-FIX-08
- Source commit: 351d44a9a24f901fe44447d99cf75d7c0a2ff918
- PR: https://github.com/phongtran278/PlotFlow/pull/360 (draft, stacked on #358)
- Goal: Prevent repeated media uploads and recover unknown outcomes for versioned CMS writes without overwriting newer revisions.
- Completed: Exact optimized WebP bytes plus normalized name/alt/collection reuse existing metadata and verified private object, including legacy IDs. Deterministic private object ID recovers an orphan after an unknown SQL outcome. Quota and deduplication serialize in one transaction; no object deletion on ambiguous errors. UI shows reuse and avoids duplicate cards. Versioned Blog/Landing/Registry/Configuration writes use per-tab retry IDs with atomic, actor-scoped append-only receipts; replay requires current permission and the exact payload/version; later version returns conflict without rewriting.
- Remaining: Full CI with real PostgreSQL simultaneous requests, live storage latency/timeout and staging acceptance; review remaining audit and release gates.
- Changed files: 18 source/test/workflow files; see exact source commit. Migration 008 is proposed, not applied live.
- Tests: 60/60 local tests; Vite build; Chromium fixture including lost edit response/retry plus earlier creation, conflict and responsive flows; embedded PostgreSQL eight migrations (fixture database-name substitution only), all four editor replay groups, RLS/no deletion, media dedup passed; all 18 remote source files match local verified text. GitHub PR workflow runs absent at source SHA.
- Staging: Not deployed, no live data or migrations changed.
- Production: Unchanged.
- Blockers: Full CI and separately authorized staging-only migrations 006–008 and release; actual Azure integration not verified.
- Dependencies: #358 head ae1967881f99fc9ea26fe1543bba2a2bac70f1b7; #357/#356/#354/#353. Staging source distinct from review stack.
- Next action: Review one cumulative staging-targeted candidate for CI; then approved isolated staging migration and acceptance with Azure, including slow-storage and competing upload tests.

## Limits and decisions
Exact byte and metadata equality, not perceptual image matching. Different descriptions or collections intentionally remain separate; existing duplicates are not deleted. Media transaction holds the shared quota lock during bounded private object I/O; competing uploads may time out safely and need manual retry. A missing/corrupt committed object fails closed and requires reconciliation. Orphans from abandoned failed uploads are not automatically removed. Mutation retry IDs are same-tab and exact-input/version scoped; no automatic retry, historical/unkeyed callers retain optimistic locking, and keyed updates fail closed if migration 008 is absent. Receipt growth and cleanup policy remain future maintenance. GitHub CI and live staging are not inferred from local tests.
