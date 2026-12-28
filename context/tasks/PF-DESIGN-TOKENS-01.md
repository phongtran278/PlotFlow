# PF-DESIGN-TOKENS-01 — Shared workspace grid contract

- Status: IN_PROGRESS
- Updated: 2026-12-28T02:48:57Z
- Branch: task/PF-DESIGN-TOKENS-01
- Source commit: c39b55d91b50234da0347c19c8b48446f367cec4
- PR: Not opened
- Goal: Give grid track counts, spans and spacing one canonical token owner; Design System preview consumes those tokens instead of independent numbers. Preserve existing runtime geometry and staging-only adoption.
- Completed: Identified literal 12/9/8/4 tracks and spans in WorkspaceDesignSystem.css, duplicate sizes in GridSpecimen, and documentation/runtime breakpoint drift.
- Remaining: Tokenize existing grid values, update preview to match logical Detail grid, preserve legacy layout breakpoint behavior, add contract tests, full CI and staging visual verification before CMS integration.
- Changed files: This checkpoint only.
- Tests: Not run.
- Staging: Existing grid fix rollout pending; this task not deployed.
- Production: Unchanged.
- Blockers: Full runtime verification pending.
- Dependencies: plotflow-tokens.css, WorkspaceDesignSystem.css, GridSpecimen, PR #377; component task #378 is separate.
- Next action: Implement token substitutions without changing existing CSS geometry or moving breakpoints.
