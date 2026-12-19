# Archived checkpoint — PlotFlow Context Foundation
Record date: 2026-12-19 (Asia/Saigon). Scope: public-safe Context Foundation; no application changes or deployment requested in this docs task.

## Verified GitHub baseline
| Ref | SHA | Observed state |
| --- | --- | --- |
| main | dd423f497b9146025e4b8bf34ab6ee9a7a3dcf3e | Default review branch |
| qa/direct-staging-deploy | 0f3243a6a0ab9676523c87f03a807e0a1d83efaf | Latest audited staging source; Detail pan fix |
| release/direct-production-deploy | 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9 | Latest audited production source; isolated Detail/Overview drafts and save notifications |

Comparison at audit: staging 234 unique commits ahead of production, 1 behind; common ancestor 6a237ec3882b940faa11ab866eab906e3c0b347d. This is a dated Git ancestry comparison, not a count of production-ready features. Do not bulk merge.

## CI and live state
- [Staging run 50435333307](https://github.com/phongtran278/PlotFlow/actions/runs/50435333307): completed failure; deploy-staging job failed at "Verify deployed staging homepage and executable entry bundle". Do not infer actual deployed revision from this failure. Diagnosis and live recheck pending.
- [Production run 50436604083](https://github.com/phongtran278/PlotFlow/actions/runs/50436604083): completed success; deploy-production job succeeded. No independent live browser/endpoint verification performed in this documentation-only audit.
- No fresh build, browser tests, state/API/database checks or runtime verification executed here. Prior PR descriptions report historical tests but are not a new test pass.

## Workstreams
- Production recent save-scope change: documented behavior in docs/operations/DESIGN_MANUAL_SAVE_STAGING.md on production; actual runtime acceptance must be separately verified. PR #316–319 describe concurrent save changes/backports.
- Staging road-width pilot PR #321, CMS media fix PR #320 and prior CMS work are not production approval. Check precise scope, dataset coverage, and current CI/live behavior before further work.
- Existing staging runbook: docs/handoff/ENVIRONMENT_PARITY.md on staging, with dated baseline and desired release gates. Inspect latest workflow before any release.

## Next actions (proposed, not automatically authorized)
1. Review this docs-only PR on main; after approval, read context from main even when working on deployment refs.
2. Recheck branch heads and CI, investigate staging verification failure using sanitized evidence, then verify actual release marker and UI in authorized staging.
3. Reconcile production lineage into staging deliberately, preserving CMS isolation and approved production behavior. Evaluate CI and feature-specific acceptance before any release.
4. Re-read relevant docs and record a new checkpoint for the next approved task.

Context files are public and intentionally exclude private inventories, client details, secrets and chat history. Git is the source of engineering handoff; deployment facts require live verification.
