# PlotFlow — Project Context / Handoff

> Read this file first when continuing PlotFlow in a new ChatGPT conversation or a new coding session.
> This is the project memory: product intent, visual rules, architecture principles, fragile areas, and the current working state.

## Start here · Environment Isolation Complete & Verified · 2027-01-02

**Status:** **100% COMPLETE & VERIFIED LIVE (Zero-downtime).** Staging and Production are fully isolated across UI Workers, CMS API Workers, PostgreSQL databases/roles, Cloudflare Hyperdrive configs, Azure Blob containers/RBAC, Cloudflare Access AUDs, State API, and CI/CD.

**Branch & Release Discipline:**
1. All feature and fix work lands on **`qa/direct-staging-deploy`** first and deploys to Staging (`https://plotflow-ui-staging.phongtran7076.workers.dev`).
2. After verifying on Staging, set `PLOTFLOW_APPROVED_STAGING_SHA` in GitHub environment `plotflow-production-deploy` to the exact tested 40-char SHA, fast-forward **`release/direct-production-deploy`**, and sync **`main`** via `git commit-tree` so all 3 branches stay at 0 diff.

### Environment Isolation Architecture (Cost-Optimized Logical Separation — LIVE)

| Layer | Staging (`qa/direct-staging-deploy`) | Production (`release/direct-production-deploy`) |
|---|---|---|
| **UI Gateway Worker** | `plotflow-ui-staging` (`workers/staging.mjs`) | `plotflow-workspace-production` (`workers/production.mjs`) |
| **Public / App Origin** | `https://plotflow-ui-staging.phongtran7076.workers.dev` | `https://plotflow.phongtran.tech` |
| **CMS Admin Origin** | `https://plotflow-ui-staging.phongtran7076.workers.dev/admin` | `https://cms.phongtran.tech/admin` (badge: `Production`) |
| **CMS API Worker** | `plotflow-cms-api-staging` (`tools/configure-staging.mjs`) | `plotflow-cms-api-production` (`tools/configure-production.mjs`) |
| **PostgreSQL Server** | Shared Azure Flexible Server `plotflow-student-pg-pilot` (Private Endpoint only) | Shared Azure Flexible Server `plotflow-student-pg-pilot` (Private Endpoint only) |
| **PostgreSQL Database / Role** | `plotflow_cms_staging` (`plotflow_cms_staging_app`) | `plotflow_cms_production` (`plotflow_cms_production_app`) |
| **Cloudflare Hyperdrive** | `plotflow-cms-staging-postgres` (`f6fdecc3...`) | `plotflow-cms-production-postgres` (`85ab74e9...`) |
| **Azure Blob Container** | `plotflow-cms-media-staging` (`plotflowstaging`, Entra ID only) | `plotflow-cms-media-production` (`plotflowphong`, Entra ID only) |
| **Access AUD Scope** | Staging AUD only (`f2608e98...`), `CMS_PRODUCTION_ENABLED=0` | Production UI (`efbb9635...`) + CMS Admin (`50d109d8...`) AUDs |
| **State API Worker** | `plotflow-state-api-staging-isolated` | `plotflow-state-api-staging` (dedicated Production DB & ACL) |
| **CI/CD Deploy Gate** | `deploy-staging` deploys staging workers only | `deploy-production` requires `PLOTFLOW_APPROVED_STAGING_SHA` match |

### Verified Cutover Checkpoint (2027-01-02)
- **PRs merged & verified:** PR #439 (`ae7ae322`, 922/922 Imperia layouts / 46 assets) and PR #438 (`6afb50ab`, final Staging lock + dynamic `Production`/`Staging` admin badge).
- **Imperia Sensa Park Migration (`team = b568beb3-7c11-4ae2-8abf-46325270ac38`, `project = 1913626a-9827-4f0e-bf36-53c54033b24b`):**
  - Applied schema migrations `011` & `012` on `plotflow_cms_production`, then committed 10 tables in a single `SERIALIZABLE` transaction (`identities=2, grants=1, teams=1, team_memberships=1, team_projects=1, team_project_grants=0, team_config_revisions=2, team_media_assets=3, team_inventory_revisions=1, team_plan_revisions=0`) with 100% UUID preservation.
  - Synced `44/44` Azure blobs (`9,707,434` bytes) to `plotflow-cms-media-production` via Entra ID with 100% SHA-256 verification and `image/webp` content-type normalization; temporary Azure Container App Jobs deleted.
- **Live Verification:** `plotflow-workspace-production` bound to `plotflow-cms-api-production` (`PLOTFLOW_CMS_PRODUCTION_ISOLATED=1`), `CMS_PRODUCTION_ACCESS_AUD` deleted from `plotflow-staging-deploy`, Production Imperia Detail (`10/10` images, `AUTO 6/6`, 27-unit Google Sheet, `22.7 MB` valid PNG export `89 50 4E 47`) and Vinhomes Saigon Park Detail verified live, cross-environment isolation verified (Staging `3` entries vs Production `0` entries; cross-origin blocked).
- **Rollback Plan:** Set `PLOTFLOW_CMS_PRODUCTION_ISOLATED=0` in `plotflow-production-deploy` and re-run `deploy-production` (~40s) for gateway rollback; `plotflow-student-pg-pilot` retains 7-day continuous PITR backups.

### Current Product Baseline (Live on Staging + Production + `main`)
- **Vinhomes Saigon Park:** Auto 3D Pin (5,351 units, pixel-tip anchored), 2D Pin tip anchor (`86%`), 186 Auto Road Widths (`Lộ giới`), `Auto 7/7` checklist pill, compact flat toolbar & segmented inventory/source header.
- **Imperia Sensa Park (High-Rise CMS):** 922 master units (922/922 layouts, 46 verified assets) + 27-unit default live Google Sheet (`Giỏ hàng chung`), auto 3D hero mapping (373 visible units, crimson-red spotlight, toggleable 3D/2D red outline, `View 1` fallback for occluded units), cropped 2D floorplan with auto floor-group title & 4 architectural view directions, pixel-centered apartment layouts, direct click-to-edit on layout & interior slots, `AssetChip`/`AssetPicker` & `.campaign-control-card` parity, `Auto X/6` pill, artboard-only zoom.

---

## Previous Checkpoint · Imperia Sensa Park · 2026-12-30

**GitHub first.** This file on [qa/direct-staging-deploy](https://github.com/phongtran278/PlotFlow/tree/qa/direct-staging-deploy) is the handoff. Check its current HEAD and any later changes before editing. Branch from that HEAD, open a PR back to staging, check CI and verify the deployed UI. Keep production untouched. Preserve later work and synced data. Section 18 records an older Home checkpoint.

**Next task.** Continue assembling the Detail poster (Chấm chi tiết). The three main perspectives are in the private Imperia project Team media catalog on Azure Blob; the other two model apartment photos (`interior1`, `interior2`) remain empty. The hero picker uses three temporary labels (View 1, View 2, View 3), matches the verified project gallery metadata and loads images through the authenticated CMS route. Selections are temporary per-unit previews for the current session (F5 clears them), not saved design settings or automated axis/floor rules. Units with no selection retain a wireframe. The owner will supply axis/floor mapping, generic-view fallback and red-marker coordinates later; do not infer them. Preview and export share the same resolver. Preserve each image's full aspect ratio. Do not publish the private WebPs or asset IDs; the owner approved public GitHub storage for the four original brand WebPs only.

### Staging baseline

- [Imperia Overview](https://plotflow-ui-staging.phongtran7076.workers.dev/projects/cms-1913626a-9827-4f0e-bf36-53c54033b24b/overview) · [Imperia Detail](https://plotflow-ui-staging.phongtran7076.workers.dev/projects/cms-1913626a-9827-4f0e-bf36-53c54033b24b/detail) · [Vinhomes Saigon Park Detail](https://plotflow-ui-staging.phongtran7076.workers.dev/projects/vinhomes-saigon-park/detail).
- PRs #424–425 introduced shared workspace frames and controls. [#426](https://github.com/phongtran278/PlotFlow/pull/426) added design tools, persistence and export. [#427](https://github.com/phongtran278/PlotFlow/pull/427) added poster art. [#429](https://github.com/phongtran278/PlotFlow/pull/429) integrated the three hero views. Last verified UI deployment: [3494841](https://github.com/phongtran278/PlotFlow/commit/3494841a84b9a499a1d2374b1f60477b7568eaa8); [staging CI](https://github.com/phongtran278/PlotFlow/actions/runs/52698402261) passed, production deploy skipped. Documentation-only commits after this checkpoint do not imply a new UI verification.
- Vinhomes Saigon Park sets the interaction and visual reference. Reuse the shared frame, controls and design tokens across projects. Keep high-rise data and artwork in the adapter. Full interaction parity remains unverified.
- Preserve the 922 synced units and 30 floor/layout assets. Avoid reimporting inventory or overwriting originals. Keep missing prices blank and view names independent of compass direction. Never derive a unit discount from the payment-policy image.

### Where to edit

Paths below are relative to `app/src/` unless stated otherwise.

- `product/WorkspaceFrames.jsx` and `product/WorkspaceDesignSystem.css` own shared presentation. `project/ConfiguredWorkspace.jsx` connects inventory, master data and design state.
- `project/PosterArt.jsx` scopes the four original WebPs by team and project. Under `project/isp-art/`, header.webp is 2048×568, amenities.webp 2048×441, policy.webp 2048×344 and tag.webp 2048×2048. Preserve the three strips' full width and original image proportions; the Imperia reference style trims only the built-in header/policy empty margins (see section 23). CSS clips the orange tag over the upper left of the hero. Show it only when a discount is present.
- In `project/HighRiseDetailStudio.jsx` and its CSS, keep preview (`effectiveAssets`) and batch output (`posterFor(row)`) consistent. Check `project/detail-design.mjs` for slots and fields. Hero view resolution is in `project/hero-views.mjs`; focused tests are in `app/tests/hero-views.test.mjs` (repository-relative). Export flows through `project/ConfiguredExport.jsx`, `components/PosterExportControls.jsx` and `product/posterBatch.js`.
- For Pen and layout see `project/FloorTools.jsx`, `project/MasterFloorplan.jsx` and `product/penPreset.js`. The embedded workspace uses `project/WorkspaceDesign.jsx` and repository file `services/cms-api/src/workspace-design.js` for separate, versioned design saves. Respect edit permissions and ETag conflicts. Stop on conflict and reconcile before retrying.

### Verification and open checks

- #426 on staging passed Pen close, undo and redo, price layout changes, and Auto Layout with 20 labels on tower A floor 07. Save and reload persisted all 20. The original layout was restored and verified after another reload.
- #427 on staging showed 922 units and a 1152×2219 preview for A.02.01 with the three strips, floor plan and apartment layout. The temporary 12% tag test was undone without saving.
- #429 verification (2026-12-30): PR CI passed, including nine focused hero-view tests. Staging deployment passed. All three WebP views loaded and decoded in the hero picker; Views 1 and 2 are 1920×1080, View 3 is 1920×1341. Preview preserved aspect ratio without cropping. Switching between two sample units confirmed independent temporary selections and restoration when returning to a unit. A unit without a selection retained its wireframe. Missing prices stayed blank; the two interior-photo slots remained empty. A Vinhomes Saigon Park Detail smoke check showed no Imperia hero picker/art. A 1× batch with two different hero views reported two PNG exports; ZIP contents were not inspected. No production changes.
- **Still open.** Inspect the exported ZIP and compare each PNG with its preview (correct view, fit, clipping, labels, blank prices and layout). Complete cross-layout and broader Vinhomes regression checks. Await the owner's axis/floor-to-view mapping, generic unmarked fallback assignment, red hero marker coordinates, and two interior photos. Do not guess these rules or persist temporary hero choices.

## 1. What PlotFlow is

PlotFlow is a focused real-estate design operations tool.

Its job is not to become a generic AI design app. It is built to remove repetitive production work from the path between property sales data and finished design output:

`data / spreadsheet → masterplan / floorplan → Overview / Detail → review → export`

The core product principle is:

**Make the repetitive disappear. Keep the design.**

Automation should remove repeatable work. The designer keeps judgment, hierarchy, composition, visual craft, review, override, and final control.

## 2. How to work on this project

The product owner is a designer, not a programmer. Work as a senior design-technologist / creative-technologist partner.

- Discuss product meaning, visual hierarchy, UX, motion, layout, and design fundamentals in plain language.
- Do not dump source code into chat unless explicitly requested.
- After direction is agreed, implement directly in the repository and report the result briefly.
- Explain technical problems in normal language first; technical terms are secondary.
- Do not make the product owner debug like a developer if the repository can be inspected directly.
- Critique both sides: visually attractive but product-meaningless is not good enough; technically logical but visually lifeless is not good enough.
- Prefer structural fixes over one-off visual patches.

## 3. Architecture principle — Figma master / instance mindset

Treat the codebase like a Figma component system.

If a system-level visual change requires editing many instances manually, there is probably a missing master layer.

Target hierarchy:

1. **Design system / tokens**
   - color
   - typography
   - spacing
   - radii
   - shadows / Liquid Glass
   - motion duration / easing

2. **Reusable master components**
   - ProjectCard
   - WorkflowFlow / WorkflowStep
   - FaqAccordion / FAQ item
   - HeroOrbitDiagram
   - buttons / badges / other repeated UI as the system grows

3. **Pages**
   - Home
   - Overview
   - Detail
   - pages compose components and data; they should not locally break component internals.

Hard rules:

- One component = one style owner.
- Do not import another component's stylesheet as a workaround.
- Do not create `Final2.css`, `Polish2.css`, `Fix.css`, or another temporary visual override layer.
- Do not use `!important` as a conflict-resolution strategy.
- Prefer a shared spacing rhythm such as `4 / 8 / 12 / 16 / 24 / 32 / 48`.
- Delete obsolete files after confirming they are unused. Git history is the backup.
- If a visual bug returns, fix the canonical owner instead of resurrecting legacy CSS.

## 4. Current Home architecture

The old stacked Home style layers were removed.

Home should no longer use:

- `HomeLandingFeatured.css`
- `HomeLandingPremium.css`
- `HomeLandingFinal.css`
- `HomeLandingPolish.css`

Current ownership is approximately:

```text
HomeLanding.jsx
  ├─ HomeLanding.css        # page / section composition
  ├─ HeroOrbitDiagram.jsx
  │    └─ HeroOrbitDiagram.css
  ├─ ProjectCard.jsx
  │    └─ ProjectCard.css
  ├─ WorkflowFlow.jsx
  │    └─ WorkflowFlow.css
  └─ FaqAccordion.jsx
       └─ FaqAccordion.css
```

The goal is that a Project Card change happens in `ProjectCard`, a Hero Orbit change happens in `HeroOrbitDiagram`, etc.

## 5. Home visual direction

Overall feel:

- editorial
- premium
- technology-forward but not "AI dashboard"
- calm, refined, spatial
- nuanced dark / off-white tones rather than pure black
- Liquid Glass only as a controlled accent
- strong alignment, spacing, grid, baseline, hierarchy before effects

Reference mindset: Apple-like product clarity and spacing discipline; Artlist-like clean premium editorial energy. Do not copy either literally.

Typography direction:

- IBM Plex Sans for the main system / headlines / body
- IBM Plex Serif Italic only for selective emphasis
- do not turn entire statements into serif italic
- keep Vietnamese diacritics safe by avoiding extremely tight line-height and excessive negative tracking
- important headline line breaks should be intentional, not left entirely to browser wrapping
- Mac and Windows should be visually close; avoid viewport-dependent typography tricks that create platform drift

## 6. Hero Orbit — product symbol

The Hero Orbit is not an infographic and not a dashboard widget. It is a visualization of the product philosophy:

**designer at the center, automation around the work**.

Rules:

- center stays visually stable
- outer rings / light arcs carry the motion
- circles must remain true circles
- rings are mostly stroke-only, light, refined
- labels / pills must never overlap the center or each other
- labels should sit on a safe perimeter
- orbit should feel substantial, roughly 30–35% of the hero's visual weight, but must not crop or cover its own labels
- motion should be subtle and meaningful, not game-like
- do not redesign the orbit into a laptop mockup, mosaic, or project-circle gallery

Cross-platform caution:

- Windows has previously rendered the orbit motion / scale better than macOS.
- Avoid sizing based heavily on `vw`; it caused Mac and Windows to diverge.
- Prefer sizing relative to the actual hero visual container with clear min/max bounds.
- Safari/macOS has historically been more sensitive to ring animation and layout differences.

Current visual tuning is **not considered finished**. The latest iterations were trying to find a middle size: large enough to carry hero weight, small enough that all perimeter labels remain visible.

## 7. Project Cards — current design intent

Project cards are a major visual quality checkpoint.

Content hierarchy:

1. index
2. status pill
3. project title
4. developer · location
5. one consistent action

Rules:

- title and meta share the exact same left edge
- title may naturally wrap to two lines
- meta is measured from the last rendered title line, approximately 12px below
- no overlap under any title length
- status, index, artwork content, and action all need generous breathing room from card edges
- do not fix each card instance independently
- all cards should use the same master spacing logic
- a dynamic layout is welcome, but not if one card becomes an awkward tall narrow column
- variation should feel controlled, not random

Current action direction:

- cards use one consistent action: **Open in library**
- the page-level workspace action already exists elsewhere, so cards should not introduce a special `Open workspace` exception

Current layout direction:

- the earlier `5 / 4 / 3` first row was too aggressive because card 03 became visually narrow and inconsistent
- latest direction is a gentler large / medium / smaller rhythm rather than extreme ratios
- visual height should relate sensibly to card width instead of forcing all differently sized cards into the exact same fixed-height geometry

Current visual tuning is **not finished**. Breathing room / consistency still needs final verification from screenshots on both Mac and Windows.

## 8. Workflow

The workflow should communicate a real step-to-step operating system:

`Sales data → Masterplan → PlotFlow engine → Human control → Sales-ready design`

Motion requirements:

- arrows / connectors should visibly communicate movement and arrival
- animation should feel refined and calm
- no static fake connector symbols
- no game-like motion
- every effect should have semantic meaning

Real connector elements were introduced rather than relying on scattered CSS pseudo-elements.

## 9. FAQ

Desktop direction:

- intro / headline / subtitle on the left
- accordion list on the right
- editorial two-column composition

Interaction:

- gentle unfold
- no sudden `max-height` bump
- easing should feel soft and controlled

## 10. Principle statement

The principle quote should mix sans + selective serif emphasis.

Do **not** make the entire quote serif / italic.

Preferred idea:

`A designer should spend more time making decisions that matter — and less time repeating them.`

The main sentence stays sans. Only selected emphasis such as `decisions that matter` may use serif italic / brand accent.

The principle statement can be scaled slightly larger than normal section copy so it feels like a real statement.

## 11. Footer

Footer should use one clear left axis.

The following should visually belong to the same left alignment system:

- Personal note by Phong Trần
- `Đời lắm phong trần.`
- PlotFlow wordmark / giant brand text
- metadata below

Avoid floating / arbitrary alignment.

## 12. Stability — do not casually refactor these areas

There is a history of complete hangs / page-not-responding caused by broad MutationObservers and auto-fit loops.

High-risk files / areas include:

- `OverviewSimplifiedRuntime.jsx`
- `OverviewV2Runtime.jsx`
- `OverviewAnchorRuntime.jsx`
- `WorkspaceController.jsx`
- `EmptyWorkspaceEnhancer.jsx`

Do not add another whole-document observer or continuous layout loop without strong justification.

Event-driven / bounded updates are preferred.

## 13. Spotify area

A previous Spotify-related feature was explicitly confirmed working by the product owner.

**Do not touch it unless the product owner gives new feedback.**

## 14. Overview Pen Tool

Current accepted direction:

- thin highlight
- explicit close anchor
- stroke ~0.25
- minimum ~0.15
- draft ~0.35
- fill ~0.12
- no proximity auto-close
- unlimited polygons
- close via first anchor / double-click / Enter

Path:

`app/src/product/OverviewPenRuntime.jsx`

Do not change unless new feedback arrives.

## 15. Detail Workspace

Known important behavior:

- zoom range approximately 20–250
- artwork 1080×1920
- initial zoom around 38
- `fitArtwork()` sets scrollTop to 0
- one-shot auto-fit after Sheet connect is preferred
- avoid adding body-wide observation loops

## 16. CI / dependency issue

The repository has had an `app/package-lock.json` mismatch with `app/package.json`, especially around Supabase dependencies.

Known symptom:

`npm ci` fails because package.json and package-lock.json are not in sync.

Do not "fix" CI by weakening it. Correct approach:

- regenerate / sync `app/package-lock.json`
- commit the correct lockfile
- then rerun CI

Do not claim CI passes unless an actual current run passes.

## 17. Mac / Windows local differences

The product is actively tested on both macOS and Windows.

Typical update flow:

Mac:

```bash
cd ~/Documents/PlotFlow
git pull

cd app
pkill -f vite
rm -rf node_modules/.vite
npm run dev -- --open
```

Windows:

```bat
cd %USERPROFILE%\Documents\PlotFlow
git pull

cd app
rmdir /s /q node_modules\.vite
npm run dev -- --open
```

Always confirm the current branch / commit when UI looks stale:

```bash
git branch --show-current
git rev-parse --short HEAD
git status
```

macOS previously had local modifications to:

- `app/package-lock.json`
- `app/public/assets/font/SVN-Gilroy-Bold.otf`

Do not delete / restore a local file automatically unless its purpose is understood.

## 18. Historical Home branch / checkpoint

Repository:

`https://github.com/phongtran278/PlotFlow`

Original Home branch at the earlier checkpoint:

`agent/fix-preview-pan-tabs-memory`

Draft PR:

`#51`

Checkpoint immediately before this context file was added:

`2b02d1091d9848f8c55cc84054deb7d2dd9096b7`

The context-file commit will naturally move HEAD forward. Always read the current branch HEAD rather than assuming the checkpoint is still latest.

## 19. Current unfinished visual work

At handoff time, the main open visual tuning is Home:

- Project Card spacing still needs final visual verification. The product owner wants much more breathing room and stronger consistency.
- Dynamic card proportions should feel intentional but not produce an awkward narrow card.
- Hero Orbit needs a stable cross-platform size: Windows has looked good at sizes that were too large on Mac; later Mac-safe sizing became too small.
- Cross-platform behavior must be solved structurally, not by arbitrary Mac-only / Win-only visual hacks unless unavoidable.

Everything above should be checked against the latest screenshots and current code before editing.

## 20. How a new ChatGPT conversation should start

Suggested prompt:

> Continue PlotFlow from the GitHub repo. Read `PROJECT_CONTEXT.md` first, then inspect the current branch and current code before changing anything. Work as my senior design-technologist partner: explain simply, do not paste code unless I ask, and implement changes directly in GitHub. Preserve the master/component architecture and do not reintroduce legacy Home CSS layers.

Then provide the current visual feedback / screenshot.

## 21. Keep this file alive

Update `PROJECT_CONTEXT.md` whenever there is a major durable decision such as:

- architecture change
- new canonical component
- design-system rule
- accepted interaction behavior
- known fragile area
- important cross-platform rule
- major feature considered "do not touch"

Do not fill this file with every temporary experiment. It should preserve decisions, not noise.

## 22. Canonical cross-project workspace frames (2026-12-29)

Use `app/src/product/WorkspaceFrames.jsx` as the presentation owner. Both legacy/Vinhomes and configured high-rise projects render the same Overview and Detail frame components; the adapters supply their own project data and renderer. Desktop Overview is 3 + 9 columns; Detail is 3 + 6 + 3, using the canonical 12/8/4 grid tokens and responsive behavior. Do not create an Imperia-specific editor shell. Keep empty artwork as neutral wireframe slots with no invented prices, codes or imagery. The floorplan image/polygon adapter must never mount legacy raster or inventory editing runtimes. Asset geometry, project-scoped source paths, inventory versions, configuration permissions and sync/upload persistence remain owned by the existing adapters. The standalone design preview keeps temporary edits. Embedded Imperia Detail supports explicit saves through the versioned design service described above. Validate both configured and legacy views before promoting staging.


## 23. Imperia Detail poster reference styling (2026-12-30)

The owner requested a reference-matched poster with the existing PlotFlowBrand (SVN Gilroy) family. The branded variant belongs to the canonical HighRiseDetailStudio renderer and CSS, is gated by the existing project-scoped artwork, and does not style workspace chrome or other projects. White header band 174 px, olive information band, orange unit code, dark-green/white price cards, 493/235/313 media proportions and cream→olive body. The built-in header/policy source art is clipped only through its empty margins; original files are unchanged. Keep hero natural aspect and full widths, use a growable poster, contain layout/floor geometry, and respect missing images, optional pricing notes and user-controlled discount. Preserve the existing one-to-six price row contract; price sizing may adapt but never alter the amount. Both preview and batch render the same Poster. [Task](context/tasks/PF-ISP-DETAIL-STYLE-01.md) records exact source and verification status. Prior QA evidence is in PR #431. No private reference art, user price or source data may be added to GitHub.

## 24. Shared Google Sheet inventory connection (2026-12-31)

Owner direction: paste a Google Sheet link and choose a tab for both legacy and configured projects. `product/GoogleSheetLinkForm.jsx` and `core/sales/googleSheetReader.js` share the existing form and link-export transport without changing Vinhomes' project storage or sales parser. `project/ConfiguredGoogleSheetSource.jsx` is a configured-project adapter. `project/configured-sheet.mjs` validates the exact code and integer VND price, preserves existing offer rows, and, for a master-backed project, uses the physical master as authoritative for geometry and dimensions. A successful save uses the existing authenticated, optimistic-versioned inventory endpoint and verifies its readback. Explicit refresh is scoped to the selected inventory; the link is remembered in the current browser, not embedded in the repository. The existing CSV import remains a fallback. The targeted Sheet must grant the reader permission; never change a file's access without owner approval. No real prices, source Sheet IDs, customer data or private images belong in Git or CI artifacts. Synthetic tests cover 27 price rows, duplicate/unknown codes, invalid amounts, retention of unrelated offers, selection and link transport. Staging CI and live verification are required before claiming success. No production deployment is authorized.

## 25. Automatic 3D Apartment Position Mapping (2026-12-31)

Added the reusable, project-agnostic, CMS-ready 3D hero mapping system (`app/src/project/hero-view-mapping.mjs`), verified Imperia polygon datasets (`app/src/project/hero-mappings/isp-view-1.mjs`, `isp-view-2.mjs`, `isp-view-3.mjs`), and canonical normalized SVG highlight renderer (`app/src/project/HeroPerspective.jsx`, tokenized via `--pf-hero-highlight-*` and `--pf-hero-type-*` in `app/src/styles/plotflow-tokens.css`). Both Detail Poster preview and single/batch PNG export in `HighRiseDetailStudio.jsx` share the exact same `resolveUnitHeroView` resolver and `HeroPerspective` renderer, supporting standard single-polygon units, corner units, two-story duplexes, multi-view priority selection, per-unit manual view override, preview-only color-coded interactive 3D apartment-type guide (with legend, excluded from PNG/ZIP exports), and overview fallback without red highlight. Visibility is strictly mapping-driven (never inferred from balcony direction or courtyard view labels). For Imperia Sensa Park:
- **View 1 (1920×1080, wide aerial overview):** **212** visible units — **38** brand-new Sensa B courtyard units peeking through the gap/above roof (`pos_b_18` all 24 floors + `pos_b_17`/`pos_b_16`/`pos_b_15` top floors `21–25`) plus **174** multi-view units across Sensa A & Sensa B.
- **View 2 (1920×1080, Discovery):** **221** visible units (134 Tower A, 87 Tower B, including 16 Duplexes, courtyard-visible `B.xx.02`, odd-floor shifted `position_id` units, and Floor 25 merged 3PN units), also configured as the default overview fallback (`defaultOverviewViewKey: 'view-2'`).
- **View 3 (1920×1341, North facade of Sensa A facing Sông Rạch Chiếc):** **137** clearly visible Tower A units across 6 stacks (`A.12A`, `A.12`, `A.11`, `A.10`, `A.09`, `A.08`, plus Floor 25 merged `A.25.10`/`A.25.09` and visible Floor 02 corner `A.02.08`; Floor 02 units occluded behind foreground shophouses are excluded).
- **Total coverage across all 3 views:** **373 / 922** units mapped (**199** single-view, **174** multi-view); **549** remaining occluded units safely show View 2 overview without red highlight. See [PF-ISP-HERO-MAP-01](context/tasks/PF-ISP-HERO-MAP-01.md).


