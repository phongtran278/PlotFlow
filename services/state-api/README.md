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


## Vinhomes Saigon Park unit state

Apply `migrations/002_vsp_unit_state.sql` to the staging database as the
PostgreSQL pilot administrator, after the Vinhomes Saigon Park snapshot has been
seeded. From Azure Cloud Shell, run
`bash services/state-api/tools/apply-vsp-unit-state.sh` from a checkout with the
migration. The script uses the staging resource group's private Container Apps
environment, prompts for the administrator password, and prints the stored-unit
count. The migration backfills per-unit rows from that snapshot and keeps them
current on each Vinhomes Saigon Park save. Shared project and Sheet settings stay
in the project snapshot.

The existing API still reads and writes the project snapshot at this stage.
The unit rows have their own revisions and the application role has read access.
A Sheet refresh by itself does not change the revision or stored design of any unit.

Check the backfill as the pilot administrator:

```sql
SELECT count(*) AS stored_units FROM plotflow.vsp_unit_state
WHERE project_id = 'vinhomes-saigon-park';
```

Before changing the API to read or write these rows directly, verify the backfill
against real staging edits. If the projection must be paused, remove the
`sync_vsp_unit_state` trigger from `plotflow.project_state` as the pilot
administrator. Reapplying the migration refreshes the projection and reinstalls
the trigger.
