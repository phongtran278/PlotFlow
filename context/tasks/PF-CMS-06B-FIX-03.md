# PF-CMS-06B-FIX-03 — Validate WebP media uploads

- Status: VERIFY
- Updated: 2026-12-25T17:28:21.203Z
- Branch: task/PF-CMS-06B-FIX-03
- Source commit: ff58144e693a020b7dadd5f1693954655466bb21
- PR: https://github.com/phongtran278/PlotFlow/pull/351 (draft; staging target)
- Goal: Reject corrupt WebP before storage or DB write; preserve authorized valid uploads.
- Completed: Added pinned WebP decoder, lazy Worker WASM initialization, fail-closed validation, localized upload feedback, real-image and no-write regressions, browser rejection/retry fixture.
- Remaining: GitHub CI on final PR head; review and combine with PRs #349/#350; authorized staging acceptance and release review.
- Changed files: services/cms-api/src/{api.js,media.js,index.js,webp-decode.js}, services/cms-api/{package.json,package-lock.json,tests/media.test.mjs,tools/browser-smoke.mjs}, app/cms-admin/MediaLibrary.jsx
- Tests: 41/41 Node tests; Vite CMS build; Chromium synthetic browser smoke including rejection/retry; Wrangler local dry-run of Worker bundle; workerd local decoder fixture valid/corrupt/valid; all passed. Remote source content verified byte-for-byte. CI final head pending.
- Staging: Not deployed or tested live; base 2d1d4bfb96bb46fb2bbcabeea7b1d29aec1fcefa.
- Production: Not changed or verified.
- Blockers: Approval for integration/release and live acceptance pending; no live database access used.
- Dependencies: PRs #349/#350 still open, overlapping api.js and browser smoke edits need reconciliation; new exact dependency @jsquash/webp 1.5.0.
- Next action: Verify CI on PR #351, review integration with prior fixes, then request authorized staging acceptance; do not auto-merge or deploy.

## Reproduction and acceptance

A valid 16x8 lossy WebP reduced to a 10-byte VP8 header with corrected RIFF/chunk size passes the old framing inspection despite having no pixel payload. The revised authorized upload must return 422 invalid_webp with zero storage or row writes. Valid lossy, lossless and alpha WebP fixtures decode with matching dimensions. Decoder unavailable returns 503 without persisting. Existing role, storage quota, private/public visibility and checksum tests remain passing. Existing stored assets are not rescanned or deleted.
