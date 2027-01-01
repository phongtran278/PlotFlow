import { plotFlowSymbolPaths } from "./plotFlowSymbolPaths.js";

export const workspaceDesignEnabled = import.meta.env.VITE_PLOTFLOW_PRIVATE_STAGING === "1"
  || import.meta.env.VITE_PLOTFLOW_PRIVATE_PRODUCTION === "1";

export function setWorkspaceSymbol(button, name) {
  if (!button || button.dataset.workspaceSymbol === name) return;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 -960 960 960");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "pf-ds-icon");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", plotFlowSymbolPaths[name]);
  svg.append(path);
  button.replaceChildren(svg);
  button.dataset.workspaceSymbol = name;
}
