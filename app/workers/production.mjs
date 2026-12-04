const PRODUCTION_ORIGIN = "https://plotflow.phongtran.tech";
const COLLABORATION_PATH = /^\/v1\/projects\/vinhomes-saigon-park\/units\/[A-Z0-9][A-Z0-9-]{0,31}\/(?:presence|cursor)$/;
const STATE_PATH = /^\/v1\/projects\/[a-z0-9]+(?:-[a-z0-9]+)*\/state$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.origin !== PRODUCTION_ORIGIN) {
      return new Response("Not Found", { status: 404 });
    }
    // Public entry page only. Cloudflare Access must keep /projects and /v1/*
    // protected; configure a public-path override for "/" on the existing app.
    if (url.pathname === "/" || url.pathname === "/login" || url.pathname === "/login/") {
      if (!["GET", "HEAD"].includes(request.method)) {
        return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
      }
      if (url.pathname === "/login/") return Response.redirect(new URL("/", url), 308);
      const requestedLanguage = url.searchParams.get("lang");
      const explicitLanguage = requestedLanguage === "en" || requestedLanguage === "vi";
      const cookie = request.headers.get("Cookie") || "";
      const language = explicitLanguage ? requestedLanguage
        : /(?:^|;\s*)plotflow_language=vi(?:;|$)/.test(cookie) ? "vi" : "en";
      url.pathname = language === "vi" ? "/login.vi.html" : "/login.html";
      url.searchParams.delete("lang");
      const page = await env.ASSETS.fetch(new Request(url, request));
      const response = new Response(page.body, page);
      if (explicitLanguage) response.headers.set("Set-Cookie", `plotflow_language=${language}; Path=/; Max-Age=31536000; Secure; SameSite=Lax`);
      response.headers.set("Cache-Control", "no-store");
      response.headers.set("X-Content-Type-Options", "nosniff");
      response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
      response.headers.set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
      return response;
    }
    if (url.pathname.startsWith("/v1/")) {
      if (!STATE_PATH.test(url.pathname) && !COLLABORATION_PATH.test(url.pathname)) return new Response("Not Found", { status: 404 });
      // Access authenticates the custom domain. The State API independently
      // verifies the production audience, project role and write preconditions.
      return env.STATE_API.fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
