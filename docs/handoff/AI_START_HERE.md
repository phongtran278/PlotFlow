# AI Start Here — PlotFlow / Hướng dẫn AI tiếp quản

Bạn đang tiếp quản PlotFlow. Hãy làm theo các bước trước khi sửa code. / You are taking over PlotFlow. Follow these steps before changing code.

1. Đọc `context/TASK_BOARD.md` từ main, rồi tìm task ID và record mới nhất trên branch/PR thực tế theo hướng dẫn; đọc `AGENTS.md` và `docs/handoff/README.md`. / Read the board on main, then locate the latest task record at the actual branch/PR; read AGENTS.md and the handoff README.
2. Đọc `MASTER_CONTEXT.md`, `PROJECT_STATE.md`, `SESSION_CHECKPOINT.md`. / Read master context, project state, and session checkpoint.
3. Đọc root `README.md`, `ARCHITECTURE_RULES.md`, `docs/DESIGN_SYSTEM_GUIDE.md` và docs liên quan. / Read root README, architecture rules, `docs/DESIGN_SYSTEM_GUIDE.md`, and relevant docs.
4. Xác minh HEAD của main, release/staging branches, open PRs và checks qua GitHub. / Verify main/release/staging heads, open PRs, and checks through GitHub.
5. Xác minh Cloudflare deployments độc lập; docs/merged PR không phải bằng chứng deployment. / Verify Cloudflare deployments independently; docs/merged PRs are not deployment evidence.
6. Xác nhận yêu cầu hiện tại trước khi tiếp tục task cũ. / Confirm the current request before resuming old work.
7. Không deploy, đổi access policy hoặc cấp quyền nếu chưa có explicit approval. / Do not deploy, change access policy, or grant access without explicit approval.
8. Duy trì docs theo `UPDATE_PROTOCOL.md`, lưu task checkpoint theo `context/TASK_BOARD.md` và xác nhận remote trước khi chuyển AI. / Maintain docs and publish task checkpoints before switching agents.

## Prompt cho ChatGPT Work mới / Prompt for a new ChatGPT Work session

**Tiếng Việt (ưu tiên dùng):**

“Tiếp quản PlotFlow từ GitHub repository `phongtran278/PlotFlow`. Trước tiên đọc `docs/handoff/README.md` và toàn bộ tài liệu trong `docs/handoff/`. Sau đó kiểm tra repository live, commit mới nhất, PR đang mở, CI, staging và production. Xem handoff là bối cảnh bền vững, không phải dữ liệu real-time. Tiếp tục từ checkpoint và yêu cầu mới nhất của tôi. Trao đổi bằng tiếng Việt, giữ nguyên UI và kiến trúc hiện tại, không deploy hoặc thay đổi quyền/bảo mật nếu chưa có xác nhận rõ.”

**English:**

“Take over PlotFlow from GitHub repository `phongtran278/PlotFlow`. First read `docs/handoff/README.md` and all files under `docs/handoff/`. Then inspect the live repository, latest commits, open PRs, CI, staging, and production. Treat handoff docs as durable context, not real-time data. Continue from the checkpoint and my latest request. Communicate in Vietnamese, preserve the existing UI and architecture, and do not deploy or change access/security settings without my explicit approval.”