const legacyLogin = new Set(["/login", "/login/", "/login.html"]);
const publicPage = new Set(["/", "/pricing", "/pricing/", "/access-denied"]);

async function publicEntry(request, assets) {
  const url = new URL(request.url);
  if (!legacyLogin.has(url.pathname) && !publicPage.has(url.pathname)) return null;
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

const PRODUCTION_ORIGIN = "https://plotflow.phongtran.tech";
const COLLABORATION_PATH = /^\/v1\/projects\/vinhomes-saigon-park\/units\/[A-Z0-9][A-Z0-9-]{0,31}\/(?:presence|cursor)$/;
const STATE_PATH = /^\/v1\/projects\/[a-z0-9]+(?:-[a-z0-9]+)*\/state$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.origin !== PRODUCTION_ORIGIN) {
      return new Response("Not Found", { status: 404 });
    }
    const entry = await publicEntry(request, env.ASSETS);
    if (entry) return entry;
    if (url.pathname.startsWith("/v1/")) {
      if (!STATE_PATH.test(url.pathname) && !COLLABORATION_PATH.test(url.pathname)) return new Response("Not Found", { status: 404 });
      // Access authenticates the custom domain. The State API independently
      // verifies the production audience, project role and write preconditions.
      return env.STATE_API.fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
