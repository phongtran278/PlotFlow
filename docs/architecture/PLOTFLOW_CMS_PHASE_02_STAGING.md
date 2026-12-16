# Phase 02 — Blog & Content Management / Blog và quản trị nội dung

**Status / Trạng thái:** staging-only implementation; live acceptance evidence belongs in the PR / triển khai chỉ staging; bằng chứng nghiệm thu thực tế ghi tại PR.

## Scope / Phạm vi
- Studio `/admin`: localized text-first block editor (paragraph, heading, code, HTTPS link), reorder, category, tags, summary, auto TOC, save, revisions, restore, publish/unpublish. / Trình soạn thảo theo khối, phân loại, thẻ, tóm tắt, mục lục, lưu và quản lý phiên bản.
- `/admin/preview/:id`: authorized saved draft preview / xem trước nháp đã lưu, có quyền CMS.
- `/blog`, `/blog/index`, `/blog/:slug?lang=vi|en`; `/v1/cms/public/posts[/slug]?lang=vi|en`: published snapshots only / chỉ nội dung đã xuất bản. Staging Access remains intact; no anonymous host access change. / Giữ nguyên Access.
- Text-first presentation; assets/uploads, richer formatting, taxonomy management, search/paging, project landing content and production SEO are future work. / Ảnh, định dạng nâng cao, quản lý taxonomy, tìm kiếm/phân trang, landing dự án và SEO production để các phase sau.

## Data and boundaries / Dữ liệu và ranh giới
Reuse Phase 01 PostgreSQL CMS database, existing entries, immutable revisions, public_entries projection and role/audit mechanisms. No schema migration, business database change, new infrastructure, or production deployment. / Tái sử dụng CSDL CMS riêng, revision bất biến và projection public; không migration, không CSDL nghiệp vụ, không hạ tầng mới.
Metadata is encoded as an optional first typed meta block (category, summary, tags); links are typed JSON data, not arbitrary HTML. Existing paragraph/heading/code remain valid. Reserved slug: index. Max 100 blocks, 32 KiB request, 8 tags. / Metadata bổ sung dưới dạng khối đầu tiên, tương thích dữ liệu cũ; giới hạn payload.
Reader uses fixed published-only SQL and explicit DTO fields; no entry/actor/revision IDs; escaped HTML, strict CSP, HTTPS links only, no-store/noindex. Runtime DB role remains Phase 01 role; dedicated public reader DB permission is future hardening. / Đọc projection public cố định, không lộ ID nội bộ, chống chèn HTML; quyền DB đọc public riêng sẽ tăng cường sau.
Publishing atomically updates snapshot; drafts do not alter it; unpublish removes it. Locale is part of the route and existing unique constraint. Staging gateway only; production handler unchanged. / Xuất bản nguyên tử, sửa nháp không thay đổi bản public, gỡ bài xóa projection.

## Acceptance / Nghiệm thu
- Unit: role/access denial, scope/flags, stale revisions, validation, escaping, published-only list/detail, TOC anchors, invalid locale, private preview.
- Integration: disposable PostgreSQL checks draft/published isolation, restore, unpublish, audit and optimistic concurrency.
- Chromium: editor create, F5/reopen, heading/category persistence, VI, mobile overflow. Live: owner test with synthetic article; verify draft hidden, preview, publish, old snapshot, unpublish; no real unit data writes.
- Regression: unchanged production ref and deployment skipped; staging business routes not intercepted; verify staging workspace read-only where available. / Không ghi dữ liệu căn thật; kiểm tra CI và runtime staging.
- Live non-owner verification requires separate authenticated test identity; distinguish fixture proof from live proof. / Kiểm thử tài khoản thứ hai cần đăng nhập riêng; không đánh đồng fixture với runtime.

## Rollback / Hoàn tác
Revert this PR on staging only, deploy the previous staging CMS code; no database migration to roll back. Entries saved with new typed blocks remain stored; avoid editing those records in pre-Phase 02 UI (older validation does not understand new blocks). Unpublish synthetic test content. Never change production or business databases. / Revert riêng staging, giữ dữ liệu; tránh sửa bài mới bằng UI cũ, gỡ bài thử nghiệm.
