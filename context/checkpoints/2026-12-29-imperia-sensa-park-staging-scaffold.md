# Imperia Sensa Park — staging project scaffold brief

Recorded: 2026-12-29T10:45:00Z (UTC). Owner request: create a preliminary staging project for Imperia Sensa Park by MIK; begin with the Detail experience; keep the structure provisional because each development has distinct requirements.

## Confirmed project identity
- Project name: Imperia Sensa Park
- Developer: MIK
- Type: High-rise
- Environment: staging only
- Initial product focus: Detail (unit-level detail experience) before broad Overview/design work.
- Scope: preliminary scaffold only. Do not populate unverified unit inventory, pricing, areas, tower/floor counts, plan images or sales claims.
- Owner will review the initial structure and provide project-specific adjustments.

## Recommended provisional scaffold
- Project record: name, developer, project code (owner-confirmed; do not invent), location (owner-confirmed), short description (owner-confirmed).
- Hierarchy placeholder: Tower -> Floor -> Unit. Keep number and labels editable; do not assume tower count or floor numbering.
- Detail-first fields: unit code, tower, floor, unit type, net area, gross area, bedroom count, balcony direction, price, availability. Treat as suggested fields only; confirm before finalizing required/optional status.
- Detail view: unit summary, key specifications, price/status, media and floorplan context. Do not assume a final layout or field order.
- Inventory and plan declarations may be present as empty configuration slots only. No actual data import or media binding.
- Keep Overview, landing page, public engine and export untouched until owner reviews the Detail scaffold.

## Technical constraints discovered
- Current staging UI's ConfigurationStudio creates projects inside a selected team and does not expose project duplication. ProjectRegistry creates CMS-only project records, separate from configuration workspace.
- High-rise blueprint `buildProjectBlueprint('high-rise')` currently proposes Building/Tower -> Floor -> Unit, fields: unit code, tower, floor, type, net/gross area, bedrooms, balcony direction, price and availability; three views; one common inventory; tower/floor plan declarations; modules overview/detail/export.
- Blueprint declarations do not upload assets, import inventory, or create a live workspace.
- Project-specific setup should be created via CMS UI once account-scoped flow is available; don't fabricate team membership or bypass auth.

## Deployment verification
- PR #414 merge commit `272f880f6034a587e59c8a447204155c3cebf9db`.
- Post-merge run `52501318881`: regression SUCCESS; `deploy-staging` SUCCESS; CMS Worker and staging UI deployed; State API deployment SKIPPED; `deploy-production` SKIPPED.
- Production ref remains unchanged per prior checkpoint; no production deployment authorized.

## Execution limitation at checkpoint
- Available browser connector in this chat exposes tab listing/context reading only; it cannot click/type/submit in the authenticated staging CMS. Therefore this record is a verified scaffold brief, NOT a claim that a live CMS project record has been created.
- Next action: use Work mode / Computer Use on the authenticated staging admin to create the draft project under the user's existing tenant, or enable an approved CMS project-creation action. Then save a fresh checkpoint with the actual project ID and verification.
