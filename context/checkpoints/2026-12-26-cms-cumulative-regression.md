# 2026-12-26 — CMS cumulative regression review

Review [#361](https://github.com/phongtran278/PlotFlow/pull/361); source 2a1643ad49f3d55e2db36e5c39e71d8b9d6b64fd; task [PF-CMS-06B-FIX-09](../tasks/PF-CMS-06B-FIX-09.md).

## Scoped changelog
- Combined the eight review rounds in one staging-targeted draft without merging.
- Archive invalidates affected landing page versions and logs unpublish; malformed PostgreSQL text and overflow versions rejected; original JSONB body limit preserved; localized validation messages.
- 63 local CMS and 4 gateway tests passed. First source real PostgreSQL and Chromium CI passed (run 51886663189); final candidate CI pending at this checkpoint.
- No deployment, no live migration, no permission changes. Remaining real Azure/staging verification requires separate approval.
