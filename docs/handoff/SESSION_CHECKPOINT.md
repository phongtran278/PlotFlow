# PlotFlow — Session Checkpoint / Điểm bàn giao phiên

> **Cập nhật / Updated:** 2026-12-14 (Asia/Ho_Chi_Minh)  
> **Repository:** [phongtran278/PlotFlow](https://github.com/phongtran278/PlotFlow)

## CMS Phase 00 — 2026-12-16 21:29 (Asia/Ho_Chi_Minh)

- **Request / Yêu cầu:** Architecture audit for a PlotFlow-native CMS: Blog, Project Manager, landing pages, media and provisioning; no implementation/deployment.
- **Audit baseline / Mốc:** staging `cae231f0716021a18db50e6348fa12f8ada6c46c`, production `a0ddac027fd9f54400bffeb7ec4e90c3238af5b3`, main `dd423f497b9146025e4b8bf34ab6ee9a7a3dcf3e`. Latest staging compare ahead of production by 185, behind 0; main older.
- **Draft PR / Tài liệu:** [#299](https://github.com/phongtran278/PlotFlow/pull/299), branch `docs/cms-phase-00-architecture-20261216`, blueprint commit `9cfa3802d672041a4c79607e2ea3edd5bcf36171`, [blueprint](../architecture/PLOTFLOW_CMS_PHASE_00_BLUEPRINT.md). Docs only. / Chỉ tài liệu.
- **Recommendation pending owner approval / Chờ duyệt:** Custom modular CMS with dedicated CMS Worker/DB/media per environment, shared design tokens and verified identity, separate roles; Blog first; engine owns all inventory/unit state. No ADR accepted or grants made.
- **Evidence / Kiểm tra:** Read selected source and handoff, confirmed blueprint readback and docs-only initial diff. Existing CI [staging](https://github.com/phongtran278/PlotFlow/actions/runs/49814726346) UI deploy succeeded, State API step skipped; [production](https://github.com/phongtran278/PlotFlow/actions/runs/49738978756) UI deploy succeeded. No new runtime tests or provider/dashboard/DB verification in this task. / Chưa xác minh live, chưa chạy test mới.
- **Blockers / Rủi ro:** Need actual deployed API/DB isolation and Access verification, VGP inventory route contract discrepancy, and owner approval to add CMS resources. No private inventory import. Preserve VSP legacy keys and VGP project/zone/inventory IDs.
- **Next / Tiếp theo:** Review #299 and approve ADR CMS-001 + Phase 01 scope; recheck staging baseline, run isolated foundation spike and confirm cost/roles. Do not merge docs PR automatically because staging pushes can trigger deployment. No production release approval. / Không tự merge, không deploy.

## Đã hoàn tất Đợt 1 → Đợt 5 (khóa trần nợ) / Completed Phases 1–4 + Phase 5 Debt Ceiling

| Đợt / Phase | Kết quả / Outcome | Bằng chứng / Evidence |
| --- | --- | --- |
| **Đợt 1 (1A–1D) · Kỷ luật nhánh, PR & CI** | Đồng bộ `main` với production `d7e1191`, hòa giải 14 commit Saigon Park vào `qa/direct-staging-deploy`, dọn nhánh/PR (còn 52 nhánh, 17 PR mở) và gỡ 5 workflow thừa. / Aligned `main` with `d7e1191`, reconciled 14 Saigon Park commits into isolated staging, pruned branches/PRs (52 branches, 17 open PRs), and retired 5 obsolete workflows. | [PR #239](https://github.com/phongtran278/PlotFlow/pull/239) · [PR #240](https://github.com/phongtran278/PlotFlow/pull/240) · [PR #241](https://github.com/phongtran278/PlotFlow/pull/241) |
| **Đợt 2 · Xóa code chết & Supabase cũ** | Gỡ `AuthGate.jsx/.css`, `supabaseClient.js`, `@supabase/supabase-js` khỏi `app/package.json` & lockfile, và 11 runtime Overview/workspace mồ côi (+4 CSS), giảm 3.298 dòng dư. / Removed legacy Supabase auth stack, `@supabase/supabase-js`, and 11 orphan Overview/workspace runtimes (+4 CSS), removing 3,298 dead lines. | [PR #242](https://github.com/phongtran278/PlotFlow/pull/242) · [`fd41531`](https://github.com/phongtran278/PlotFlow/commit/fd415318) |
| **Đợt 3 · Chuẩn hóa `ProjectStorage`** | Chuyển 13 domain lưu trữ của Detail, `ProjectSettings` và `ShareArtwork` sang `ProjectStorage` (`preserveLegacyKey` giữ nguyên key Saigon Park; dự án mới cô lập trong `plotflow:<projectId>:...`). Bổ sung test cô lập Saigon Park vs Green Paradise. / Migrated 13 Detail/Settings/Share storage domains to `ProjectStorage` with exact-key preservation for Saigon Park and strict namespace isolation for new projects. | [PR #243](https://github.com/phongtran278/PlotFlow/pull/243) · [`82a509b`](https://github.com/phongtran278/PlotFlow/commit/82a509b0) |
| **Đợt 4 (4.1–4.3) · Tách nhỏ `App.jsx`** | Rút `App.jsx` từ 1.854 dòng → 1.014 dòng bằng 3 module rõ chủ sở hữu: `detailPosterExport.jsx`, `useProjectSalesInventory.js`, `useFloorplanLocator.js`. / Reduced `App.jsx` from 1,854 to 1,014 lines across 3 focused modules without changing props or UI behavior. | [PR #244](https://github.com/phongtran278/PlotFlow/pull/244) · [PR #245](https://github.com/phongtran278/PlotFlow/pull/245) · [PR #246](https://github.com/phongtran278/PlotFlow/pull/246) · [`a392587`](https://github.com/phongtran278/PlotFlow/commit/a392587f) |
| **Đợt 5 (5.1–5.3) · Khóa trần & giảm `!important`** | Thêm `app/tests/architecture-debt-ceiling.test.mjs` vào `npm test`, gỡ 108 `!important` ở `DetailHomeLanguage.css` và 97 `!important` ở `DetailModeRecovery.css` (tổng `!important` giảm từ 2.196 → **1.991**), đồng thời chặn tạo file mới tên `Fix/Polish/Final/Override/Last`. / Added `architecture-debt-ceiling.test.mjs`, removed 205 redundant `!important` declarations across `DetailHomeLanguage.css` and `DetailModeRecovery.css` (2,196 → **1,991**), and blocked new patch-named files. | [PR #247](https://github.com/phongtran278/PlotFlow/pull/247) · [PR #248](https://github.com/phongtran278/PlotFlow/pull/248) · [PR #249](https://github.com/phongtran278/PlotFlow/pull/249) · [`ed4eaa7`](https://github.com/phongtran278/PlotFlow/commit/ed4eaa7e) |

## Các mốc đã xác minh / Verified baselines

| Nhánh / Branch | Commit | Trạng thái / Status |
| --- | --- | --- |
| `main` | `ed4eaa7` | Đã chạy qua đầy đủ CI (`app-checks`, `media` / `npm ci`, `npm test`, `vite build`, Playwright regression) trên PR #242–#249. / Verified by full CI on PRs #242–#249. |
| `qa/direct-staging-deploy` | `44df3ae` | Đã xác minh từ Đợt 1B ([Run 49224657476](https://github.com/phongtran278/PlotFlow/actions/runs/49224657476)). Chưa đồng bộ các đợt dọn nợ 2–5 từ `main`. / Verified at Phase 1B; does not yet include Phases 2–5 from `main`. |
| `release/direct-production-deploy` | `d7e1191` | Giữ nguyên không deploy trong suốt Đợt 1–5. / Untouched throughout Phases 1–5. |

## Việc tiếp theo / Next action

1. **Khi cần đồng bộ staging:** Mở PR đưa `main` (đã có Đợt 2–5) vào `qa/direct-staging-deploy` và kiểm tra QA trực tiếp trên staging trước khi có bất kỳ đợt release nào lên production.
2. **Đợt 5 tiếp diễn (theo nguyên tắc "chạm đâu gọn đó"):** Mỗi khi chỉnh UI Detail hoặc Overview, gom dần quy tắc từ `DetailExperience.css` / `DetailHomeLanguage.css` / `App.css` về component gốc + `plotflow-tokens.css` và hạ dần `IMPORTANT_DEBT_CEILING` trong `app/tests/architecture-debt-ceiling.test.mjs`.
