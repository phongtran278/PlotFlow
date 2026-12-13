import { plotFlowSymbolPaths } from "./plotFlowSymbolPaths.js";

export function PlotFlowIcon({ name }) {
  return <svg className="pf-ds-icon" aria-hidden="true" width="20" height="20" viewBox="0 -960 960 960" fill="currentColor">
    <path d={plotFlowSymbolPaths[name]} />
  </svg>;
}
