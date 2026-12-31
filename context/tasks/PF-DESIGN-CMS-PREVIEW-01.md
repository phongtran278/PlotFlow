# PF-DESIGN-CMS-PREVIEW-01 — Add shared live visual preview beside CMS drag-and-drop LandingBuilder

- Status: VERIFY
- Updated: 2026-12-28T11:15:00Z
- Branch: task/PF-DESIGN-CMS-PREVIEW-01
- Source commit: 4b43c977e4cbe30baa9b455b26d713e2ff9c819b
- PR: Opening against `qa/direct-staging-deploy`
- Goal: Add a shared, purely presentational, tokenized live visual preview (`app/src/design-system/LandingLivePreview.jsx/.css`) directly beside the CMS drag-and-drop `LandingBuilder` with Desktop/Mobile (`390px`) viewport switching, real-time reflection of drag-and-drop reordering and edits, and sanitized project brand color accent.
- Completed: Created `app/src/design-system/LandingLivePreview.jsx` and `LandingLivePreview.css` (100% bound to `plotflow-tokens.css`, zero raw hex colors, XSS-safe React JSX, Desktop/Mobile toggle); integrated side-by-side toggleable preview into `app/cms-admin/LandingBuilder.jsx` and responsive `.landing-workspace` layout in `app/cms-admin/studio.css`; added contract tests `app/tests/cms-landing-live-preview.test.mjs`.
- Remaining: Observe GitHub Actions CI (`admin-build`, `cms-api`, `media`) on staging PR, merge to `qa/direct-staging-deploy`, and conduct live staging QA across Saigon Park, Green Paradise, and CMS Studio.
- Changed files: `app/src/design-system/LandingLivePreview.jsx`, `app/src/design-system/LandingLivePreview.css`, `app/cms-admin/LandingBuilder.jsx`, `app/cms-admin/studio.css`, `app/tests/cms-landing-live-preview.test.mjs`, `context/tasks/PF-DESIGN-CMS-PREVIEW-01.md`
- Tests: Local 20/20 Design System + CMS Builder + Live Preview tests PASS across 9 test suites, `git diff --check` PASS, `node app/tools/check-secrets.mjs` (314 files) PASS; full GitHub Actions CI pending on PR.
- Staging: PR targets `qa/direct-staging-deploy` (`29489d1f`, verified deploys `52278982419` & `52278982449` SUCCESS); no deployment until CI passes and merged.
- Production: Untouched (`release/direct-production-deploy` remains `9c1808c7`; no database, CMS API backend, or Azure changes).
- Blockers: None.
- Dependencies: Built on Design System foundation waves 1–8 and Wave 9 (`#391`, `landingTemplates.mjs`).
- Next action: Open staging PR against `qa/direct-staging-deploy` and watch CI checks pass.
