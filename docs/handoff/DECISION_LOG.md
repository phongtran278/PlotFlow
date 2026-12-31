# PlotFlow — Decision Log / Nhật ký quyết định

Tài liệu này lưu quyết định dài hạn được chủ dự án xác nhận; không thay thế PR descriptions hoặc code comments. / This file records owner-confirmed durable decisions; it does not replace PR descriptions or code comments.

## 2026-12-10 — Portable handoff / Bộ bàn giao portable
- GitHub là nơi lưu tài liệu dự án bền vững, độc lập tài khoản. / GitHub is the durable, account-independent home for project documentation.
- Handoff đặt tại `docs/handoff/`. / Handoff lives under this directory.
- `MASTER_CONTEXT.md` = context ổn định; `PROJECT_STATE.md` = snapshot theo ngày; `SESSION_CHECKPOINT.md` = điểm tiếp tục cập nhật thường xuyên. / These separate stable context, dated project state, and fast-changing session continuation.
- File không tự cập nhật real-time; AI phải cập nhật sau milestone và trước khi kết thúc phiên đáng kể. / Files do not auto-update in real time; agents must update after milestones and before ending substantial sessions.
- AI tiếp quản phải xác minh GitHub, CI và deployment live. / Incoming agents must verify live GitHub, CI, and deployment state.
- Ngôn ngữ tài liệu: song ngữ Việt–Anh, tiếng Việt trước. / Documentation language: bilingual Vietnamese-English, Vietnamese first.

## Quyết định sản phẩm dài hạn / Durable product decisions
- Dùng chung PlotFlow core cho Saigon Park và dự án mới, cấu hình/data riêng theo dự án. / Shared PlotFlow core with project-specific configuration and data isolation.
- Cần Giờ có Vịnh Ngọc, Vịnh Tiên; mỗi vịnh có Riêng, Chung, VIP. / Cần Giờ has two bays, each with Riêng, Chung, VIP.
- Giữ UI Overview/Detail hiện tại khi mở rộng dự án. / Preserve established Overview/Detail UI when expanding.
- Roles: Admin, Editor, Viewer; không đổi access policy/cấp quyền khi chưa được duyệt. / Roles are Admin, Editor, Viewer; do not change access or grant privileges without approval.
- Unit profile/design scope theo project + unit code; pricing/policy scope theo inventory/handover group. / Unit profile/design scoped by project + unit code; pricing/policy by inventory/handover group.
- Cloud persistence/collaboration là cốt lõi; không báo local-only là cloud-saved. / Cloud persistence/collaboration are core; never present local-only as cloud-saved.
- Ưu tiên preview/staging, regression checks và xác minh trước production. / Prefer preview/staging, regression checks, and verification before production.
- Không commit secret hoặc dữ liệu giỏ hàng riêng tư vào public repo. / Never commit secrets or private inventory data to the public repo.

Nếu quyết định cũ không rõ hoặc mâu thuẫn code/config hiện tại, kiểm tra PR/docs/live system; chỉ hỏi Phong nếu không thể giải quyết an toàn bằng bằng chứng. / If a historical decision is unclear or conflicts with current code/config, inspect PRs/docs/live system; ask the owner only if it cannot be resolved safely.

## 2026-12-16 — CMS-001 / Custom Modular CMS

- Owner approved the Phase 00 modular CMS direction and Phase 01 staging foundation, with a separate CMS database, roles and Worker. / Phong duyệt hướng CMS module và Phase 01 staging, tách DB/role/Worker.
- Owner selected one staging CMS owner identity (configured only through a private Worker secret) and approved isolated resources on the existing PostgreSQL server if no unexpected cost; no production release or broader permissions authorized. / Chỉ một CMS owner staging qua secret riêng, tài nguyên riêng nếu không có chi phí ngoài dự kiến; không cấp quyền rộng hoặc deploy production.
- [Phase 00 blueprint](../architecture/PLOTFLOW_CMS_PHASE_00_BLUEPRINT.md) from [PR #299](https://github.com/phongtran278/PlotFlow/pull/299). Phase 01 does not enable public Blog routes. Production stays unchanged.
