# PF-DESIGN-GRID-01 — Shared Detail grid parity

- Status: VERIFY
- Updated: 2026-12-28T02:40:22Z
- Branch: task/PF-DESIGN-GRID-01
- Source commit: 4a8aa17710ec31a2a6c89e563609a19dae5ec6cc
- PR: #377 against qa/direct-staging-deploy. https://github.com/phongtran278/PlotFlow/pull/377
- Goal: Restore equal Detail grid geometry for Saigon Park and Green Paradise at equal viewport sizes, preserving project data and intentional controls.
- Completed: Baseline staging measured at viewport 1920 CSS px; Overview matches exactly (12 equal tracks, 24px gutter); Detail outer grid matches when a unit is open; inner grid differs: VSP nine tracks at approximately 123.19px, VGP six at 119.19px and three at 131.19px. Dock starts 24px earlier. Removed the VGP-only grid override from DetailExperience.css; shared WorkspaceDesignSystem.css owns the 12/9-track contract.
- Remaining: CI regression and build; staging integration only after checks and review; repeat browser measurements at desktop/tablet/mobile, confirm intentional empty/setup mode and dock collapse; broader design-system audit and CMS builder are separate work.
- Changed files: app/src/product/DetailExperience.css; app/tests/workspace-grid-parity.test.mjs; task checkpoint.
- Tests: Local Node source-contract checks 2/2 pass on candidate; old CSS reproduces 1 expected failure. No full build or post-change runtime test locally.
- Staging: Baseline live read-only comparison performed; no candidate deployment yet.
- Production: Unchanged. No database or cloud config writes.
- Blockers: Pending CI and staging acceptance.
- Dependencies: Shared WorkspaceDesignSystem.css, plotflow-tokens.css; existing responsive breakpoints; exact staging base d29bc17002b8aadd27ae6ccb406a61ba74e17b70.
- Next action: Open scoped PR, inspect CI, and only then integrate into staging.

## Subsequent work (not included in this fix)
1. Audit shared geometry and states across landing, Overview, Detail, viewport breakpoints and platform fonts; distinguish intentional content differences from visual drift.
2. Consolidate each confirmed discrepancy into its canonical component/token owner; add screenshot/geometry regression coverage with mock data.
3. CMS project configuration consumes approved template and layout identifiers, not arbitrary project-specific CSS. Preview and rendering use the same shared components. Validate and version the configuration independently of production publication.
4. Visual builder follows as a separate scoped implementation after layout and template contracts are stable.
