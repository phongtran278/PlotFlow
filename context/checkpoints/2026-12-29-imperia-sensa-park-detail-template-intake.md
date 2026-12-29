# Imperia Sensa Park — Detail template intake (staging only)

Date: 2026-12-29. Continuation of staging scaffold checkpoint and draft PR #416. Owner supplied a finished sample poster and described the automated workflow. This is a requirements/design checkpoint, not runtime delivery or a live CMS project creation.

## Owner requirements
- MIK / Imperia Sensa Park high-rise project, Detail (unit-specific sales artboard) first.
- Visually reproduce the owner's template as faithfully as possible after receiving original source/assets. Fixed header (MIK and project logo, campaign headline), gradient background, amenity strip, sales policy strip. CMS-editable and versionable fixed sections, not hardcoded global defaults.
- Unit metadata from Excel: unit code, type, gross/wall-to-wall area, net/clear area, direction/view, discount tag. Distinguish compass direction and named view when provided; preserve area units and price accuracy.
- 1–6 price entries, each configurable label, exact amount and tax/fee note. Auto-layout expands vertically; artboard width stable; no fixed height. Hide absent prices; do not invent or calculate missing prices without explicit business rules.
- Select perspective by tower/facade/stack and optionally exact floor/unit. If no matching facade image, use designated generic perspective without red glowing highlight/line. Do not imply an unverified location/view.
- Select floor plan by tower and actual floor/range; highlight exact unit geometry using owner-provided floor/stack/unit location data. Support floor-specific overrides, unit-number changes, mirrored variants, nonconsecutive floors, with exact-unit override priority. Missing map should be visibly flagged before export rather than infer from nearby floor; don't silently misplace a unit.
- Select apartment layout by variant/stack/unit, not bedroom count alone; model interior imagery can be fixed or variant-dependent. Amenities and policy strip fixed per template version, editable in CMS.
- Once project data fully mapped, Excel import -> validation -> choose units -> preview -> batch export artboards without per-unit manual edits.

## Proposed design and data (not yet owner-approved)
Separate reusable Detail template engine from project records. Project config: asset library, plan range mappings, unit/stack geometry (normalized polygons/anchors tied to asset version), perspective assignment with safe fallback, layout variants, fixed sections, typography/theme, price block layout, import column mapping and export profile. Master unit records are stable IDs; incoming commercial data joins by exact unit code scoped to project. Treat persistent position data separately from changing inventory/Excel. Owner can adjust in CMS, no source-code edits. Validate duplicates, unknown units, missing geometry/asset, ambiguous mappings, invalid prices and dimensions. Preview before bulk export, report or block unresolved position data. Price layout proposal 1: 1 full width; 2: 2 columns; 3: 3 or 2+1 subject to legibility; 4: 2x2; 5: 3+2 or 2+2+1; 6: 3x2 or 2x3, based on measured text; keep downstream sections in flow. No unverified sales facts imported. Sample poster artwork is a visual reference, not a verified live inventory row. Red marker only on correctly mapped assets; floor plan highlight independently validated.

## Inputs requested next
Original editable design (AI/PSD/Figma/PDF if available; fonts, logos, linked assets), full-resolution facade perspectives + intended facade mapping, floorplans + ranges, unit-position/stack data including exceptions, layout variants, interior & amenity imagery, actual inventory Excel with all price columns and meanings. Prioritize one sample of each source first. Confirm output format (PNG/JPG/PDF; editable vector/AI only after source/output requirements confirmed).

## Acceptance gates
Correct reference reproduction after source supplied; 1–6 prices including 5 with no overflow or truncation; exact unit location across floor exceptions; safe no-highlight fallback; missing/ambiguous data reported; repeated import updates commercial values without losing mappings; batch export uses versioned template + current validated data; no production changes. Keep staging-only testing, checkpoints after each phase.

## Current status
Requirements captured; no runtime code, actual live project setup, rendering/export test, or production deployment in this checkpoint. Prior staging scaffold checkpoint remains authoritative for live creation status.
