// The canonical numeric values live in plotflow-tokens.css. Read them for
// the documentation/preview; runtime CSS consumes the same custom properties.
// CMS can later consume a reviewed, versioned template contract, not raw CSS.
function numberToken(css, name, unit = "") {
  const matches = [...css.matchAll(new RegExp("^\\s*--pf-workspace-grid-" + name + ":\\s*([0-9]+)" + unit + ";\\s*$", "gm"))];
  if (matches.length !== 1 || Number(matches[0][1]) < 1) throw new Error("Invalid workspace grid token: " + name);
  return Number(matches[0][1]);
}

export function readWorkspaceGridContract(css) {
  const get = (name, unit) => numberToken(css, name, unit);
  const desktop = {
    columns: get("columns"), gutter: get("gutter", "px"), margin: get("margin", "px"),
    rail: get("rail-span"), stage: get("stage-span"), poster: get("poster-span"),
  };
  const tablet = {
    columns: get("columns-tablet"), gutter: get("gutter-tablet", "px"), margin: get("margin-tablet", "px"),
    rail: desktop.rail, stage: get("stage-span-tablet"),
  };
  const mobile = { columns: get("columns-mobile"), gutter: get("gutter-mobile", "px"), margin: get("margin-mobile", "px") };
  if (desktop.rail + desktop.stage !== desktop.columns ||
      desktop.poster + desktop.rail !== desktop.stage ||
      tablet.rail + tablet.stage !== tablet.columns) {
    throw new Error("Workspace grid spans do not match the column count");
  }
  return { desktop, tablet, mobile };
}
