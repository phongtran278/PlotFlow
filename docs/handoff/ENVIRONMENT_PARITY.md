# Environment parity / Đồng bộ môi trường — 2026-12-16

## Audit baseline / Mốc kiểm tra

- Staging `ed85a4caf1edd60942ed989dca89d260048927a5` (PR #295).
- Production `a0ddac027fd9f54400bffeb7ec4e90c3238af5b3`.
- Common ancestor `dd423f497b9146025e4b8bf34ab6ee9a7a3dcf3e`.
- Staging 180 unique commits, production 6 unique commits. Production changes touch five files: App.jsx, useFloorplanLocator.js, CloudProjectState.js, DesignDraft.js, browser-smoke-memory.mjs (per-poster manual save, 412 retry, lot map road-width regression).
- GitHub compare listings cap large changes; this is not an exhaustive staging-only feature inventory. The 180 commits include media assets, VGP, layout/routing, authentication configuration, tests and UI. Do not promote the entire batch without release review.
- PR #296 merged production lineage into temporary parity candidate `6bcdfbef736a59f8f71ae5322b13a31da680b34d`. Production branch untouched.

## Desired branch flow / Luồng nhánh

1. New short-lived feature/fix branch from the synchronized staging integration head. Submit PR to staging and pass tests, then deploy to staging.
2. Production hotfixes must be merged back into staging immediately, including workflow changes. The staging CI ancestry check will fail if production is missing.
3. Freeze/review the exact successful staging source SHA. Do not cherry-pick ad hoc directly to production.
4. Verify both environment builds from the same tree, including auth, roles, real 16-unit Overview and export, Detail per-unit save/F5, project inventory separation, state API contracts and schemas.
5. Production release requires the exact staging-tested tree, successful staging CI deployment, and environment variable `PLOTFLOW_APPROVED_STAGING_SHA` set to the reviewed staging commit in GitHub environment `plotflow-production-deploy`. This is explicit release approval, not a substitute for reviewer protection. Set it only after approving API/data changes and verify rollback readiness. Promotion will be blocked if the staging branch advances or its source differs.
6. After approved production deployment, merge the production release commit back into staging (merge, not squash) to preserve lineage. Reconcile main by reviewed PR after staged release, not by force-pushing it. Main is still a separate historical branch at audit time.

## Intentional differences / Khác biệt có chủ đích

- Staging host and isolated Worker `plotflow-ui-staging` -> `plotflow-state-api-staging-isolated`.
- Production host and Worker `plotflow-workspace-production` -> existing service `plotflow-state-api-staging` (historical name; do not rename or rebind it based on its name).
- Preserve Access audiences, Hyperdrive/database, secrets, CORS and Worker bindings. No database copying or migration in this phase. Configured binding isolation is not a newly verified live database isolation test.
- Staging supports VGP inventory and review endpoints not currently permitted by the production Worker. The production API runtime and database migration/review must be explicitly verified before promotion. This workflow intentionally never deploys staging State API to production.
- Build-time VITE origins differ by target, so the two output bundles are not byte-identical. Source tree and shared regression gate are identical. Production-specific build is checked on staging too. Both bundles are tied to the originating commit and SHA-256 checked.
- Existing staging authentication/router implementation still differs from production; separate review required to align secure routes without breaking Access. No weakening authorization to make flags or staging work.

## Feature flags / Công tắc tính năng

The sole registered flag initially is `connectorEditor` (new editor UI, not auth or core routing). Default on for staging/development, off for production. Set the non-secret Worker environment variable `PLOTFLOW_FEATURE_CONNECTOR_EDITOR` to `true` or `false` in the corresponding UI Worker configuration. A Cloudflare configuration change may create a Worker version/deployment; no UI source rebuild is required for a flag change. The value is read from same-origin `/site/feature-flags.json` on editor initialization; refresh workspace to pick up changes. Only allowlisted booleans are returned, never env secrets. Existing manual/locked routes retain editor access for safe recovery. Feature flag does not change permissions, solve geometry, wire data or exports.
 
Add flags centrally in `app/src/product/featureFlags.js` with owner, default, fallback and deletion milestone; tests for both states; remove after rollout. Do not use flags for access security or to hide incompatible schemas. No admin console or per-user rollout implemented in this phase.
 
Read-only deployed source marker: `/site/plotflow-release.json` (environment + commit). Check this against GitHub CI before QA. No tokens or user information.
 
## Verification status / Trạng thái

- Local feature flag and metadata tests; actual CI and live user acceptance must be recorded separately.
- No production deploy approval or data changes in this PR. Production branch will retain its existing pipeline until explicitly migrated; the new release safeguards are in the candidate workflow only.
- Rollback: turn off the UI flag when appropriate (existing custom routes remain available); for other regressions revert the feature PR on staging, retest, and use an approved release. For a failed production deployment use Cloudflare's prior known-good version with compatible state schema, then reconcile Git references via reviewed PRs; avoid force pushes.
