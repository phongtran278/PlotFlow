# Design System

Canonical source: ARCHITECTURE_RULES.md and app/src/styles/plotflow-tokens.css. Reference experience: app/src/components/HomeLanding.jsx and HomeLanding.css.

- Match approved Home hierarchy and established language before introducing new styling.
- IBM Plex Sans primary, IBM Plex Serif Italic selective emphasis, per architecture rules.
- Semantic tokens for color, typography, spacing (4/8/12/16/24/32/48), radius, motion and shadows. Liquid Glass is controlled material, not default decoration.
- Canonical reusable masters include Button, HeroOrbitDiagram, ProjectCard, WorkflowFlow and FaqAccordion. Avoid duplicated CSS, raw override values and styling across component ownership boundaries.
- Shared project landing renderer consumes scoped project data. New project normally means new data, not new code.
- Verify macOS/Windows, responsive layout, text clarity, canvas interaction and export output where relevant. UI-only controls should not leak into exported artwork.

This is an index of current public architecture rules, not a new redesign or a declaration of parity across branches.
