const legacyKeys = new Set([
  "plotflow-design-assignments-r1",
  "plotflow-lot-overlays-r1-v9",
  "plotflow-floorplan-overrides-v6",
  "plotflow-manual-floorplans-v1",
  "plotflow-unit-pin-layouts-v1",
  "plotflow-campaign-badges-by-unit-v2",
  "plotflow-quick-text-overrides-v1",
  "plotflow-policy-images-r2",
  "plotflow-layout-round1-v9",
  "plotflow-grid-round1-v9",
  "plotflow-overview-precision-arrange-v3",
  "plotflow-overview-group-style-v1",
  "phongflow-overview-card-layout-v2",
  "phongflow-overview-anchor-layout-v2",
  "phongflow-overview-pen-shapes-v1",
  "phongflow-overview-pen-style-v4",
]);

export function isDesignStorageKey(projectId, key) {
  const name = String(key);
  const prefix = `plotflow:${projectId}:`;
  return legacyKeys.has(name.replace(/:connector-routes$/, ""))
    || (name.startsWith(prefix) && /^(?:overview-|unit-profiles:)/.test(name.slice(prefix.length)));
}

