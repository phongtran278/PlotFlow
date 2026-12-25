# PF-CI-002 — Production State API validation candidate

- Status: VERIFY
- Updated: 2026-12-25T17:32:47.716Z
- Branch: task/PF-CI-002
- Source commit: 2aef5c2111cf8c76f48b207d86566fe0443d4b28
- PR: Review branch; PR metadata is authoritative.
- Goal: Prepare and verify GitHub Actions as the production State API build owner without publishing a Worker, changing data, credentials, or the currently established production release route.
- Completed: Verified public binding in production UI at 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9, and canonical API source/config at 2aef5c2111cf8c76f48b207d86566fe0443d4b28. Extended the existing State API CI, reusing its tests, and added a credentialless Wrangler dry-run with an exact reviewed configuration gate and checksummed validation artifact.
- Remaining: Confirm actual GitHub PR CI/validation artifact; compare runtime configuration to authorized dashboard; verify protected GitHub release environment, least-privilege deployment credentials, independent staging rehearsal with fixtures and rollback; obtain specific production cutover approval.
- Changed files: .github/workflows/state-api-ci.yml, services/state-api/tools/verify-production-release-config.mjs, services/state-api/tests/production-release-config.test.mjs, docs/operations/STATE_API_CI_CUTOVER.md, context/tasks/PF-CI-002.md.
- Tests: Four local Node guard tests passed; YAML parsed and exact reviewed config accepted. Existing full service tests and credentialless bundle compile must pass on GitHub; not yet confirmed.
- Staging: No application or runtime change. Existing independent staging workflow remains unchanged.
- Production: Existing public release UI uses legacy-named State API; no deployment or branch promotion from this PR. Keep established native production build until a validated alternative and approval.
- Blockers: This PR deliberately has no production release job, live credentials or cloud access. Actual production release requires independently verified config, protected environment, approved candidate SHA, staging acceptance and explicit owner approval. Merging into the connected legacy source branch can cause a native provider build; do not merge until reviewed production impact is approved.
- Dependencies: Existing State API CI and public sources, pinned Wrangler version aligned with the existing staging workflow, authorized provider review.
- Next action: Review CI run and artifact on this PR. Do not merge into the legacy connected branch, dispatch deployment, or turn off its native production build without the explicit cutover decision.

Related [PF-CI-001 / PR #352](https://github.com/phongtran278/PlotFlow/pull/352). See [safe cutover plan](../../docs/operations/STATE_API_CI_CUTOVER.md).
