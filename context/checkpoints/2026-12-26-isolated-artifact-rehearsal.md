# 2026-12-26 — Isolated State API rehearsal

- Main reviewed: 2ea5a0584bb5220a767ce686788eb5129458bd50 (PR #359).
- Candidate: run [51937288123](https://github.com/phongtran278/PlotFlow/actions/runs/51937288123), artifact 17907604525; pinned bundle SHA256 d36e7b0558cb7640cdabe43547bcc46dd411c5dff7b9f12c6e20f96d9b8dd58f.
- Offline acceptance evidence: draft [PR #369](https://github.com/phongtran278/PlotFlow/pull/369).
- Separate rehearsal Worker created with template code, no Git connection, no bindings or runtime secrets. Existing release and staging targets not edited.
- Proposed workflow downloads rather than rebuilds; validates checksums and generates standalone config with state access explicitly disabled. Live smoke tests pending.
- Next: finish credentialless workflow checks; explicitly approve isolated Worker-only token/environment; run protected deployment and smoke checks, then disarm and verify production remains unchanged.
