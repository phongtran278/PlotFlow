# PF-ISP-DETAIL-QA-01 — Detail poster regression / export evidence

Date: 2026-12-30 · staging only · Status: partial QA; blocked on downloaded artifact and owner inputs.

## Baseline
- Staging HEAD: `658fdd6c6d81c3ff7388bb8f26adfaed5c235c44` (#430 documentation checkpoint); verified app baseline #429 `3494841a84b9a499a1d2374b1f60477b7568eaa8`.
- [Prior staging run](https://github.com/phongtran278/PlotFlow/actions/runs/52698402261) passed; previous checkpoint identifies production deployment as skipped. Production ref before this QA: `9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9`.
- GitHub first: read entire PROJECT_CONTEXT.md at current staging HEAD before any live test.

## Browser evidence (authenticated staging; isolated test tab)
| Check | Result |
| --- | --- |
| Persisted inventory reopened | PASS: 922 units; no import |
| View 1 and View 3 on distinct units | PASS: 1920×1080 and 1920×1341 respectively, contain fit; posters 1152×2198 and 1152×2355 |
| View 2 in a different layout with missing supplied apartment image | PASS: 1920×1080, contain fit; missing-layout message and wireframe, not fabricated |
| Brand header/amenities/policy strips | PASS: decoded original proportions |
| Six-price layout | PASS: six blank positions; no invented prices |
| Interior photographs | PASS: two unfilled slots remain |
| 1× ZIP of two units | PARTIAL: UI reported 2 PNGs; download path unavailable, contents not inspected |
| Reload | PASS: no temporary hero, one price layout, no export selection, 922 saved units |
| Imperia Overview | PASS: tower/floor and Pen controls present |
| Vinhomes Saigon Park Overview / Detail | PASS smoke: opened one existing low-rise unit, existing PNG controls, no Imperia hero picker |
| Vinhomes Green Paradise / broad interaction regression | NOT RUN: browser navigation interrupted |
 
No code, production, data, inventory, asset, permission or design writes were performed; changed only local temporary preview and export selection. No public private-media references, images, or asset IDs added. No app deploy requested.

## Next
1. Inspect actual ZIP/PNGs privately. Confirm two actual entries, nonempty decodable images, dimensions, differing hero treatment, correct unit/label/strip/price content against previews, and no crop. Check individual export as well; do not equate UI status with validated ZIP contents.
2. Exercise additional available apartment layouts and broader Vinhomes Green Paradise/Saigon Park interaction regressions without saving changes or disturbing accepted Overview Pen/Spotify features.
3. Await explicit owner mapping of axes/floors to hero views, generic fallback and red marker coordinates, and two interior photographs. Do not infer or persist temporary choices.
4. Preserve all 922 synced units and existing 30 floor/layout assets; maintain project isolation, shared workspace and versioned saves.

Handoff: read staging PROJECT_CONTEXT.md first; if this documentation PR has not been merged, read its diff and this task record too. Merge/deploy only after explicit authorization.
