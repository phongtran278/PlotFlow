# Checkpoint — 2026-12-26 CI Board Sync & PR Hygiene

- Recorded: 2026-12-26 (UTC)
- Scope: Docs-only board sync after merging PF-CI-005 (PR #370) and PF-CI-006 (PR #371), plus non-CMS PR hygiene audit. No application, workflow, staging, production, or database changes.

## Verified completions

- **PF-CI-005 (PR #370):** Merged into `main` at `07f57194`. Owner deleted GitHub environment `plotflow-state-api-rehearsal-deploy` (verified `HTTP 404 Not Found`); repo-level secrets verified free of `PLOTFLOW_REHEARSAL_*` entries. Status updated to `DONE`.
- **PF-CI-006 (PR #371):** Merged into `main` at `1cc853a9e2e430685b195f9b386bae1b8204941a`. Candidate CI (`51951257622`) and handoff CI (`51951257606`) passed; `release` job skipped. Status updated to `DONE`.

## Non-CMS PR hygiene (branches preserved)

- **Closed (7 superseded/stale PRs):** `#369` (PF-CI-004), `#355` (PF-CI-002), `#182` (early Green Paradise draft superseded by `#260–#281`), `#111` (masterplan architecture matching already in production), `#116`, `#115`, `#78` (stale drafts targeting defunct Nov 2025 branch `qa/project-workspace-boundary-20261125`).
- **Kept open (unmerged / reference value):**
  - `#228` (`feat/policy-original-poster-export-20261212` -> `release/direct-production-deploy`): `policyImageOriginals.js` is not yet in `main` or production.
  - `#141` (`feat/plotflow-en-vi` -> `release/direct-production-deploy`): unmerged EN/VI i18n draft (63 files).
  - `#79`, `#80`: historical private Azure state storage / legacy State API branch records (`fix/private-state-storage-guardrails-20261126`).
- **Untouched:** all CMS PRs (`#363, #360, #358, #357, #356, #354, #350, #345, #299`) belong to the separate CMS workstream.

## Protected refs unchanged

- `origin/main` before this docs PR: `1cc853a9e2e430685b195f9b386bae1b8204941a`
- `origin/qa/direct-staging-deploy`: `821e69d794bfd119184f51982dd7888684ddd0b5`
- `origin/fix/private-state-storage-guardrails-20261126`: `2aef5c2111cf8c76f48b207d86566fe0443d4b28`
- `origin/release/direct-production-deploy`: `9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9`
