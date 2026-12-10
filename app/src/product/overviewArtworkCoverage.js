import { normalizeUnitCode } from "../floorplan/unitCodeCompat.js";

export const OVERVIEW_CONNECTORS = ".pf-live-callout-lines :is(line,polyline)";

function visibleStyle(node) {
  const style = getComputedStyle(node);
  return node.getClientRects().length && !node.closest(".pf-callouts-leaving")
    && style.display !== "none" && style.visibility === "visible" && Number(style.opacity) > 0
    ? style : null;
}

export function visibleOverviewConnector(node) {
  const style = visibleStyle(node);
  if (!style || !parseFloat(style.strokeWidth) || Number(style.strokeOpacity) <= 0 || style.stroke === "none") return null;
  if (node.tagName === "polyline" && node.points.numberOfItems < 2) return null;
  return style;
}

export function readArtworkCoverage(stage, expectedCodes) {
  const keys = nodes => new Set(Array.from(nodes, node => normalizeUnitCode(node.dataset.unitCode)).filter(Boolean));
  const layer = stage.querySelector(".pf-live-overview-callouts:not(.pf-callouts-leaving)");
  const active = layer && layer.dataset.overviewInventory === stage.dataset.overviewInventory
    && layer.dataset.overviewGroup === stage.dataset.overviewGroup;
  const cards = [...(active ? layer.querySelectorAll(".pf-live-sales-callout") : [])].filter(visibleStyle);
  const highlights = [...stage.querySelectorAll(".pf-overview-pen-layer .pf-pen-shape[data-unit-code]")]
    .filter(node => {
      const style = visibleStyle(node);
      return node.points.numberOfItems >= 3 && style
        && ((style.fill !== "none" && Number(style.fillOpacity) > 0)
          || (style.stroke !== "none" && Number(style.strokeOpacity) > 0));
    });
  const numbered = Boolean(active && layer.hasAttribute("data-numbered-lots"));
  const connectors = numbered ? [...layer.querySelectorAll(".pf-numbered-lot")].filter(visibleStyle)
    : [...(active ? layer.querySelectorAll(OVERVIEW_CONNECTORS) : [])].filter(visibleOverviewConnector);
  const codes = [...new Set((expectedCodes || cards.map(node => node.dataset.unitCode)).filter(Boolean))];
  const uniqueCodes = [...new Map(codes.map(code => [normalizeUnitCode(code), code])).values()];
  const missing = nodes => {
    const present = keys(nodes);
    return uniqueCodes.filter(code => !present.has(normalizeUnitCode(code)));
  };
  return { numbered, total: uniqueCodes.length, cards: missing(cards), highlights: missing(highlights), connectors: missing(connectors) };
}
