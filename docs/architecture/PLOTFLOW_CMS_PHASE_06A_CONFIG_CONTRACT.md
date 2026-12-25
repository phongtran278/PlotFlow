# Phase 06A — Project Configuration contract / Hợp đồng cấu hình dự án

**Status:** First code increment for review on staging integration. Draft schema and pure validation only. No API route, database migration, UI, live provisioning, Engine mutation or production release. No real project or inventory data.

## Objective / Mục tiêu

New supported project = new validated configuration, not new code. Project-specific workflow is not a copied workspace. Separate physical hierarchy (e.g., area → row → lot or tower → floor → apartment), typed attributes, inventory/source scopes and saved views. Two projects of the same typology can group and display the same types of units differently.

This increment refines [Phase 00](PLOTFLOW_CMS_PHASE_00_BLUEPRINT.md) and follows the isolated [Phase 05](PLOTFLOW_CMS_PHASE_05_STAGING.md) boundary. Existing compiled ProjectProfile, catalog, CMS registry lifecycle, landing pages, State API, save/export behavior and protected seed records stay unchanged.

## Contract v1 / Cấu hình bản nháp

Canonical validator for this increment: `services/cms-api/src/project-config.js`. It accepts a bounded JSON-shaped draft and returns validation issues with stable codes/paths. No database, imports from the browser runtime, file loading, or network operations. Never trust a client-provided ready flag or project/Engine ID.

| Section | Meaning |
| --- | --- |
| schemaVersion | Explicit schema; unsupported versions fail closed |
| topology | Low/high-rise linear hierarchy of stable level IDs and roles; building then floor required for high-rise; mixed-use branching deferred |
| fields | Stable IDs, labels, types, required status; choice options, location level references, numeric units, VND currency; required text `unit_code` |
| views / defaultViewId | Named board/table/map view definitions, up to two independent group dimensions, ordered visible fields |
| inventories | Independently scoped inventory definitions and manual/Sheet/Excel input mapping; references existing field IDs; no connection strings or raw rows |
| plans | Draft private asset UUID (or null), hierarchy scope level, source kind, auto-pyramid intent, finite locator/code-rule choices |
| templates | Overview/Detail target, adapter ID/version and ordered field references; adapter availability NOT inferred from arbitrary ID |
| modules | Requested Overview/Detail/export capabilities, not permissions or enablement |

Structural validation rejects duplicate IDs, dangling references, unknown fields, unbounded lists, missing unit identity, invalid source/locator combinations and arbitrary executable options. Review is separate: valid drafts may have unfinished mapping or assets; review returns actionable blockers. **Every draft remains non-activatable in 06A**, even if its structural checks pass. High-rise and OCR require separate verified adapters before activation; a draft schema does not claim those features work.

Configuration is not unit state. Existing designer overrides, shapes, prices, notes, inventory membership, approval history and artwork versions must never be overwritten by a config revision. Physical hierarchy and view grouping are distinct: a handover classification can organize a view without becoming part of the unit's physical identity. In later storage, the server must bind project ownership and stable identities, protect existing identity keys, and validate referenced assets and adapter capabilities from trusted registries.

## Follow-up increments / Các bước kế tiếp

Each increment has a separate review and staging acceptance gate. The names below are implementation slices, not promises of live support.

| Phase | Deliverable | Acceptance |
| --- | --- | --- |
| 06A | Configuration contract, pure validator and synthetic tests | Two low-rise drafts with different grouping; high-rise draft modeled but blocked; invalid references rejected; no activation |
| 06B | CMS-only versioned drafts and configuration editor, separate from protected seed projects | CRUD with optimistic revision checks, project ownership, no public projection/credentials, read-only review of existing profiles; UI based on canonical Studio/design tokens |
| 06C | Private engineering asset ingestion and bounded background plan jobs | Source manifest with verified type, size, checksum, ownership; private upload; queued processing; atomic multi-resolution tile manifest; retries reuse artifact/checksum; partial failures remain private |
| 06D | Locator/geometry and inventory review | Use existing native/vector locator and tile tools where verified; classify exact/ambiguous/unmatched; explicit manual correction; OCR only after separate evaluation; reconcile source rows by scoped unit identity; report duplicate and missing codes, never silently guess |
| 06E | Engine-owned adapter + approval/provisioning workflow | Resolve existing transport ownership and project-scope restrictions first; validate exact config revision + capability IDs; idempotent job and scoped ACL; attach a new synthetic workspace, preserve existing data; no activation until owner approval |
| 06F | Replication pilot and release hardening | Two different new low-rise profiles without changing app code; then separately implement and validate high-rise adapter; cross-project isolation, rollback rehearsals and load/memory tests; production requires separate release review |

### Plan processing target / Xử lý mặt bằng tự động

1. Upload engineering masterplan/floorplan to a project-scoped private storage boundary. This is not the published Blog media path; large PDF/image processing needs its own limits and ownership review.
2. Register immutable source revision and queue an asynchronous job. Check MIME/file bytes, page dimensions, resource/CPU limits and adapter capabilities. Jobs must have bounded memory/time, progress, cancellation and isolated scratch space.
3. Reuse the existing tile-generation/native geometry tools behind a vetted Engine adapter. Generate tile pyramid/manifest, preserve source-coordinate transforms, publish only a complete validated artifact set. Tile count depends on source geometry and configured levels, not a fixed number.
4. Build a candidate code/geometry index; test Auto Focus and Auto Shape accuracy against synthetic acceptance fixtures. Unsupported formats, duplicate labels, unreadable scans and ambiguous geometry require explicit review/manual mapping, not a guessed match.
5. Map sales-source columns per inventory. Reconcile by canonical project + scoped unit identity, define conflict rules before writing; do not confuse inventory grouping with physical location.
6. Preview and approve. Provision via Engine-owned idempotent adapter only after all required capabilities, references, permissions and source revisions are verified. New project writes must not cross into existing project scopes.

The first version explicitly avoids arbitrary regular expressions, formula execution, custom scripts, direct Engine DB writes, embedded secrets, automatic schema migration of existing projects and an unverified mixed-use hierarchy. Renderer features and capabilities are implemented once as reusable modules; project-specific variations use configuration within that supported contract.

## Verification / Kiểm thử

Run `node --test services/cms-api/tests/project-config.test.mjs` from repository root. Existing CMS CI discovers the new `*.test.mjs` file. Synthetic tests cover independent grouping, topology, scope and referential rules, custom fields, input bounds, source mapping, asset/adapter declarations and fail-closed activation.

No live acceptance, deployment, PostgreSQL or runtime verification is part of 06A; those are explicitly deferred. Rollback is removing this isolated module/tests/docs; no migrations or data writes exist in this increment.
