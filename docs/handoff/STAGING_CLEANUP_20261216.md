# Staging repository cleanup audit / Kiểm kê 183 commit

- Frozen staging: `159625d0c45554cf016687ebc62c9ad552924ab2`; production: `a0ddac027fd9f54400bffeb7ec4e90c3238af5b3`.
- [Read-only full-tree inventory](https://github.com/phongtran278/PlotFlow/actions/runs/49813924981), job 153478072221. Checkout without LFS smudge, full Git history, no deployment or data writes. JSON artifact retained 14 days. The original 183 commit index is preserved below.
- 183/183 commits enumerated; 1,347 net changed paths; 8,358 tracked paths; 455 textual files scanned; zero large textual paths skipped under the scanner's size limit. GitHub compare alone truncates files at 300.
- Application 121, API/data 9, CI/docs 5, merge history 29, mixed 9, tests/tooling 10. Eleven commits no longer touch paths with net differences at the frozen snapshot. This is a path-level observation, not proof that individual code changes are obsolete. Retain history and merge ancestry; never rewrite staging or production.
- 1,145 new VGP masterplan paths match the six declared tile levels (1,141 tile coordinates) plus manifest and three frames. Seven duplicate blob groups are map tiles; identical bytes at different coordinates are intentional addressing, not candidates for deletion. Do not delete one tile merely because another has the same data.
- 24 tracked paths match ignore rules, including four fonts, three frame headers and masterplan generated assets; keep them pending clean-build and dependency proof. The current build/test pipeline depends on prepared artwork. No scratch/backup filename candidates were detected.
- No unreferenced source candidate introduced in the 183-commit range was detected by the conservative static scan. Two **pre-existing** source candidates were flagged: FocusDeck and overviewV2Migration. They are outside the net changed paths; safe removal only after exact reference/selector review. Runtime data, routes, storage keys and API configuration are not edited.
- Heuristics are conservative: static file/identifier/selector references, named exports, docs, tests and loaders were scanned; asset names may be computed at runtime, and static analysis cannot prove every behavioral path. Keep uncertain files and active legacy CSS. Do not remove dependencies or media based on names or history alone.


## Confirmed deletion batch

[Exact reference verification](https://github.com/phongtran278/PlotFlow/actions/runs/49814226956), job 153479101540, succeeded before editing. No dynamic glob/module loader exists in the app/src, app/site or app/workers scan. 

| File | Decision / evidence |
|---|---|
| `app/src/components/FocusDeck.jsx` | DELETE: retired Pomodoro, audio and Spotify tool. Its component/filename occurs only in its own file. No live route or mounted component found. |
| `app/src/components/FocusDeckPosition.css` | DELETE: only imported by the retired FocusDeck. It contributes 14 unreachable !important occurrences. |
| `app/src/product/overviewV2Migration.js` | DELETE: no importer anywhere in the frozen tree; main.jsx explicitly says the historical anchor reset is not run at boot. Prevents accidental reuse of a destructive reset. |
| `useStageUtilityTarget.js`, StageUtility CSS | KEEP: PerformanceFeedback uses the shared utility hook. |
| global CSS references to focus/zen selectors | KEEP: multiple active stylesheets have selectors; not removing grouped rules or changing existing UI CSS in this batch. |
| anchor layout and migration storage keys | KEEP: active OverviewAnchorRuntime, CloudSaveStatus, ProjectCloudScope, State API design-storage and browser fixture use them. No storage read/write or DB migration is introduced. |

The CSS debt test ceiling is reduced from 1,988 to 1974 for the deleted file, not relaxed. All deployable code changes are deletions of the three confirmed unreachable files; no active behavior is changed. Full CI and live verification remain separate acceptance gates.

## Commit-by-commit audit index

The fraction is paths still in the final net diff / paths touched by the commit (first parent for merges); it does not assert that those exact lines survived. `HISTORY_ONLY` means none of the paths has a net difference relative to production. All merge commits remain historical evidence. Current-tree deletion decisions are separate from commit history.

| # | Commit | Category | Decision | Net/touched | Subject |
|---:|---|---|---|---|---|
| 1 | `15e9612505` | docs-ci | KEEP current behavior / inspect tree | 1/1 | Rehearse staging uploads from verified GitHub builds |
| 2 | `9d6fd9efe0` | docs-ci | KEEP current behavior / inspect tree | 1/1 | Deploy verified bundles to the staging UI Worker |
| 3 | `ae5dacba7c` | merge-history | HISTORY_ONLY (KEEP history) | 0/5 | Stage verified masterplan architecture matching |
| 4 | `631caa5ea1` | merge-history | KEEP ancestry | 4/4 | Stage the automatic Detail lot illustration |
| 5 | `26294295d9` | merge-history | KEEP ancestry | 3/3 | Stage 1000 percent zoom and centered lot pins |
| 6 | `7ba7b39e52` | merge-history | KEEP ancestry | 2/2 | Stage double-size automatic lot pins |
| 7 | `a2fd7b00c3` | merge-history | KEEP ancestry | 2/2 | Stage per-lot automatic reset preview |
| 8 | `2e5fb17519` | application | KEEP current behavior / inspect tree | 1/1 | Stage resilient automatic reset preview |
| 9 | `008cac0770` | application | KEEP current behavior / inspect tree | 2/3 | Stage the compact floorplan editor toolbar |
| 10 | `56302f4f85` | merge-history | KEEP ancestry | 8/8 | Stage inline Google Sheet and selective Detail exports |
| 11 | `1cc634a259` | merge-history | KEEP ancestry | 5/5 | Stage explicit Detail workspace selection |
| 12 | `81f5eca578` | application | KEEP current behavior / inspect tree | 2/3 | Stage cloud save diagnostics and recovery regression tests |
| 13 | `5bf8d1730c` | api-data | KEEP current behavior / inspect tree | 10/10 | Route staging cloud requests through its Access-protected origin |
| 14 | `5b2fc1f1dc` | api-data | KEEP current behavior / inspect tree | 8/11 | Add authenticated artwork reviews and contribution badges |
| 15 | `5a7484a206` | application | KEEP current behavior / inspect tree | 3/4 | Fix Detail poster navigator and toolbar alignment |
| 16 | `f0894e5285` | application | KEEP current behavior / inspect tree | 3/5 | Reconcile cloud design edits by unit and section |
| 17 | `d8766676d8` | application | HISTORY_ONLY (KEEP history) | 0/2 | Clarify cloud save conflicts in everyday language |
| 18 | `e1a6dec7dd` | api-data | KEEP current behavior / inspect tree | 9/12 | Integrate confirmed unit profiles and protected artwork reviews |
| 19 | `bc6d47dd1d` | application | KEEP current behavior / inspect tree | 2/3 | Render the saved house image before capturing a PNG |
| 20 | `321922763a` | application | KEEP current behavior / inspect tree | 4/8 | Show active collaborators per unit in PlotFlow staging |
| 21 | `c571904758` | application | KEEP current behavior / inspect tree | 2/5 | Reconcile Vinhomes Saigon Park design changes by unit |
| 22 | `03b15a9365` | application | KEEP current behavior / inspect tree | 2/3 | Send staging unit edits without overwriting the project |
| 23 | `bdc7b28b03` | application | KEEP current behavior / inspect tree | 2/4 | Prevent blank profiles and keep collaboration active across tabs |
| 24 | `896e94284f` | application | KEEP current behavior / inspect tree | 4/9 | Show live collaborator cursors and keep the current unit on reload |
| 25 | `7ef8c6e96d` | application | KEEP current behavior / inspect tree | 3/8 | Resume staging cloud sync while retaining conflicting drafts |
| 26 | `b13d1a9080` | application | KEEP current behavior / inspect tree | 2/3 | Keep staging amenity selection in sync when two editors disagree |
| 27 | `45d82c0ed9` | application | KEEP current behavior / inspect tree | 3/8 | Show collaborators and the controls they are using in Detail |
| 28 | `571c99938a` | application | KEEP current behavior / inspect tree | 1/4 | Keep collaborator avatars and remote cursors visible across Detail and pickers |
| 29 | `32d81e6c4a` | application | KEEP current behavior / inspect tree | 2/7 | Keep the presence popover and live pointers visible across Detail tools |
| 30 | `e33695a2ff` | application | HISTORY_ONLY (KEEP history) | 0/2 | Keep remote cursors visible while collaborators pause their mouse |
| 31 | `b7dbdb38e6` | application | HISTORY_ONLY (KEEP history) | 0/5 | Keep the last collaborator position visible until the artwork closes |
| 32 | `133ed23d4c` | application | KEEP current behavior / inspect tree | 1/4 | Keep crop, lot highlight, and pin aligned through cloud updates |
| 33 | `5d5fd49148` | application | KEEP current behavior / inspect tree | 1/2 | Release safe Overview unit labels to staging (#140) |
| 34 | `10de700618` | mixed | KEEP current behavior / inspect tree | 1/1 | Route staging Vinhomes Saigon Park to its isolated State API |
| 35 | `7238ab9a79` | application | KEEP current behavior / inspect tree | 24/58 | Deploy PlotFlow’s EN/VI interface to staging |
| 36 | `2a54b29c5e` | tests-tooling | KEEP current behavior / inspect tree | 1/1 | Test staging navigation in Vietnamese and the default locale in English |
| 37 | `aff1e10ef7` | tests-tooling | HISTORY_ONLY (KEEP history) | 0/1 | Allow localized floorplan dependencies in isolated raster QA |
| 38 | `ea7eeae2fb` | application | KEEP current behavior / inspect tree | 7/8 | Preserve headline styling and Vietnamese artwork in both locales |
| 39 | `4dba754e09` | api-data | KEEP current behavior / inspect tree | 26/31 | Add personal accounts, project membership, and saved artwork versions on staging |
| 40 | `b9b1fe125d` | application | HISTORY_ONLY (KEEP history) | 0/1 | Keep version preview links scoped to the active project |
| 41 | `6362ead654` | docs-ci | KEEP current behavior / inspect tree | 1/1 | Keep account feature retries coupled to the isolated State API deployment |
| 42 | `421d93f048` | api-data | KEEP current behavior / inspect tree | 9/16 | Share artwork PNGs and approved Sales releases on staging |
| 43 | `6ed2b84fcb` | application | KEEP current behavior / inspect tree | 11/24 | Fix PlotFlow navigation and workspace controls after UX audit (#142) |
| 44 | `25a3b9de29` | application | KEEP current behavior / inspect tree | 2/2 | Keep Detail actions below the workspace navigation |
| 45 | `d78db5536f` | application | KEEP current behavior / inspect tree | 4/11 | Keep Detail toolbars and asset panels clear of navigation (#143) |
| 46 | `c6200e1b4d` | application | KEEP current behavior / inspect tree | 4/7 | Preview Detail layouts for one to six prices |
| 47 | `c46c4f2d38` | application | KEEP current behavior / inspect tree | 2/2 | Refine the Detail price layouts and compact lot types |
| 48 | `bcd396e3bb` | application | KEEP current behavior / inspect tree | 2/2 | Restore original multi-price layouts and adjust the single-price artwork |
| 49 | `fdde896a9d` | application | KEEP current behavior / inspect tree | 1/1 | Enlarge and center the single Detail price |
| 50 | `3a8ec9af46` | application | KEEP current behavior / inspect tree | 2/2 | Match three and four Detail prices to the original stack |
| 51 | `af6c2038fa` | application | KEEP current behavior / inspect tree | 1/1 | Match compact lot type to the Detail typography |
| 52 | `193d015f50` | application | KEEP current behavior / inspect tree | 2/6 | Redesign PlotFlow account settings for desktop and mobile (#144) |
| 53 | `8443dd389f` | application | KEEP current behavior / inspect tree | 1/1 | Evenly space the Detail specification rows |
| 54 | `7ced35b935` | application | KEEP current behavior / inspect tree | 8/12 | Simplify Detail controls and separate sales policies by handover (#145) |
| 55 | `1ecff22c23` | application | KEEP current behavior / inspect tree | 4/6 | Keep the Detail unit review bar clear of the policy panel (#146) |
| 56 | `4b140e8324` | application | KEEP current behavior / inspect tree | 9/20 | Streamline Detail controls and fix sales policy uploads (#147) |
| 57 | `650cd0a590` | application | KEEP current behavior / inspect tree | 1/3 | Keep the 3D pin placement hint inside the Detail toolbar (#148) |
| 58 | `a6862623b3` | application | KEEP current behavior / inspect tree | 9/22 | Unify viewport controls and polish Detail and Overview artwork (#149) |
| 59 | `7aadaee1d8` | application | KEEP current behavior / inspect tree | 6/13 | Keep Overview labels clear and export a vector PDF (#150) |
| 60 | `62edfad4b3` | application | KEEP current behavior / inspect tree | 7/14 | Speed up exports and zoom the Overview artboard as one scene (#151) |
| 61 | `4d38250689` | application | KEEP current behavior / inspect tree | 9/13 | Separate Overview connectors and stabilize selection and automatic highlights (#152) |
| 62 | `c8e1ff889d` | application | KEEP current behavior / inspect tree | 9/10 | Stabilize Overview across browsers and route clustered lots (#153) |
| 63 | `cea87c4b84` | application | KEEP current behavior / inspect tree | 11/16 | Route Overview lines around price cards and build public entry (#155) |
| 64 | `17f3b59fe3` | mixed | KEEP current behavior / inspect tree | 2/2 | Keep staging Product and Pricing at their requested URLs (#156) |
| 65 | `e60506d503` | application | KEEP current behavior / inspect tree | 14/29 | Localize PlotFlow interface across English and Vietnamese |
| 66 | `bfa052276c` | tests-tooling | HISTORY_ONLY (KEEP history) | 0/1 | Load the interface translations in isolated Detail QA |
| 67 | `798dead0cd` | merge-history | KEEP ancestry | 52/133 | Sync production UI into isolated PlotFlow staging |
| 68 | `a1f1614b36` | tests-tooling | HISTORY_ONLY (KEEP history) | 0/1 | Use relative expiry in staging Azure test fixtures |
| 69 | `7b2ed4796a` | api-data | KEEP current behavior / inspect tree | 9/14 | Add explicit design saves to Saigon Park Staging (#214) |
| 70 | `063278dd43` | application | KEEP current behavior / inspect tree | 3/8 | Keep design save idle and integrate toolbar popover (#215) |
| 71 | `937e3357f9` | application | KEEP current behavior / inspect tree | 7/9 | Build the English Material 3 homepage for UI staging |
| 72 | `452ca455a5` | application | KEEP current behavior / inspect tree | 3/5 | Restore PlotFlow orbit in the expanded Material homepage hero |
| 73 | `4af995e530` | application | KEEP current behavior / inspect tree | 2/6 | Give the PlotFlow staging homepage a cinematic architectural hero |
| 74 | `8339e1cfd8` | mixed | KEEP current behavior / inspect tree | 1/3 | Redesign the full PlotFlow staging homepage |
| 75 | `6b393c6d83` | mixed | HISTORY_ONLY (KEEP history) | 0/1 | Use homepage icons supported by the interface font |
| 76 | `75bf5bf0fd` | application | KEEP current behavior / inspect tree | 4/8 | Restore canonical PlotFlow homepage content on UI staging |
| 77 | `34c0b8c94f` | application | KEEP current behavior / inspect tree | 3/3 | Refine contrast and motion across the PlotFlow staging homepage |
| 78 | `e55faa391d` | mixed | KEEP current behavior / inspect tree | 1/1 | Keep the Principle label readable on the dark section |
| 79 | `f6bdf5eeba` | mixed | KEEP current behavior / inspect tree | 1/1 | Apply the dark section contrast to its eyebrow label |
| 80 | `5d77274257` | application | KEEP current behavior / inspect tree | 5/5 | Standardize homepage controls with Material 3 interaction tokens |
| 81 | `b01d630b51` | mixed | KEEP current behavior / inspect tree | 1/1 | Prevent orbit animation from introducing horizontal scrolling |
| 82 | `8e44a9d2e7` | mixed | KEEP current behavior / inspect tree | 1/1 | Define homepage layout and scroll rhythm for PlotFlow staging |
| 83 | `03970b7340` | application | KEEP current behavior / inspect tree | 2/2 | Add visible section transitions to the PlotFlow homepage |
| 84 | `13c26968f1` | application | KEEP current behavior / inspect tree | 5/5 | Restore the one-to-six price layout demo on staging |
| 85 | `9e2382e60d` | application | KEEP current behavior / inspect tree | 6/6 | Preview original policy image export on staging (#229) |
| 86 | `3bb57962b6` | api-data | KEEP current behavior / inspect tree | 8/8 | Add a shared release review dashboard on staging (#230) |
| 87 | `ecacaf21d7` | application | KEEP current behavior / inspect tree | 2/9 | Preview the masterplan-to-poster homepage story on staging (#231) |
| 88 | `9fb2625e83` | application | KEEP current behavior / inspect tree | 4/11 | Restore approved homepage and polish staging visuals (#233) |
| 89 | `c1bc08dece` | application | KEEP current behavior / inspect tree | 3/3 | Turn the PlotFlow design system catalog into navigable documentation (#236) |
| 90 | `2dbe5454ce` | application | KEEP current behavior / inspect tree | 5/5 | Add PlotFlow layout, icon, button, and motion examples (#237) |
| 91 | `f0f0b8e5ca` | application | KEEP current behavior / inspect tree | 4/4 | Show Overview and Detail components in an interactive glass workspace (#238) |
| 92 | `0661557fa9` | application | KEEP current behavior / inspect tree | 2/2 | Allow explicit glass previews in the staging component catalog |
| 93 | `587e1d1f80` | application | KEEP current behavior / inspect tree | 7/7 | Compare workspace layouts and use Material Symbols in the staging catalog |
| 94 | `d9c9f94fe7` | application | KEEP current behavior / inspect tree | 7/7 | Document dropdown motion, glass buttons, workspace icons and responsive columns |
| 95 | `4850232da6` | application | KEEP current behavior / inspect tree | 18/19 | Stage Green Paradise workspace and project previews |
| 96 | `21f55f8a17` | application | KEEP current behavior / inspect tree | 19/19 | Adopt shared design controls in the staging workspace |
| 97 | `9ece15bd89` | application | KEEP current behavior / inspect tree | 1/1 | Use shared glass tokens on the live view controls |
| 98 | `effc4a368d` | mixed | KEEP current behavior / inspect tree | 1/1 | Keep public staging project URLs on their requested route |
| 99 | `0b213e3ff9` | tests-tooling | KEEP current behavior / inspect tree | 1/1 | Verify Green Paradise inventory without touching legacy project state |
| 100 | `675da90334` | tests-tooling | KEEP current behavior / inspect tree | 1/1 | Check Saigon Park hydration after entering Detail |
| 101 | `e35c2a9423` | docs-ci | KEEP current behavior / inspect tree | 1/1 | Package project profiles with the staging Worker build |
| 102 | `87d58a69f8` | application | KEEP current behavior / inspect tree | 2/5 | Fill Green Paradise project information from Vinhomes Market |
| 103 | `7ccef7dbe0` | application | KEEP current behavior / inspect tree | 9/9 | Separate inventory selection from filters and share the data source panel |
| 104 | `993cee3691` | application | HISTORY_ONLY (KEEP history) | 0/3 | Keep Green Paradise project information text-only |
| 105 | `a9d80f9907` | application | KEEP current behavior / inspect tree | 10/10 | Preview manual units and flexible poster prices in staging |
| 106 | `7bc226e7ea` | application | KEEP current behavior / inspect tree | 4/7 | Reuse the Saigon Park landing template for Green Paradise |
| 107 | `d5dd9d1d84` | application | KEEP current behavior / inspect tree | 2/2 | Restore saved manual-unit cards when Overview remounts |
| 108 | `110710d6a4` | application | KEEP current behavior / inspect tree | 1/1 | Avoid rescanning saved endpoints on every map camera frame |
| 109 | `c93c8b684c` | merge-history | KEEP ancestry | 23/63 | chore: reconcile Saigon Park production commits (d7e1191) into isolated staging |
| 110 | `1dde0c25d6` | application | HISTORY_ONLY (KEEP history) | 0/1 | fix(lint): alias useLatestCloudVersion import in CloudSaveStatus to satisfy oxlint hook rules |
| 111 | `430bdc037f` | application | KEEP current behavior / inspect tree | 1/1 | Fix Detail render after confirming unit selection |
| 112 | `4bb3f26e19` | api-data | KEEP current behavior / inspect tree | 1/1 | Restore isolated State API preview configuration |
| 113 | `8605e77c86` | docs-ci | KEEP current behavior / inspect tree | 1/1 | Install State API dependencies before standalone CI tests |
| 114 | `44df3ae9b0` | merge-history | KEEP ancestry | 25/66 | Merge pull request #240 from phongtran278/chore/phase1-reconcile-prod-into-staging |
| 115 | `71d1fc4160` | merge-history | KEEP ancestry | 13/73 | Merge remote-tracking branch 'origin/main' into sync/main-to-staging-20261214 |
| 116 | `edb31a004d` | application | KEEP current behavior / inspect tree | 1/1 | fix(app): use sourceClass instead of undefined sourceBusyRef in sheet history |
| 117 | `4d16707b05` | merge-history | KEEP ancestry | 13/73 | Merge pull request #251 from phongtran278/sync/main-to-staging-20261214 |
| 118 | `dceafa9c6d` | merge-history | KEEP ancestry | 9/16 | Merge remote-tracking branch 'origin/main' into sync/main-to-staging-20261214-2 |
| 119 | `e80e1e299f` | merge-history | KEEP ancestry | 9/16 | Merge pull request #258 from phongtran278/sync/main-to-staging-20261214-2 |
| 120 | `edc0793e8c` | application | KEEP current behavior / inspect tree | 2/2 | Đồng bộ giao diện Overview của Green Paradise theo cấu trúc chung OverviewWorkspace (#259) |
| 121 | `48ae9fbf8f` | application | KEEP current behavior / inspect tree | 3/3 | feat(green-paradise): prioritize Vịnh Tiên and add PosterCanvas Detail preview frame (#260) |
| 122 | `5aa536ac01` | application | KEEP current behavior / inspect tree | 2/2 | fix(green-paradise): separate detail card from scaled PosterCanvas frame (#261) |
| 123 | `c13eb1ccfa` | application | KEEP current behavior / inspect tree | 4/4 | fix(green-paradise): fix Overview wireframe height, Detail 9-col grid, and hierarchical header (#262) |
| 124 | `4e0aeeee08` | application | KEEP current behavior / inspect tree | 2/2 | feat(green-paradise): mirror Saigon Park 2-col Overview and 3-col Detail wireframe shell (#263) |
| 125 | `210e3bf8e0` | application | KEEP current behavior / inspect tree | 6/6 | feat(green-paradise): mount shared real OverviewWorkspace and Detail App (#264) |
| 126 | `295b15a9cc` | application | KEEP current behavior / inspect tree | 5/5 | feat(green-paradise): add sample preview units and mount Overview control rail tools (#265) |
| 127 | `2b375d4a56` | application | KEEP current behavior / inspect tree | 133/450 | feat(green-paradise): Vinh Tien live-text masterplan tiles & multi-project raster engine (#266) |
| 128 | `99cd07827a` | application | KEEP current behavior / inspect tree | 1147/1459 | feat(green-paradise): upgrade Vinh Tien tiles to 32000px and show sample pins on Overview (#267) |
| 129 | `b6b8848984` | application | KEEP current behavior / inspect tree | 4/4 | fix(green-paradise): bust stale 512px tile cache and populate sample card specs (#268) |
| 130 | `eb5a415a7b` | application | KEEP current behavior / inspect tree | 9/9 | feat(green-paradise): add 3 Vinh Tien inventory frames (private/common/vip) to Overview and Export (#269) |
| 131 | `ec08a379c5` | application | KEEP current behavior / inspect tree | 5/5 | feat(green-paradise): match VGP Overview card design (Riêng/Chung/VIP) and add VIP ĐÃ BÁN mode (#270) |
| 132 | `61f92d1f00` | application | KEEP current behavior / inspect tree | 7/7 | Enable auto lot shape for VGP and fix rail CSS layout (#271) |
| 133 | `e0f99d4268` | application | KEEP current behavior / inspect tree | 1/1 | Preprocess colored narrow lot crops for VGP auto lot shape (#272) |
| 134 | `36be65e440` | application | KEEP current behavior / inspect tree | 9/9 | VGP: modular Detail poster (6-band layout + 4 aerial backgrounds) (#273) |
| 135 | `98c0cc8b26` | application | KEEP current behavior / inspect tree | 1/1 | Wrap VgpDetailPoster in layout-studio and studio-center (#274) |
| 136 | `35cbc7de5b` | application | KEEP current behavior / inspect tree | 30/30 | Integrate VGP Detail real tags, policies, 21 amenities and SVN-Gilroy styling (#275) |
| 137 | `b582f3e2d2` | application | KEEP current behavior / inspect tree | 20/20 | Add 2,711-unit architecture map and 18 house renders for VGP Detail (#276) |
| 138 | `57a0e5c1c0` | application | KEEP current behavior / inspect tree | 7/7 | Unify VGP Detail right rail with VSP, add Policy PNG upload, auto-highlight & map editor (#279) |
| 139 | `e396a5c648` | application | KEEP current behavior / inspect tree | 7/7 | Use shared VSP UnifiedFloorplanEditorV2 for VGP Detail, fix map jump and Sheet fields (#280) |
| 140 | `0a0c3ee661` | application | KEEP current behavior / inspect tree | 6/6 | Fix VGP FloorplanFineTune exclusive editor shell and use VGP red chevron pin (#281) |
| 141 | `d9d4c14134` | application | KEEP current behavior / inspect tree | 12/12 | Fix Green Paradise lot editor, pin placement and detail layout |
| 142 | `5d99087b25` | application | KEEP current behavior / inspect tree | 1/1 | Use scoped grid selectors without increasing CSS debt |
| 143 | `063a7ba1fa` | merge-history | KEEP ancestry | 12/12 | Merge pull request #282 from phongtran278/fix/vgp-staging-lot-map-and-pins |
| 144 | `7e846502a4` | application | KEEP current behavior / inspect tree | 1/1 | Keep six poster tracks and three dock tracks in Green Paradise Detail |
| 145 | `098dfddb4d` | merge-history | KEEP ancestry | 1/1 | Merge pull request #283 from phongtran278/fix/vgp-staging-lot-map-and-pins |
| 146 | `855169dadb` | application | KEEP current behavior / inspect tree | 8/8 | Refine Green Paradise detail artwork and per-unit policy controls |
| 147 | `881ff63722` | merge-history | KEEP ancestry | 8/8 | Merge pull request #284 from phongtran278/fix/vgp-detail-artwork-controls |
| 148 | `2c6e41ee7c` | application | KEEP current behavior / inspect tree | 7/7 | Restore editable promotional badges and streamline Green Paradise poster controls |
| 149 | `597d4e0700` | application | KEEP current behavior / inspect tree | 4/4 | Leave unassigned Green Paradise policies blank pending team criteria |
| 150 | `e44cd8be0c` | merge-history | KEEP ancestry | 7/7 | Merge pull request #285 from phongtran278/fix/vgp-policy-and-poster-interactions |
| 151 | `60fdeaa95a` | application | KEEP current behavior / inspect tree | 2/2 | Align Green Paradise detail controls with Saigon Park |
| 152 | `0031c8cfcc` | merge-history | KEEP ancestry | 2/2 | Merge pull request #286 from phongtran278/fix/vgp-shared-detail-dock |
| 153 | `3040b0a495` | application | KEEP current behavior / inspect tree | 3/3 | Anchor Vịnh Tiên Detail to the actual printed parcel label |
| 154 | `2e47a4d729` | merge-history | KEEP ancestry | 3/3 | Merge pull request #287 from phongtran278/fix/vinh-tien-printed-lot-anchors |
| 155 | `bbb5cfbaba` | application | KEEP current behavior / inspect tree | 2/3 | Save manual Detail drafts for the active unit |
| 156 | `554c0d8e56` | application | KEEP current behavior / inspect tree | 1/2 | Keep per-unit drafts scoped to the active Detail editor |
| 157 | `531a2fd457` | merge-history | KEEP ancestry | 2/3 | Merge pull request #288 from phongtran278/fix/detail-manual-save-per-unit |
| 158 | `591bc75a3b` | application | KEEP current behavior / inspect tree | 5/5 | Validate spacing and obstacle clearance in dense Overview layouts |
| 159 | `d19c51583d` | merge-history | KEEP ancestry | 5/5 | Merge pull request #290 from phongtran278/fix/overview-spaced-connector-routing |
| 160 | `12c3f57408` | api-data | KEEP current behavior / inspect tree | 3/3 | Allow explicitly configured administrators on isolated VSP staging |
| 161 | `90c64aaea1` | merge-history | KEEP ancestry | 3/3 | Merge pull request #291 from phongtran278/fix/staging-admin-allowlist |
| 162 | `f4871a0400` | application | KEEP current behavior / inspect tree | 1/1 | Adaptive Overview: overviewConnectorGeometry.js |
| 163 | `da2cd487e4` | application | KEEP current behavior / inspect tree | 1/1 | Adaptive Overview: OverviewArrangeLogicRuntimeV3.jsx |
| 164 | `33f8284003` | application | KEEP current behavior / inspect tree | 1/1 | Adaptive Overview: WindowsOverviewViewportRuntime.jsx |
| 165 | `5ea52dc78d` | tests-tooling | KEEP current behavior / inspect tree | 1/1 | Adaptive Overview: overview-adaptive-routing.test.mjs |
| 166 | `5a80f5dbfb` | merge-history | KEEP ancestry | 4/4 | Merge pull request #292 from phongtran278/fix/adaptive-overview-routing |
| 167 | `461603a535` | application | KEEP current behavior / inspect tree | 1/1 | Fix adaptive overview card fit and obstacle-aware spread search |
| 168 | `193f7daf70` | tests-tooling | KEEP current behavior / inspect tree | 1/1 | Regression test adaptive fit against narrow 16-lot geometry |
| 169 | `931a095f86` | merge-history | KEEP ancestry | 2/2 | Merge pull request #293 from phongtran278/fix/adaptive-card-fit-staging-20261216 |
| 170 | `c94c169ca7` | application | KEEP current behavior / inspect tree | 1/1 | Add adaptive mixed-wire perimeter layout: overviewConnectorGeometry.js |
| 171 | `d1ed54dfef` | application | KEEP current behavior / inspect tree | 1/1 | Add adaptive mixed-wire perimeter layout: overviewPerimeterLayout.js |
| 172 | `ec39d458a0` | application | KEEP current behavior / inspect tree | 1/1 | Add adaptive mixed-wire perimeter layout: OverviewArrangeLogicRuntimeV3.jsx |
| 173 | `71fb60bf13` | application | KEEP current behavior / inspect tree | 1/1 | Add adaptive mixed-wire perimeter layout: WindowsOverviewViewportRuntime.jsx |
| 174 | `545fb798bc` | tests-tooling | KEEP current behavior / inspect tree | 1/1 | Test zero crossings and larger cards on exact staging geometry |
| 175 | `48cbddc45c` | merge-history | KEEP ancestry | 5/5 | Merge pull request #294 from phongtran278/fix/mixed-perimeter-card-fit-staging-20261216 |
| 176 | `56142dd6aa` | application | KEEP current behavior / inspect tree | 1/1 | Overview connector editor: overviewConnectorEditor.js |
| 177 | `b216079529` | tests-tooling | KEEP current behavior / inspect tree | 1/1 | Overview connector editor: overview-connector-editor.test.mjs |
| 178 | `aa05a33212` | application | KEEP current behavior / inspect tree | 1/1 | Overview connector editor: WindowsOverviewViewportRuntime.jsx |
| 179 | `4fdc46e3c9` | application | KEEP current behavior / inspect tree | 1/1 | Overview connector editor: OverviewArrangeLogicRuntimeV3.jsx |
| 180 | `ed85a4caf1` | merge-history | KEEP ancestry | 4/4 | Merge pull request #295 from phongtran278/fix/overview-manual-connector-editor |
| 181 | `6bcdfbef73` | merge-history | KEEP ancestry | 1/1 | Merge pull request #296 from phongtran278/release/direct-production-deploy |
| 182 | `c89fa2cfd8` | application | KEEP current behavior / inspect tree | 10/10 | Unify environment release gates, flag connector editor, record source parity and preserve isolated bindings |
| 183 | `159625d0c4` | merge-history | KEEP ancestry | 11/11 | Merge pull request #297 from phongtran278/qa/environment-parity-20261216 |
