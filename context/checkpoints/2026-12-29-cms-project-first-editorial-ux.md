# CMS product UX checkpoint — project-first + editorial publishing

Recorded 2026-12-29T10:38:00Z (UTC). Documentation milestone only; no runtime code, migration or deployment.

## User-approved direction
- One login/account; default destination is project management.
- No mandatory Team selection or Team creation in the user-facing project flow.
- Account owner administers projects they own; collaborators receive project-scoped access only.
- Team/tenant entities remain internal to preserve data isolation and future SaaS scaling.
- Publishing should feel familiar like WordPress and be separate from property project configuration.

## Existing code inspected on qa/direct-staging-deploy
- `app/cms-admin/main.jsx`: Studio navigation currently includes Content records, Projects, Pages, Media, Team & access, and project configuration/team media. This is the source of visible conceptual complexity.
- `app/cms-admin/BlogEditor.jsx`: already has basic blocks (paragraph, heading, code, link, image, cover), media picker, ordering and table of contents. Current controls are textarea-centric.
- `services/cms-api/src/blog-content.js`: metadata currently category string, tags array, summary; blocks are portable JSON records. No structured category taxonomy or SEO inspector contract in this module.
- `app/cms-admin/LandingBuilder.jsx`: separate project landing-page builder; keep distinct from editorial posts.
- `app/cms-admin/ProjectRegistry.jsx`: project list/create/edit exists, but current implementation does not expose complete duplicate-project flow and existing managed workspaces are read-only.
- `app/cms-admin/TeamAccessStudio.jsx`: current access screen is team-oriented and supports project grants; future UX should become project sharing while preserving backend authorization and audit.

## UX specification
See `context/design/2026-12-29-cms-project-first-wordpress-publishing.md` for navigation, project dashboard, post list/editor/inspector, publish workflow, safety gates and phased rollout.

## Implementation status
- Phase UX discovery and specification: DONE.
- Navigation/dashboard refactor: TODO.
- Per-project access UX: TODO.
- WordPress-style editorial editor: TODO.
- Backend taxonomy/featured image/SEO contract: TODO.
- Staging acceptance: TODO.
- Production: untouched; no deployment authorized.
