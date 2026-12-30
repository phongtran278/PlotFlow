# PF-ISP-DETAIL-STYLE-01 — Imperia Detail poster art direction

- Status: VERIFY
- Updated: 2026-12-30
- Branch: task/PF-ISP-DETAIL-STYLE-01
- Source commit: 502fc8f1c1db1d6a3d81f3dd2caa2aaae4b5b1c8
- PR: Open review against qa/direct-staging-deploy (see branch PR)
- Goal: Match the approved Imperia poster composition and support one through six price positions using the existing SVN Gilroy family; only the configured Imperia artboard, not workspace chrome or other projects.
- Completed: Project-bound branded variant in the canonical poster renderer and stylesheet; pre-existing local font family PlotFlowBrand for all editable typography; olive/cream bands, orange unit code and white discount type, dark green price panel, three-column media group, crop empty header/policy margins; original natural hero ratio kept. Existing PRICE_ROWS contract retained, deterministic font fit without truncation or fabricated values.
- Remaining: CI browser 18-case fixture regression plus six real PNG captures, live staging visual acceptance for all count choices, single/batch PNG parity and owner review. Prior private two-unit ZIP verification is documented in separate draft PR #431; no need to reimport inventory. Mapping/fallback/marker and interiors remain owner-input tasks.
- Changed files: app/src/project/HighRiseDetailStudio.jsx and .css, PosterArt.jsx, detail-design.mjs; app/tests/detail-design.test.mjs; isolated browser fixture, browser test and its existing CI workflow invocation.
- Tests: Node focused tests 4 passed; browser regression script syntax/YAML checked. Local Chromium executable unavailable, so no local live rendering verified. Initial run 52728572308: 323/324 unit tests passed, failed the pre-existing no-raw-hex CSS contract. Moved all poster palette values to canonical tokens without weakening tests. Added six synthetic captures using the exact configured PNG exporter. Second run 52729327731: all ordinary unit tests/build, shared browser/raster regression passed; first synthetic poster PNG decoded 1152×2024, CI assertion compared raster integer height with fractional DOM 2024.0625. Corrected assertion to compare offsetHeight (same as capture) and separately require subpixel difference <1. New CI pending.
- Staging: Based on 658fdd6c6d81c3ff7388bb8f26adfaed5c235c44; no deploy yet.
- Production: No changes; production 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9.
- Blockers: CI; owner approved staging-only merge after CI green; no inferred artwork/price inputs.
- Dependencies: Existing scoped artwork and font, prior configured export, project data, approved visual reference (not published).
- Next action: Review exact PR diff, wait for green CI; merge only this scoped PR to staging per owner approval, then verify artboard and export without saving synthetic values.

## Layout contract
- Reference artboard width 1152. Header 174 px uses original art at natural scaled width with empty margin clipped; policy 162 px similarly trims margin and blends the background. Existing hero remains full image at original ratio (16:9 height 648; taller view 805), so total height differs from fixed reference and grows for a second price row.
- Price rows 1:[1], 2:[2], 3:[3], 4:[2,2], 5:[3,2], 6:[3,3]. Preserve all digits, blank price, optional notes, conditional discount, missing-slot indicators and existing save semantics. No example price, discount, or photo committed. Floor image and SVG selection share the same contain geometry; no coordinate changes.
- Only built-in header/policy strips receive reference-specific margin trimming, not arbitrary local uploads.
