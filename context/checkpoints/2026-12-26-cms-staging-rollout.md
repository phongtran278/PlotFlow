# CMS Phase 06B staging rollout and live acceptance — 2026-12-26

Scope: approved staging-only release, no production, Engine, network/firewall changes or external team grants. This record intentionally excludes private provider/account identifiers, backup location, credentials and customer data.

## Database gate — completed
- Verified the actual staging CMS Worker Hyperdrive binding targets the dedicated CMS staging database with scoped non-owner app role, not Engine. Private network access required; existing Cloud Shell could not reach the database.
- Approved temporary manual job in existing private-network Container Apps Environment. Confirmed exact database, no Engine schema, migrator role and TLS verify-full; baseline 001–004 and all 005–008 absent. No new permanent infrastructure.
- CMS-only custom-format backup (80,466 bytes) stored in an existing private blob container, read back byte-for-byte; restore listing and full archive decode passed. A live restoration into a separate isolated database was not performed.
- Initial packaging attempt failed before DDL in first transaction guard; exact reviewed SQL bytes then verified by Git blob SHA and packaged safely. All 005–008 transaction commits and post-checks passed independently:
  - 005: 2698fe3f5f810a32bfb3a5abd2c83fddd5da6c4f — team configuration/RLS
  - 006: 88731fe42e316b03b4cd59319563dca526521611 — create retry IDs and unique indexes
  - 007: 43f6ab33f32d3d70bcdf0f0e7245fba7b818322d — legacy create receipts
  - 008: d084aff759fb3143a5a82cd086e3f3ca5f13abd4 — mutation receipts/FORCE RLS
- Job exit successful; the temporary job was deleted and absence verified. Do not rerun the migrations.

## Source and deployment gate — completed
- Parallel staging Auto Layout work advanced staging to 3fbe452ef367d2de3c7e0bb0ef06a89df4f5710f; integration [#365](https://github.com/phongtran278/PlotFlow/pull/365) preserved all changes and candidate head became 0ba3a3bd6c74f6287011d1d786d12e1c276f0d53. Both exact-head PR runs [CMS 51891341550](https://github.com/phongtran278/PlotFlow/actions/runs/51891341550) and [general 51891341546](https://github.com/phongtran278/PlotFlow/actions/runs/51891341546) passed.
- [#361](https://github.com/phongtran278/PlotFlow/pull/361) merged once to staging at 50c99f8bf6cfdc836a17a7caf9c4c9f6d56d4eef. Compare to prior staging: 57 expected CMS/docs files; compare to tested head: zero content differences. Production ref 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9 independently unchanged.
- Post-merge [CMS foundation 51919242528](https://github.com/phongtran278/PlotFlow/actions/runs/51919242528) both jobs passed, including disposable PostgreSQL RLS/concurrency and Chromium Admin. [Masterplan/browser and deploy 51919242499](https://github.com/phongtran278/PlotFlow/actions/runs/51919242499): media/regression and deploy-staging success, CMS Worker and UI Worker deployed, deployed homepage/bundle verified, State API steps and production job skipped.
- Provider dashboard verified active CMS Worker exact merge-commit release at 100% of traffic; then enabled CMS_CONFIG_ENABLED=1 on that staging CMS Worker only. Runtime variable verified; authenticated Admin displayed Project configuration and opened team-scoped screen. Later branch comparison showed two additional independent Auto Layout commits (only overviewArrangeSolver.js and overview-adaptive-card-fit.test.mjs), no CMS changes. Recheck active release/flag after any later deployment.

## Live staging acceptance — partial, observed in authenticated owner UI
- Existing CMS modules Projects and Content records opened in read-only smoke check; no edits to legacy records.
- Created two explicitly synthetic QA teams and one draft each: QA06B-HIGH high-rise (Tòa → Tầng → Căn) and QA06B-LOW low-rise (Phân khu → Dãy → Căn). Each team's project list showed only its selected team's synthetic project. Created with an existing owner identity; no real team grants.
- Both independent hierarchy labels customized and saved as v2 (Tháp QA, Vịnh QA). Reload/reselect both confirmed saved data persisted independently.
- High-rise v1 restored as a new v3, with v1/v2 retained and Tòa restored.
- Two browser tabs opened same high-rise v3. First saved Tháp QA as v4; second tried Block QA and received revision conflict, kept unsaved edits and offered section-level choice. Selected latest and prepared reviewed draft; showed v4 / Tháp QA, saved and no redundant write.
- Low-rise v2 / Vịnh QA remained intact after switching teams. Synthetic records retained clearly labeled for inspection.
- Remaining live checks: distinct non-owner identities for denied cross-team/project access and revocation, receipt replay under lost acknowledgement, slow storage/upload edge cases (separate synthetic test authorization where needed), rollback rehearsal and live backup restore. CI verifies disposable DB isolation/retry logic but owner navigation does not prove non-owner live isolation.
- Phase 06B is configuration drafts only. UI explicitly blocks activation; no Engine/workspace connection, existing project adoption, tile generation, OCR/auto-focus, inventory import, tenant-owned media, self-service invites/grants/revoke. Before onboarding real teams, meet those gates and verify end-to-end tenant isolation. Production release separately authorized. No destructive SQL rollback; disable staging flag if legacy regression occurs and use prior compatible staging artifact.
