# PF-DESIGN-GRID-01 — Shared Detail grid parity

- Status: DONE
- Updated: 2026-12-28T02:52:47Z
- Branch: task/PF-DESIGN-GRID-01
- Source commit: c39b55d91b50234da0347c19c8b48446f367cec4
- PR: #377 merged to staging. https://github.com/phongtran278/PlotFlow/pull/377
- Goal: Restore matching outer and inner Detail track geometry for Saigon Park and Green Paradise, retaining separate content and controls.
- Completed: Removed VGP-only track override; PR regression CI passed, merged and deployed to staging. Read-only release marker confirmed exact staging commit. Compared both open-unit Detail pages with Chrome at 1920, 1440, 1024, 820 and 390 CSS px; all measured shell, sidebar, stage, poster and visible dock positions/widths and track definitions matched at the same width. At 1920 the prior 24px dock offset is now 0px.
- Remaining: No further work on this confirmed bug. Broader Overview narrow breakpoint, component reuse and CMS template work tracked separately in #378 and #379.
- Changed files: app/src/product/DetailExperience.css; app/tests/workspace-grid-parity.test.mjs; task record.
- Tests: Local source checks 2/2 pass, old CSS reproduces 1 expected failure; PR regression CI https://github.com/phongtran278/PlotFlow/actions/runs/52211239817 successful; post-merge regression and staging deployment https://github.com/phongtran278/PlotFlow/actions/runs/52211860877 successful; live geometry acceptance on five viewport widths.
- Staging: Verified exact release c39b55d91b50234da0347c19c8b48446f367cec4 with read-only navigation. No Save or export action executed. Viewport restored.
- Production: Not deployed (production job skipped); no DB, permissions or infrastructure modifications.
- Blockers: None for this scoped bug. Cross-OS and other UI states are not covered by this live geometry check.
- Dependencies: WorkspaceDesignSystem.css, plotflow-tokens.css.
- Next action: Verify #378 shared scope selector and #379 canonical token contract independently before staged integration.
