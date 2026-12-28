# Design System refactor — 2026-12-28

## 2026-12-28 — Design System refactor (staging only)

Recorded 2026-12-28T02:55:01Z. [Dated checkpoint](checkpoints/2026-12-28-design-system-refactor.md).

- [#377](https://github.com/phongtran278/PlotFlow/pull/377): exact staging release c39b55d91b50234da0347c19c8b48446f367cec4 deployed (run 52211860877), independent Chrome test confirmed that both project Detail editors match five viewport widths; production job skipped.
- [#378](https://github.com/phongtran278/PlotFlow/pull/378): one shared project scope composition, local source tests 2/2 and regression CI 52212098907 passed; merged at 3588831c196f79d4b8f727d76cf56c8f7d632d40. Post-merge staging run 52212728030 and live acceptance pending at record time.
- [#379](https://github.com/phongtran278/PlotFlow/pull/379): canonical grid token contract candidate 5b8fbb9a6422331e6b2f8b08b8028b5ee5aeb788, local 3/3 pass, source-equivalent geometry. Fresh CI 52212794652 on latest staging base pending.
- Next: confirm #378 staging release and scope controls without writing data; only then integrate #379 if fresh CI passes and base is unchanged. Verify real breakpoints and full component behavior on staging before template/CMS integration. No production or database rollout in this workstream.

## Scope and evidence
The desktop baseline originally had equal 12-column outer grids but Green Paradise's Detail dock began 24 CSS px earlier. The project-specific track rule was removed; live measurements at identical widths verified matching geometry (including visible dock). Narrow modes with hidden dock were compared on the visible shell and canvas. Cross-OS, all interaction states and full Component coverage remain unverified. Staging UI source changes did not alter database, real access grants or cloud configuration; no production dispatch. The component and token PRs must remain staged until their own acceptance gates pass.
