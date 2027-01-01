# Imperia Detail QA checkpoint — 2026-12-30

Baseline: staging #430 `658fdd6` (documentation); last app #429 `3494841`. See [PROJECT_CONTEXT.md](../../PROJECT_CONTEXT.md) and [PF-ISP-DETAIL-QA-01](../tasks/PF-ISP-DETAIL-QA-01.md).

Manual staging QA: 922 saved units, three hero views decoded with original aspect ratios, natural poster heights, blank prices including six-price layout, B1/C1 supplied layouts and missing layout/interiors preserved, F5 clears temporary choices. Owner-supplied two-unit ZIP: CRC and both actual RGBA PNGs passed; 1152×2198 and 1152×2355 match preview dimensions, two distinct views and highlighted positions, correct strips and blank prices visually verified. No private files committed. Imperia and both Vinhomes projects' Overview/Detail smoke passed; Vịnh Ngọc showed 0/2 lot matches (existing issue UI, source verification needed). No design saves, sync, asset uploads, code changes or deployments.

Resume: wait for owner-provided view mapping, generic fallback, marker coordinates and two interior pictures; separate single export/scale and broader interaction checks; investigate Vịnh Ngọc map data without guessing. No production action, no reimport or public private assets.
