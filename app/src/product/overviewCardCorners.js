export const DEFAULT_CARD_RADIUS = 7;
export const DEFAULT_PRICE_RADIUS = 5;
export const MAX_CARD_RADIUS = 8;
export const MAX_PRICE_RADIUS = 6;

export function applyOverviewCardCorners(card, style = {}) {
  const scale = Number(card.dataset.pfObjectScale) || 1;
  function setRadius(element, radius, fallback, maximum) {
    if (!element) return;
    const configured = Number.isFinite(radius) ? radius : fallback;
    const sizeLimit = Math.min(element.offsetWidth, element.offsetHeight) / 5;
    element.style.setProperty("border-radius",
      `${Math.max(0, Math.min(configured, maximum, sizeLimit * scale)) / scale}px`, "important");
  }
  setRadius(card, style.cardRadius, DEFAULT_CARD_RADIUS, MAX_CARD_RADIUS);
  setRadius(card.querySelector(".pf-sell-card-pricebox"), style.innerRadius, DEFAULT_PRICE_RADIUS, MAX_PRICE_RADIUS);
}
