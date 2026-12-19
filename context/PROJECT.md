# PlotFlow project context

Public repository: https://github.com/phongtran278/PlotFlow

Purpose: convert real-estate sales inputs and masterplans into consistent Overview and Detail design outputs. Core flow: data/spreadsheet → masterplan/floorplan → Overview/Detail → review → export. Designers retain final control.

Canonical paths are app/ for code/build, assets/ and masterplan/ for inputs, docs/ for product/operational documentation, .github/ for CI. Generated runtime asset copies are outputs, not source inputs; use the setup pipeline.

Project scaling is data-driven: Projects → Project → Overview → Detail, with project catalogue data and shared renderers rather than one code fork per project. CMS and other staging features must have independent release review; their presence in a staging commit is not approval for production.

Read README and ARCHITECTURE_RULES.md for canonical product details; see CHECKPOINT.md for dated state. This folder indexes decisions and handoff evidence, not client inventories or personal memory.
