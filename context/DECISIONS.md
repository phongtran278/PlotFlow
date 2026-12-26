# Decision log (public evidence)

Record date: 2026-12-19. These decisions summarize already-public repo sources; do not infer private approval or a deployment from a merge.

| ID | Status | Decision / rationale | Evidence |
| --- | --- | --- | --- |
| PF-001 | Canonical | One owner per behavior; data-driven projects, not duplicate renderers. Preserve designer judgment. | ARCHITECTURE_RULES.md |
| PF-002 | Canonical | Home and tokens define design language; IBM Plex typography and semantic spacing. | ARCHITECTURE_RULES.md |
| PF-003 | Canonical | Distinct review, staging and production branches. Verify exact environment and release gates; no blind staging promotion. | README; staging docs/handoff/ENVIRONMENT_PARITY.md |
| PF-004 | Source-documented | Detail/Overview drafts remain separate; view switching does not require save or auto-focus; retain canvas positions. Ctrl/Cmd+S saves current scope. Shared master edits keep shared semantics. Confirmed saves show scope-specific notifications. | Production docs/operations/DESIGN_MANUAL_SAVE_STAGING.md at 9c1808c |
| PF-005 | Source-documented | Merge independent concurrent design fields, require review of overlapping changes, retain draft recovery semantics. | PR #316/#318/#319 |
| PF-006 | Staging pilot only | Verified road frontages: Auto=max, Full=all verified, Manual retains profile. Unknown widths are not inferred; editor-only controls excluded on export. | PR #321; full catalogue/live verification not implied |
| PF-007 | Staging work only | CMS media normalization and earlier CMS phases are separate from production backports. | PR #304/#305/#307/#320 |
| PF-008 | Proposed for review | Add GitHub-first handoff; public-safe docs, current checkpoint plus immutable history; review-only branch. | This documentation PR |

| PF-009 | Source-documented / proposed configuration policy | GitHub Actions owns build/test and verified UI deployments; Cloudflare runs the UI/API. Avoid duplicate native builds for targets with a verified GitHub alternative. Retain production State API legacy route until separately validated and approved. Azure and student benefits remain subject to eligibility, security and cost review. | 2026-12-26; docs/operations/CI_BUILD_OWNERSHIP.md |

Append new records with source, date, rationale, status and superseding ID when applicable. Do not erase prior decisions. Private approvals/data cannot be published here merely to make context complete.
