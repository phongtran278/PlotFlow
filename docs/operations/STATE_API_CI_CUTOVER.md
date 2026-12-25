# Production State API: credentialless CI candidate and cutover gates

Date: 2026-12-26 (VN). Review only. The name of the production-bound API is historical: the production UI at [9c1808c](https://github.com/phongtran278/PlotFlow/blob/9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9/app/wrangler.production.jsonc) binds to `plotflow-state-api-staging`; the isolated staging API is a distinct Worker. Do not swap targets or reuse staging database credentials.

## Implemented in this review PR

- Existing State API CI still runs npm dependency installation and the complete service tests. For PRs targeting the established legacy State API source branch, the same job checks the exact reviewed config blob, bundles using the pinned Wrangler version already used by staging, and publishes a short-lived checksummed validation artifact. No deploy environment, Cloudflare/Azure secret, or publish command is used: `wrangler deploy --dry-run` only compiles.
- The gate rejects all changes from the reviewed config at [2aef5c2](https://github.com/phongtran278/PlotFlow/tree/2aef5c2111cf8c76f48b207d86566fe0443d4b28/services/state-api), including storage bindings, migrations, target and runtime protections. Changing config requires a separate explicit review. The tests exercise rejected target, binding, preview guard, migration and variable changes.
- The artifact identifies PR head, base and actual checked-out merge commit. It is for verification only, not automatically deployable or approved for release. The source and production branch remain untouched by creation of this PR.
- **Do not merge this PR into the connected legacy branch without production-impact approval**: the existing provider Git integration can build that branch. PR validation itself cannot publish.

## Remaining cutover (separate scoped approval)

1. Verify live source, native build recipe/tool version, target name, production UI binding, runtime secrets (presence only), data bindings, version and settings with authorized access. Record sensitive operational evidence only in the appropriate private system. Reconcile any differences between config and actual dashboard before approving a release.
2. Exercise API auth, read/save/reload, stale writes, concurrent conflicts, role boundaries and rollback using synthetic isolated staging fixtures; preserve current isolation and existing production storage. Confirm backup/restore with authorized evidence. Do not migrate real state during CI.
3. Design protected production release from an immutable, explicitly approved candidate SHA. Confirm environment branch restrictions and human approval, least-privilege credentials, exact config/target allowlist, artifact integrity, and serialized releases. No automatic rollout from an unrelated PR. Verify that the published bundle matches the tested bundle at the approved commit, accounting for any bundler behavior; do not blindly use an unverified no-bundle flag.
4. Establish a safe maintenance/cutover window, suspend the native production build only when the alternative is reviewed and ready, prevent simultaneous deployers, and release under explicit owner approval. Verify the running version and authenticated read/save acceptance. Roll back using the recorded prior Worker version and native build route if needed, not by rolling back or overwriting production data.

This task does not change any cloud runtime settings, application source, database schema, data or billing. A successful dry-run does not validate live bindings or authenticated functionality.
