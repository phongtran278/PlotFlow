# 2026-12-26 — Production State API credentialless release rehearsal

Recorded 2026-12-26T10:55:00.082Z (UTC). PR [#359](https://github.com/phongtran278/PlotFlow/pull/359) merged into main `2ea5a0584bb5220a767ce686788eb5129458bd50`. Manual **validate** dispatch [run 51937288123](https://github.com/phongtran278/PlotFlow/actions/runs/51937288123) on that exact main commit succeeded; production deploy job skipped. Source verification recorded `2aef5c2111cf8c76f48b207d86566fe0443d4b28`. No release mode requested, no cloud token/variables changed, no production publication or migration.

## Evidence

- GitHub: 47 source regression tests, 5 release guard tests, successful build, no-bundle dry-run byte equality and artifact upload.
- Artifact ID 17907604525, 172451 bytes, ZIP SHA-256 `74f318f28829c903a27f8d9c6e5092c2f167622d565937d215807a10950a1c03`. Downloaded from same run; seven manifest checksum entries verified independently, release guard verified real source/workflow identity and artifact configuration. Bundle SHA-256 `d36e7b0558cb7640cdabe43547bcc46dd411c5dff7b9f12c6e20f96d9b8dd58f`.
- Ran 14 local tests against exact compiled JavaScript (Node 24, synthetic signed JWT, in-memory Azure and injected PostgreSQL fixtures; no live credentials or network calls). Health, auth/audience, roles, read/save/reload, version conflict, conditional read, origin/payload, preview denial, PostgreSQL isolation/fail-closed path all passed. Reusable [example harness](../../docs/operations/examples/rehearse-state-api-bundle.test.mjs).
- Two independent negative artifact checks rejected wrong source and changed bundle; six synthetic shell-gate cases passed (all matching enables; five missing/mismatched/invalid conditions blocked). These did not run the production release job or set environment variables.
- `main`, production UI `9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9`, legacy API source `2aef5c2111cf8c76f48b207d86566fe0443d4b28` unchanged during rehearsal. Shared staging had independently advanced to `4d26e10992f9e3c2c9ef780bc2d6a8a0b2db4b43` at observation, so neither overwrite nor promote it.

## Reproduce offline

Download the artifact from the same successful validation run before expiry. Extract into a new temporary directory, verify archive digest and `sha256sum --check --strict SHA256SUMS` from that directory, then from a checkout of the reviewed main run `node tools/production-state-api/verify-release.mjs verify "$candidate" 2aef5c2111cf8c76f48b207d86566fe0443d4b28 2ea5a0584bb5220a767ce686788eb5129458bd50`. Run the example test with `PLOTFLOW_CANDIDATE_DIR="$candidate" node --test docs/operations/examples/rehearse-state-api-bundle.test.mjs` after reviewing its contents. This executes the prebuilt Worker module in Node with exclusively synthetic fixtures; it is not a live Cloudflare Worker nor a real database integration or rollback test.

## Remaining gates

Independently verify isolated candidate staging target, real auth/storage/rollback using synthetic data, actual runtime bindings and least-privilege credentials; obtain specific production cutover approval. Do not promote shared staging, merge legacy source PR #355, set enabling flags or disable native builds on the basis of offline checks.
