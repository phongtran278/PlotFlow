# PF-DESIGN-GRID-01 — Shared Detail grid parity

- Status: IN_PROGRESS
- Updated: 2026-12-28T02:45:00Z
- Branch: task/PF-DESIGN-GRID-01
- Source commit: d29bc17002b8aadd27ae6ccb406a61ba74e17b70
- PR: Not opened
- Goal: Restore identical Detail grid geometry for Saigon Park and Green Paradise at equal viewport sizes; preserve intentional inventory and content differences.
- Completed: Read architecture and compared live staging at 1920 CSS px. Overview grid matched; Detail design dock starts approximately 24px earlier for Green Paradise. Found project-specific track override in DetailExperience.css.
- Remaining: Remove the override, add regression coverage, run checks, verify staging after reviewed integration. CMS visual builder is a separate follow-up.
- Changed files: This checkpoint only.
- Tests: Live baseline measured; automated tests pending.
- Staging: Baseline observed; no deployment yet.
- Production: Not changed.
- Blockers: Full UI build and post-change browser checks pending.
- Dependencies: Existing shared WorkspaceDesignSystem.css and canonical PlotFlow tokens.
- Next action: Remove the one project-specific grid override and test.
