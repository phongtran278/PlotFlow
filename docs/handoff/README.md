# PlotFlow Context Handoff

This directory is the portable operating context for any AI agent or human taking over PlotFlow.

## Read order

1. [MASTER_CONTEXT.md](./MASTER_CONTEXT.md) — product purpose, architecture boundaries, operating rules.
2. [PROJECT_STATE.md](./PROJECT_STATE.md) — last verified repository/project status and known open work.
3. [SESSION_CHECKPOINT.md](./SESSION_CHECKPOINT.md) — exact continuation point; update at the end of every substantial work session.
4. [DECISION_LOG.md](./DECISION_LOG.md) — durable decisions and rationale.
5. [UPDATE_PROTOCOL.md](./UPDATE_PROTOCOL.md) — how to keep this handoff current.

## Important

These files are a durable summary, not a live mirror of GitHub, Cloudflare, databases, Google Sheets, or chat history. Before changing code or deploying, the incoming agent MUST verify the current default branch, latest commits, open PRs, CI, deployment state, and relevant external configuration using connected tools.

Never infer that a PR is deployed just because it is merged. Never infer production health from a successful build alone.

Last verified handoff snapshot: 2026-12-10 (Asia/Ho_Chi_Minh).
