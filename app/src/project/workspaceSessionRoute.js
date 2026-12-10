const WORKSPACE_PAGE = /^\/projects(?:\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/(?:overview|detail))?)?\/?$/;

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
