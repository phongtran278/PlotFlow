# PF-CMS-06C-ACCESS-01 — Tenant onboarding and scoped project access

- Status: VERIFY — merged and deployed to staging (double-gated OFF); live activation & QA pending
- Updated: 2026-12-26T12:38:47Z
- Branch: qa/direct-staging-deploy (merged from task/PF-CMS-06C-ACCESS-01)
- Source commit: 821e69d794bfd119184f51982dd7888684ddd0b5 (merge commit of PR #368; tested code commit 51dffa9d29939476aaa975e8e0a0629fb89cfabf)
- PR: [#368](https://github.com/phongtran278/PlotFlow/pull/368), merged into `qa/direct-staging-deploy`
- Goal: Add independently gated staging-only team onboarding, scoped membership/project access, revocation and audit UI/API.
- Completed: PR #368 reviewed (double-gated OFF + strict migration `009` guards), marked ready, and merged into `qa/direct-staging-deploy`. Post-merge CMS CI and `deploy-staging` (CMS Worker + staging UI Worker) succeeded; `deploy-production` skipped. Includes migration `009_team_access.sql`, verified-email-bound 72-hour one-time codes, typed API, scoped transactional management/audit, owner/team_admin/project-role UI (`TeamAccessStudio.jsx`), and join-only shell.
- Remaining: (1) Authorized CMS staging DB backup and verify migration `009` is absent; (2) apply exact `services/cms-api/migrations/009_team_access.sql` transactionally via temporary private-network job and clean up job; (3) enable `CMS_TEAM_ACCESS_ENABLED=1` on staging CMS Worker only; (4) run live synthetic non-owner QA (owner/team_admin/project_admin/viewer/unknown, email mismatch, expiry/cancel, downgrade/revoke, lost-reply retry, legacy CMS regression).
- Changed files: See PR [#368](https://github.com/phongtran278/PlotFlow/pull/368) (`009_team_access.sql`, `team-access.js`, `team-access-repository.js`, `api.js`, `postgres.js`, `TeamAccessStudio.jsx`, `main.jsx`, `studio.css`, tests, fixtures, architecture doc).
- Tests: Post-merge [CMS foundation checks 51948245644](https://github.com/phongtran278/PlotFlow/actions/runs/51948245644) success. Post-merge [masterplan & browser regression + deploy-staging 51948245619](https://github.com/phongtran278/PlotFlow/actions/runs/51948245619) success (`deploy-production` skipped). Pre-merge PR checks [51929061850](https://github.com/phongtran278/PlotFlow/actions/runs/51929061850) and [51929061859](https://github.com/phongtran278/PlotFlow/actions/runs/51929061859) success.
- Staging: Code deployed at `821e69d794bfd119184f51982dd7888684ddd0b5`. Feature remains inactive (fails closed) because `CMS_TEAM_ACCESS_ENABLED` is unset and migration `009` has not been applied.
- Production: `9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9` unchanged; no production deploy.
- Blockers: Azure DB backup/migration execution and Cloudflare Worker env var (`CMS_TEAM_ACCESS_ENABLED=1`) require operator credentials/approval outside this VM.
- Dependencies: Phase 06B schema `005`–`008` and `CMS_CONFIG_ENABLED=1`; Cloudflare Access identity verification; handoff PR [#363](https://github.com/phongtran278/PlotFlow/pull/363).
- Next action: Run authorized staging DB backup + apply `009_team_access.sql` + enable `CMS_TEAM_ACCESS_ENABLED=1` + execute live synthetic QA; then update this task record and `context/CHECKPOINT.md`.
