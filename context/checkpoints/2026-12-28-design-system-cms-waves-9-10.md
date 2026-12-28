# Checkpoint — Design System to CMS Builder Waves 9–10 (Staging Only)

Recorded: 2026-12-28T11:22:00Z (UTC).
Scope: Staging-only integration of the PlotFlow Design System into the CMS Studio Landing Page Builder (Wave 9 starter templates & drag-and-drop, Wave 10 shared Desktop/Mobile Live Preview). No production release, database migration, backend API change, or Azure billing change.

## Observed GitHub refs

| Ref | SHA | State |
| --- | --- | --- |
| `qa/direct-staging-deploy` | `932f88b22022ff92af208b15a886e29298ebe9d5` | Waves 1–10 merged (`#377, #378, #379, #382, #383, #385, #387, #389, #391, #393`) |
| `release/direct-production-deploy` | `9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9` | Unchanged; `deploy-production` skipped across all waves |
| `main` (before this docs PR) | `b70fdf6aadcb2e7539a5e7fb7a124337c7266c8b` | Handoff docs synced through Wave 9 (`#392`) |

## Delivered waves in this milestone

### Wave 9 — `PF-DESIGN-CMS-BUILDER-01` (PR [#391](https://github.com/phongtran278/PlotFlow/pull/391))
- **Merged SHA (`qa/direct-staging-deploy`):** `29489d1fd128a115e29166d3f4775fdaae11a635`
- **What changed:**
  - Created shared canonical `app/src/design-system/landingTemplates.mjs` containing the 9-section catalog matching `services/cms-api/src/landing.js` schema v1, two versioned starter templates (`saigon-park-standard-v1` and `compact-launch-v1`), and pure `reorderLandingSections()` keeping `hero` pinned at index `0`.
  - Upgraded `app/cms-admin/LandingBuilder.jsx` with 1-click starter template selection and drag-and-drop section reordering.
  - Bound `app/cms-admin/studio.css` to canonical `plotflow-tokens.css` variables (zero raw hex colors).
  - Added `app/tests/cms-landing-builder-templates.test.mjs` verifying generated templates and reordered payloads against real `validateLanding()`.
- **Verified CI & staging deploy:**
  - Post-merge CMS CI: run `52278982419` — **SUCCESS**
  - Post-merge unified staging deploy (Waves 8 + 9): run `52278982449` — **SUCCESS** (`deploy-production` skipped)

### Wave 10 — `PF-DESIGN-CMS-PREVIEW-01` (PR [#393](https://github.com/phongtran278/PlotFlow/pull/393))
- **Merged SHA (`qa/direct-staging-deploy`):** `932f88b22022ff92af208b15a886e29298ebe9d5`
- **What changed:**
  - Created shared presentational `app/src/design-system/LandingLivePreview.jsx` and `app/src/design-system/LandingLivePreview.css` (100% tokenized, zero raw hex, XSS-safe React JSX, sanitized `brandColor`, Desktop / Mobile `390px` viewport toggle).
  - Integrated toggleable side-by-side live preview into `app/cms-admin/LandingBuilder.jsx` with responsive `.landing-workspace` layout in `app/cms-admin/studio.css`.
  - Added `app/tests/cms-landing-live-preview.test.mjs` verifying token discipline, XSS safety, brand-color sanitization, and 9-section parity with `landingTemplates.mjs` & `cms-api` schema v1.
- **Verified CI & staging deploy:**
  - PR CI: `admin-build` (`52283296850`), `cms-api` (`52283296850`), `media` (`52283296834`) — all **PASS**
  - Post-merge CMS CI: run `52284061232` — **SUCCESS**
  - Post-merge staging deploy: run `52284061260` (triggered on `932f88b2`)

## Next step
1. Confirm staging deploy `52284061260` finishes cleanly.
2. Run live visual QA on staging across Saigon Park, Green Paradise, and CMS Studio (`LandingBuilder` + `LandingLivePreview` at Desktop & Mobile `390px` viewports) before any production promotion or further CMS builder expansion.
