# PF-DESIGN-CMS-BUILDER-01 — Share canonical landing templates and add drag-and-drop reordering in CMS LandingBuilder

- Status: VERIFY
- Updated: 2026-12-28T10:42:00Z
- Branch: task/PF-DESIGN-CMS-BUILDER-01
- Source commit: 9441c308b5a74f662d952e854ebf7e8a65564da4
- PR: Opening against `qa/direct-staging-deploy`
- Goal: Bridge the canonical Design System into CMS `LandingBuilder` by extracting a shared versioned section/template catalog (`app/src/design-system/landingTemplates.mjs`), adding 1-click starter templates (`saigon-park-standard-v1`, `compact-launch-v1`) and drag-and-drop section reordering (while keeping keyboard Up/Down controls and CMS API schema v1 compatibility), and binding remaining raw hex colors in `app/cms-admin/studio.css` to `plotflow-tokens.css`.
- Completed: Created `app/src/design-system/landingTemplates.mjs` (`LANDING_SECTION_CATALOG`, `LANDING_PRESET_TEMPLATES`, `buildTemplateSections`, `reorderLandingSections`); upgraded `app/cms-admin/LandingBuilder.jsx` to consume it with 1-click starter templates and drag-and-drop reordering; tokenized `app/cms-admin/studio.css` (zero raw hex colors) and added drag-and-drop visual states; added unit/contract tests in `app/tests/cms-landing-builder-templates.test.mjs` validating against real `services/cms-api/src/landing.js`.
- Remaining: Observe GitHub Actions CI (both `PlotFlow masterplan and browser regression` and `PlotFlow CMS foundation checks`) on staging PR, merge to `qa/direct-staging-deploy`, and verify live staging deployment.
- Changed files: `app/src/design-system/landingTemplates.mjs`, `app/cms-admin/LandingBuilder.jsx`, `app/cms-admin/studio.css`, `app/tests/cms-landing-builder-templates.test.mjs`, `context/tasks/PF-DESIGN-CMS-BUILDER-01.md`
- Tests: Local 18/18 Design System + CMS Landing Builder tests PASS (including real `validateLanding()` compatibility), `git diff --check` PASS, `node app/tools/check-secrets.mjs` (312 files) PASS; full GitHub Actions CI pending on PR.
- Staging: PR targets `qa/direct-staging-deploy` (`98b3a1f1`); no deployment until CI passes and merged.
- Production: Untouched (`release/direct-production-deploy` remains `9c1808c7`; no database, CMS API backend, or Azure changes).
- Blockers: None.
- Dependencies: Built on Design System foundation waves 1–8 (`#377, #378, #379, #382, #383, #385, #387, #389`); compatible with existing `services/cms-api/src/landing.js` schema v1.
- Next action: Open staging PR against `qa/direct-staging-deploy` and watch CI checks pass.
