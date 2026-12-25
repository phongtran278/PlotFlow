# Handoff uploader / Lưu tiến độ sang GitHub

No app dependencies or AI-provider API keys are required. Use Node.js 20+ and Git, with authorized GitHub write access and repo-root checkout.

## Start/resume a task

Read [AGENTS.md](../../AGENTS.md), [TASK_BOARD.md](../../context/TASK_BOARD.md), relevant checkpoint and the task's actual PR branch. Work on a focused `task/`, `agent/`, `ai/`, `feat/`, `fix/`, `docs/`, `chore/`, `refactor/` or `test/` branch, never on main or a deployment ref. Create/edit a file at `context/tasks/<ID>.md`, using the template. IDs and titles should be public-safe, stable, and unique. Record the PR and exact next action.

Before each save:
- Update the task's real status, completed and remaining work, changed paths, precise test results, environment evidence/unknowns, blockers, dependencies and next action.
- Review **all** commits that would be published and the Markdown for secrets/private material. Commit only authorized, reviewed source changes separately. A public Git branch exposes all commits pushed to it. Do not save unfinished private material or chat history.
- Ensure the only uncommitted file is the relevant task record, and the index is clean. If another agent's changes exist, preserve them and coordinate; do not reset or stash them automatically.

```sh
node tools/handoff/task-checkpoint.mjs save PF-CMS-06B --push
```

The command sets the time (UTC), branch and full source commit (HEAD **before** the new checkpoint commit), validates fields, commits only the task file, then pushes the current task branch to the expected GitHub origin and verifies the remote HEAD. Push includes previously committed work on that branch: it is not a checkpoint-only remote transport. It does not create a PR, merge, deploy, edit a database, sync other files or read chats. Create/update a draft PR separately with the task ID in its title.

```sh
node tools/handoff/task-checkpoint.mjs save PF-CMS-06B --local
```

Local only; another AI with remote repository access cannot see the checkpoint until it is pushed. If push or verification fails, the checkpoint commit remains local; inspect the remote, coordinate conflicts and retry normally. No force-push. In an API-only agent, perform equivalent validated metadata/record update on the approved task branch using GitHub file/commit APIs, then fetch remote HEAD to verify. Use a public-safe checkpoint in chat only if no authorized write route exists.

## CI / verification

`task-handoff-ci.yml` runs read-only on PRs into main and staging once the workflow is present in the relevant PR/base. It validates changed task records and requires at least one changed record from the PR head branch that covers its final source state when `app/`, `services/`, `assets/`, `masterplan/` or `.gitattributes` changes. It compares against the Git merge base, validates the source SHA ancestry and verifies no watched source differences after the recorded SHA. Docs-only PRs do not need a new task file; changed task records must still validate. This is a structural check, not proof that test/approval claims are true. Existing branch-protection settings are not changed; a failed check is only a mandatory merge blocker if configured as required. No write token or deployment step is used by this workflow.

```sh
node --test tools/handoff/task-checkpoint.test.mjs
```

Fixture tests exercise local commit, source coverage, stale checkpoint, branch and remote guards, dirty worktrees, malformed records, doc-only PRs. CLI authenticated remote upload depends on the user's Git configuration and has not been tested against the live project by these fixtures.

## Save early, not just at shutdown

At task start, after each meaningful milestone, and **before** changing AI/session or nearing limits, save the record and confirm the remote commit. If no write access or time remains, tell the owner what is not saved. The tool cannot detect arbitrary model token limits or trigger automatically when a third-party AI stops.
