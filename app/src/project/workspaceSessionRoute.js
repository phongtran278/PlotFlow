const WORKSPACE_PAGE = /^\/projects(?:\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/(?:overview|detail))?)?\/?$/;

export async function readWorkspaceSession(fetchSession = fetch) {
  try {
    const response = await fetchSession("/site/session", {
      cache: "no-store",
      credentials: "same-origin",
      redirect: "error",
      signal: AbortSignal.timeout(2500),
    });
    if (response.status === 204) return "active";
    if (response.status === 401) return "signed-out";
  } catch {
    // Let Access verify the session on navigation if the public check is unavailable.
  }
  return "unavailable";
}

export function workspaceReturnPath(value) {
  if (typeof value !== "string" || !value.startsWith("/projects")) return "/projects";
  const url = new URL(value, "https://plotflow.invalid");
  if (!WORKSPACE_PAGE.test(url.pathname)) return "/projects";
  return url.pathname + url.search + url.hash;
}

export function workspaceSessionRedirect(diagnostic, { pathname, search, hash }) {
  if (diagnostic === "access_denied") return "/access-denied";
  if (diagnostic !== "authentication_required") return null;
  const returnTo = workspaceReturnPath(pathname + search + hash);
  return "/session-expired?" + new URLSearchParams({ returnTo });
}
