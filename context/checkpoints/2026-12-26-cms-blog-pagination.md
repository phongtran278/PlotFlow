# Blog admin list checkpoint — 2026-12-26

[PR #354](https://github.com/phongtran278/PlotFlow/pull/354); source 0dc09e03cc52b9024fb30a6a505317b5ea297032. Old admin list returned only 100 most recently updated records, and dashboard counted that slice. New UI requests 50 per page and exact full-list counts in a single SQL snapshot. Legacy API retained; unrelated lists/public blog excluded. 48 local tests, embedded SQL and Chromium fixtures passed; full PostgreSQL integration pending CI. No merge, deploy or live data changes. [Task](../tasks/PF-CMS-06B-FIX-04.md).
