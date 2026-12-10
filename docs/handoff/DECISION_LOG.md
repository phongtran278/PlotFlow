# PlotFlow — Durable Decision Log

This file records durable project-level decisions. Add dated entries when the owner confirms a lasting choice. Do not use it as a substitute for PR descriptions or code comments.

## 2026-12-10 — Portable project context

- GitHub is the durable, account-independent source for project documentation and handoff.
- The handoff is maintained as Markdown under `docs/handoff/`.
- `MASTER_CONTEXT.md` describes stable product/architecture rules; `PROJECT_STATE.md` is a dated snapshot; `SESSION_CHECKPOINT.md` is the fast-changing continuation point.
- These files do not update themselves. Agents must update them at meaningful milestones and before ending a substantial session.
- Incoming agents must verify live GitHub, CI, and deployment state; documentation is not a real-time mirror.

## Durable product decisions captured from prior project work

- Keep Saigon Park and future projects on a shared PlotFlow core with project-specific configuration and data isolation.
- Green Paradise/Cần Giờ has two bays: Vịnh Ngọc and Vịnh Tiên; each has Riêng, Chung, VIP inventory groups.
- Preserve established PlotFlow Overview/Detail visual language when adding projects.
- Roles are Admin, Editor, Viewer; do not change access policy or grant privileges without explicit authorization.
- Unit profile/design state is scoped by project + unit code; pricing/policies are scoped to the appropriate inventory/handover group.
- Cloud persistence and collaboration are core requirements; do not silently present local-only changes as cloud-saved.
- Prefer preview/staging, regression checks, and explicit verification before production release.
- Keep secrets and private inventory data out of the public repository.

When a historical decision is uncertain or conflicts with current code/configuration, inspect the relevant PR, docs, and live system; ask the owner only if the conflict cannot be resolved safely.
