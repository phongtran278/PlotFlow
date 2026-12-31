import { FEATURE_FLAGS_PATH, RELEASE_METADATA_PATH, featureFlagsResponse, releaseMetadataResponse } from "../src/product/featureFlags.js";
import { cmsGateway } from "./cms-gateway.mjs";
import { sheetTabsResponse } from "./sheet-tabs.mjs";
import { verifyAccessJwt } from "../../services/state-api/src/auth.js";

import { PROJECTS } from "../src/product/projectCatalog.js";

const legacyLogin = new Set(["/login", "/login/", "/login.html"]);
const publicPage = new Set(["/", "/pricing", "/access-denied", "/session-expired", "/du-an", ...PROJECTS.flatMap(({ id }) => [`/du-an/${id}`, `/du-an/${id}/overview`, `/du-an/${id}/detail`])]);

async function publicEntry(request, env) {
  const url = new URL(request.url);
  if (!legacyLogin.has(url.pathname) && !publicPage.has(url.pathname.replace(/\/$/, "") || "/")) return null;
  if (!["GET", "HEAD"].includes(request.method)) {
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  if (legacyLogin.has(url.pathname)) return Response.redirect(new URL("/", url), 308);
  if (url.pathname === "/") {
    const project = PROJECTS.find(({ id }) => id === url.searchParams.get("project"));
    const mode = url.searchParams.get("mode");
    if (project || url.searchParams.get("workspace") === "1") {
      const suffix = mode === "overview" || mode === "detail" ? `/${mode}` : "";
      url.pathname = project ? `/du-an/${project.id}${suffix}` : "/du-an";
      for (const key of ["workspace", "project", "mode"]) url.searchParams.delete(key);
      return Response.redirect(url, 302);
    }
  }
  if (/^\/du-an(?:\/|$)/.test(url.pathname) && await verifyWorkspaceSessionCookie(request, env)) {
    url.pathname = `/projects${url.pathname.slice("/du-an".length)}`;
    return new Response(null, { status: 302, headers: { Location: url.href, "Cache-Control": "private, no-store" } });
  }
  const page = await env.ASSETS.fetch(new Request(new URL("/site/index.html", url), request));
  const response = new Response(page.body, page);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return response;
}

function extractAccessCookieToken(request) {
  const cookie = request.headers.get("Cookie") || "";
  return cookie.split(";").map(pair => pair.trim()).find(pair => pair.startsWith("CF_Authorization="))
    ?.slice("CF_Authorization=".length) || "";
}

function verifyWorkspaceSessionCookie(request, env) {
  const token = extractAccessCookieToken(request);
  return token ? verifyAccessJwt(new Request(request.url, {
    headers: { "Cf-Access-Jwt-Assertion": token },
  }), env).catch(() => null) : null;
}

function withAccessAssertion(request) {
  if (request.headers.get("Cf-Access-Jwt-Assertion")) return request;
  const token = extractAccessCookieToken(request);
  if (!token) return request;
  const headers = new Headers(request.headers);
  headers.set("Cf-Access-Jwt-Assertion", token);
  return new Request(request, { headers });
}

async function workspaceSession(request, env) {
  const headers = { "Cache-Control": "no-store" };
  if (request.method !== "GET") return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
  const identity = await verifyWorkspaceSessionCookie(request, env);
  return new Response(null, { status: identity ? 204 : 401, headers });
}

const PRODUCTION_ORIGIN = "https://plotflow.phongtran.tech";
const COLLABORATION_PATH = /^\/v1\/projects\/vinhomes-saigon-park\/units\/[A-Z0-9][A-Z0-9-]{0,31}\/(?:presence|cursor)$/;
const RECORDS_PATH = /^\/v1\/projects\/vinhomes-saigon-park\/(?:profile|members|units\/[A-Z0-9][A-Z0-9-]{0,39}\/versions(?:\/[0-9a-f-]{36})?|sales(?:\/[A-Z0-9][A-Z0-9-]{0,39}\/[a-f0-9-]{36})?)$/;
const STATE_PATH = /^\/v1\/projects\/[a-z0-9]+(?:-[a-z0-9]+)*\/state$/;
const WORKSPACE_ASSET = /^\/(?:assets|masterplan|overview-masterplan)\/[^/].*$/;
const WORKSPACE_PAGE = /^\/projects(?:\/|$)/;
const MARKETING_ASSET = /^\/site\/(?:plotflow\.svg|plotflow-og\.jpg|assets\/[a-zA-Z0-9_.-]+\.(?:js|css))$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.origin !== PRODUCTION_ORIGIN) {
      return new Response("Not Found", { status: 404 });
    }
    if (url.pathname === FEATURE_FLAGS_PATH) return featureFlagsResponse(request, "production", env);
    if (url.pathname === RELEASE_METADATA_PATH) return releaseMetadataResponse(request, env.ASSETS);
    if (url.pathname === "/site/session") return workspaceSession(request, env);
    if (url.pathname === "/v1/google-sheet-tabs") {
      const identity = await verifyAccessJwt(request, env).catch(() => null)
        || await verifyWorkspaceSessionCookie(request, env);
      return sheetTabsResponse(request, identity);
    }
    const cmsResponse = await cmsGateway(withAccessAssertion(request), env);
    if (cmsResponse) return cmsResponse;
    const entry = await publicEntry(request, env);
    if (entry) return entry;
    if (url.pathname.startsWith("/v1/")) {
      if (!STATE_PATH.test(url.pathname) && !COLLABORATION_PATH.test(url.pathname) && !RECORDS_PATH.test(url.pathname)) return new Response("Not Found", { status: 404 });
      // Access authenticates the custom domain. The State API independently
      // verifies the production audience, project role and write preconditions.
      return env.STATE_API.fetch(request);
    }
    if (MARKETING_ASSET.test(url.pathname)) return env.ASSETS.fetch(request);
    const isWorkspace = WORKSPACE_PAGE.test(url.pathname) || WORKSPACE_ASSET.test(url.pathname)
      || ["/favicon.svg", "/index.html"].includes(url.pathname);
    if (isWorkspace) {
      const identity = await verifyAccessJwt(request, env).catch(() => null);
      if (identity) return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  },
};

