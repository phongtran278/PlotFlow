# PlotFlow — Session Checkpoint / Điểm bàn giao phiên

> **Cập nhật / Updated:** 2026-12-14 (Asia/Ho_Chi_Minh)  
> **Repository:** [phongtran278/PlotFlow](https://github.com/phongtran278/PlotFlow)

## Đợt 1 đã hoàn tất / Phase 1 completed

| Bước / Step | Kết quả / Outcome | Bằng chứng / Evidence |
| --- | --- | --- |
| **1A · Đồng bộ main / Align main** | Đồng bộ nền sản phẩm trên `main` với bản production đã xác minh `d7e1191`. Bộ tài liệu bàn giao được giữ lại. / Aligned the product baseline on `main` with verified production commit `d7e1191` and preserved handoff documentation. | [PR #239](https://github.com/phongtran278/PlotFlow/pull/239) · [`07a3ce6`](https://github.com/phongtran278/PlotFlow/commit/07a3ce6b213574ceb70b7deecbaecc2cd80f9425) |
| **1B · Hòa giải staging / Reconcile staging** | Tích hợp 14 commit Saigon Park vào staging cô lập, sửa lỗi render khi mở căn Detail và cấu hình preview State API. Preview chặn đọc và ghi dữ liệu dự án. / Reconciled 14 Saigon Park commits into isolated staging, fixed Detail rendering after lot selection, and restored State API preview configuration with project state access disabled. | [PR #240](https://github.com/phongtran278/PlotFlow/pull/240) · [`44df3ae`](https://github.com/phongtran278/PlotFlow/commit/44df3ae9b0729be301037e4e94ecb98d3432cb39) · [Staging deploy](https://github.com/phongtran278/PlotFlow/actions/runs/49224657476) |
| **1C · Dọn PR và nhánh / Clean up PRs and branches** | Đã đóng 11 PR và xóa 114 nhánh theo danh sách Phong duyệt, gồm 6 nhánh xóa sau khi đóng PR liên quan. Kiểm kê cuối còn 18 PR mở và 53 nhánh. / Closed 11 PRs and deleted 114 branches with owner approval, including six after related PR closure. The final inventory showed 18 open PRs and 53 branches. | [PRs](https://github.com/phongtran278/PlotFlow/pulls) · [Branches](https://github.com/phongtran278/PlotFlow/branches/all) |
| **1D · Thu gọn CI / Streamline CI** | Gỡ 5 workflow diễn tập và thu gọn trigger trên `main`. Ba workflow trên PR #239 và State API CI sau merge đều pass. / Removed five rehearsal workflows and narrowed triggers on `main`. All three PR workflows and post-merge State API CI passed. | [PR #239](https://github.com/phongtran278/PlotFlow/pull/239) · [State API CI after merge](https://github.com/phongtran278/PlotFlow/actions/runs/49225651922) |

## Các mốc đã xác minh / Verified baselines

| Nhánh / Branch | Commit | Kiểm chứng / Verification |
| --- | --- | --- |
| `main` | `07a3ce6` | Mốc mã nguồn khi chốt 1A và 1D, trước PR cập nhật tài liệu này. / Source baseline when 1A and 1D closed, before this documentation update. |
| `qa/direct-staging-deploy` | `44df3ae` | Job `media` và `deploy-staging` đều pass. / Both jobs passed. [Run](https://github.com/phongtran278/PlotFlow/actions/runs/49224657476) |
| `release/direct-production-deploy` | `d7e1191` | Đầu nhánh được đối chiếu lại khi chốt Đợt 1. Đợt 1 chỉ triển khai lên staging. / Branch head was rechecked at closeout. Phase 1 deployed to staging only. [Production baseline](https://github.com/phongtran278/PlotFlow/commit/d7e1191db77d6e71bfa3e110e62f63cf0f648e9f) |

- **QA staging trực tiếp / Live staging QA:** Mở căn TL11-07, xác nhận poster Detail hiển thị và tải lại vẫn giữ căn đã chọn. Yêu cầu chỉ đọc từ UI staging nhận revision hợp lệ qua `plotflow-state-api-staging-isolated` và PostgreSQL staging riêng. / Opened TL11-07 and verified its Detail poster and selection after reload. A read-only request from the staging UI returned a valid revision through the isolated State API and staging PostgreSQL.
- **CI trước merge / Pre-merge CI:** [Run 49221389442](https://github.com/phongtran278/PlotFlow/actions/runs/49221389442) đã pass Playwright mở căn Detail. Job deploy staging được skip trong run kiểm tra PR. / The run passed the Detail Playwright checks. The staging deployment job was skipped because this was a PR run.

## Việc tiếp theo / Next action

**Đợt 2 chưa bắt đầu / Phase 2 has yet to start.** Kiểm tra lại tham chiếu tĩnh, động, CSS và selector DOM trước khi gỡ cụm Supabase cũ (`AuthGate`, `supabaseClient`, `@supabase/supabase-js`) và các runtime Overview đã lên danh sách. Áp dụng checklist xóa code chết trong quy tắc kiến trúc trước khi mở PR riêng. / Recheck static and dynamic imports, CSS, and DOM selector contracts before removing the legacy Supabase auth files, dependency, and listed Overview runtimes. Apply the architecture dead-code deletion checklist before opening a separate PR.
