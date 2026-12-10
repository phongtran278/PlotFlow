# PlotFlow — Master Context

## 1. Product purpose

PlotFlow is a project workspace for real-estate teams to turn sales inventory and masterplan PDFs into consistent Overview and Detail design outputs. It supports reviewing lots/units, pricing and handover information, artwork preparation, exports, and shared project workflows.

Primary production UI: https://plotflow.phongtran.tech/

Repository: https://github.com/phongtran278/PlotFlow

The product owner prefers Vietnamese communication, concise but thorough explanations, proactive investigation, and implementation that is verified before release. Avoid cosmetic redesigns that depart from the established PlotFlow interface without explicit approval.

## 2. Canonical repository structure

The repository README identifies these canonical roots:

- `app/`: application source and build tooling.
- `assets/`: source assets used by the app.
- `masterplan/`: source masterplan PDF.
- `docs/`: product, architecture, workflow, and asset documentation.
- `.github/`: CI configuration.

Generated runtime copies such as `app/public/assets/` and `app/public/masterplan/` are recreated by setup/build and are not canonical source files.

Read `README.md`, `ARCHITECTURE_RULES.md`, and `CLEANUP_AUDIT.md` before structural changes or cleanup. Keep one canonical owner per behavior; do not stack patch layers or revive historical recovery packages without proving they are required.

## 3. Branch and release model

Verified from repository README:

- `main` is the default integration branch; changes should be reviewed through pull requests.
- `release/direct-production-deploy` runs the production UI deployment.
- `qa/direct-staging-deploy` is the staging UI deployment branch.
- A PR into `main` can run browser and masterplan checks.
- Production UI deployment requires a push to the production release branch.

Do not push directly to production branches or merge/deploy without explicit user authorization when the action would release user-facing changes. Keep staging and production isolated. A merged PR is not proof of a successful production deployment.

Known staging endpoints from project handoff history:
- UI: https://plotflow-ui-staging.phongtran7076.workers.dev/
- State API: https://plotflow-state-api-staging.phongtran7076.workers.dev/

These endpoints and branch workflows must be re-verified before use; infrastructure can change.

## 4. Product and architecture context

### Multi-project
PlotFlow is intended to support multiple real-estate projects through a shared core and project-specific configuration. Saigon Park is the established baseline. Vinhomes Green Paradise / Cần Giờ is a separate project scope with two bays (Vịnh Ngọc, Vịnh Tiên), each containing three inventory groups: Riêng, Chung, VIP.

Cần Giờ should reuse the established PlotFlow visual language and shared Overview/Detail interaction patterns. Avoid creating a parallel UI or duplicating shared logic. Project-specific data, assets, policies, and permissions must remain scoped to the correct project/bay/inventory group. The Green Paradise staging preview has existed; verify its current PR and deployment state before relying on it.

### Data and persistence
- Sales sheets/workbooks are project inputs; treat their schemas and headers as source-specific.
- Keep physical unit profiles scoped by project and unit code.
- Keep sales policies/pricing scoped by the relevant inventory/handover group.
- A unit may disappear from a current source and later return; previously saved design/profile data should be recoverable by project + unit code, with explicit review where appropriate.
- Shared cloud state is important: do not silently fall back to local-only persistence when cloud saving is unavailable. Surface and diagnose API/auth/conflict errors.
- Do not expose private sheet URLs, inventory contents, user data, tokens, or secrets in public documentation.

### Overview and Detail
- Overview is used to review/annotate lots on the masterplan and arrange connected cards.
- Detail is the unit-level poster/artwork workspace.
- Preserve established interaction patterns and visual consistency between projects.
- Connector/annotation layout should avoid crossing, overlapping cards, price areas, and protected amenity/legend areas. Prefer horizontal/vertical routing; when no valid route exists, report affected units rather than silently omitting connectors.
- Export output must be checked, not assumed from on-screen preview alone.

### Roles and access
The established role model is Admin, Editor, Viewer. Authentication and project authorization are separate concerns. Do not broaden public access, weaken Cloudflare Access, change account allowlists, or grant roles without explicit user authorization.

## 5. Product owner preferences and working style

- Communicate in Vietnamese unless English is requested.
- Be direct, practical, and proactive; explain technical terms in plain language.
- The owner values speed, but not at the cost of data integrity or production stability.
- Prefer preview/staging and evidence before production.
- Preserve the current PlotFlow UI and workflows unless a change is requested.
- Avoid asking the owner to repeat context already present in these docs or in the repository.
- Do not claim an action succeeded until the relevant tool reports success and the result is verified.

## 6. Safety and release invariants

1. Never commit credentials, API tokens, OAuth secrets, cookies, private inventory data, or customer/user data.
2. Never print secrets in logs, PR descriptions, screenshots, or handoff docs.
3. Never deploy to production without explicit authorization for that release.
4. Never assume merged == deployed == healthy.
5. Inspect the actual base/head diff before merging; avoid unrelated changes.
6. Preserve project isolation, especially Saigon Park production while developing Cần Giờ.
7. For data migrations or destructive cleanup, inspect scope, create a recoverable plan, and obtain confirmation where required.
8. Verify tests/build/CI and relevant browser behavior; state exactly what was and was not tested.
9. Treat GitHub docs as durable project context, but live code/configuration as the operational source of truth.
10. If interrupted, update `SESSION_CHECKPOINT.md` before ending whenever possible.

## 7. First actions for a new agent

1. Read this directory in the order listed in `README.md`.
2. Read repository `README.md`, `ARCHITECTURE_RULES.md`, and relevant docs.
3. Verify current `main` HEAD and working branches.
4. Inspect all open PRs, especially long-running project work such as Green Paradise.
5. Verify latest production and staging deployments from their actual providers/workflows.
6. Identify the user's current requested task; do not resume an old task merely because it appears in this snapshot.
7. Update `SESSION_CHECKPOINT.md` when starting and finishing substantial work.
