# PlotFlow CMS — Phase 00 Architecture Blueprint / Bản thiết kế kiến trúc

**Date / Ngày:** 2026-12-16 (Asia/Ho_Chi_Minh)  
**Status / Trạng thái:** Proposed for owner review / Đề xuất chờ duyệt; documentation only / chỉ tài liệu.  
**Scope / Phạm vi:** Public website, Blog, project content, landing pages, media and controlled onboarding; no production deployment or business-state changes. / Website công khai, Blog, nội dung dự án, landing page, media và khởi tạo có kiểm soát; không deploy production hoặc đổi dữ liệu nghiệp vụ.

## 1. Decision summary / Tóm tắt đề xuất

**VI:** Xây Custom Modular CMS theo mô hình headless nội bộ: một CMS API biệt lập, giao diện Admin React/Vite, website PlotFlow hiển thị nội dung đã xuất bản. Không viết lại Workspace, không xây WordPress/Webflow thứ hai. Blog là vertical slice đầu tiên; CMS Project Manager quản lý nội dung và yêu cầu cấu hình, không có quyền trực tiếp ghi hồ sơ căn. Giữ PostgreSQL nhưng database/role/binding CMS riêng theo môi trường; chỉ sử dụng chung kỹ thuật, danh tính đã xác thực và design tokens. Dùng editor có sẵn sau spike tương thích.

**EN:** Build a custom modular, internally headless CMS: isolated content API, React/Vite Admin, and existing PlotFlow website rendering published content. Do not rewrite the Workspace or clone WordPress/Webflow. Blog is the first vertical slice; project management owns content and requests configuration changes, never writes unit profiles directly. Retain PostgreSQL technology but isolate database, role and binding per environment; share technical conventions, authenticated identity and design tokens only. Reuse a rich-text editor after compatibility spike.

**Owner decision requested / Cần chủ sở hữu duyệt:** Approve this direction and Stage 01 scope only. Phase 02–07 require their own acceptance and release approval. / Duyệt định hướng và phạm vi Phase 01; từng phase sau cần nghiệm thu và phê duyệt release riêng.

## 2. Evidence baseline / Mốc bằng chứng

GitHub inspection on 2026-12-16; repository is public. Source and CI are evidence, not live database or Cloudflare dashboard attestations. No credentials, member lists, private inventories or Sheet URLs are included. / Đã đọc GitHub ngày 16/12; repo công khai. Source và CI không chứng minh trạng thái DB/dashboard Cloudflare đang chạy. Không chứa thông tin riêng tư.

| Branch / Nhánh | Frozen SHA | Evidence / Bằng chứng |
|---|---|---|
| `main` | `dd423f497b9146025e4b8bf34ab6ee9a7a3dcf3e` | Default integration; older than both release branches / tích hợp mặc định, cũ hơn hai nhánh |
| `release/direct-production-deploy` | `a0ddac027fd9f54400bffeb7ec4e90c3238af5b3` | [CI 49738978756](https://github.com/phongtran278/PlotFlow/actions/runs/49738978756): media and production deploy jobs succeeded / CI và job deploy báo thành công |
| `qa/direct-staging-deploy` | `cae231f0716021a18db50e6348fa12f8ada6c46c` | [CI 49814726346](https://github.com/phongtran278/PlotFlow/actions/runs/49814726346): media + staging UI deploy passed; State API deploy skipped; production skipped / deploy UI thành công, API và production không chạy |

No literal branch named staging found. GitHub compare: staging ahead of main by 191 commits, behind 0; ahead of production by 185, behind 0. Comparison file listing capped at 300; do not infer 300 actual changes. The earlier 183-commit cleanup audit used another frozen SHA. 17 open PRs observed, including #182 (VGP draft to production), #228 (policy images to production) and #141 (language draft). Do not merge or close these as part of CMS. / Không có nhánh tên staging; staging đi trước main 191 và production 185 commit, không chậm hơn. Danh sách compare bị giới hạn 300 file. Không nhầm với audit 183 commit cũ. Ghi nhận 17 PR mở; không xử lý chúng trong CMS.

**Read evidence / Tài liệu đã đọc:** handoff README, AI_START_HERE, MASTER_CONTEXT, PROJECT_STATE, SESSION_CHECKPOINT, DECISION_LOG, UPDATE_PROTOCOL, ENVIRONMENT_PARITY, STAGING_CLEANUP_20261216; root README, ARCHITECTURE_RULES, DESIGN_SYSTEM_GUIDE, MULTI_PROJECT_CORE_MEDIA_PLAN, State API README, source paths below. Handoff snapshots may be older than current source. / Handoff là bối cảnh, ưu tiên code và GitHub live.

**Limits / Giới hạn:** This is a selective static architecture audit, not an exhaustive security audit, runtime test or DB inspection. No new build/test run, real login, real ledger write, provider dashboard validation or restore rehearsal was performed. CI results are historical jobs at the pinned commits. Before Phase 01: read provider release markers and verify actual deployed API SHA, environment resources, Access policy, sanitized role/DB grants and backups using authorized access. / Chưa chạy test mới, đăng nhập, ghi DB, xem dashboard provider hay phục hồi. Phải xác minh trực tiếp trước khi triển khai.

Source references below are relative to [frozen staging tree](https://github.com/phongtran278/PlotFlow/tree/cae231f0716021a18db50e6348fa12f8ada6c46c), and [production tree](https://github.com/phongtran278/PlotFlow/tree/a0ddac027fd9f54400bffeb7ec4e90c3238af5b3).

## 3. Current architecture audit / Kiến trúc hiện trạng

| Area / Mảng | Verified in source / Bằng chứng | Reuse & gap / Tái sử dụng và khoảng trống |
|---|---|---|
| Frontend | `app/package.json`: React 19, Vite 8, ESM JavaScript/JSX; not a Next.js or TypeScript-first app. `app/site/main.jsx` public entry; `app/src/main.jsx` workspace entry. | Keep JS/JSX; JSDoc and runtime validation first, optional TS in isolated module only, no stack rewrite. / Giữ JS/JSX; không ép chuyển TS. |
| Design system | `ARCHITECTURE_RULES.md`, `docs/DESIGN_SYSTEM_GUIDE.md`, `app/src/styles/plotflow-tokens.css`, GlobalNav, Button, HomeLanding. | Reuse IBM Plex typography, tokens and masters. Separate Admin CSS, avoid new global overrides and respect debt ceiling. / Không thêm lớp CSS vá. |
| Public pages | `app/site/main.jsx` routes /, /pricing, /du-an; both UI Workers derive public page allowlist from compiled PROJECTS. Public landing uses ProductShell guest; authenticated visitor may redirect to /projects. | Add explicit Blog and CMS public page routes, not open wildcard access; dynamic slugs require DB-backed validated lookup, real 404 and public-only data. / Giữ URL cũ, kiểm tra slug và 404. |
| Catalog | `app/src/product/projectCatalog.js` exports PROJECTS/WORKSPACE_PROJECTS/getProjectById; `ProjectLanding.jsx` shared renderer; `ProjectProfile.js` schema v1 defaults. | Data-driven already, but compiled into bundle. Introduce published content adapter first; do not replace workspace catalog with CMS payload. / Hiện cấu hình tĩnh; tách public adapter khỏi catalog nghiệp vụ. |
| Multi-project | `app/src/projects/vinhomes-green-paradise/profile.js`, landing.js; ProductShell uses ProjectProvider, inventory selection; ProjectStorage scoped keys with VSP legacy exception; ProjectCloudScope enforces namespaces. | Preserve IDs and keys. VSP common/exclusive and handover groups; VGP two zones and 3 inventories each, scoped zone:inventory identity. / Giữ nguyên mã, phân khu, giỏ và schema. |
| Save/persistence | `CloudProjectState.js`, `DesignDraft.js`, `ProjectCloudScope.js`; state client uses ETag/reconciliation and VSP explicit per-poster saves. | CMS must not enter shared snapshots or localStorage legacy fallback. Use independent content revisions. / Không trộn nháp bài viết với lưu căn. |
| API & auth | `services/state-api/src/index.js`, auth.js, workspace-records.js; Workers verify Cloudflare Access JWT and per-project allowlist; workspace records use DO-based roles and records. | Reuse verification logic after extracting/validating contract; CMS role grants independent, no implicit project-admin → CMS-admin. / Tách quyền CMS, không tự cấp từ admin dự án. |
| Backend & DB | `services/state-api/src/postgres.js` uses pg via Hyperdrive, ETag revisions. Azure Blob is alternate state backend. SQL 001–003 create project_state, vsp_unit_state, direct mode and guarded switch. | Existing tables and roles frozen; no new CMS JSON in unit state. CMS gets dedicated DB, role, migrations, no cross-grants. / Tách DB/role, không đổi chế độ direct write. |
| Presence & artwork | State API Wrangler declares UnitPresenceRoom and WorkspaceRecords DO; artwork-workflow.js and release-review.js distinct owners. | No CMS dependencies in presence, approval, sales artwork or exports. / Không chạm cộng tác, duyệt căn, xuất file. |
| Storage | `app/tools/sync-assets.mjs` copies canonical assets/masterplan into generated public files and generates house catalog. prepare-cloudflare-staging.mjs optimizes deployment copy and checks size; existing Azure media plan requires private originals and manifests. | Keep existing source assets and tile pipeline (no mass movement). Add dedicated CMS object storage only for new editorial media. / Giữ asset nguồn và PDF tiles; chỉ thêm vùng media CMS riêng. |
| Release | `.github/workflows/masterplan-browser-ci.yml` staging push deploys UI and optionally API; production push deploys UI only. ENVIRONMENT_PARITY specifies exact approved staging SHA, ancestry and environment checks. | No use of production branch for CMS development. Docs-only PR from verified staging; merging to staging may trigger deployment even for docs. / Không merge docs tự động vì push staging vẫn có thể deploy. |

### Critical constraints / Điều kiện quan trọng

1. **VI:** Staging UI binds to isolated State API; production UI binds to differently named historical service. Never infer actual database from service name or copy credentials. **EN:** Configured service bindings are distinct; namespace is not proof of live isolation.
2. **VI:** staging UI forwards VGP inventory routes (staging.mjs), but inspected State API index route matcher does not recognize those inventory paths and isolated VSP guard rejects other project IDs. Production worker has different allowlist and session controls. Source mismatch is a blocker for general project onboarding, not proof that the live VGP experience is broken (other paths/deployments may exist). **EN:** Verify end-to-end real VGP transport/ownership before generalizing; do not relax guards or route blindly.
3. **VI:** VSP-only branches appear in storage, CloudProjectState and workspace records. Project profile has defaults, not full validated dynamic onboarding. VGP has distinct template and masterplan assets. **EN:** Config-driven growth is partially achieved; template/geometry/sales adapters remain code-owned capabilities.
4. **VI:** Repo public; runtime config must never expose private links, identities, sales state or DB connection strings. Public blog URLs cannot bypass Workspace access. **EN:** CMS public projection is an allowlist DTO, never a serialized full project profile.
5. **VI:** Current source has no CMS routes, editorial schema or R2 bindings in the inspected Wrangler configs. **EN:** R2 is proposed for new CMS media, not a verified present resource. Existing Azure/media workflow remains untouched.

## 4. Alternatives and ADR / Phương án và quyết định kiến trúc

Qualitative fit for PlotFlow (not universal benchmarks or cost quotations). / Đánh giá định tính theo nhu cầu PlotFlow, không phải benchmark hay báo giá.

| Option / Phương án | Editorial start / Viết blog | Runtime fit / Tương thích | Project config & isolation / Cấu hình và cô lập | Trade-off / Đánh đổi |
|---|---|---|---|---|
| Custom modular CMS | Build editor/drafts/publish | High: React/Vite + separate Worker/pg pattern | High control but must design/test authorization | More maintenance; learn deeply / Tự bảo trì nhiều hơn |
| Payload | Built-in admin, content schema | Official Next.js dependency; Cloudflare Workers documented; separate app required | Flexible, must integrate roles and adapters | Extra Next.js app/runtime/config & migration / thêm stack |
| Strapi | Ready content manager and API | Node server requirements; plan separate host, no direct Workers drop-in assumed | Flexible, independent DB needed | Separate hosting/upgrades / thêm vận hành |
| Sanity | Ready Studio, structured content | Studio React/Vite, hosted Content Lake | Public content fit; private workspace config must remain separate | External content platform and data export/lock-in considerations |
| WordPress | Mature blog workflow | Different PHP hosting stack | Project engine integration remains custom | More integration for narrow use case |

Sources / Nguồn chính thức: [Payload install](https://payloadcms.com/docs/getting-started/installation), [Payload deployment](https://payloadcms.com/docs/production/deployment), [Strapi deployment](https://docs.strapi.io/cms/deployment), [Sanity Studio](https://www.sanity.io/docs/studio/development). Runtime feasibility and licensing/billing must be rechecked on pinned versions before adoption. / Chưa thử cài hoặc benchmark.

**ADR CMS-001 (proposed):** Choose custom modular CMS first because the public website already uses React/Vite and future onboarding must respect existing project permissions and engine contracts. Reconsider a separate headless product for editorial content if the maintenance cost outweighs benefit or blog needs become substantially more complex. Preserve portable JSON export, stable URLs, renderer interface and storage abstraction. / Chọn custom modular đầu tiên; nếu chi phí bảo trì editor/phân quyền vượt lợi ích, đánh giá lại Payload/Sanity riêng cho nội dung. Không khóa dữ liệu vào một editor/provider.

No new framework or dependency is approved by this ADR. Spike Tiptap or equivalent structured editor, check bundle size, keyboard, Vietnamese IME, serialization, paste sanitization and license; avoid arbitrary executable MDX. / Chưa chốt thư viện; kiểm tra tiếng Việt, bàn phím, dán nội dung, kích thước bundle và giấy phép.

## 5. Target architecture / Kiến trúc mục tiêu

```mermaid
flowchart TB
  R[Public reader] --> UI[Existing public site /blog and /du-an]
  A[Authorized CMS author] --> AD[Admin React /admin]
  W[Workspace user] --> WS[Existing /projects Workspace]
  UI --> P[Public content read API]
  AD --> C[Private CMS API]
  AD --> I[Cloudflare Access identity]
  C --> I
  P --> D[(CMS published projection)]
  C --> D
  C --> M[(CMS draft and revisions DB)]
  C --> S[CMS private upload storage]
  P --> B[Approved public media]
  WS --> E[Existing State API]
  E --> X[(Existing PostgreSQL / Azure / DO)]
  C -. approved provisioning request .-> G[Engine-owned validated adapter]
  G --> E
```

**VI:** Cùng domain và repo nhưng ba bề mặt tách riêng: Website công khai, Admin CMS, Workspace. Đề xuất một Worker CMS riêng (service binding từ UI gateway, direct origin bị khóa) và database CMS riêng cho staging/production. Public API chỉ đọc projection đã xuất bản; admin xác thực trên mọi request; provisioning không được sửa DB nghiệp vụ trực tiếp. Không thêm API CMS vào snapshot State API.

**EN:** One domain/repository, three surfaces with distinct trust boundaries. Proposed dedicated CMS Worker behind UI gateway service binding, no bypass origin; dedicated CMS DB per environment. Public API is a published-only read model. Admin authorizes every request; provisioning uses a narrow engine-owned contract, not direct business table writes. Do not add CMS content to State API snapshots.

### Proposed route and source ownership / Đề xuất đường dẫn và chủ sở hữu

| Route/package | Responsibility / Trách nhiệm |
|---|---|
| `/blog`, `/blog/index`, `/blog/:slug` | Public list, chapter index, article/TOC; locale selected explicitly |
| `/du-an/:projectId` | Preserve existing public landing URL; read published content adapter, safe compiled fallback |
| `/admin/*` | Restricted Admin UI; Blog, Pages, Projects, Media, Activity; lazy bundle outside workspace |
| `/v1/cms/public/*` | GET/HEAD published DTOs only, no auth/session/private fields; stable 404 |
| `/v1/cms/admin/*` | authenticated CMS read/write, preview, versions, publish/unpublish |
| `app/src/cms/` | Admin + public content components; use shared design tokens, no import of workspace runtime |
| `services/cms-api/` | Independent Worker, auth adapter, schemas, repository, publish service, migrations, tests |
| `app/src/product/projectCatalog.js` | Existing engine capabilities and compiled fallback remain canonical until approved transition |
| `app/src/project/`, `core/sales/`, `services/state-api/` | Engine only; no editorial persistence, no CMS writes |
| `docs/architecture/` | This ADR, API/data contracts, migration and acceptance documentation |

Explicit route dispatch in both UI Workers with identical public/admin route contract; do not make all /v1 or /site public. Phase 01 route additions require separate staging Access policy approval. Production public site must retain guest redirects, login/session behavior and original /projects protection. / Router hai môi trường phải kiểm tra riêng; không mở toàn bộ prefix và không tự sửa Access.

### Ownership boundaries / Ranh giới dữ liệu

| Domain / Miền | System of record / Nguồn chuẩn | CMS permission / Quyền CMS |
|---|---|---|
| Public text, SEO, slug, branding, blog, landing blocks | CMS revisions/public projection | Author/reviewer/publisher |
| Project stable ID, capabilities, engine adapter | Engine catalog/approved registry | Read ID; request change; no arbitrary function/code |
| Inventory Sheets mapping, zones, handover groups, templates | Engine validated config | Request/preview only until Phase 06 |
| Unit/lot profile, map annotation, sale price, artwork, save conflicts | Existing Workspace and State API | None |
| Public editorial images | New CMS media store + DB metadata | scoped upload/publish |
| Original masterplan, PDFs, house renders, existing private resources | Existing canonical asset/manifest pipeline | link approved assets only, no overwrite/delete |
| Identity from Access | Access verified issuer/subject; server-controlled mapping | role scope via separate CMS grant table |

## 6. Data model / Mô hình dữ liệu (proposed, not executable DDL)

Dedicated PostgreSQL database per env; schema `cms`; separate migration role (DDL), admin app role (permitted writes through API), public read role (SELECT projection only). No grants on `plotflow` schema, no shared connection strings with State API. No user-controlled schema names. UUID for CMS entity IDs; preserve immutable engine project slug as registry key. UTC timestamptz. / DB riêng, quyền tối thiểu, UUID nội dung, giữ nguyên ID dự án nghiệp vụ; không có FK cascade vào hệ thống cũ.

| Table / Bảng | Key fields / Trường chính | Integrity / Ràng buộc |
|---|---|---|
| identities | id UUID, issuer, subject, display_name, created_at | unique(issuer,subject); no browser role claims; email only if necessary and private |
| grants | identity_id, scope_id, permission, revoked_at | PK(identity,scope,permission); scopes reference explicit scope registry; platform owner grant audited |
| scopes | id, kind (site/project), engine_project_id nullable | one site scope; unique engine ID per project scope |
| projects | id, scope_id, engine_project_id, lifecycle, config_revision, created_at | unique engine ID; preserve VSP/VGP IDs; lifecycle draft/active/archived independent of publication |
| entries | id, scope_id, type (post/page), project_id nullable, locale, translation_group, slug, state, draft_revision_id, published_revision_id, lock_version, created_by, updated_at | unique(scope,type,locale,slug); project belongs to same scope; Blog global scope initially; published revision belongs to entry |
| revisions | id, entry_id, revision_no, schema_version, title, excerpt, body_json, seo_json, checksum, author_id, created_at | unique(entry_id,revision_no); immutable; bounded validated blocks; composite revision ownership |
| media | id, scope_id, object_key, sha256, mime, bytes, dimensions, alt, visibility, scan_state, created_by, version | unique object key; immutable content version; private by default; no raw SAS/token |
| revision_media | revision_id, media_id, purpose | many-to-many; scoped media only; public projection requires ready approved media |
| public_entries | entry_id, scope_id, slug, locale, type, revision_id, public_payload, published_at, checksum | exclusive published DTO; unique public path+locale; no draft/private fields |
| project_config_revisions | id, project_id, revision_no, schema_version, config_json, state, actor, checksum | validated allowlist; no private credentials in JSON; approved immutable revisions |
| provisioning_jobs | id, project_id, config_revision_id, idempotency_key, status, step, error_code, timestamps | unique idempotency key; resumable state machine, ownership checked, no duplicate workspace |
| redirects | scope_id, locale, old_slug, entry_id | unique old path, no loops/external URLs |
| audit_events | id, actor_id, scope_id, action, target_id, request_id, timestamp, outcome | append-only; redacted metadata; no content body, secrets or private Sheet URLs |
| publication_outbox | id, entry_id, revision_id, action, status, attempts, created_at | transactionally created with publication; idempotent cache/media follow-up |

Use FK RESTRICT and archive rather than delete by default; published media referenced by previous revisions cannot be garbage-collected without retention review. For grants/entries/config enforce scope via FK and query filters, optional RLS defense-in-depth tested using actual role; never rely on UI alone. / Ràng buộc scope từ DB và API, không chỉ UI; lưu revision phục hồi, không xóa dây chuyền.

**Publication transaction / Giao dịch xuất bản:** compare lock_version, validate role/state and schema + media refs, create immutable revision, atomically set published_revision_id + public_entries + audit + outbox; commit before cache invalidation. Draft saves cannot change public view. Rollback publishes a prior valid revision as a new event; unpublish removes public projection, invalidates cache, keeps revisions. Retain prior revision on conflict. / Bản nháp không thay đổi bản public; publish dùng transaction, khóa lạc quan; rollback tạo lịch sử mới. Cache purge failure retried from outbox, stale delivery bounded by configured TTL; ensure media visibility promotion is idempotent and completed before publish points at it.

### Content and page schema / Schema bài viết và landing

Versioned JSON blocks (not arbitrary HTML or script). Blog: paragraph, heading (stable anchor IDs), list, image, quote, code, diagram-as-image, table, links; H2/H3 build automatic TOC; translation group and explicit locale vi/en with no accidental fallback to private drafts. Store SEO title/description and OG media separately. Page sections: hero, introduction, facts, gallery, amenities, location, masterplan preview, product types, CTA; typed allowed props and tokens, order via array, stable section IDs. Never store executable JSX, arbitrary CSS, remote scripts or arbitrary iframe. Use existing ProjectLanding layout where possible. / Cấu trúc block có version; mỗi section có ID, props hợp lệ, token màu/chữ; không cho chèn code thực thi. Preview phải cùng renderer với trang thật.

## 7. API and security contract / Hợp đồng API và bảo mật

| Endpoint (proposed) | Behavior / Hành vi |
|---|---|
| GET /v1/cms/public/posts?locale=vi&cursor=... | paginated published only; bounded filters; excluded drafts |
| GET /v1/cms/public/posts/:slug?locale=vi | published record + ETag; 404 for unknown/unpublished |
| GET /v1/cms/public/projects/:id | public projection only, never full profile or inventory |
| GET /v1/cms/admin/me | verified identity/grants; no-store |
| POST /v1/cms/admin/entries | create draft; explicit scope + permission |
| PATCH /v1/cms/admin/entries/:id | draft update, If-Match lock/version; 412 stale; 428 missing precondition |
| GET /v1/cms/admin/entries/:id/preview | authenticated preview, no-store/noindex; same renderer |
| POST /v1/cms/admin/entries/:id/publish | publish permission and If-Match; validated immutable revision |
| POST /v1/cms/admin/entries/:id/unpublish | explicit confirm, no public projection after bounded purge |
| GET /v1/cms/admin/entries/:id/revisions | authorized history, paginated |
| POST /v1/cms/admin/entries/:id/restore | new draft from previous revision; separate publish action |
| POST /v1/cms/admin/media/uploads | scoped upload intent; short-lived constrained URL or Worker upload |
| POST /v1/cms/admin/projects/:id/provision | Phase 06 only, approved config, idempotency key, tracked job |

Responses 401 unauthenticated / 403 insufficient role / 404 missing or concealed cross-scope / 409 conflicting lifecycle or idempotency / 422 invalid payload / 429 rate limit / 503 dependency unavailable. Never silently overwrite, leak stack traces or fall back to unsigned private content. Enforce request size and pagination bounds; parameterized SQL; validate slugs/locale and safe URL protocols; CSP, XSS-safe render, no raw HTML; same-origin mutation + CSRF defense; no CORS wildcard credentials; redact logs, correlation IDs. Public routes and private routes separate cache keys; no user data in public cache. / Kiểm tra quyền từng request, giới hạn input, chống XSS/CSRF, câu SQL tham số hóa, thông báo lỗi rõ, không chứa dữ liệu nhạy cảm.

### Authorization / Phân quyền

| Action | Platform owner | CMS editor (scoped) | CMS publisher (scoped) | Workspace admin/editor/viewer | Public |
|---|---|---|---|---|---|
| Read published | yes | yes | yes | yes | yes |
| Write scoped draft | yes | yes | optional explicit editor grant | no by default | no |
| Preview scoped draft | yes | yes | yes | no by default | no |
| Publish/unpublish | yes | no | yes | no by default | no |
| Grant CMS permission | yes | no | no | no | no |
| Request provisioning | yes | no | no | no by default | no |
| Edit unit data | only existing engine role | only existing engine role | only existing engine role | existing engine rules | no |

Reuse Access verified identity only; CMS bootstrap grant requires explicit owner approval, do not copy production/staging project allowlists. Check issuer/signature/audience/expiry, stable subject availability and canonical mapping in a spike; fail closed. Authoring public content does not grant workspace entry; no direct CMS Worker origin bypass. / Quyền độc lập; xác minh subject, audience, hạn token; không tự cấp quyền.

### Media / Tài nguyên

Start with approved new editorial images, separate per-environment private upload/quarantine and public delivery prefixes or buckets (prefer R2 candidate after cost/runtime spike; Azure private storage adapter also possible). Validate MIME by bytes, size, dimensions, checksum, strip sensitive metadata, scan/quarantine, reject active SVG/HTML, enforce PDF access separately. Store originals and optimized variants (immutable version IDs, alt text). Publication makes only approved variants reachable; private URLs never in public DTO. Unpublish removes references but previously downloaded public media cannot be recalled; retention/takedown policy required. No copying production media into staging without authorization. Existing masterplan tiles, render assets and policies stay in their pipeline. / Tách upload riêng; kiểm tra định dạng/dung lượng, chỉ public bản đã duyệt; không di chuyển asset cũ.

## 8. Roadmap / Lộ trình và tiêu chí nghiệm thu

Each phase uses focused short-lived branch from current verified staging integration, PR, CI, staged UAT, rollback evidence and owner gate; no implicit promotion. / Mỗi phase có nhánh, PR, CI, UAT và duyệt riêng. Dependency: Foundation → Blog → Media → Projects → Pages → Provisioning → Hardening. Safety testing starts Phase 01, not Phase 07.

| Phase | Deliverables / Đầu ra | Acceptance gates / Tiêu chí |
|---|---|---|
| 01 Foundation | Isolated Worker + DB/roles/migrations, Admin shell, scoped grants, revision/publish primitives, flags and health. / Nền quản trị | staging-only DB connection verified, CMS role cannot read/write business tables, unauth/unauthorized tests, no bypass, CMS off leaves existing routes unchanged, migration/restore rehearsal with synthetic data. No actual role/access changes without approval. |
| 02 Blog | List, chapter index, article detail/TOC, locale, editor, saved drafts, preview, publish/unpublish, version history; basic text/code/links, approved cover reference. / Phong tự viết | create draft, F5 retains, draft invisible to anon, preview authorized, publish without UI deploy, edit draft leaves old public article, stale write 412, unpublish/rollback verified, VN/EN + Vietnamese IME. Full image upload in Phase 03; do not block text-first blog. |
| 03 Media | CMS storage, upload/reuse, variants, alt, quarantine, visibility, references. / Media | invalid/malicious file rejected, cross-project reads denied, no private asset on public endpoint, approved media loads/export reference works, referenced asset cannot delete, checksum and restore verified. |
| 04 Projects | Project registry/content CRUD, lifecycle, scoped branding and metadata; seed VSP and VGP public content. / Danh mục dự án | create synthetic content-only project, no Engine write, stable IDs and routes, archive does not delete units, VSP/VGP compare exact public output and core workspace regression. |
| 05 Pages | Typed section library, reorder/preview/publish, per-project theme tokens, mobile/desktop, SEO metadata and redirects. / Section builder | create two distinct synthetic landing pages without editing code; rollback, unknown sections rejected, invalid slug returns 404, original project IDs/routes intact, visual parity screenshots. |
| 06 Provisioning | Engine config registry adapter, versioned validation, scoped Sheet mapping, template/masterplan reference, explicit activation and resumable jobs. / Tự khởi tạo dự án | real transport ownership and staging VGP route discrepancy resolved under separate PR; synthetic new project from draft to active, repeat same idempotency key, partial failure safe, no cross-project leakage, no VSP/VGP data changes; unsupported capability blocked with actionable reason. |
| 07 Hardening | Security review, backup/DR, metrics, SEO/server-produced metadata or prerender, RSS/sitemap, load/budget checks, accessibility, runbook and release. / Vận hành | restore to fresh isolated DB + media, verify public route/SEO HTML and cache, negative tests, p95/load targets measured, production-ready checklist approved; deployment separately authorized. |

**Release gates applying to every phase / Cổng nghiệm thu xuyên suốt**

- Current `npm test`, build, app route smoke, State API tests and browser/masterplan/architecture debt checks; no weakening existing thresholds. Add CMS test job without deployment on PR. / Không bỏ test cũ.
- Staging manual checks with two authorized accounts plus viewer/unauth: VSP common/exclusive and VGP six inventory scopes, same unit code overlap safety, Overview + Detail, save/F5, no-save/F5, stale revision conflict, PNG/PDF export, route return and access denied; exact known baseline plus synthetic writes only or owner-approved reversible fixture. / Không ghi giỏ thật để thử nếu chưa duyệt.
- On public pages: direct URL/F5/history, missing/archived slug 404, no unexpected login or workspace redirect, keyboard + mobile, VI/EN, public HTML never includes secret or unpublished content. / Test route/công khai.
- Measure API health, error rate, publication delay, bundle weight and workspace baseline p95 before/after. Initial proposed goals (adjust after measuring): public cache hit p95 <300 ms, admin content read p95 <1 s, publication visible within 60 s, workspace route/export p95 no >10% regression on same fixtures, no new unexpected errors. These are targets, not measured claims.
- Promotion freeze SHA and verify staging/production build tree, actual deploy marker, API contract and DB bindings. Use approved staging SHA gate, no bulk branch promotion without reviewing unrelated 185 commits. Doc-only changes require review before merge because staging push triggers deploy. / Không merge hoặc deploy theo quán tính.

## 9. Migration and rollback / Di chuyển và khôi phục

**M0 — Baseline:** Freeze current source and verify provider deploy markers/API, environment resource inventory, actual DB grants and schema, runtime modes, private asset ownership and backup/restore test. Take only authorized backups; no secrets/doc exports. Confirm runtime mismatch noted above. / Khoá baseline, xác minh thực tế, không copy dữ liệu production vào staging.

**M1 — Expand:** Provision new CMS DB/staging-only service binding and storage after explicit approval; additive numbered CMS migrations inside services/cms-api; migration ledger with checksum, transactional DDL where possible and fail if wrong database/environment. Never run on existing plotflow state DB. Seed synthetic identity/grant only after authorization. Feature flag defaults off; not security boundary. / Mở rộng độc lập, không đổi bảng căn.

**M2 — Blog:** Begin empty CMS; author content in staging. Publish only to staging. No automated promotion of test posts or drafts; production publication requires separate content migration/seed review. / Không đồng bộ nháp test lên production.

**M3 — Seed public catalog:** Export only whitelisted landing fields from compiled projectCatalog/landing data, including slug, marketing text, known authorized asset refs and locale; map stable engine IDs, generate deterministic checksums, dry-run counts and diff, then idempotent upsert as drafts. Existing preview-only projects remain preview-only; no silent activation. Do NOT import profile's private sales config, demo unit samples, Sheet URLs, asset credentials or unit state. Compare before/after DTO and screenshots per VSP/VGP. / Chỉ chuyển nội dung công khai, tạo bản nháp; không nhập giỏ hoặc thông tin căn.

**M4 — Shadow/read switch:** Render CMS landing preview against existing compiled fallback; validate links, SEO, assets and all existing routes. Switch one public project at a time with allowlisted flag; fallback to last approved content or compiled public baseline when CMS unavailable (never fall back to draft or full private profile). For deliberate unpublish, tombstone suppresses fallback. Blog returns controlled error/no content if unavailable, not a misleading empty success. / Đổi nguồn đọc có đối chiếu, không hồi sinh trang đã gỡ.

**M5 — Engine configuration:** Only Phase 06 after adapter contract review. Build config registry, map immutable engine ID and explicit supported capabilities, use non-production synthetic project to verify inventory source, permission boundaries, per-project profiles and template manifest. Keep existing VSP legacy exact keys and VGP scoped identifiers. In-place engine state migration, direct-write mode switching, or Azure-to-Postgres change is outside CMS and requires own approved migration with backup and reconciliation. / Không nhập hoặc đổi trạng thái lưu căn trong migration CMS.

**Rollback / Quay lui:** disable CMS route flag or revert compatible UI Worker; return existing approved public content and workspace route ownership. Restore content via revision/publication transaction; restore CMS DB/media to isolated fresh target, verify checksums and references before switch. Keep additive schemas and current content; never drop database or run reverse/destructive migration as first response. If CMS API fails, Workspace remains functional. Log incident and reconcile Git branches with approved release process. Verify cache after rollback. / Tắt CMS không làm mất bài viết, không ảnh hưởng căn; phục hồi revision hoặc DB riêng; không xóa bảng.

Proposed initial recovery objectives: RPO ≤24h, RTO ≤4h for editorial content (confirm costs and business need); prove actual restore before release. / Mục tiêu RPO/RTO đề xuất, chưa đo.

## 10. Risk register / Danh sách rủi ro

| Priority | Risk / Rủi ro | Control and release blocker / Kiểm soát |
|---|---|---|
| P0 | Public draft or private inventory leak / Lộ nháp hoặc giỏ | explicit public projection; negative-route tests and public cache audit |
| P0 | CMS changes unit state / CMS ghi sai căn | physical DB/role/service separation, no state adapter writes until Phase 06; cross-grant denial |
| P0 | staging points to production / Nhầm môi trường | provider verification, separate binding/role, target check before migration |
| P0 | role escalation through project admin / Leo quyền | separate grants + fail-closed verified Access |
| P1 | VGP transport mismatch and VSP hardcoding / giới hạn API | documented above; test correct live API and capabilities before provisioning |
| P1 | lost content or stale publication / mất bài hoặc cache cũ | versioned drafts, ETag/If-Match, transactions, outbox and restore |
| P1 | XSS/upload abuse / mã độc qua editor | typed blocks, sanitization, quarantine, CSP, size and rate limits |
| P1 | 185-commit promotion / mang theo thay đổi ngoài phạm vi | exact SHA review, staging UAT, release approval; do not shortcut release policy |
| P2 | oversized bundle or design debt / nặng app và CSS | lazy Admin entry, shared tokens and CI debt ceilings |
| P2 | CMS becomes free-form page-builder / phạm vi phình | typed blocks, no raw HTML/CSS, engine code owns unsupported features |
| P2 | external vendor lock-in / phụ thuộc vendor | portable JSON schema, export, adapter contract and documented migration |
| P2 | repo public / dữ liệu riêng vào Git | synthetic fixtures, secret checks, redacted logs and approved assets |
| P2 | cost/operations / chi phí | measure per-env DB/Worker/storage requests, media egress, backup retention; budget review before provisioning |

## 11. Phase 01 kickoff checklist / Danh sách bước kế tiếp

- [ ] Phong approves ADR CMS-001 and staged Phase 01 only. / Phong duyệt định hướng.
- [ ] Refresh deployment SHA, actual resource/Access/DB role isolation and CI; confirm staging backup and baseline smoke. / Xác minh môi trường thật.
- [ ] Confirm CMS owner identity and scoped author/publisher policy without publishing any private identities. / Xác nhận quyền riêng, không tự cấp.
- [ ] Spike dedicated Worker/service routing, PostgreSQL separate DB/role/Hyperdrive compatibility and projected cost; decide storage provider after spike. / Thử tính khả thi, kiểm tra chi phí.
- [ ] Design route/DTO contract and migrations with synthetic DB and test cases; editor dependency deferred to Phase 02. / Làm API và schema trước.
- [ ] Establish CMS flag off, test both environments' routing and ensure no UI/deployment of production. / Cờ mặc định tắt, test bảo vệ.
- [ ] Submit small Phase 01 PR, review diff, CI and staging-only deployment by owner approval. / PR nhỏ, duyệt rồi mới staging.
- [ ] Update handoff checkpoint, append ADR decision after approval, link PRs to this blueprint. / Cập nhật handoff.

## 12. Definition of success / Đích đến

The owner can write and publish an article without a code deployment; manage public project metadata and build approved landing pages from reusable sections; later provision supported projects via explicit validated configuration. Existing Saigon Park and Green Paradise inventory, unit designs, pricing, overlays, approvals, exports and permissions remain intact. Unsupported projects require an engine adapter, not a CMS workaround. / Phong tự viết bài, chỉnh landing và dần tạo dự án mới không sửa code nếu nghiệp vụ hỗ trợ; dữ liệu và thao tác cũ giữ nguyên.

**Phase 00 does not implement, deploy, migrate, grant access or certify security. / Phase 00 không triển khai mã, không deploy, không migration, không cấp quyền và không chứng nhận bảo mật.** The proposed decisions remain reviewable and versioned alongside source. / Các quyết định đề xuất sẽ được quản lý phiên bản cùng source.
