# Design System

Canonical source: ARCHITECTURE_RULES.md and app/src/styles/plotflow-tokens.css. Reference experience: app/src/components/HomeLanding.jsx and HomeLanding.css.

- Match approved Home hierarchy and established language before introducing new styling.
- IBM Plex Sans primary, IBM Plex Serif Italic selective emphasis, per architecture rules.
- Semantic tokens for color, typography, spacing (4/8/12/16/24/32/48), radius, motion and shadows. Liquid Glass is controlled material, not default decoration.
- Canonical reusable masters include Button, HeroOrbitDiagram, ProjectCard, WorkflowFlow and FaqAccordion. Avoid duplicated CSS, raw override values and styling across component ownership boundaries.
- Shared project landing renderer consumes scoped project data. New project normally means new data, not new code.
- Verify macOS/Windows, responsive layout, text clarity, canvas interaction and export output where relevant. UI-only controls should not leak into exported artwork.

This is an index of current public architecture rules, not a new redesign or a declaration of parity across branches.

## Staging ownership audit — 2026-12-28

The table is an audit of the staging line, not a promise of production parity. Do not add one-off project CSS to fix shared UI.

| Family | Existing / proposed owner | Migration boundary |
| --- | --- | --- |
| Design foundations | `app/src/styles/plotflow-tokens.css` | Semantic typography, color, spacing, surfaces, motion, logical grid; grid preview contract merged in #379 |
| Workspace layout | `app/src/product/WorkspaceDesignSystem.css` | One shared shell/grid; no project-specific track widths (#377) |
| Workspace primitives | `app/src/design-system/PlotFlowControls.jsx/.css` (#387), `PlotFlowWorkspaceControls.css` (#382) | Controls; fully bound to `plotflow-tokens.css` with `:focus-visible` coverage across buttons, selects, inputs, segmented controls, checkboxes, and switches |
| Home/marketing Button | `app/src/components/Button.jsx/.css` (#389) | Keeps intentional Liquid Glass & Material 3 variants; text/accent/disabled tokens bound to `plotflow-tokens.css` in #389 |
| Project scope selector | `app/src/product/ProjectScopeControls.jsx` (#378), `InventoryTabs.jsx/.css` (#382) | Presentational composition of PFSelect and tokenized InventoryTabs; scope data, actions and persistence remain caller-owned |
| Project shell/navigation | `ProductShell.jsx/.css` (#387), `WorkspaceNav.jsx/.css` (#382) | Route composition, tokenized shared top navigation and hub/Detail chrome with `:focus-visible`; do not mirror per project |
| Overview | `OverviewWorkspace.jsx/.css` (#389), `OverviewHandoverTabs.css` (#385), `OverviewFinalPolish.css` (#385), `InventorySourceDialog.css` (#385) | Common work surface, project-specific content via profile; stage, commandbar, coverage/warning panel, polish controls, and source dialog bound to `plotflow-tokens.css` in #385/#389 |
| Detail | `App.jsx`, `PosterCanvas.jsx`, `DetailHomeLanguage.css` (#383), `buttonToneRefinement.css` (#383), `DetailExperience.css` (#395), `DetailModeRecovery.css` (#395), `EmptyWorkspaceEnhancer.css` (#395) | Keep source selection, drafts, rendering and exact export semantics; Detail sidebar, toolbar, buttons, lot/layout submodes, and empty state 100% bound to `plotflow-tokens.css` (#383/#395) with zero-jump 12-col/9-col grid parity across preview and setup modes (#395) |
| CMS configuration & builder | `app/src/design-system/landingTemplates.mjs` (#391), `app/src/design-system/LandingLivePreview.jsx/.css` (#393), `app/cms-admin/LandingBuilder.jsx` (#391/#393), `app/cms-admin/studio.css` (#391/#393), `ConfigurationStudio.jsx` | Canonical 9-section catalog, versioned starter templates, drag-and-drop reordering, tokenized Studio CSS (#391), and shared side-by-side Desktop/Mobile Live Preview (#393); strictly compatible with `cms-api` schema v1, no arbitrary project CSS |

### Acceptance gates for follow-ups
1. Geometry matrix: compare same screen/state at desktop, tablet and mobile (including 761–860 and 861 boundaries), both projects, setup/active/collapsed modes.
2. Controls: keyboard access, selection and disabled states, save/export and data isolation; verify with synthetic fixtures and read-only live staging.
3. Refactor one canonical owner per PR; retain legacy fallback until migration is tested, do not delete by filename.
4. CMS template registry and preview consume approved shared renderers, not independent code; versioning, permissions and publication gates must be tested before activation.
5. Production remains separate; exact staging-tested source and explicit release approval required.
