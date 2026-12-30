# PlotFlow CMS — simplified account and WordPress-style publishing UX

Recorded 2026-12-29. Product/UX scope proposal for staging implementation. No runtime behavior changes in this document.

## Product principles
- A person signs in once and lands on a single home/dashboard.
- Hide Team/workspace terminology from normal project work. Preserve tenant/team isolation internally.
- Account owner sees projects they own; invited collaborators see only projects explicitly shared with them.
- Project roles: project_admin, designer, viewer. Invitations and access are managed per project, not by asking users to select a Team.
- Editorial publishing is a separate top-level workspace from property projects. Both share the same account, identity and media services where authorization permits.

## Proposed top-level navigation
1. Home / Tổng quan
2. Projects / Dự án
3. Posts / Bài viết
4. Pages / Trang
5. Media / Thư viện
6. Access / Thành viên & quyền (contextual, preferably in account/project settings)

Do not expose Team selector, Team ID, Team media, or Project configuration as separate user concepts in the default navigation. Keep internal APIs/data model behind adapters. Do not silently migrate or rewrite tenant ownership in the first UI release.

## Project home
- Default landing after login is a project dashboard, not Team management.
- Primary CTA: Create project.
- Secondary actions: Duplicate project, archive project.
- Project card: name, developer, status, last updated, collaborator count.
- Create flow: choose blank / high-rise starter / low-rise starter / duplicate existing project.
- Duplicate flow must explicitly choose what to copy: project configuration, inventory schema/data, floorplan assets and marker layout, landing page content. Never copy access grants or private user data implicitly.
- Owner has full control over owned projects. Invitees see only shared projects and their granted role.
- Team/workspace tenancy remains internal and is resolved automatically for the signed-in identity.

## WordPress-inspired publishing workspace
Use familiar editorial IA without cloning WordPress visuals:
- Posts list: title, author, status (Draft / Pending review / Published), category, tags, last modified, search and filters.
- Primary CTA: Add new post.
- Editor: distraction-free central writing canvas; clear title and slug; reusable content blocks; image insertion from Media; reorder blocks; autosave indicator or explicit draft save with reliable unsaved-state protection.
- Right inspector with tabs:
  - Post: status, author, publish date, permalink.
  - Categories: managed taxonomy (select/create), not free-text category field.
  - Tags: tokenized tags with suggestions.
  - Featured image: choose/upload media and preview.
  - SEO: SEO title, meta description, slug, social preview.
- Preview: desktop/mobile, preview draft, public published article.
- Publish panel: Save draft, Preview, Publish / Update, Schedule only if backend scheduling is implemented and verified. Confirm publication action; show success and URL.
- Revision history and restore remain available.
- Pages remain distinct from Posts: page templates/sections and page hierarchy; posts use editorial taxonomy and chronological publishing.

## Existing implementation observations (staging branch source review)
- `app/cms-admin/main.jsx` already has top-level Content records, Projects, Pages, Media and a Team & access screen. Team access is exposed as a separate navigation item when enabled.
- `BlogEditor.jsx` already provides block types paragraph, heading, code, link, image and cover, plus block ordering and media selection. It currently relies heavily on textareas and simple controls.
- Blog metadata currently stores category as a plain text field, tags as comma-separated text, and summary. It has no structured category management, featured image inspector, SEO inspector, publish sidebar or clear editorial status workflow comparable to a mature CMS.
- `LandingBuilder.jsx` manages project landing pages separately and should remain separate from blog posts.
- `ProjectRegistry.jsx` is currently a flat registry and marks existing managed workspaces read-only; it does not yet provide a full project duplicate flow.
- `TeamAccessStudio.jsx` currently manages team membership and project grants. UI should be replaced by per-project sharing while preserving backend tenant boundaries and audit semantics.

## Non-negotiable safety / migration gates
- Staging only. No production branch merge, production deploy, production DB migration or production flag changes.
- No tenant ownership rewrite or weakening of authorization. Every list/read/write must remain scoped by server-side identity and project grants.
- Do not remove team access APIs until per-project invitation, role changes, revocation, audit and cross-tenant negative tests pass.
- Keep current Blog/Pages records and revisions backward-compatible. Taxonomy/featured-image/SEO fields require reviewed schema/API migration with rollback plan; no ad-hoc JSON schema mutation.
- Do not promise autosave or scheduling until server-side revision/idempotency and timezone behavior are tested.
- After each phase: unit/API tests, browser regression, synthetic staging acceptance, checkpoint.

## Suggested implementation phases
A. Navigation/dashboard shell: project-first home, collapse Team controls into account/project settings; no backend authorization changes.
B. Per-project access UX: invitations and roles bound to project; preserve internal tenant mapping and audit.
C. Editorial list and editor UX: WordPress-inspired posts list, content canvas, inspector, featured image, categories/tags/SEO, status/publish panel.
D. Backend data contract: taxonomy and SEO fields, featured media reference, author/status/date; versioned migration and compatibility tests.
E. End-to-end staging acceptance: create, draft, edit, preview, publish, update, unpublish, revision restore, collaborator permission checks, cross-tenant isolation.
