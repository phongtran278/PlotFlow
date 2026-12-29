# PlotFlow — AI Task Board / Bảng bàn giao công việc

This is the entry point for task-level handoffs across ChatGPT, Claude, Gemini and other agents. / Đây là điểm vào để AI mới nhận từng công việc mà không cần đọc lịch sử chat.

## Current workstreams (dated index, not a live status feed)

| ID | Workstream | Latest known source / record |
| --- | --- | --- |
| [PF-CMS-06B](tasks/PF-CMS-06B.md) | CMS tenant-scoped configuration | PR [#361](https://github.com/phongtran278/PlotFlow/pull/361) merged into staging (`50c99f8`); migrations 005–008 & `CMS_CONFIG_ENABLED=1` recorded in [handoff #363](https://github.com/phongtran278/PlotFlow/pull/363) |
| [PF-CMS-06C-ACCESS-01](tasks/PF-CMS-06C-ACCESS-01.md) | Tenant onboarding, scoped access & audit | PR [#368](https://github.com/phongtran278/PlotFlow/pull/368) merged into staging (`821e69d`) & deployed double-gated OFF; migration `009`, `CMS_TEAM_ACCESS_ENABLED=1` & synthetic QA pending |
| [PF-CMS-06D-MEDIA-01](tasks/PF-CMS-06D-MEDIA-01.md) | Tenant-scoped media library & quotas | PR [#374](https://github.com/phongtran278/PlotFlow/pull/374) merged into staging (`d29bc17`) & deployed double-gated OFF; migrations `009`+`010`, `CMS_TEAM_MEDIA_ENABLED=1` & synthetic QA pending |
| [PF-HANDOFF-001](tasks/PF-HANDOFF-001.md) | Portable task handoff | PR [#348](https://github.com/phongtran278/PlotFlow/pull/348) merged into main; historical record |
| [PF-CI-001](tasks/PF-CI-001.md) | Single-owner build and deploy | PR [#352](https://github.com/phongtran278/PlotFlow/pull/352) merged into main; API cutover still gated |
| [PF-CI-002](https://github.com/phongtran278/PlotFlow/blob/task/PF-CI-002/context/tasks/PF-CI-002.md) | Production State API CI validation | PR [#355](https://github.com/phongtran278/PlotFlow/pull/355) closed (superseded by PF-CI-003/005/006 on `main`) |
| [PF-CI-003](tasks/PF-CI-003.md) | Protected production State API release | PR [#359](https://github.com/phongtran278/PlotFlow/pull/359) merged into `main`; unarmed until explicit production cutover |
| [PF-CI-004](https://github.com/phongtran278/PlotFlow/pull/369) | Offline exact artifact rehearsal | PR [#369](https://github.com/phongtran278/PlotFlow/pull/369) closed (superseded by PF-CI-005/006 on `main`) |
| [PF-CI-005](tasks/PF-CI-005.md) | Isolated Cloudflare artifact rehearsal | **DONE** — PR [#370](https://github.com/phongtran278/PlotFlow/pull/370) merged (`07f57194`); `plotflow-state-api-rehearsal-deploy` deleted (HTTP 404) |
| [PF-CI-006](tasks/PF-CI-006.md) | Production State API Wrangler 4.177.0 upgrade | **DONE** — PR [#371](https://github.com/phongtran278/PlotFlow/pull/371) merged (`1cc853a9`); candidate CI PASS, no production dispatch |
| [PF-DESIGN-GRID-01](https://github.com/phongtran278/PlotFlow/blob/task/PF-DESIGN-GRID-01/context/tasks/PF-DESIGN-GRID-01.md) | Detail grid parity | #377 **DONE** on staging: exact release c39b55d verified live at 1920/1440/1024/820/390 CSS px |
| [PF-DESIGN-COMPONENT-01](https://github.com/phongtran278/PlotFlow/blob/task/PF-DESIGN-COMPONENT-01/context/tasks/PF-DESIGN-COMPONENT-01.md) | Shared project scope controls | #378 merged to staging (`3588831c`), staging deploy `52212728030` **SUCCESS**; live QA pending |
| [PF-DESIGN-TOKENS-01](https://github.com/phongtran278/PlotFlow/blob/task/PF-DESIGN-TOKENS-01/context/tasks/PF-DESIGN-TOKENS-01.md) | Canonical grid tokens and catalog | #379 merged to staging (`e71e81d2`), staging deploy `52213561724` **SUCCESS**; live QA pending |
| [PF-DESIGN-SHELL-01](https://github.com/phongtran278/PlotFlow/blob/task/PF-DESIGN-SHELL-01/context/tasks/PF-DESIGN-SHELL-01.md) | Shared shell nav, inventory tabs & picker tokens | #382 merged (`7a8040f5`), staging deploy `52243372029` **SUCCESS**; live QA pending |
| [PF-DESIGN-DETAIL-TOKENS-01](https://github.com/phongtran278/PlotFlow/blob/task/PF-DESIGN-DETAIL-TOKENS-01/context/tasks/PF-DESIGN-DETAIL-TOKENS-01.md) | Detail sidebar, toolbar & primary button tokens | #383 PR CI `52243967292` **PASS**, merged to staging (`5b4f7f99`); unified staging rollout via #385 |
| [PF-DESIGN-OVERVIEW-TOKENS-01](https://github.com/phongtran278/PlotFlow/blob/task/PF-DESIGN-OVERVIEW-TOKENS-01/context/tasks/PF-DESIGN-OVERVIEW-TOKENS-01.md) | Overview commandbar, polish & dialog tokens | #385 merged (`7e0ffa9b`), staging deploy `52246529514` **SUCCESS** (unified Wave 5+6 rollout); live QA pending |
| [PF-DESIGN-PRIMITIVES-01](https://github.com/phongtran278/PlotFlow/blob/task/PF-DESIGN-PRIMITIVES-01/context/tasks/PF-DESIGN-PRIMITIVES-01.md) | Workspace primitives & ProductShell chrome tokens | #387 merged (`0d837a3e`), staging deploy `52251163289` **SUCCESS**; live QA pending |
| [PF-DESIGN-LANDING-OVERVIEW-01](https://github.com/phongtran278/PlotFlow/blob/task/PF-DESIGN-LANDING-OVERVIEW-01/context/tasks/PF-DESIGN-LANDING-OVERVIEW-01.md) | Button, OverviewWorkspace & ProjectLanding tokens | #389 PR CI `52252454212` **PASS**, merged (`98b3a1f1`); unified staging rollout via #391 |
| [PF-DESIGN-CMS-BUILDER-01](https://github.com/phongtran278/PlotFlow/blob/task/PF-DESIGN-CMS-BUILDER-01/context/tasks/PF-DESIGN-CMS-BUILDER-01.md) | CMS shared landing templates & drag-and-drop | #391 merged to staging (`29489d1f`), post-merge CMS CI `52278982419` & staging deploy `52278982449` **SUCCESS**; live QA pending |
| [PF-DESIGN-CMS-PREVIEW-01](https://github.com/phongtran278/PlotFlow/blob/task/PF-DESIGN-CMS-PREVIEW-01/context/tasks/PF-DESIGN-CMS-PREVIEW-01.md) | CMS shared live preview (Desktop/Mobile) | #393 merged to staging (`932f88b2`), CMS CI `52284061232` & staging deploy `52284061260` **SUCCESS**; live QA pending |
| [PF-DESIGN-DETAIL-PARITY-01](https://github.com/phongtran278/PlotFlow/pull/395) | Detail zero-jump 12-col parity & 100% token propagation | #395 merged (`4115e5b2`), staging deploy `52301375056` **SUCCESS**, `1440×900` visual QA verified **0px diff** across Saigon Park & Green Paradise Detail/Overview |
| [PF-DESIGN-OVERVIEW-POLISH-01](https://github.com/phongtran278/PlotFlow/pull/397) | Overview micro-polish (button clipping, hex, wrap, empty CTA & EN/VI) | #397 merged (`8c96895f`), post-merge staging deploy `52431477167` **SUCCESS** |
| [PF-DESIGN-HOME-REVERT-01](https://github.com/phongtran278/PlotFlow/pull/399) | Remove experimental Material homepage style on staging | #399 merged (`ed0c413a`), post-merge staging deploy `52460028812` **SUCCESS** |
| [PF-DESIGN-OVERVIEW-HEADER-01](https://github.com/phongtran278/PlotFlow/pull/401) | Refine Overview scope select width & command bar spacing/grouping | #401 merged (`5b8ba76e`), post-merge staging deploy `52462449390` **SUCCESS** |
| [PF-DESIGN-APPLE-TOOLBAR-01](https://github.com/phongtran278/PlotFlow/pull/403) | Apple HIG single-CTA hierarchy & contextual toolbar disclosure | #403 merged (`78ddf7d8`), staging UI & CMS deployed (`52466204291`) |
| [PF-DESIGN-TOOLBAR-ALIGN-01](https://github.com/phongtran278/PlotFlow/pull/406) | Align Overview command bar flush left (edit) & right (view/export) | #406 merged (`5b231dae`), staging deploy `52469103251` **SUCCESS** |
| [PF-DESIGN-TOOLBAR-ALIGN-02](https://github.com/phongtran278/PlotFlow/pull/411) | Keep Scope label single-line & flush View/Export controls right | #411 PR CI `52494078823` **PASS**, merged to staging (`b8b3bccd`); post-merge staging deploy running |
| [PF-CMS-PROJECT-BLUEPRINT-01](https://github.com/phongtran278/PlotFlow/pull/405) | Reusable high-rise / low-rise starter and copy | #405 merged to staging; synthetic high-rise creation verified live after #412 |
| [PF-CMS-CONFIGURED-WORKSPACE-01](https://github.com/phongtran278/PlotFlow/pull/407) | Saved configuration drives private Overview/Detail | #407 merged; v1→v2 edit and reload verified live on synthetic staging project |
| [PF-CMS-INVENTORY-01](https://github.com/phongtran278/PlotFlow/pull/410) | Versioned private inventory | #410 merged; staging flag activation recorded in #412 comment; live write/reload QA pending |
| [PF-CMS-PLAN-01](https://github.com/phongtran278/PlotFlow/pull/412) | Scoped persisted floorplan binding and markers | #412 merged to staging (29689c3), deploy 52495770167 SUCCESS; live write/reload QA pending |
| [PF-CMS-PLAN-DRAG-01](https://github.com/phongtran278/PlotFlow/pull/414) | Direct marker drag | #414 ready; CMS CI 52499888149 and full regression 52499888129 PASS; staging merge awaits owner approval |

**Find the latest record, not just this list:** read the default-branch board, [open PRs](https://github.com/phongtran278/PlotFlow/pulls) (search by task ID), and the PR's actual head branch. Read `context/tasks/<ID>.md` on that branch. Check commit SHA and updated time. A branch-only record may be newer than main; if the branch has been deleted, read the merged PR/history. Never assume older documentation means work is undone. If there are conflicting records, compare their commits/PRs and coordinate with the owner before editing.

## Task lifecycle

1. Confirm the user's authorized work and target ref. Assign a unique ID such as `PF-CMS-06B`; for a new task use an ID not already in the board, branch records, or open PRs.
2. Create an approved, scoped task branch from the correct base (e.g. `task/PF-CMS-06B-FIX-01`). Copy [TASK_TEMPLATE.md](TASK_TEMPLATE.md) to `context/tasks/<ID>.md` in that branch. If context/tools are missing on a deployment-derived branch, copy **only** the reviewed handoff files needed, not unrelated main code.
3. Fill the fields using public-safe facts. Publish the first checkpoint and open a draft PR with `[<ID>]` in the title as soon as practical. Multiple unrelated tasks use separate records/branches; do not compete on a global checkpoint.
4. Save after each meaningful milestone, before switching models/accounts, and before context/usage limits. Save even if only findings/blockers changed. Do not defer all writing until the final turn.
5. Review changes and publish only to the approved task branch. Update the board/index on a review branch when registering or archiving a task. PR metadata and per-task records own fast-changing progress; the board is an index.
6. On continuation, read the record, inspect real HEAD/PR/checks and pending changes, confirm the latest user request, then do the next action. Re-run checks where needed. Close or mark DONE only with evidence; merged, deployed, verified live are distinct.

## Status vocabulary

- `TODO`: not started; `IN_PROGRESS`: underway.
- `BLOCKED`: cannot proceed without a dependency or approval; `VERIFY`: implementation may exist, acceptance not yet established.
- `DONE`: agreed scope complete with evidence; `CANCELLED`: owner ended the task.

## One-command checkpoint upload

See [handoff upload guide](../tools/handoff/README.md). After reviewing and committing authorized source changes, edit the task record and run from the repo:

```sh
node tools/handoff/task-checkpoint.mjs save PF-CMS-06B --push
```

The tool fills the UTC timestamp, current feature branch and pre-checkpoint source SHA, validates required fields, commits **only that Markdown file**, pushes the approved task branch (including any already committed, reviewed work), and confirms the remote SHA. It refuses deployment/main/detached branches, unexpected origin, staged changes and unrelated dirty files. No force push, merge, deploy or database action. `--local` makes a local checkpoint only. A GitHub connector can instead update the same file on the approved branch and verify the resulting remote commit.

**What cannot be automated:** a file cannot read another AI's private chat, remaining tokens or uncommitted local changes. The active AI must write a sanitized summary while it still has access and before it runs out of context. Never publish credentials, customer data, private URLs, raw logs, chat transcripts or private business information in this public repo.
