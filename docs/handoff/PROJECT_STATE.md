PROJECT STATE — Trạng thái dự án

## Các PR draft khác được phát hiện khi rà soát tiếp / Other draft PRs found in follow-up search

Kết quả tìm kiếm PR đang mở sau khi tạo snapshot cũng trả về các PR draft cũ hơn. Chúng chưa được review nội dung/diff/checks trong lần bàn giao này; không mặc định là còn phù hợp hoặc sẵn sàng merge. / A follow-up search for open PRs also returned older draft PRs. Their current diffs/checks were not reviewed for this handoff; do not assume they remain relevant or are ready to merge.

- **#79 — Security: enforce private Azure state storage and authenticated staging transport:** draft/open trong kết quả search; có checklist acceptance và các điều kiện chặn production migration. Cần kiểm tra trạng thái hiện tại và tính còn hiệu lực trước khi tiếp tục. / Draft/open in search results; contains acceptance gates and production-migration blockers. Recheck current status and relevance.
- **#138 — Prepare direct PostgreSQL writes per VSP unit:** draft/open; mô tả yêu cầu staging resources cô lập và live staging activation/two-account timing còn pending. Không bật mode khi chưa xác minh tài nguyên và rollback. / Draft/open; description says isolated staging resources and live activation/two-account timing remain pending. Do not activate without resource and rollback verification.
- **#141 — Add English and Vietnamese to PlotFlow:** draft/open; mô tả cho biết còn cần review signed-in production và typography trong editor dialogs. Kiểm tra diff/checks và trạng thái thực tế trước khi resume. / Draft/open; description says signed-in production and editor-dialog typography still need review. Recheck diff/checks and live status before resuming.

Các PR trên là kết quả tìm kiếm tại thời điểm 2026-12-10, không phải xác nhận trạng thái hiện tại. / These are search observations from 2026-12-10, not confirmation of current status.
