# PlotFlow — Session Checkpoint / Điểm bàn giao phiên

> **Cập nhật / Updated:** 2026-12-10 (Asia/Ho_Chi_Minh)  
> **Mục đích / Purpose:** Tiếp tục nhanh khi chat/Work hết limit hoặc bị ngắt. / Fast continuation when a chat/Work session reaches its limit or is interrupted.

## Công việc hiện tại / Current task
Tạo bộ ngữ cảnh PlotFlow trên GitHub để tài khoản ChatGPT/Work hoặc coding agent khác tiếp quản mà không cần lịch sử chat. / Establish GitHub-based PlotFlow context so another ChatGPT/Work account or coding agent can take over without chat history.

## Trạng thái handoff / Handoff status
- [x] Xác định repo `phongtran278/PlotFlow` và default branch `main`. / Repository and default branch identified.
- [x] Đọc root README và quy ước branch/deploy. / Root README and branch/deploy conventions inspected.
- [x] Tạo bộ 7 tài liệu handoff. / Created seven handoff documents.
- [x] PR #211 được merge vào main ngày 2026-12-10 theo kết quả GitHub. / PR #211 was merged into main on 2026-12-10 per GitHub result.
- [x] Yêu cầu song ngữ Việt–Anh, tiếng Việt trước, đã được xác nhận. / Bilingual Vietnamese-English with Vietnamese first was requested.
- [ ] **CẦN HOÀN TẤT:** Sau merge, kiểm tra phát hiện nội dung một số file trên main bị rút còn tiêu đề/đoạn ngắn. Đang khôi phục toàn bộ nội dung song ngữ qua PR sửa riêng. / **REQUIRES COMPLETION:** Post-merge verification found some files on main reduced to titles/short fragments. Full bilingual contents are being restored through a separate corrective PR.
- [ ] Review PR sửa và xác minh đủ nội dung 7 file trên main. / Review corrective PR and verify all seven files on main contain full content.

## PR handoff gốc / Original handoff PR
- PR #211 — https://github.com/phongtran278/PlotFlow/pull/211
- Đã merge / Merged: `ee82d9b13c41e83410a661cef27b76618b3744e2`
- PR này chỉ thay đổi tài liệu, không deploy app. / Documentation-only; did not deploy the app.

## PR khôi phục đang thực hiện / Corrective restoration PR
- Branch: `docs/restore-bilingual-handoff-20261210`
- PR #212 — https://github.com/phongtran278/PlotFlow/pull/212 (open, not merged). Head SHA cần fetch lại từ PR khi tiếp quản. / PR #212 is open and unmerged; fetch its current head SHA from GitHub when taking over.
- Phạm vi: khôi phục nội dung đầy đủ cho 7 file handoff; không sửa application code hoặc deployment config. / Scope: restore full contents of all seven handoff files; no application code or deployment config changes.

## Công việc live cần kiểm tra / Live work to re-check
- PR #182 Green Paradise được ghi nhận open/draft trong kết quả search 2026-12-10; kiểm tra lại. / PR #182 Green Paradise was observed open/draft; recheck.
- PR #79, #138, #141 cũng được quan sát open/draft; kiểm tra relevance, diff, checks và trạng thái hiện tại trước khi tiếp tục. / PRs #79, #138, #141 were also observed open/draft; verify relevance, diff, checks, and current state.
- PR #203–#210 được ghi nhận merged; xác minh production độc lập. / PRs #203–#210 were observed merged; verify production independently.

## Việc tiếp theo / Next actions
1. Hoàn tất corrective PR khôi phục 7 file. / Complete the corrective PR restoring all seven files.
2. Review diff, kiểm tra file lengths và song ngữ. / Review diff, file lengths, and bilingual content.
3. Merge corrective PR sau review; không deploy production. / Merge corrective PR after review; do not deploy production.
4. Fetch lại 7 file từ main để xác minh nội dung đầy đủ. / Fetch all seven files from main to verify full contents.
5. Sau đó AI mới tiếp quản đọc `docs/handoff/AI_START_HERE.md`. / Then the incoming AI can start from AI_START_HERE.

## Prompt tiếp quản / Takeover prompt
“Tiếp quản PlotFlow từ `phongtran278/PlotFlow`. Đọc `docs/handoff/README.md` và toàn bộ tài liệu handoff. Xác minh live repository, PR, CI, staging và production trước khi sửa code. Tài liệu là context bền vững, không phải dữ liệu real-time. Trao đổi tiếng Việt, giữ nguyên UI/architecture, không deploy hoặc đổi quyền/bảo mật nếu chưa có xác nhận rõ.” / “Take over PlotFlow from `phongtran278/PlotFlow`. Read the handoff docs, verify live repository/PR/CI/staging/production before changes. Docs are durable context, not real-time data. Communicate in Vietnamese, preserve UI/architecture, and do not deploy or change access/security without explicit approval.”