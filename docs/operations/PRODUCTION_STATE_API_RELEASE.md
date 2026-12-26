# Production State API — protected release proposal

Date: 2026-12-26. Review/credentialless validation only; a merge of this workflow adds a manual entry point, not an approved production release. Do not dispatch release mode or set enabling variables until a separately approved cutover.

## Source and target

The current canonical State API source is `fix/private-state-storage-guardrails-20261126` (reviewed head `2aef5c2111cf8c76f48b207d86566fe0443d4b28`). Production UI binds to `plotflow-state-api-staging` (legacy name); not the independent staging Worker. Existing source PR [#355](https://github.com/phongtran278/PlotFlow/pull/355) validated a dry-run only. Do not merge it into its provider-connected source branch or disable the established native production build on the basis of this proposal.

## Release workflow

- Review PRs run only the no-credentials candidate job using the exact reviewed source SHA. Manual runs on main require the full exact current source SHA and default to validate mode. No push event or automatic publish.
- Test source, verify exact original Worker configuration, compile using Wrangler 4.102.0, require a single executable module and prove prebuilt no-bundle dry-run preserves its bytes. Save an artifact from the same successful run with the reviewed config, source/workflow SHA and integrity manifest. The only config difference in the artifact is the entry-point path; storage bindings, access, secrets-preservation and migrations are not edited.
- Release job is reachable only by a deliberate main-branch workflow dispatch with mode release, requires a dedicated environment, and fails closed unless all explicitly gated variables match the exact source SHA. Recheck current source and verify the downloaded run artifact before allowing cloud credentials. No UI/CMS release, data migration or secret creation from the workflow.

## Dedicated environment — configuration prerequisites

Create a new environment named `plotflow-production-state-api-deploy` restricted to main with required owner review and no bypass where supported. Do not widen the existing UI release environment. Keep it unarmed: no release token, account variable or enabling flags until explicit approval. The owner must independently verify that review protection is active; environment existence alone is insufficient.

After authorized staging acceptance against the exact candidate, live binding/config comparison, backup/restore and rollback plan, establish a dedicated least-privilege Cloudflare deployment credential limited to the intended account and target as supported. Set only the environment's `PLOTFLOW_STATE_API_DEPLOY_TOKEN` secret and `PLOTFLOW_STATE_API_ACCOUNT_ID` variable, never in public Git or logs. Check privilege scope separately. Set `PLOTFLOW_STATE_API_APPROVED_SHA` and `PLOTFLOW_STATE_API_STAGING_ACCEPTED_SHA` to the exact accepted source SHA. The final two switches `PLOTFLOW_STATE_API_NATIVE_BUILDS_DISABLED=1` and `PLOTFLOW_STATE_API_RELEASE_ENABLED=1` attest a separately approved cutover; never set them just to pass CI. Record rollback Worker version and native build settings privately, ensure no concurrent deployers and verify approved runtime behavior after dispatch. Remove/disable release enablement when finished; roll back application version if needed, not production data.

The current task does not authorize native build changes, production publication, credential creation, data copy/migration or spending. No-bundle dry-run is an offline compatibility check, not proof of authenticated live behavior.
