# PlotFlow — Session Checkpoint

> Updated: 2026-12-10 (Asia/Ho_Chi_Minh)  
> Purpose: fast handover when a chat/Work session reaches its usage limit or is interrupted.

## Current handoff task

Create and establish a durable, portable project context in GitHub so another ChatGPT account / Work session / coding agent can continue PlotFlow without relying on this account's chat history.

## Handoff implementation status

- [x] Repository and default branch identified: `phongtran278/PlotFlow`, default branch `main`.
- [x] Root README and branch/deployment conventions inspected.
- [x] Recent merged PRs and the open Green Paradise draft PR identified from GitHub search.
- [ ] Context documents committed on a working branch and opened as a PR.
- [ ] Review the PR diff and CI checks.
- [ ] Merge only after review/approval.
- [ ] Verify docs are present on `main` and share the MASTER_CONTEXT link with the new account.

## Important live work to re-check

- Green Paradise multi-project PR #182 is open/draft in the last observed search result. Recheck before resuming.
- PRs #203–#210 were reported merged. Recheck their current state and production deployment status.
- Do not assume production is current solely because those PRs are merged.

## Next actions for the incoming agent

1. Open `docs/handoff/README.md` and read the five handoff files in order.
2. Re-fetch the current repository default branch and latest commit.
3. Re-check open PRs and especially #182.
4. Check current CI and deployment workflows; verify production separately from staging.
5. Ask the owner what task to continue if no active request is stated.
6. At the end of the session, update this checkpoint with exact branch, PR, commit, tests, deployment evidence, unresolved issues, and next action.

## Safe continuation prompt

“Read the PlotFlow handoff in `docs/handoff/README.md` from the GitHub repository `phongtran278/PlotFlow`. Treat it as project context, then verify the live repository, open PRs, CI, and deployment state before making changes. Do not deploy or change access/security settings without my explicit approval. Continue from the current task I specify; do not assume old tasks are still active.”
