# Architecture context

Companion to the existing canonical [ARCHITECTURE_RULES.md](../ARCHITECTURE_RULES.md), [README](../README.md) and [CLEANUP_AUDIT.md](../CLEANUP_AUDIT.md). Do not replace their rules.

- Frontend: React/Vite; app/package.json defines build/setup, lint, tests, route smoke and secret/asset checks. Git LFS used for assets. Install dependencies under app/ after pulling LFS source files.
- Composition layers: shared tokens → reusable masters → page/runtime. Project-specific data is owned by app/src/product/projectCatalog.js, shared ProjectLanding renderer and ProductShell for navigation.
- State is not a poster image: preserve version-aware cloud persistence and per-view/per-unit draft ownership. Production commit 9c1808c documents changes across App, ProductShell, CloudProjectState, DesignDraft, DesignSaveScope and DesignSaveControls; locate actual owners on target branch.
- README identifies distinct default, staging and production refs; staging README links docs/handoff/ENVIRONMENT_PARITY.md. CI/Worker config differs across environments. Inspect the target branch before applying release instructions. Do not rebind data or access based on names.
- Avoid continuous layout/measurement loops, unmanaged DOM observers or duplicated overrides. Existing code's runtime ownership must be verified before removing legacy files.
- Phase 01 adds only Git Markdown handoff. No runtime memory system, database migration, permissions change or cloud service.

Public context only; do not copy environment credentials, infrastructure access details, private operational logs or business records into this folder.
