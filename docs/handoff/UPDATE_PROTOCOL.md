# PlotFlow — Update Protocol / Quy trình cập nhật handoff

## Mục đích / Purpose
Duy trì ngữ cảnh hữu ích giữa các tài khoản ChatGPT, phiên Work và coding agents. GitHub không tự cập nhật file; AI đang làm việc chịu trách nhiệm đồng bộ. / Keep context useful across ChatGPT accounts, Work sessions, and coding agents. GitHub does not auto-update these files; the active agent owns synchronization.

## Task-level handoff / Bàn giao theo task

Use [TASK_BOARD.md](../../context/TASK_BOARD.md) and one `context/tasks/<ID>.md` per workstream. Publish progress at task start, milestones, and before switching agents/limits from an approved task branch using the [checkpoint uploader](../../tools/handoff/README.md) or equivalent connector. Check the actual remote SHA. If an older staging branch lacks the new board/tooling, read reviewed main and copy only the necessary handoff files into a focused task branch. The older session checkpoint is historical context; the latest task/PR record owns detailed active work. Never merge or push deployment refs just to sync context.

## Khi nào cập nhật / When to update
- Đầu task lớn: xác nhận checkpoint còn đúng. / At the start of substantial work, confirm checkpoint accuracy.
- Sau milestone hoặc PR merge. / After meaningful milestones or merged PRs.
- Sau staging QA: ghi branch/commit, test results, artifacts và gaps. / After staging QA, record branch/commit, tests, artifacts, and gaps.
- Sau production release: ghi release SHA, workflow/deployment ID, URL verification và điều đã kiểm tra. / After production release, record release SHA, workflow/deployment ID, URL verification, and checks performed.
- Sau quyết định của Phong: cập nhật `DECISION_LOG.md`. / After owner decisions, update the decision log.
- Trước khi kết thúc phiên, nhất là khi gần hết limit: cập nhật `SESSION_CHECKPOINT.md`. / Before ending a session, especially near usage limits, update the session checkpoint.

## Trường bắt buộc / Required checkpoint fields
- Thời điểm và múi giờ / Timestamp and timezone.
- Repository, branch, commit SHA, PR number/URL.
- Việc hoàn tất và file thay đổi / Completed work and changed files.
- Test/check đã chạy và kết quả chính xác / Tests/checks run and exact results.
- Staging status và evidence.
- Production status và evidence, hoặc ghi rõ “chưa xác minh” / Production status and evidence, or explicitly “not verified”.
- Blocker, risk và next action cụ thể / Blockers, risks, and concrete next action.

## Quy trình GitHub an toàn / Safe GitHub workflow
1. Kiểm tra branch và thay đổi chưa commit. / Inspect branch and uncommitted changes.
2. Tạo branch tập trung từ base phù hợp. / Create a focused branch from the intended base.
3. Thực hiện thay đổi nhỏ, hoàn chỉnh. / Make the smallest coherent change.
4. Review toàn bộ diff: accuracy, secrets, private URLs, unrelated changes.
5. Chạy checks phù hợp. / Run applicable checks.
6. Mở PR; không tự merge nếu chưa được cho phép. / Open a PR; do not merge without authorization.
7. Cập nhật checkpoint với PR URL/status. / Update checkpoint with PR URL/status.
8. Sau merge, xác minh merge commit và cập nhật checkpoint. / After merge, verify merge commit and update checkpoint.

## Quy tắc chính xác / Accuracy rules
- Phân biệt facts từ GitHub với thông tin nhớ từ chat. / Separate GitHub-verified facts from remembered chat context.
- Ghi “theo mô tả PR” khi chưa tự chạy lại test/deploy. / Say “reported by PR description” when not independently rerun.
- Không đoán; ghi “chưa xác minh” khi thiếu bằng chứng. / Do not guess; say “not verified” when evidence is missing.
- Merged không đồng nghĩa deployed; build pass không đồng nghĩa production healthy.
- Không lưu token, password, private Sheet URLs, user data, secrets. / Never store tokens, passwords, private Sheet URLs, user data, or secrets.

## Routine cuối phiên / End-of-session routine
1. Cập nhật `SESSION_CHECKPOINT.md`. / Update session checkpoint.
2. Chỉ cập nhật `PROJECT_STATE.md` khi trạng thái tổng thể thay đổi đáng kể. / Update project state only when materially changed.
3. Ghi quyết định dài hạn vào `DECISION_LOG.md`. / Record durable decisions.
4. Commit vào task branch hoặc mở/cập nhật PR. / Commit to task branch or open/update PR.
5. Báo chính xác phần đã lưu và chưa lưu/chưa xác minh. / Tell the owner exactly what was saved and what remains unsaved/unverified.