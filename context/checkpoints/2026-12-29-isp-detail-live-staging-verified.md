# ISP Detail live staging verification

Date: 2026-12-29 Asia/Saigon.
- Staging-only PR #417 merged at 6d84cce73fbd179ec044b5af9129469b0b63a2c5.
- Pre-merge run 52537652817 passed. Push run 52538552680 attempt 1 failed old legacy pen shape undo/redo assertion timeout, rerun exact commit passed media job 162553585471. deploy-staging job 162556947197 SUCCESS, deploy-production job 162556949729 SKIPPED. No bypass or production actions.
- Authenticated Chrome direct route opened and observed actual three-pane Detail Studio:
https://plotflow-ui-staging.phongtran7076.workers.dev/admin?workspace=1913626a-9827-4f0e-bf36-53c54033b24b&team=b568beb3-7c11-4ae2-8abf-46325270ac38&lang=vi&view=detail-design
- Initial sample A.07.01, 0 inventory rows, 8 placeholders, 1152 x 2045 px.
- Live clicks price counts 1–6: measured exact counts and widths 1152, heights 2045/2058/2058/2182/2182/2182; media below prices each case. Filled sixth price 12345678901, rendered 12,345,678,901; no price-card horizontal overflow detected. Opened image and typography tabs (eight file inputs, font/size controls). Reset temporary test data, zoom 35%, kept tab for owner review. No file upload or inventory mutations tested. 
- Visual desktop screenshot observed workspace centered inside existing CMS root container (not full viewport) and discount label wraps, 6% partially clipped by notch at current provisional typography. Must refine fullscreen shell and ribbon spacing/font before final design acceptance; placeholder-only V0. Do not claim production-ready.
- Next: owner feedback and PNG/font inputs; fix ribbon and workspace shell; add true persistence, Excel multi-price mapping, accurate unit-specific media + plan highlight, artwork export and acceptance tests. 
