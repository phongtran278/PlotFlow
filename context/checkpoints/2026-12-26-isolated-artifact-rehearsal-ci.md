# 2026-12-26 — Isolated rehearsal CI milestone

- Draft PR [#370](https://github.com/phongtran278/PlotFlow/pull/370), workflow source 426e778c0f5150e7bedf3f1a1f4c5d2294fccec0.
- [GitHub Actions 51938733199](https://github.com/phongtran278/PlotFlow/actions/runs/51938733199): downloaded exact artifact from earlier successful run, full checksum and manifest verification, pinned bundle, separate config and no-bundle dry-run byte comparison passed. Deploy job skipped without credentials.
- Handoff CI [51938747339](https://github.com/phongtran278/PlotFlow/actions/runs/51938747339) passed.
- Separate environment permits only task/PF-CI-005; zero secrets/variables and no armed deployment. Cloudflare Worker still template only; no real binding or native Git build connection. No production or shared staging modifications; Git refs unchanged.
- Next: explicit owner approval for test Worker-scoped credential, then isolated live deployment and five smoke tests. Disarm after test. No production authorization.
