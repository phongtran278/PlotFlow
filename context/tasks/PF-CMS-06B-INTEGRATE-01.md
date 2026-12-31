# PF-CMS-06B-INTEGRATE-01 — Combined CMS fix review

- Status: VERIFY
- Updated: 2026-12-25T17:31:08.791Z
- Branch: task/PF-CMS-06B-INTEGRATE-01
- Source commit: 1a48339efaba0a17638598f3d4e63865dcee0128
- PR: https://github.com/phongtran278/PlotFlow/pull/353 (draft)
- Goal: Reconcile and test PRs #349, #350 and #351 together without changing staging or production.
- Completed: Three-way merged api.js and browser-smoke.mjs with zero textual merge conflicts; preserved both change sets and second-parent ancestry for PR #351, atop exact #350 head (which contains #349).
- Remaining: GitHub CI on final head, review approval, authenticated staging acceptance.
- Changed files: Integrated source and task records from #349/#350/#351; only shared files required three-way reconciliation.
- Tests: 47/47 Node tests passed; isolated Vite build passed; Chromium fixture passed including both configuration conflicts and corrupt media rejection/retry. Final GitHub CI pending.
- Staging: Unchanged; no deployment or live test.
- Production: Unchanged.
- Blockers: Approval and live verification pending.
- Dependencies: #349 head 6c3f40cc315a7215e61dca0f966bb4f123b31003; #350 head 4af2f824ba33e21881365b79fb298ebdf030fd1f; #351 head eb4f463043b8cee4e49c0014bf82f1aab2e2cc66.
- Next action: Review combined PR as a single candidate rather than applying the three original PRs independently; retain original open PRs until owner review. Next scoped task: blog list pagination.
