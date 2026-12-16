// UI rollout flags are public configuration, never credentials or authorization.
export const FEATURE_FLAGS_PATH = "/site/feature-flags.json";
export const RELEASE_METADATA_PATH = "/site/plotflow-release.json";

export function resolveFeatureFlags(environment, env = {}) {
  const value = env.PLOTFLOW_FEATURE_CONNECTOR_EDITOR;
  const insight = env.PLOTFLOW_FEATURE_DAILY_INSIGHT;
  return Object.freeze({
    connectorEditor: value === "true" || value === "1" ? true
      : value === "false" || value === "0" ? false
      : environment !== "production",
    dailyInsight: insight === "true" || insight === "1" ? true
      : insight === "false" || insight === "0" ? false
      : environment !== "production",
  });
}

export function parseFeatureFlags(value, defaults) {
  return { connectorEditor: typeof value?.connectorEditor === "boolean"
    ? value.connectorEditor : defaults.connectorEditor,
    dailyInsight: typeof value?.dailyInsight === "boolean" ? value.dailyInsight : defaults.dailyInsight };
}

export function featureFlagsResponse(request, environment, env) {
  const headers = { "Cache-Control": "no-store", "Content-Type": "application/json", "X-Content-Type-Options": "nosniff" };
  if (!["GET", "HEAD"].includes(request.method)) return new Response(null, { status: 405, headers: { ...headers, Allow: "GET, HEAD" } });
  return new Response(request.method === "HEAD" ? null : JSON.stringify(resolveFeatureFlags(environment, env)), { headers });
}

export async function releaseMetadataResponse(request, assets) {
  if (!["GET", "HEAD"].includes(request.method)) return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  const asset = await assets.fetch(request);
  // Never return the SPA HTML as a valid release marker.
  if (!asset.ok || !asset.headers.get("content-type")?.includes("application/json")) return new Response(null, { status: 404 });
  const response = new Response(asset.body, asset);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export function connectorEditorAvailable(flags, preferences = {}) {
  // Rollback should not strand users with an existing manual/locked route.
  return flags.connectorEditor || Object.values(preferences).some(p => p?.mode === "manual" || p?.locked === true);
}

export function embeddedFeatureDefaults() {
  return resolveFeatureFlags(import.meta.env?.VITE_PLOTFLOW_PRIVATE_PRODUCTION === "1" ? "production" : "development");
}

export async function readFeatureFlags(fetcher = globalThis.fetch, defaults = embeddedFeatureDefaults()) {
  try {
    const response = await fetcher(FEATURE_FLAGS_PATH, { credentials: "same-origin", cache: "no-store", signal: AbortSignal.timeout(3000) });
    if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return defaults;
    return parseFeatureFlags(await response.json(), defaults);
  } catch { return defaults; }
}
