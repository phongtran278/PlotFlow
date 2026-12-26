# PF-CMS-06C-ACCESS-01 — Tenant onboarding and scoped project access

- Status: VERIFY
- Updated: 2026-12-26
- Branch: task/PF-CMS-06C-ACCESS-01
- Source commit: 1855860500c4c42a65046860eaede6e7ff26d185 (initial implementation; see latest PR head for accessible-label correction)
- PR: [#368](https://github.com/phongtran278/PlotFlow/pull/368), draft against staging
- Goal: Add independently gated staging-only team onboarding, scoped membership/project access, revocation and audit UI/API.
- Completed: 009 migration, email-bound 72-hour one-time code, typed API, scoped transactional management/audit, owner/team admin and project role UI, join-only shell, local Admin build and four new API/gateway tests. Initial CI PostgreSQL/app API succeeded; old Chromium smoke passed, new smoke timed out finding team selector. Added explicit accessible names and adjusted fixture; retest required.
- Remaining: Verify exact latest-head CMS and full regression CI; separately authorize staging backup/migration 009, deploy and independently enable flag; synthetic non-owner live acceptance.
- Changed files: 009 migration, team-access API/repository, existing API and repository integration, bilingual TeamAccessStudio/main.css integration, test fixtures, architecture and checkpoint.
- Tests: Initial [CMS run 51928262935](https://github.com/phongtran278/PlotFlow/actions/runs/51928262935) cms-api success, admin-build fixture failure; [general run 51928262964](https://github.com/phongtran278/PlotFlow/actions/runs/51928262964) pending at correction. Local unit suite 58 passing with media dependency unavailable offline; gateway 4/4 and new API 4/4, isolated Admin build success. Local Chromium binary unavailable. Await CI.
- Staging: Phase 06B preserved, no live 009 migration, new flag, permission or deployment operation. Base 4d26e10992f9e3c2c9ef780bc2d6a8a0b2db4b43.
- Production: No changes.
- Blockers: Actual Cloudflare Access admissions and live migration/permission changes require separate operational review and approval.
- Dependencies: Phase 06B configuration schema 005–008; Access identity verification; #363 handoff; 009 and independent CMS_TEAM_ACCESS_ENABLED gate.
- Next action: Confirm corrected Chromium and exact-head full CI; review staging ancestry and get explicit staging-only approval for backup/migration/flag and authorized synthetic identity tests. Do not grant real users or enable on production.
