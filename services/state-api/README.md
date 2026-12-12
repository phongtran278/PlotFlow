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


## Project inventory workspace

The Green Paradise workspace reads and updates
`/v1/projects/<projectId>/inventories/<zoneId>/<inventoryId>`. The API uses the
project from the route for its Access check and all database operations. Its
PostgreSQL tables store the canonical unit once per `(project_id, unit_code)`,
and offers and source Sheets per project, zone and inventory. Across different
zones in one project, a repeated unit code rejects the import. Within a zone,
multiple inventories may refer to the same unit and keep their own offers.

Before enabling the workspace in an environment, apply
`migrations/005_project_inventories.sql` to that environment's verified
PostgreSQL target and grant Green Paradise membership in the matching project
ACL (`PROJECT_ACL_JSON` on staging or `PRODUCTION_PROJECT_ACL_JSON` on the public
production host). Verify the State API using the same-origin workspace before
pointing users to it. The migration adds the Green Paradise inventory scopes
without migrating the existing Saigon Park editor and artwork data.
