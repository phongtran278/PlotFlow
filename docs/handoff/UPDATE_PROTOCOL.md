# PlotFlow — Handoff Update Protocol

## Purpose

Keep the project context useful across ChatGPT accounts, Work sessions, and coding agents. GitHub does not update these files automatically; the active agent owns synchronization.

## When to update

Update the relevant handoff file:

- At the start of a substantial task: confirm the current checkpoint is still accurate.
- After a meaningful implementation milestone or merged PR.
- After staging QA: record exact branch/commit, test results, screenshots/artifacts if appropriate, and known gaps.
- After production release: record release branch commit, workflow/deployment ID, URL verification, and what was actually checked.
- After a decision by the owner: add it to `DECISION_LOG.md`.
- Before ending a session, especially when nearing usage limits: update `SESSION_CHECKPOINT.md`.

## Required checkpoint fields

Always record:
- Timestamp and timezone.
- Repository, branch, commit SHA, and PR number/URL.
- Work completed and files changed.
- Tests/checks run and exact results.
- Staging status and evidence.
- Production status and evidence, or explicitly “not verified”.
- Open blockers, unresolved risks, and next concrete action.

## Safe GitHub workflow

1. Inspect current branch and uncommitted work.
2. Create a focused feature/docs branch from the current intended base.
3. Make the smallest coherent change.
4. Review the complete diff for accuracy, secrets, private URLs, and unrelated changes.
5. Run applicable checks.
6. Open a PR; do not merge automatically unless the owner has authorized that merge.
7. Update the checkpoint with PR URL and status.
8. After merge, verify the merged commit and update the checkpoint again.

## Accuracy rules

- Separate facts verified from GitHub from facts remembered from prior chats.
- Use “reported by PR description” for test/deploy claims not independently re-run.
- Use “not verified” rather than guessing.
- Merged PR does not prove deployment. Successful build does not prove production health.
- Never store access tokens, passwords, private sheet URLs, private user data, or secrets.
- Never store credentials in a checkpoint or commit message.

## Suggested end-of-session routine

Before a session ends, perform a quick handoff sync:
1. Update `SESSION_CHECKPOINT.md`.
2. Update `PROJECT_STATE.md` only if project-wide state materially changed.
3. Add durable owner decisions to `DECISION_LOG.md`.
4. Commit to the active task branch or open/update its PR.
5. Tell the owner exactly what was saved and what remains unsaved/unverified.
