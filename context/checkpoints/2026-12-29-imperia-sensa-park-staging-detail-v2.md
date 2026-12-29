# Imperia Sensa Park — staged Detail draft v2 and PNG-first artboard skeleton

Date: 2026-12-29 (Asia/Saigon). Supersedes prior checkpoint's live creation limitation.

## Verified staging CMS mutations
- Browser on https://plotflow-ui-staging.phongtran7076.workers.dev/admin, visibly marked Staging, database connected, owner role.
- Only existing team options were two synthetic QA teams. Created isolated Imperia Sensa Park internal team so user project data does not mix with synthetic QA; no collaborators added or permissions broadened.
- Created a high-rise project draft Imperia Sensa Park, provisional code ISP, v1. CMS confirmed "Đã tạo dự án."
- Added declaration "Chấm chi tiết – Imperia Sensa Park", target detail, adapter ID deliberately `unverified`, linked existing unit_code, unit_type, net_area, gross_area, balcony_direction and price fields. Saved v2. UI confirmed "Đã lưu cấu hình", "Đã lưu bản nháp", v2 edit and v1 create history.
- Project ID 1913626a-9827-4f0e-bf36-53c54033b24b; team ID b568beb3-7c11-4ae2-8abf-46325270ac38.
- Saved workspace link: https://plotflow-ui-staging.phongtran7076.workers.dev/admin?workspace=1913626a-9827-4f0e-bf36-53c54033b24b&team=b568beb3-7c11-4ae2-8abf-46325270ac38&lang=vi
- CMS validation: valid draft, not activatable. Blockers engine_adapter_not_connected, high_rise_adapter_not_verified, two plan_asset_missing. No uploaded assets, inventory data, or activation; no production actions.

## Owner's clarified scope
- User handles designed PNG assets themselves, notably header/logo/headline, amenity and sales policy strips. Do not redraw or reconstruct these. Use full-res originals and preserve aspect ratio, per-slot placement/crop policy explicit. User will supply typography font/spec later and assets incrementally.
- PlotFlow owns editable dynamic type: unit code, unit type, wall-to-wall and clear floor area, named view, discount, price labels/amount/notes. Size, font, color, line-height, fit and alignment are renderer-owned, editable configuration later. Data field named view distinct from balcony direction; current v2 only existing fields, do not present as complete.
- Latest reference A.07.01 shows horizontal single-price layout (label/notes left, amount right); honor this over earlier vertical example. 1–6 price layout, height expands while width stays stable, fixed blocks below move in flow. No fabricated additional prices. Sample artboard values for local preview only, not live import.
- User plans incremental asset/data input. No requirement to supply original AI file now.

## Prototype
Commit 5e081b670bffff3e9fed45d6a7834eaa40b95451 on task/PF-CMS-HIGHRISE-CMS-02 adds context/design/prototypes/isp-detail-skeleton.html, a standalone offline HTML draft (not deployed, no CMS adapter). Reference-proportioned 1152px artboard; editable unit and typography fields, 1–6 rows (1 horizontal, 2/3 single row, 4=2+2, 5=3+2, 6=3+3), string-based VND grouping, eight local image slots for header, hero, floor, layout, interiors 1/2, amenities and policy. Placeholder assets only; no uploads or external requests, no export, no automatic mapping. Fonts Georgia/Arial and dimensions are provisional pending owner sources.
- Tests: JS syntax check passed; isolated Node assertions passed for six layout plans and five number formatting cases (including precision beyond safe integer). Visual Chromium test blocked because system executable has no browser binary; no claim visual verified or actual PNG export.
- Next: review source prototype and owner's incremental PNG/font handoff, integrate Detail renderer with CMS project-specific template state + real field mapping; visual tests across six price counts and reference comparison; persistent image selection + exact unit floor geometry mapping; maintain staging-only release gates and checkpoint after each stage.