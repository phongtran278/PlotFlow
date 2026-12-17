# Phase 03 — Media & Asset Management / Thư viện hình ảnh
**Scope / Phạm vi:** staging only, image-first increment. No business storage, State API or production changes. Feature remains disabled until private storage and migration are independently verified.
## Design / Thiết kế
- Browser Studio Media Library: select JPEG/PNG/WebP, decode and re-encode static WebP (max edge 1920 px, output max 3 MiB), name, required alt and collection, search and reuse. Original not uploaded or retained. / Tối ưu ảnh trong trình duyệt, tên, alt và bộ sưu tập; không lưu ảnh gốc.
- CMS Worker accepts only bounded WebP framing, static image chunks, dimension bounds, no EXIF/XMP/ICC/animation/SVG/HTML; validates SHA-256 during R2 put and checks stored checksum on reads. Browser re-encodes on the normal upload path; server framing validation is not a full decoder or malware scanner. / Kiểm tra cấu trúc và checksum; chưa có trình quét malware/giải mã độc lập phía server.
- Private R2 Standard bucket named `plotflow-cms-media-staging`; never enable r2.dev, public bucket or custom public endpoint. Only dedicated CMS Worker can access through binding. / Kho riêng, không public bucket.
- PostgreSQL migration 002 adds immutable metadata and FK to CMS identities. No schema version change to Phase 01 marker; dedicated media schema marker. No runtime DDL or deletion, no business DB. / Migration chỉ CMS; không thay đổi bảng căn.
- Assets use random IDs; object key images/<id>.webp. Max 100 assets and 200 MiB committed in staging; per-upload max 3 MiB. R2 account free allowance is shared and not a cost guarantee. / Hạn mức thử nghiệm, cần kiểm tra billing trước khi bật.
- Image/cover typed revision blocks use asset ID + alt snapshot. Validate reference exists in same CMS DB; published-only media read requires live reference in published projection. Preview requires CMS read permission. No cache and no direct external URL. / Bản nháp không public; ảnh công bố chỉ qua projection hiện hành.
- Collections are organizational labels, not project ACLs. Access is site-level as in Phase 01. / Chưa có phân quyền media theo dự án; Phase 04.
- Immutable media metadata protects revisions; no deletion UI/API yet, including unused media. A failed transaction with known rollback removes uploaded object; uncertain commit leaves private orphan for reconciliation. / Không xóa ảnh; tránh mất dữ liệu khi commit không chắc chắn.
## Activation / Kích hoạt (requires verified approval)
1. Check account usage and billing; create dedicated Standard private R2 bucket only if existing allowance is sufficient. Do not touch any existing bucket.
2. Verify database name, role and absence of business schema; backup CMS-only DB; run 002 as dedicated CMS staging migrator. Verify privileges and marker. Never run with application role. Record backup and migration outcome.
3. Set staging GitHub environment variable `CMS_STAGING_MEDIA_ENABLED=1` only after bucket, migration and access verified. Existing workflow generates binding only for dedicated CMS Worker. Default off. Deploy staging only after CI green.
4. Owner live QA: upload synthetic image, F5, metadata/search, choose cover and image in draft, preview, public direct route 404 before publish, publish and confirm image/list, edit draft retains old public, unpublish and direct route 404; confirm non-owner denial, SHA and storage boundary. Record evidence; no business data edits.
## Tests / Kiểm thử
- Unit fixtures: format, bounds, origin, roles, disabled feature, upload, checksum, private/public read, failure cleanup, HTML escaping, no delete.
- PostgreSQL CI: apply 002 in disposable DB, insert media, unknown refs rejected, public ref gated by publish/unpublish, runtime cannot delete.
- UI build and live QA: upload/choose image and responsive display; owner permission required. 
## Rollback / Hoàn tác
Keep objects, metadata, revisions, and migration; unpublish media-bearing test articles before disabling feature (older UI cannot safely edit image blocks). Set feature off and redeploy staging; no DB downgrade or object deletion. Existing text posts continue. Reconcile private orphans only on approved maintenance with backup and reference checks.
## Deferred / Chưa làm
PDF/video, original + multiple variants, full server-side decoding/scanning, backup/restore drill, mutable metadata revision, deletion/usage tracking, project-level ACLs, public production SEO/storage. All require later verification; not production-ready.
