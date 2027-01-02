# One-time CMS tenant isolation transfer
This tool does not deploy or modify configuration. It must be run from an authorized operator workstation with network access to both PostgreSQL databases through the existing private path, Node 24, the CMS service's installed pg dependency, and authenticated Azure CLI (`az login`). Do not change database firewalls, enable Shared Key, expose the private database, or store credentials in Git.

## Before running
- Confirm the staging and production schemas match and use the existing approved administration role, not the application role. Use TLS with verified server identity appropriate to the authorized connection.
- Have a verified recoverable database and media backup. Pause only writes to the target tenant during migration, not the public website.
- Supply the known exact team and project IDs in private local environment variables `PLOTFLOW_MIGRATION_TEAM_ID`, `PLOTFLOW_MIGRATION_PROJECT_ID`. Set `PLOTFLOW_MIGRATION_STAGING_DSN`, `PLOTFLOW_MIGRATION_PRODUCTION_DSN` securely from the workstation's existing credentials. Do not paste DSNs in chat, logs or shell commands saved in history.
- Azure Entra account requires Blob Data Reader on staging and Blob Data Contributor on production (prefer exact container scope). Do not change RBAC automatically.
- From `services/cms-api` run `npm ci` if dependencies are not already present.

## Dry-run (no writes)
```sh
node tools/migrate-cms-tenant.mjs
```
The utility validates both DB names and schemas, resolves the tenant's exact UUIDs and referenced identities, checks existing production records and blob conflicts, verifies source media against catalog SHA-256, and lists aggregate counts only. It deliberately refuses to proceed if the team contains a different project or if the same login has a different identity UUID in production. The ten requested tables are copied in FK dependency order; global grants are limited to the tenant-referenced identities. Other tables such as access-event history and invitations are outside scope.

## Apply
Only after reviewing dry-run results and confirming the recoverable backup and temporary tenant write pause, set these local variables:
- `PLOTFLOW_MIGRATION_BACKUP_VERIFIED=1`
- `PLOTFLOW_MIGRATION_NO_WRITES_CONFIRMED=1`
- `PLOTFLOW_MIGRATION_CONFIRM_TEAM` to the exact target team UUID.

Run `node tools/migrate-cms-tenant.mjs --apply`. This copies only missing private blobs with conditional writes and SHA-256 verification, then writes all missing DB rows in a single serializable transaction, defers applicable constraints and validates before commit. It never deletes or overwrites differing rows/blobs. If the database transaction rolls back after blob transfer, matching blobs intentionally remain to allow a safe retry. Investigate unexpected source changes or conflicts rather than forcing a migration.

## Release gates
1. Re-run the read-only preflight; all counts should report zero missing. In the production CMS admin check Project configuration, team membership, inventory, and team media. Verify critical design/master data assets are available, then verify production project UI.
2. Keep staging compatibility during the initial switch. Enable the production isolation flag only after data verification. Deploy the compatible reviewed release and confirm the gateway uses the production CMS. Keep the documented rollback available.
3. Only then merge the staging isolation hardening PR, remove the old production audience from the staging environment, verify staging CI and live staging, promote approved SHA to production and sync main. Test both projects and cross-environment writes with reversible test data. Never claim parity solely from branch history.
