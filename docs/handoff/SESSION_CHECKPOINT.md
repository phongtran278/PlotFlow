# PlotFlow — Session Checkpoint / Điểm bàn giao phiên

> **Cập nhật / Updated:** 2026-12-14 (Asia/Ho_Chi_Minh)  
> **Repository:** [phongtran278/PlotFlow](https://github.com/phongtran278/PlotFlow)

## CMS Phase 01 Foundation — 2026-12-16 / Staging only

- Base: `c1e290a6606c33bbf7f4b2b5183b5fb215586ca5` after save UX PR #300. Production remains `a0ddac027fd9f54400bffeb7ec4e90c3238af5b3`.
- Phase 00 ADR approved; carry [blueprint](../architecture/PLOTFLOW_CMS_PHASE_00_BLUEPRINT.md) into the staging foundation branch. Phase 00 original PR #299 remains a historical draft; do not merge it independently if this foundation PR adds its document.
- Branch: `feat/cms-foundation-staging-20261216`. [Provisioning and acceptance runbook](../architecture/PLOTFLOW_CMS_PHASE_01_STAGING.md).
- Implemented isolated CMS API and React Admin shell, guarded database migration, JWT + separate permissions, versioned draft, publication snapshot, restore, audit, and staging gateway default off. / Code nền móng đã chuẩn bị, cờ staging tắt mặc định.
- Local targeted routing/auth/API checks: 23/23 passed, mock storage. PostgreSQL integration, browser fixture and full workspace regression CI pending. Actual provider resource binding, cost, DB grants, backup, Access and authenticated staging smoke not yet verified. / Không báo Phase 01 đã live.
- Next: pass CI, verify running staging and provision isolated database/role/cache-disabled Hyperdrive/Worker; configure owner secret privately; verify and enable only after tests. Do not change State API storage or production. / Chưa kích hoạt trước khi đủ điều kiện.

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

## 2026-12-20 — CMS Phase 03 acceptance / Phase 04 registry
- Phase 03 owner upload and Azure Blob verified in PR #327; temporary QA article published on staging, both images loaded 1920×1920, then removed and public route returned not found. QA draft retained; production untouched.
- Phase 04 implementation: see [registry runbook](../architecture/PLOTFLOW_CMS_PHASE_04_STAGING.md). Staging-only migration/CI/live QA required; no Engine onboarding or public landing cutover.

## 2026-12-21 — CMS Phase 05 / Landing Builder
- Staging-only implementation; see [Phase 05 staging runbook](../architecture/PLOTFLOW_CMS_PHASE_05_STAGING.md). Pending CI, migration and real UAT; no existing project landing cutover or Engine changes.

## 2026-12-26 — CMS reliability / Phase 06B (review only)
- Candidate: `fix/cms-save-reliability-20261226` from staging `2d1d4bfb96bb46fb2bbcabeea7b1d29aec1fcefa`; see [dated checkpoint](CMS_RELIABILITY_20261226.md) and [PR #349](https://github.com/phongtran278/PlotFlow/pull/349). Candidate code commit: `32692031f4e02c7365b9269d32fb57d383dcae8e`.
- Save acknowledgements are separated from history/list refresh, JSON size is checked in the editors and API, editor navigation waits for in-flight operations, and configuration readiness failures no longer block legacy CMS access for independently authorized users.
- Local checks: 41 CMS unit tests passed; isolated Vite Admin build passed; Chromium fixture passed including delayed save, failed revision fetch, retry, F5 and tenant-only view. Full PostgreSQL/CI/live authenticated staging verification remains pending. No staging or production deployment, migration or permission change.
- Next: review PR and exact CI results; verify authenticated staging separately; then tackle conflict resolution, media decoding, pagination, specific constraint error mapping and form validation UX.

## 2026-12-26 — Phase 06B conflict recovery (review only)
- See [task record](../../context/tasks/PF-CMS-06B-FIX-02.md) and [PR #350](https://github.com/phongtran278/PlotFlow/pull/350), stacked on [PR #349](https://github.com/phongtran278/PlotFlow/pull/349). Code commit `0d790ed5af5b65a0132df980b604dba5bc97af18`. Parent has green CMS and masterplan CI; it remains unmerged.
- Local: 45 CMS tests, isolated build and synthetic Chromium conflict/retry/form checks passed. Staging and production untouched. Retarget and run full CI after parent merge approval; authenticated acceptance remains pending.
