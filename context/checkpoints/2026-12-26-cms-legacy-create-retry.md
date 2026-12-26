# Legacy CMS create retry — 2026-12-26

Source 42ee2054d0c047551de068f65f2d96d4443a0be4, [PR #358](https://github.com/phongtran278/PlotFlow/pull/358). Transactional receipts scoped to actor and record type protect keyed Blog, Landing and Project Registry creates. Migration 007 proposed, no live changes. 57 local tests, Vite, Chromium lost-response fixture, and embedded PostgreSQL sequential replay/rollback checks passed; actual concurrent PostgreSQL CI and staging acceptance pending. Media and other mutation retries separately scoped. See [task](../tasks/PF-CMS-06B-FIX-07.md).
