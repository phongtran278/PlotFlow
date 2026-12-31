# CMS reliability — 2026-12-26 (Asia/Saigon)

Scope: staging review branch only, based on `qa/direct-staging-deploy` at
`2d1d4bfb96bb46fb2bbcabeea7b1d29aec1fcefa`. Candidate
`fix/cms-save-reliability-20261226`. No merge, deployment, database migration,
permissions, secrets, Engine, or production changes in this session.

## Changes
- Configuration Studio acknowledges successful mutations before fetching history;
  a failed history GET leaves the saved version intact and offers retry. Creation
  uses the returned team/project instead of treating a subsequent list failure as
  a failed creation. Blog and Landing also isolate history refresh; Project Registry
  updates the local list from the acknowledged response.
- Shared UTF-8 JSON size helper preserves the existing 32 KiB request limit.
  Configuration, Landing and Blog check the request size before sending; backend
  validates the same budget. No database limit increase.
- Shell prevents navigation during in-flight editor operations; the dirty state
  remains guarded. Dashboard no longer shows zero/connected when the initial blog
  list has not loaded.
- Configuration capability checks fail closed independently: if they throw,
  independently authorized legacy CMS users can still open /admin and /me;
  configuration requests return a safe 503. Tenant-only users cannot acquire
  editorial access from this fallback.
- Regression coverage in configuration API tests and browser fixture.

## Evidence
- Local CMS unit suite: 41 passed / 0 failed.
- Isolated Vite Admin build: passed.
- Chromium fixture: passed with synthetic data, including one delayed PATCH with
  navigation disabled, successful save despite a 503 history GET, history retry,
  F5, bilingual/mobile checks and tenant-only scope.
- Full PostgreSQL integration suite, GitHub Actions on this candidate, authenticated
  staging and cross-platform macOS/Windows acceptance: not verified locally.
- Staging and production refs / live database were not modified.

## Next
Review candidate PR and CI before any staging merge. Confirm authenticated staging
acceptance before enabling Phase 06B. Remaining work: conflict rebase/recovery,
idempotency for unknown write outcomes, real image decoding, pagination and
accurate totals, constraint-specific errors, form-level schema constraints,
and independent CMS release gate. Existing feature rollouts remain separate.
