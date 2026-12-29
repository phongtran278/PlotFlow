# PlotFlow — CMS high-rise staging QA

Recorded 2026-12-29 (UTC). This immutable record reflects the state at review, not a live status feed.

## 2026-12-29 — CMS high-rise blueprint and floorplan staging QA

Observed staging `29689c3fb0a640bb3b93bcf22e9e7669b2fb9316`, main `4bfdbc6bdcc1b6b1fc4296f3f908f57584d8438f`, production `9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9`. [Staging deploy 52495770167](https://github.com/phongtran278/PlotFlow/actions/runs/52495770167) succeeded; production job skipped. PRs [#405](https://github.com/phongtran278/PlotFlow/pull/405), [#407](https://github.com/phongtran278/PlotFlow/pull/407), [#410](https://github.com/phongtran278/PlotFlow/pull/410) and [#412](https://github.com/phongtran278/PlotFlow/pull/412) merged into staging. The #412 activation comment records migrations 011/012 and staging flag activation; no live inventory or plan write was claimed there.

Independent live staging UI QA: created a separate synthetic high-rise project from the starter blueprint (10 fields, 3 views, 2 plan declarations). Saved a hierarchy-label change from v1 to v2 and confirmed both private Overview and Detail read the updated label after reload. Saved inventory version 0 and plan designer were available. No actual inventory or image uploaded in that check; live persistence of these still needs synthetic acceptance. The legacy engine remains separate, as do vector processing and artwork export.

[PF-CMS-PLAN-DRAG-01 / PR #414](https://github.com/phongtran278/PlotFlow/pull/414) is a separate staging candidate (source `72c4d90b5ab2a35f941d838fb0eab224f42a7c2e`; checkpoint `e747cee6389920574da46c346d733c6d0726bb92`). Added direct marker drag with bounded normalized coordinates, cancellation, click-to-Detail preservation and explicit versioned save; no schema/API changes. Local geometry/adapter tests 8/8 PASS; [CMS CI 52499888149](https://github.com/phongtran278/PlotFlow/actions/runs/52499888149) PASS, including browser fixture, PostgreSQL and gateway checks. [Full regression 52499888129](https://github.com/phongtran278/PlotFlow/actions/runs/52499888129) was in progress at recording; check exact PR head before merge. No production change. Next: complete all checks, then staging-only review/rollout and synthetic live CSV/image persistence acceptance before extending design/export.

