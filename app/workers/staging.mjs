const STAGING_ORIGIN = "https://plotflow-ui-staging.phongtran7076.workers.dev";
const PROJECT_PATH = "/v1/projects/vinhomes-saigon-park";
const STATE_PATH = `${PROJECT_PATH}/state`;
const RECORDS_PATH = /^\/(?:profile|members|sales(?:\/[A-Z0-9][A-Z0-9-]{0,39}\/[a-f0-9-]{36})?|units\/[A-Z0-9][A-Z0-9-]{0,39}\/versions(?:\/[a-f0-9-]{36})?)$/;
const PRESENCE_PATH = /^\/units\/[A-Z0-9][A-Z0-9-]{0,31}\/(?:presence|cursor)$/;

export default {
  async fetch(request, env) {
    const { origin, pathname } = new URL(request.url);
    if (!pathname.startsWith("/v1/")) return env.ASSETS.fetch(request);
    const resource = pathname.startsWith(PROJECT_PATH) ? pathname.slice(PROJECT_PATH.length) : "";
    const isWorkspaceResource = PRESENCE_PATH.test(resource) || RECORDS_PATH.test(resource);
    if (origin !== STAGING_ORIGIN || (pathname !== STATE_PATH && !isWorkspaceResource)) {
      return new Response("Not Found", { status: 404 });
    }
    // State API verifies the Access assertion, staging ACL and ETag.
    return env.STATE_API.fetch(request);
  },
};
