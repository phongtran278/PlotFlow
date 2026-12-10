# PlotFlow — Project State Snapshot

> Snapshot date: 2026-12-10 (Asia/Ho_Chi_Minh). This is a point-in-time record, not a live status feed. Recheck GitHub and deployment providers before acting.

## Repository

- Repository: `phongtran278/PlotFlow`
- Default branch: `main`
- Visibility observed: public
- Branch/release conventions documented in root `README.md`: `main` for PR-reviewed integration, `qa/direct-staging-deploy` for staging UI, `release/direct-production-deploy` for production UI.
- The root README says production deploy is triggered by a push to the production release branch.

## Recent merged PRs verified on 2026-12-10

The following PR search results showed these as merged:

- #210 — Update the Detail base price label. The requested label is `GIÁ CHƯA VAT VÀ KPBT`; PR description says source price, sheet headers, and other rows remain unchanged.
- #209 — Restore the fifth price on exclusive Detail posters; PR description reports 140 automated tests, production-mode build, and desktop/mobile Chromium checks.
- #208 — Separate expired sessions from denied workspace access; return to the original protected page after re-authentication. The PR description notes the production Cloudflare session duration was separately changed to 72 hours.
- #207 — Restore Overview camera after visiting Detail; PR description reports unit tests/build and Chromium route-round-trip checks.
- #206 — Correct KPBT in the Detail poster price note; PR description reports 136/136 local app tests.
- #205 — Show VOS tags on Saigon Park exclusive Overview cards, including PNG and vector PDF exports.
- #204 — Set default white logo and Hot Deal badge for Saigon Park exclusive posters; add Về ở sớm when the ĐẶC ĐIỂM field contains VOS.
- #203 — Support the Saigon Park exclusive sales workbook.

PR descriptions are not independent proof of current production behavior. Confirm release branch commit and Cloudflare deployment before describing any of these as live in production.

## Open project work observed

- PR #182, draft/open: “Add scoped Green Paradise inventory architecture and staging preview.”
  - Describes shared PlotFlow navigation, Overview, Detail, CSS and inventory tabs.
  - Project structure: Vịnh Ngọc and Vịnh Tiên; each has Riêng, Chung, VIP.
  - Describes shared sales core with project/bay/inventory scoping.
  - Its PR description says staging preview and CI checks were performed, while production deployment was skipped.
  - Treat as unfinished until the live PR, checks, comments, branch diff, and staging URL are re-verified.
  - Do not assume Cần Giờ is production-ready or connected to cloud persistence/artwork export; PR description explicitly scoped those as later work.

## Recent product changes / context

- Saigon Park exclusive poster import was updated to read the sales workbook header below title rows and keep Overview pricing separate from Detail payment plans.
- Default exclusive artwork rules: white logo and Hot Deal badge; VOS badge when the source's ĐẶC ĐIỂM indicates VOS; per-unit artwork choices take precedence.
- VOS badge was added to eligible exclusive Overview cards and exports.
- Detail poster price display was updated to restore the fifth price and then rename the first base-price label.
- Detail price note abbreviation corrected to KPBT.
- Overview camera position/focused lot restoration after Detail navigation was addressed.
- Expired sessions now have a distinct sign-in path returning to the original protected page.

## Known historical product constraints to keep checking

- Dense Overview arrangements need flexible layout modes; avoid rigid layouts that become cluttered with many lots.
- Auto Arrange connectors must remain attached to cards, cover all eligible units, avoid protected annotations and overlaps, and expose unresolved conflicts.
- Cross-device behavior matters (Windows/macOS/mobile); test relevant surfaces before release.
- Export performance and output fidelity matter; verify PNG/PDF, not only preview.
- Shared cloud persistence, concurrent edits, and conflict handling are critical. Confirm State API health and authorization before making persistence changes.
- Language UI should be consistent; inventory data remains in Vietnamese.

## Deployment status

Not verified in this snapshot. Do not infer current production version from PR merge state. Before a release:
1. Inspect `release/direct-production-deploy` HEAD.
2. Inspect relevant workflow run and deployment outcome.
3. Verify production URL and version marker/behavior.
4. Verify State API and authentication separately if the change touches them.

## Known limitations of this snapshot

- The GitHub connector's recent commit search returned older commit history than the PR search results; do not use that commit list as the latest HEAD.
- Exact current branch SHAs, CI run status, production deployment ID, staging deployment ID, Cloudflare configuration, database state, and live sheet contents were not verified while writing this snapshot.
- Treat all statuses above as leads for verification, not permission to deploy.
