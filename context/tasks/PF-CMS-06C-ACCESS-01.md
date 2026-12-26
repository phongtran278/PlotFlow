# PF-CMS-06C-ACCESS-01 — Tenant onboarding and scoped project access

- Status: IN_PROGRESS
- Updated: 2026-12-26
- Branch: task/PF-CMS-06C-ACCESS-01
- Source commit: 4d26e10992f9e3c2c9ef780bc2d6a8a0b2db4b43
- PR: Draft review pending
- Goal: Add independently gated staging-only team onboarding, scoped membership/project access, revocation and audit UI/API.
- Completed: Reconciled current staging source; Phase 06B merged and verified in prior rollout #361/#363; current staging includes unrelated layout fix #367. Read current architecture and repository protocol.
- Remaining: Design and implement migration 009, API, Admin UI and role-isolation tests; review current staging lineage and CI.
- Changed files: Task checkpoint only as of task start.
- Tests: Not run.
- Staging: Existing Phase 06B flag enabled, new module not deployed or migrated.
- Production: No changes authorized.
- Blockers: Actual Cloudflare Access admissions and live migration/permission changes require separate operational review and approval.
- Dependencies: Phase 06B configuration schema 005–008; Access identity verification; public-safe handoff #363.
- Next action: Implement invitation redemption bound to verified identity and email, scoped mutation functions, audit, UI and disposable PostgreSQL/browser tests. No production, Engine, live permissions or external emails.
