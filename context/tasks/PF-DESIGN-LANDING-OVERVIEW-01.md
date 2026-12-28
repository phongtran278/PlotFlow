# PF-DESIGN-LANDING-OVERVIEW-01 — Bind Button.css and OverviewWorkspace.css to canonical tokens

- Status: VERIFY
- Updated: 2026-12-28T07:59:00Z
- Branch: task/PF-DESIGN-LANDING-OVERVIEW-01
- Source commit: e247c899f94a2704e2737d202cfbb932d0fdcaf5
- PR: Opening against `qa/direct-staging-deploy`
- Goal: Complete canonical token coverage across `Button.css` (preserving Liquid Glass and Material 3 homepage variants), `OverviewWorkspace.css` (stage surfaces, header controls, coverage/warning panel), and verify `ProjectLanding.css` keeps raw hex values scoped strictly to `--pf-project-tone` palette declarations.
- Completed: Bound `Button.css` (5 text/accent hexes + disabled opacity) and `OverviewWorkspace.css` (22 stage/header/coverage/warning hexes + `:focus-visible` on coverage actions) to canonical `plotflow-tokens.css` variables; verified `ProjectLanding.css` token discipline via contract test `app/tests/landing-overview-tokens.test.mjs`.
- Remaining: Observe GitHub Actions CI (`PlotFlow masterplan and browser regression`) on staging PR, merge to `qa/direct-staging-deploy`, and conduct live staging QA across Saigon Park and Green Paradise before CMS template integration.
- Changed files: `app/src/components/Button.css`, `app/src/product/OverviewWorkspace.css`, `app/tests/landing-overview-tokens.test.mjs`, `context/tasks/PF-DESIGN-LANDING-OVERVIEW-01.md`
- Tests: Local 14/14 Design System contract tests PASS across all 7 test suites, `git diff --check` PASS, `node app/tools/check-secrets.mjs` (311 files) PASS; full GitHub Actions build + Chromium browser regression pending on PR.
- Staging: PR targets `qa/direct-staging-deploy` (`0d837a3e`, verified deploy `52251163289` SUCCESS); no deployment until CI passes and merged.
- Production: Untouched (`release/direct-production-deploy` remains `9c1808c7`; no database or Azure changes).
- Blockers: None.
- Dependencies: Built on merged staging Design System waves `#377`, `#378`, `#379`, `#382`, `#383`, `#385`, and `#387`.
- Next action: Open staging PR against `qa/direct-staging-deploy` and watch CI checks pass.
