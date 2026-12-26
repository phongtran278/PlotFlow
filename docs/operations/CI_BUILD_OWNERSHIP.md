# PlotFlow — single-owner build and deployment

Date: 2026-12-26 (VN). This is the CI ownership and cutover runbook; it does not authorize a production deployment, data migration, permission change, or purchase. GitHub history and the authorized provider dashboard must be checked separately.

## Ownership

| Component | Build, test and release owner | Runtime owner |
| --- | --- | --- |
| UI staging (`qa/direct-staging-deploy`) | GitHub Actions: masterplan/browser workflow, verified staging artifact | Cloudflare Worker `plotflow-ui-staging` |
| UI production (`release/direct-production-deploy`) | GitHub Actions: masterplan/browser workflow, verified production artifact and existing approval gates | Cloudflare Worker `plotflow-workspace-production` |
| Isolated staging State API | GitHub Actions: staging workflow deploys it when State API source changes | Cloudflare Worker `plotflow-state-api-staging-isolated` |
| CMS staging | GitHub Actions: CMS foundation CI and isolated staging release, subject to existing deployment flags | Cloudflare Worker `plotflow-cms-api-staging` |
| Production State API (legacy name) | **Exception: retain established deployment route pending a separately approved, validated replacement** | Cloudflare Worker `plotflow-state-api-staging` (production UI binding, not isolated staging) |
| Other Pages/demo targets | Assess each separately; do not disable a distinct target without a verified replacement | Cloudflare Pages |

For the first four targets, native Cloudflare Git builds and automatic preview builds must not be a second deployment owner. Confirm external settings in the authorized dashboard; where GitHub already owns deploy, disable only native builds/previews, not Worker execution, Git connection, domains, bindings or secrets. GitHub PR checks are not the same as live preview URLs; use the dedicated staging environment for approved live QA. Do not repoint production to staging. The legacy production API is an exception only for its established production-branch release build; retire unnecessary native PR preview builds separately while preserving that production build. GitHub State API CI still validates relevant PRs.

Public source evidence:
- [Staging workflow at 2d1d4bf](https://github.com/phongtran278/PlotFlow/blob/2d1d4bfb96bb46fb2bbcabeea7b1d29aec1fcefa/.github/workflows/masterplan-browser-ci.yml) and [successful staging run](https://github.com/phongtran278/PlotFlow/actions/runs/51813293370): UI verified artifact downloaded, CMS deployment succeeded, State API skipped because not changed.
- [Successful isolated State API deployment](https://github.com/phongtran278/PlotFlow/actions/runs/49748583136) for commit `90c64aaea19295904ccc170f3e2f5bd2a4a4b2a8`.
- [Production workflow at 9c1808c](https://github.com/phongtran278/PlotFlow/blob/9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9/.github/workflows/masterplan-browser-ci.yml) and [successful production UI run](https://github.com/phongtran278/PlotFlow/actions/runs/50436604083).
- [CMS foundation checks](https://github.com/phongtran278/PlotFlow/actions/runs/51813293395).

## Avoid redundant work inside GitHub

Preserve existing CI gates. The browser/masterplan workflow builds different configurations to verify no live credentials, environment-specific API routing and production safety; differently configured bundles are not interchangeable. Deploy the verified artifact from the same successful run, not a fresh UI build on the provider. Existing path filters and concurrency cancel superseded runs; docs-only changes should not run UI build checks on main. App and State API test workflows overlap some tests with browser CI; they are test-only, not a second deployment pipeline. Evaluate further consolidation in separate code PRs after checking required status checks, runner versions, trigger coverage, dependency caching and release parity. Do not remove lint, security or isolated database tests to save minutes.

## Legacy production State API migration gates (not implemented)

1. Verify the current source and exact production binding against the release branch and authorized dashboard. Identify the complete production-specific build/test and runtime configuration, including preservation of existing bindings, secrets and storage protections. Do not reuse the isolated staging target or credentials.
2. Prepare a scoped reviewed GitHub workflow on the correct canonical source branch using the existing production release gates or a dedicated protected environment, exact commit/config validation, pinned tooling, limited credentials and a verified artifact. Review permission requirements independently; do not expose secret values.
3. Rehearse against synthetic data in isolated staging: auth, save/reload, concurrent conflict, data isolation, and rollback. Confirm a recoverable backup and production compatibility without copying live data into tests.
4. Obtain explicit production approval for the cutover and validate the new path without concurrent production writers/deployers. Only then disable the legacy native build and verify the exact running version and authenticated UI/API acceptance. If necessary, restore the previous deployment/build route according to its runbook; never roll back or overwrite production data just to restore a build setting.

## Storage and student benefits

- Cloudflare is the runtime/edge layer for UI and API, not the primary build farm. GitHub Actions is the primary CI/build and approved release orchestration owner.
- Preserve the existing authenticated API and data contracts. Azure is the proposed managed storage/database layer: private Azure Blob Storage for media/files/backups, and PostgreSQL for relational records with tenant isolation, using existing supported secure connectivity (e.g. Hyperdrive if suitable). Validate actual current Azure resources, data location, performance, backup/restore and estimated costs before provisioning or migrating anything. Existing runbooks: [Azure state security](AZURE_STATE_SECURITY.md), [private state storage](PRIVATE_STATE_STORAGE_STAGING.md), [project media sync](PROJECT_MEDIA_SYNC_PLAN_20261125.md). Dated runbooks may not reflect current deployed architecture.
- GitHub Education benefits are optional supplements for permitted use; verify offer eligibility and expiry before relying on them. Do not assume student credits are a permanent production subsidy or move business data to an educational account. Keep public GitHub-hosted standard Actions runners as the normal CI route while eligible; review provider quotas independently. No paid plan or new service is authorized by this document.
