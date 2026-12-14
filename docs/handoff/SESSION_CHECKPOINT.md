# PlotFlow — Session Checkpoint / Điểm bàn giao phiên

> **Cập nhật / Updated:** 2026-12-14 (Asia/Ho_Chi_Minh)  
> **Mục đích / Purpose:** Tiếp tục nhanh khi chat/Work hết limit hoặc bị ngắt. / Fast continuation when a chat/Work session reaches its limit or is interrupted.

## Công việc hiện tại / Current task
Trả nợ kỹ thuật **Đợt 1 (Kỷ luật Nhánh, PR & CI)**: đồng bộ nhánh mặc định `main` với bản Production đã xác minh, hòa giải 14 commits Saigon Park từ Production sang Staging cô lập, thu gọn workflow CI cũ và kiểm kê 29 PR / 165 nhánh remote. / Execute **Technical Debt Paydown Phase 1 (Branch, PR & CI hygiene)**: align `main` with the verified Production release, reconcile 14 Saigon Park Production commits into isolated Staging, retire obsolete rehearsal CI workflows, and audit 29 open PRs and 165 remote branches.

## Trạng thái nhánh đã xác minh / Verified branch heads (2026-12-14 ICT)
- **`main`:** `50f28cc` (trước khi merge PR #239; đã có đủ 7 tài liệu song ngữ từ PR #211 & #212). / Pre-PR #239 base; includes all seven restored bilingual handoff files from PRs #211 & #212.
- **`release/direct-production-deploy`:** `d7e1191` (*Thống nhất Trang chủ, Dự án, Gói sử dụng và Tài khoản (#235)*) — GitHub Actions ghi nhận cả `media` và `deploy-production` đều `completed/success`. / GitHub Actions recorded `completed/success` for both `media` and `deploy-production`.
- **`qa/direct-staging-deploy`:** `110710d` (*Avoid rescanning saved endpoints on every map camera frame*, 2026-12-14 09:38 ICT).

## PR Đợt 1 đã mở (chờ review & duyệt merge) / Phase 1 PRs opened (awaiting review & merge approval)
1. **PR #239 — Đợt 1A (`chore/phase1-align-main-with-production` → `main`):** https://github.com/phongtran278/PlotFlow/pull/239
   - Đồng bộ toàn bộ mã nguồn sản phẩm của `release/direct-production-deploy` (`d7e1191`) về `main`, giữ nguyên `docs/handoff/*` và `README.md`. / Aligns `main` with verified Production (`d7e1191`) while preserving `docs/handoff/*` and `README.md`.
   - Gỡ 5 file GitHub Actions diễn tập tháng 11/2025 đã hết hiệu lực, chỉ giữ 3 workflow chuẩn (`masterplan-browser-ci.yml`, `plotflow-checks.yml`, `state-api-ci.yml`). / Removes five retired Nov-2025 rehearsal workflows, keeping three canonical workflows.
   - Đổi alias import `useLatestCloudVersion as applyLatestCloudVersion` trong `app/src/project/CloudSaveStatus.jsx` để `oxlint` (`react/rules-of-hooks`) không báo lỗi nhầm tên hàm async là React Hook. / Aliases `useLatestCloudVersion` in `CloudSaveStatus.jsx` to clear `oxlint` hook-naming false positive.
   - Job `deploy-production` được skip an toàn; `media` (Playwright + masterplan) và `State API tests` đã PASS. / `deploy-production` safely skipped; `media` and `State API tests` passed.
2. **PR #240 — Đợt 1B (`chore/phase1-reconcile-prod-into-staging` → `qa/direct-staging-deploy`):** https://github.com/phongtran278/PlotFlow/pull/240
   - Hòa giải 14 commits Saigon Park từ Production (`4ffec43..d7e1191`: chọn tab Google Sheets theo giỏ, tự chọn 2 tiện ích gần nhất, mẫu CH-59/CH-75, giá thanh toán giỏ chung, quy tắc logo trắng/Hot Deal/VOS, thống nhất điều hướng & phiên đăng nhập) vào Staging cô lập (`110710d`). / Reconciles 14 Saigon Park Production commits into isolated Staging (`110710d`).
   - Giữ nguyên 100% hạ tầng Staging cô lập (`services/state-api` PostgreSQL Hyperdrive 50/50 tests PASS, `workers/staging.mjs`, Green Paradise 2 vịnh × 3 giỏ, `freestyleUnits`, Design System Component Lab) và sửa lỗi biến `SaveButton` đặt nhầm trong `useEffect` ở `DesignSaveControls.jsx`. / Preserves isolated Staging PostgreSQL infrastructure, Green Paradise, `freestyleUnits`, and Design System lab while fixing `SaveButton` scoping in `DesignSaveControls.jsx`.

## Việc tiếp theo / Next actions
1. Xác nhận toàn bộ CI xanh trên PR #239 và PR #240; chờ Phong duyệt trước khi merge. / Confirm all CI checks pass on PRs #239 and #240; wait for owner approval before merging.
2. Duyệt danh sách phân loại 29 PR cũ & các nhánh remote đã lỗi thời để đóng gọn một lượt (không xóa nhánh đang hoạt động). / Approve the triage list of 29 legacy open PRs and stale remote branches for batch closure.
3. Chuyển sang **Đợt 2**: gỡ cụm xác thực Supabase cũ (`AuthGate`, `supabaseClient`, `@supabase/supabase-js`) và 9 cụm file runtime Overview 0 tham chiếu. / Proceed to **Phase 2**: remove orphaned Supabase auth files/dependency and nine unreferenced legacy Overview runtime files.