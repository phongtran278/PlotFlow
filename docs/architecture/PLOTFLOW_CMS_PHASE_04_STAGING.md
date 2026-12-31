# Phase 04 — Project Registry / Danh mục dự án (staging)
## Scope / Phạm vi
Phase 03 live acceptance completed: upload to private Azure, draft cover + inline, published staging Blog loaded both 1920×1920 images, then publication removed; public link returned not found. QA draft retained.
Phase 04 first increment follows Phase 00: project identity, editorial metadata, color, lifecycle, immutable audit snapshots. Existing VSP/VGP catalog metadata seeded with stable matching engine IDs, protected read-only at API + DB; brand color is a neutral CMS placeholder, not a change to current artwork. No Engine writes, public landing changes, Sheet connection, lot storage, ACL grants or provisioning. / Phase 04 bước đầu quản lý danh mục nội dung, không khởi tạo workspace. Hai dự án hiện tại chỉ đọc, giữ nguyên source và dữ liệu.
## Architecture / Kiến trúc
- Dedicated CMS DB only, guarded additive migration 003; runtime role cannot DDL or delete. RLS blocks runtime edits to seeded projects; immutable slug, code, ID and engine ID. New projects always have null engine ID and draft lifecycle. / DB CMS riêng, khóa hai dự án hiện tại.
- API /v1/cms/admin/projects GET/POST; /:id GET/PATCH with If-Match; /:id/activate,archive,restore POST owner only. No public route. CMS site owner/editor can create/edit; publisher reads; permission changes deferred. / Chỉ owner đổi lifecycle.
- Versioned writes + append-only audit snapshots; limit 100 records. Draft → active (CMS ready only) → archived → draft, no delete. Archive has no business effect. / Không xóa dữ liệu.
- UI bilingual, responsive; no editor navigation until migration marker verified. Existing Studio, Blog and Media unaffected. / UI chỉ hiện khi migration sẵn sàng.
## Migration / Runbook
1. Verify existing CMS-only database/role and backup; run 003 as dedicated migrator, NOT app role, and only on plotflow_cms_staging; verify seed identities, grants and RLS. Never run on Engine DB. Feature remains hidden until marker.
2. CI: fixture PostgreSQL applies 003, verifies seed protection, immutable IDs, roles, lifecycle, stale version, audit and no delete; Admin browser fixture; workspace regression and existing catalog source unchanged.
3. Staging live QA: view both protected entries; create synthetic project, edit, refresh, mark ready, archive, restore/archive; confirm both existing entries unchanged and old public routes still work. No production deployment. 
## Deferred / Chưa làm
Phase 05 public landing page, Phase 06 approved Engine onboarding (zones, masterplan, inventories, Sheet mappings, permissions, artwork); project-specific ACL and media references still require design and testing. Do not claim a newly registered project has a functional workspace.
## Rollback / Hoàn tác
Revert staging code only, retain migration and data; no destructive downgrade. If migration not run, registry stays disabled. Production unaffected.
