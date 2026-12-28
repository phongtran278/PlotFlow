# PF-DESIGN-DETAIL-TOKENS-01 — Bind Detail sidebar, toolbar, and primary action buttons to canonical tokens

- Status: VERIFY
- Updated: 2026-12-28T06:59:00Z
- Branch: task/PF-DESIGN-DETAIL-TOKENS-01
- Source commit: 899ad10c720f3644d4b4a22b693cd457d4323c3c
- PR: Opening against `qa/direct-staging-deploy`
- Goal: Eliminate duplicated hex variables in `DetailHomeLanguage.css` and `buttonToneRefinement.css` by aliasing all `--pf-detail-*` variables and primary action button tones directly to `plotflow-tokens.css`, adding `:focus-visible` keyboard focus rings and reduced-motion guards so brand/typography/surface changes propagate across every project's Detail workspace automatically.
- Completed: Added `--pf-brand-accent-hover` to `plotflow-tokens.css`; aliased all `--pf-detail-*` tokens and replaced raw hex/font/radius/transition values in `DetailHomeLanguage.css` and `buttonToneRefinement.css`; added `:focus-visible` and `prefers-reduced-motion` guards; added contract test `app/tests/detail-workspace-tokens.test.mjs`.
- Remaining: Observe GitHub Actions CI (`PlotFlow masterplan and browser regression`) on staging PR, merge to `qa/direct-staging-deploy`, and verify live staging across Saigon Park and Green Paradise.
- Changed files: `app/src/styles/plotflow-tokens.css`, `app/src/styles/buttonToneRefinement.css`, `app/src/product/DetailHomeLanguage.css`, `app/tests/detail-workspace-tokens.test.mjs`, `context/tasks/PF-DESIGN-DETAIL-TOKENS-01.md`
- Tests: Local `node --test app/tests/detail-workspace-tokens.test.mjs app/tests/workspace-shell-tokens.test.mjs app/tests/workspace-grid-parity.test.mjs app/tests/project-scope-component.test.mjs` (9/9 PASS), `git diff --check` PASS, `node app/tools/check-secrets.mjs` (311 files) PASS; full GitHub Actions build + Chromium browser regression pending on PR.
- Staging: PR targets `qa/direct-staging-deploy` (`7a8040f5`); no deployment until CI passes and merged.
- Production: Untouched (`release/direct-production-deploy` remains `9c1808c7`; no database or Azure changes).
- Blockers: None.
- Dependencies: Built on merged staging Design System waves `#377`, `#378`, `#379`, and `#382`.
- Next action: Open staging PR against `qa/direct-staging-deploy` and watch CI checks pass.
