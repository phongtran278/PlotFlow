import { FEATURE_FLAGS_PATH, RELEASE_METADATA_PATH, featureFlagsResponse, releaseMetadataResponse } from "../src/product/featureFlags.js";
import { cmsGateway } from "./cms-gateway.mjs";
import { PROJECTS } from "../src/product/projectCatalog.js";

const legacyLogin = new Set(["/login", "/login/", "/login.html"]);
const publicPage = new Set(["/", "/pricing", "/access-denied", "/session-expired", "/du-an", ...PROJECTS.flatMap(({ id }) => [`/du-an/${id}`, `/du-an/${id}/overview`, `/du-an/${id}/detail`])]);

async function publicEntry(request, assets) {
  const url = new URL(request.url);
  if (!legacyLogin.has(url.pathname) && !publicPage.has(url.pathname.replace(/\/$/, "") || "/")) return null;
  if (!["GET", "HEAD"].includes(request.method)) {
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  if (legacyLogin.has(url.pathname)) return Response.redirect(new URL("/", url), 308);
  const page = await assets.fetch(new Request(new URL("/site/index.html", url), request));
  const response = new Response(page.body, page);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return response;
}

const STAGING_ORIGIN = "https://plotflow-ui-staging.phongtran7076.workers.dev";
const PROJECT_PATH = "/v1/projects/vinhomes-saigon-park";
const STATE_PATH = `${PROJECT_PATH}/state`;
const RECORDS_PATH = /^\/(?:profile|members|release-review|sales(?:\/[A-Z0-9][A-Z0-9-]{0,39}\/[a-f0-9-]{36})?|units\/[A-Z0-9][A-Z0-9-]{0,39}\/versions(?:\/[a-f0-9-]{36})?)$/;
const GREEN_PARADISE_INVENTORY_PATH = /^\/v1\/projects\/vinhomes-green-paradise\/inventories\/[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PRESENCE_PATH = /^\/units\/[A-Z0-9][A-Z0-9-]{0,31}\/(?:presence|cursor)$/;

export default {
  async fetch(request, env) {
    const { origin, pathname } = new URL(request.url);
    const cmsResponse = await cmsGateway(request, env);
    if (cmsResponse) return cmsResponse;
    if (pathname === FEATURE_FLAGS_PATH || pathname === RELEASE_METADATA_PATH) {
      if (origin !== STAGING_ORIGIN) return new Response("Not Found", { status: 404 });
      return pathname === FEATURE_FLAGS_PATH ? featureFlagsResponse(request, "staging", env) : releaseMetadataResponse(request, env.ASSETS);
    }
    if (!pathname.startsWith("/v1/")) return (await publicEntry(request, env.ASSETS)) || env.ASSETS.fetch(request);
    const resource = pathname.startsWith(PROJECT_PATH) ? pathname.slice(PROJECT_PATH.length) : "";
    const isWorkspaceResource = PRESENCE_PATH.test(resource) || RECORDS_PATH.test(resource);
    if (origin !== STAGING_ORIGIN || (pathname !== STATE_PATH && !isWorkspaceResource && !GREEN_PARADISE_INVENTORY_PATH.test(pathname))) {
      return new Response("Not Found", { status: 404 });
    }
    // State API verifies the Access assertion, staging ACL and ETag.
    return env.STATE_API.fetch(request);
  },
};

