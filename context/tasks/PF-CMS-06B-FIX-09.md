# PF-CMS-06B-FIX-09 — Cumulative CMS regression review

- Status: VERIFY
- Updated: 2026-12-26T02:54:10.890Z
- Branch: task/PF-CMS-06B-FIX-09
- Source commit: 2a1643ad49f3d55e2db36e5c39e71d8b9d6b64fd
- PR: https://github.com/phongtran278/PlotFlow/pull/361 (draft against staging)
- Goal: Validate eight fixes together; address confirmed integration regressions without deploying.
- Completed: Verified stacked PR refs and cumulative diff; project archive now advances published landing page version and appends unpublish history atomically, invalidating stale publication receipts and old edits. API rejects escaped NUL, lone surrogate and out-of-range integer versions before writes; media metadata rejects malformed Unicode before storage. Blog JSONB storage size checked against original 32 KiB limit. Localized invalid text and storage-limit errors.
- Remaining: Final candidate CI, staging deployment acceptance (separate authorization), slow Azure storage/concurrency, migration order and rollback rehearsal. No new live database migration commanded.
- Changed files: Eight scoped source/test files in round 9; cumulative PR includes rounds 1–8.
- Tests: 63/63 local CMS tests and 4/4 local gateway tests passed. First round-9 source 0fa91eabbd53d50b0bdc7063e21188f4fa2becb2 passed real PostgreSQL integration, CMS build and Chromium fixture in GitHub run 51886663189; masterplan/browser run 51886663146 still in progress at checkpoint. Final source requires fresh CI after media metadata and localized messages.
- Staging: Base 2d1d4bfb96bb46fb2bbcabeea7b1d29aec1fcefa unchanged; no merge, deploy or live data change.
- Production: No changes or deployment by this task.
- Blockers: Final CI and independent staging acceptance; no permission to migrate live data or deploy.
- Dependencies: #353/#354/#356/#357/#358/#360; #349–351 included in #353.
- Next action: Verify final PR CI, then approve isolated staging migrations 006–008 and acceptance only in a separately authorized release task.

## Remaining limitations
Real Azure latency/availability and orphan reconciliation are not established by fixture tests. Media deduplication is exact bytes and metadata, not perceptual. Existing duplicates are not deleted. Team and project configuration lists remain capped at 200 and should be monitored/reviewed for larger tenants. No production impact is asserted beyond the unchanged deployment boundary and CI evidence. No global checkpoint overwritten on this staging-derived review branch.
