# PF-CMS-06C-ACCESS-01 — Tenant onboarding and scoped project access

- Status: VERIFY — source CI passed; staged rollout awaiting explicit authorization
- Updated: 2026-12-26
- Branch: task/PF-CMS-06C-ACCESS-01
- Source commit: 51dffa9d29939476aaa975e8e0a0629fb89cfabf (exact code tested; subsequent checkpoint is docs-only)
- PR: [#368](https://github.com/phongtran278/PlotFlow/pull/368), draft against staging
- Goal: Add independently gated staging-only team onboarding, scoped membership/project access, revocation and audit UI/API.
- Completed: 009 migration source, email-bound 72-hour one-time codes, typed API, scoped transactional management/audit, owner/team admin and project-role UI, join-only shell. Initial browser selector failure repaired with accessible names. Exact code candidate CMS API/PostgreSQL/Admin Chromium and general regression CI passed; verified no staging ancestry movement.
- Remaining: Obtain explicit staging-only approval; backup, verify and apply exact migration 009; verify candidate/CI and merge/deploy; enable feature flag and live synthetic non-owner acceptance.
- Changed files: 009 migration, team-access API/repository, existing API and repository integration, bilingual TeamAccessStudio/main.css integration, test fixtures, architecture and checkpoint.
- Tests: [CMS 51928517350](https://github.com/phongtran278/PlotFlow/actions/runs/51928517350) success: 67 unit/API, 12 PostgreSQL integration, 4 gateway, both Chromium fixtures. [General 51928517375](https://github.com/phongtran278/PlotFlow/actions/runs/51928517375) success; deploy jobs skipped. Initial [51928262935](https://github.com/phongtran278/PlotFlow/actions/runs/51928262935) Admin browser fixture selector failure fixed. Local Admin build passed; media dependency and Chromium binary unavailable locally, CI resolved verification.
- Staging: Phase 06B preserved, no live 009 migration, new flag, permission or deployment operation. Base 4d26e10992f9e3c2c9ef780bc2d6a8a0b2db4b43.
- Production: No changes.
- Blockers: Actual Cloudflare Access admissions and live migration/permission changes require separate operational review and approval.
- Dependencies: Phase 06B configuration schema 005–008; Access identity verification; #363 handoff; 009 and independent CMS_TEAM_ACCESS_ENABLED gate.
- Next action: Check latest PR head and staging ancestry/CI after docs-only checkpoint. Ask for explicit backup/migration/temporary job/merge/flag/synthetic QA approval. Do not grant real users, alter Access policy or enable on production.
