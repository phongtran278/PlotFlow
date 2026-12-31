# PF-CMS-06B-FIX-06 — Conflict recovery for legacy CMS editors

- Status: VERIFY
- Updated: 2026-12-26T02:00:44.759Z
- Branch: task/PF-CMS-06B-FIX-06
- Source commit: 57b5ca657aac1cf375372971ce0c21491499ffd6
- PR: https://github.com/phongtran278/PlotFlow/pull/357 (draft, stacked on #356)
- Goal: Preserve local drafts on concurrent revision conflicts; review newer revision before retrying Blog, Landing or Registry saves/actions.
- Completed: Shared three-way merge of known fields; ordered blog body and landing sections are atomic, overlapping edits require explicit choice. Verify record identity, immutable fields and newer lock version; retain draft if newer GET fails; allow local download; no automatic write or lifecycle/publication retry. Fresh save uses new revision and existing API conflict guard.
- Remaining: Review stacked candidates, full CI and authorized staging acceptance; expand retry-safe mutations to other CMS functions, remaining list limits/error mapping/constraint validation and independent release gate.
- Changed files: app/cms-admin/{main.jsx,LandingBuilder.jsx,ProjectRegistry.jsx,RevisionRecovery.jsx,revision-merge.mjs,studio.css}; services/cms-api/{tests/revision-merge.test.mjs,tools/browser-smoke.mjs}.
- Tests: 54/54 local Node tests passed; Vite CMS build passed; Chromium synthetic fixture passed (Blog failed latest GET/retry and overlap, Registry independent changes and stale archive action no retry, Landing explicit latest selection with independent local edit, narrow mobile overflow check). Existing Phase 06B and prior fixture regressions passed.
- Staging: No live acceptance, migration or deployment.
- Production: No changes.
- Blockers: Full GitHub CI on retargeted branch and release approval.
- Dependencies: #356 head 6289a1a7d1bf6dd98aaa1bc62a21647d7aa7a5a7; #354; #353 full CI passed.
- Next action: Review #357 and run combined CI on approved review target. Continue other mutation retry safeguards; do not merge/deploy automatically.

## Limits
This is conservative top-level field reconciliation, not live collaborative text editing. Concurrent changes inside the same body/section array require choosing the whole local or latest array. Unsaved content remains in memory, with explicit download; reload without downloading can still lose unsaved edits. No DB schema or API writes changed in this task.
