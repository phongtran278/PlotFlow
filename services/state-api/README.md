# PlotFlow State API

This directory defines the staging Worker for authenticated, per-project state reads and writes.

## Request flow
Cloudflare Access → JWT verification → project ACL → configured storage backend → ETag conditional write.

Routes:
- `GET /health` (no user data)
- `GET /v1/projects/:projectId/state` (viewer/editor/admin; returns state JSON and ETag)
- `PUT /v1/projects/:projectId/state` (editor/admin; requires `If-Match` with ETag from GET; returns 412 if stale)

## Security decisions
- Fail closed: no Access JWT, missing config, invalid signature, missing project role → reject. Never trust email or role supplied by the browser.
- `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` identify the intended Access issuer and app.
- `PROJECT_ACL_JSON`: `{"vinhomes-saigon-park":{"designer@example.com":"editor","reviewer@example.com":"viewer"}}`. This is a prototype per-email ACL; change to audited identity/membership management before scaling.
- `VSP_STAGING_EDITOR_EMAILS`: optional Worker runtime Secret with a comma- or newline-separated list of exact email addresses for additional Vinhomes Saigon Park staging editors. Existing editor and admin roles retain precedence.
- `AZURE_BLOB_URLS_JSON`: secret map of project IDs to **Azure Blob endpoint URLs including narrowly scoped SAS**; NEVER commit or expose to frontend. Staging must use a separate blob and short-lived least-privilege credentials. Do not reuse production's 365-day SAS.
- `ALLOWED_ORIGINS`: comma-separated exact staging site origins. CORS is not authentication.
- The Wrangler configuration in this directory targets the staging Worker.
- Azure blob versioning/backup remains independent of ETag conflict detection.

## Local tests
From `services/state-api`, run `npm test`. No cloud credentials are needed; fake storage is used.

## Important limits before staging
1. Create Cloudflare Access application for the intended API domain, authenticate real team members, and configure JWT verification.
2. Set up a separate **private** staging blob or container (not `$web`) and least-privilege Azure credentials.
3. Determine the API domain/routes so users cannot bypass Access. Enforce authentication in Worker even if Access is configured.
4. Run integration tests against staging storage for GET, conditional PUT, rejected unauthorized access and ETag 412.
5. Integrate a client that fetches, stores ETag, reports 412 and avoids overwrites. Current `CloudProjectState.js` does NOT use this API yet.
6. Audit and revoke the older public write SAS only after deployment migration and verification; rotating Storage account keys without inventory may break other apps.

**No production change is included in this step.**

## Git deployment and runtime settings

The two non-secret Access identifiers (`ACCESS_TEAM_DOMAIN` and `ACCESS_AUD`) are declared in `wrangler.jsonc` so Git-backed deployments retain them. Do not place Azure URLs with SAS tokens or project-member emails in the committed Wrangler variables.

`PROJECT_ACL_JSON` must be configured as a **Worker runtime Secret** (not Build Variable) for staging. `AZURE_BLOB_URLS_JSON` must also be a Worker runtime Secret. After deploying from GitHub, verify both secrets still exist and that the secured GET endpoint is accessible. No client-side or build-time variables should hold credentials.

A successful build or `/health` response does not prove runtime bindings exist; authenticated state reads are the integration check.
# PostgreSQL staging pilot

Apply `migrations/001_postgres_state.sql` as the PostgreSQL pilot administrator.
Disable query caching on the dedicated Hyperdrive configuration before using it
for state. In the staging Worker's `/test` page, run the PostgreSQL test with an
editor or admin session. It checks the seeded fixture and rolls back its writes.

`POSTGRES_STATE_PROJECTS` is an optional, comma-separated runtime variable.
Before opting in a real staging project, pause its writers, take a versioned
backup of its current state, seed that exact snapshot into
`plotflow.project_state` as the administrator, and verify both copies. Enable the
project and verify reads and conditional writes before resuming writers. A
project opted into PostgreSQL fails closed if PostgreSQL is unavailable. To
switch an active PostgreSQL project back to Blob, first reconcile its latest
PostgreSQL state to Blob so saved changes survive the switch.


### Pilot ghi trực tiếp theo mã căn

Migration `003_vsp_direct_unit_writes.sql` chuẩn bị chế độ ghi trực tiếp trên
`plotflow_staging_isolated` sau khi đã áp dụng
[`002_vsp_unit_state.sql`](https://github.com/phongtran278/PlotFlow/blob/f0bad1a5b18d071a98499b70b36b1f8b0170630e/services/state-api/migrations/002_vsp_unit_state.sql).
Chế độ mới mặc định tắt. Migration từ chối database dùng chung `plotflow_staging`.
Tạo trước role riêng `plotflow_vsp_isolated_app` và cấu hình Hyperdrive cho Worker
staging riêng bằng tài khoản đó. Migration gỡ quyền CONNECT mặc định cho PUBLIC
và cho role của hệ thống cũ trên database mới. Chốt backup và đối chiếu bảng
căn với snapshot qua endpoint diagnostics hiện có ở chế độ cũ.

Quản trị viên chạy các câu lệnh sau trên database staging. Lệnh bật từ chối nếu
snapshot và bảng căn lệch. Lệnh tắt dựng lại snapshot từ các hàng căn hiện tại
trong cùng giao dịch, nên cần chạy lệnh này trước khi quay lại Worker cũ.

```sql
-- Enable for the isolated staging pilot.
SELECT plotflow.set_vsp_direct_unit_mode(true);

-- Roll back the storage mode before rolling back the Worker.
SELECT plotflow.set_vsp_direct_unit_mode(false);
```

`PATCH` khóa theo mã căn, kiểm tra revision của toàn bộ lô thao tác rồi mới ghi.
Các đường tương thích `GET` và `PUT` dùng ETag của snapshot tổng hợp. Một bản
`PUT` cũ bị từ chối nếu đã có thay đổi ở cấp căn. Giới hạn byte hiện tại vẫn được
áp dụng trên từng request. Nếu snapshot tổng hợp vượt giới hạn 256 KiB của bản
cũ, lệnh tắt dừng và giữ nguyên chế độ trực tiếp cùng dữ liệu. Đo kích thước
snapshot, thời gian chờ khóa và p95 trước khi mở rộng pilot.

## Green Paradise inventory on isolated staging

Apply `migrations/005_project_inventories.sql` as the PostgreSQL administrator
on `plotflow_staging_isolated`. The API uses the existing staging Hyperdrive and
its `plotflow_vsp_isolated_app` role. Grant intended staging users project
membership for `vinhomes-green-paradise` in the isolated Worker's runtime
`PROJECT_ACL_JSON`. The isolated Worker can also use the separate runtime Secret
`GREEN_PARADISE_STAGING_EDITOR_EMAILS` for exact test-account addresses.
Keep existing memberships intact. The staging UI proxies
its inventory requests same-origin to the isolated State API.
