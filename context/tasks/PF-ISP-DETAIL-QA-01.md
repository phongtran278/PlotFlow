# PF-ISP-DETAIL-QA-01 — Detail poster regression / export evidence

Date: 2026-12-30 · staging only · Status: verified sample ZIP, cross-layout and basic cross-project regression; owner input and broader coverage remaining.

## Baseline
- Staging HEAD: `658fdd6c6d81c3ff7388bb8f26adfaed5c235c44` (#430 documentation checkpoint); verified app baseline #429 `3494841a84b9a499a1d2374b1f60477b7568eaa8`.
- [Prior staging run](https://github.com/phongtran278/PlotFlow/actions/runs/52698402261) passed; previous checkpoint identifies production deployment as skipped. Production ref before QA: `9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9`.
- GitHub first: read entire PROJECT_CONTEXT.md at current staging HEAD before live tests.

## Browser evidence (authenticated staging; isolated test tabs)
| Check | Result |
| --- | --- |
| Persisted inventory reopened | PASS: 922 units; no import |
| View 1 and View 3 on distinct units | PASS: 1920×1080 and 1920×1341 respectively, contain fit; posters 1152×2198 and 1152×2355 |
| View 2 in different layout with missing supplied apartment image | PASS: 1920×1080, contain fit; missing-layout message and wireframe, not fabricated |
| Upper floor tower B, layout B1 | PASS smoke: unit/floor information and supplied layout visible |
| C1 layout, different floor group | PASS: original layout 2000×1921 decoded, group floor 2000×1363 decoded, View 3 decoded 1920×1341 contain; poster 1152×2355; 2 missing interior slots |
| Brand header/amenities/policy strips | PASS: original proportions |
| Six-price layout | PASS: six blank positions; no invented prices |
| Interior photographs | PASS: two unfilled slots remain |
| 1× ZIP of two units | PASS: actual private file inspected, see below |
| Reload | PASS: no temporary hero, one price layout, no export selection, 922 saved units |
| Imperia Overview | PASS smoke: tower/floor and Pen controls present |
| Vinhomes Saigon Park Overview / Detail | PASS smoke: opened one existing low-rise unit, existing PNG controls, no Imperia hero picker |
| Vinhomes Green Paradise Overview / Detail | PASS smoke: Vịnh Tiên↔Vịnh Ngọc scoped view/selection, 3 vs 2 units, existing studio, changed unit, zoom 28→38→28 (Fit), no Imperia picker; restored initial bay |
| VGP map matching | OBSERVED GAP: Vịnh Tiên 3/3, Vịnh Ngọc 0/2; own existing issue UI and missing map action. No proof of new regression. Verify source before correcting; never invent coordinates |
| Full interaction / visual regression | NOT COMPLETE: sample-based checks only |
| Standalone PNG / larger batch & higher scales | NOT RUN; separate from verified two-unit batch |

## Actual ZIP (owner supplied privately)
- ZIP bytes: 5,732,699; CRC test passed; exactly two PNG entries, nonempty, distinct and fully decodable RGBA, 1152×2198 and 1152×2355. Dimensions equal recorded preview intrinsic dimensions.
- Both posters visually inspected: correct distinct hero perspectives and unit labels, full-width images, floorplan with different highlighted unit positions, apartment layout, policy/header/amenities strips, blank price, two deliberately empty interior slots, no unexpected clipping. Policy percentages remain part of the source strip, not fabricated unit pricing.
- No byte-for-byte comparison to a saved preview screenshot; no claim that independent export or all units/scales are covered. No uploaded private ZIP/PNG, private media IDs, or asset URLs added to GitHub.

No app code, production, persistent data, inventory, asset, permission or design writes performed. Only temporary display/selection actions and read-only file inspection. No app deploy requested.

## Next
1. Owner supplies verified axes/floors-to-view mapping, generic fallback and red hero marker coordinates, and two interior photographs. Do not infer or persist temporary choices.
2. Separately verify standalone PNG and expanded batch/scale coverage, as well as broader low-rise interaction/visual regression. Investigate the Vịnh Ngọc lot-matching gap against verified map/inventory sources rather than treating it as confirmed new regression.
3. Preserve all 922 synced units, 30 floor/layout assets, existing versioned saves, project isolation, Overview Pen and Spotify behavior.

Handoff: read staging PROJECT_CONTEXT.md first; if this documentation PR has not been merged, read its diff and this task record too. Merge/deploy only after explicit authorization.
