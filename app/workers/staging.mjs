const STAGING_ORIGIN = "https://plotflow-ui-staging.phongtran7076.workers.dev";
const STATE_PATH = "/v1/projects/vinhomes-saigon-park/state";

export default {
  async fetch(request, env) {
    const { origin, pathname } = new URL(request.url);
    if (!pathname.startsWith("/v1/")) return env.ASSETS.fetch(request);
    if (origin !== STAGING_ORIGIN || pathname !== STATE_PATH) {
      return new Response("Not Found", { status: 404 });
    }
    // State API verifies the Access assertion, staging ACL and ETag.
    return env.STATE_API.fetch(request);
  },
};
