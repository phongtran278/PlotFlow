# Phase 06B — tenant-scoped configuration drafts

Status: implementation proposed for staging review. Migration and feature enablement
are separate operational gates. No Engine/workspace activation, existing project
migration, inventory data import, public release or actual user grant is included.

## Model and boundaries

One application and one staging CMS PostgreSQL database, with shared schema and
row-level tenant scoping. A team (tenant) owns multiple independent configuration
projects; a project owns a versioned typed configuration. Each project has its own
hierarchy, fields, view grouping, inventories, plan declarations, templates and
module switches. Low-rise and high-rise start from different editable defaults;
neither default is imposed on other projects. Linear hierarchies only in v1.

- `teams` and `team_memberships`: verified identity belongs to zero or more teams.
- `team_projects`: independent UUID and code unique within the team.
- `team_project_grants`: composite FK to both team/project and team/member;
  role scoped to one project. Revoked grants and memberships are ignored.
- `team_config_revisions`: immutable snapshots plus actor, action and version.
  The current project's lock version references an actual snapshot via deferred FK.
- An authenticated site owner may administer all teams; a team admin only their
  teams; a project admin only granted projects; designer/viewer have read-only
  configuration access in 06B. No implicit access from a global editor/publisher.
- Teams are separate from the legacy CMS catalog and Engine data. A team-only
  identity receives only the Configuration module, never editorial rights.
  Existing projects and the legacy CMS remain unchanged.
- No self-service invite, change-grant, or revoke API yet. Identity/grant enrollment
  must be done through a separately approved and audited operator workflow until
  the membership-management increment is built. Do not grant legacy site roles
  to external team members merely to permit login.

The API verifies Access JWT, resolves issuer/subject to an internal identity,
sets transaction-local actor/team context, and uses parameterized scope predicates.
PostgreSQL RLS reinforces reads and writes; the application role is non-owner,
has no raw membership/grant read, and has no revision mutation or deletion.
The trusted API must control the DB role and session settings. RLS does not protect
against compromise of that role or superuser, nor does it yet isolate legacy tables.

## API and UI

All routes are under `/v1/cms/admin/configuration/teams`; explicit team and project
UUIDs are required. /me and the shell may grant configuration-only access. Every
request rechecks scope. Team/project mismatch returns a generic 404. Team creation
is owner-only; project creation is owner/team-admin-only. Project updates and
restores require project-admin authorization and If-Match current lock version.
Concurrent stale writers receive 412. Restore appends a new immutable revision.

Studio supports team/project selection, new low/high-rise draft, structured
hierarchy/field/view/inventory/plan/template/module controls, validation, save,
and revision restore. Review cannot declare activation ready. Plan asset IDs
are rejected in 06B: existing global Media IDs are not tenant-owned assets.
Inventory mappings are column names only, no credentials, URLs or actual rows.

## Rollout and remaining gates

1. PR review and successful CI: existing API tests, fresh disposable PostgreSQL
   migration and cross-team/RLS/concurrency tests, React admin build and Chromium
   fixture. No fixture operation on a live DB.
2. Separate operator approval: take staging backup, confirm role/database boundary,
   apply 005 to CMS staging only, deploy candidate Worker, leave flag off.
3. Explicitly enable CMS_CONFIG_ENABLED=1 only on CMS staging Worker; verify
   draft CRUD and unauthorized access with synthetic tenants. Disable flag on failure.
   Leave tables/snapshots intact rather than destructive rollback.
4. Before real team rollout: verified invite/onboarding & revocation audit;
   tenant-aware storage keys, image upload and processing jobs; signed media retrieval;
   separate quotas/pagination and abuse limits; migration/association plan for
   existing projects; engine adapter ownership validation, isolated runtime data
   and controlled activation. Test restore and multi-team operational monitoring.
   Do not call the whole system multi-tenant until these boundaries are verified.

Open questions: multi-organization billing, mixed-use branch topology, customized
roles, SSO onboarding, external inventory connector and tenant-specific template
catalog all require design/decision. No production change.

## Retry-safe creation (review candidate)

The Studio attaches a random Idempotency-Key to each normalized team or
configuration-project create. A lost acknowledgement keeps the key in the
same browser tab (including reload); re-entering the same details reuses it.
The database scopes keys to the verified creator and, for projects, the team.
Concurrent retry inserts return the existing record; a changed payload using
the same key is rejected. Current permissions are checked even on replay.
No deduplication by name is performed; intentionally creating another team
after a confirmed success remains possible.

Migration 006 adds nullable retry-key columns and unique indexes; old rows
and unkeyed legacy API clients remain compatible. Before deploying the new
Studio, separately approve and apply 006 to the isolated CMS staging database
after 005. Keyed creates fail closed if the migration is absent. Do not
apply to production or Engine. No live migration was executed by this task.
The guarantee is for keyed Phase 06B creates, not unkeyed callers, other
CMS mutations, different browser tabs, or cleared session storage.
