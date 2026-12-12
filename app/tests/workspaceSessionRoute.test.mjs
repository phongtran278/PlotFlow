import test from "node:test";
import assert from "node:assert/strict";
import { readWorkspaceSession, workspaceReturnPath, workspaceSessionRedirect } from "../src/project/workspaceSessionRoute.js";

test("the homepage distinguishes an active session, a sign-in requirement and a failed check", async () => {
  for (const [status, expected] of [[204, "active"], [401, "signed-out"], [503, "unavailable"]]) {
    assert.equal(await readWorkspaceSession(async (path, options) => {
      assert.equal(path, "/site/session");
      assert.equal(options.credentials, "same-origin");
      assert.equal(options.redirect, "error");
      return new Response(null, { status });
    }), expected);
  }
  assert.equal(await readWorkspaceSession(async () => {
    throw new TypeError("Session check unavailable");
  }), "unavailable");
});

test("expired sessions resume the exact workspace route and forbidden users get access guidance", () => {
  const location = {
    pathname: "/projects/vinhomes-saigon-park/overview",
    search: "?handover=Gi%C3%A3n+x%C3%A2y",
    hash: "#map",
  };
  const expired = new URL(workspaceSessionRedirect("authentication_required", location), "https://example.test");
  assert.equal(expired.pathname, "/session-expired");
  assert.equal(workspaceReturnPath(expired.searchParams.get("returnTo")), location.pathname + location.search + location.hash);
  assert.equal(workspaceSessionRedirect("access_denied", location), "/access-denied");
  assert.equal(workspaceSessionRedirect("network_or_access", location), null);
  assert.equal(workspaceReturnPath("/projects/sales"), "/projects/sales");
  assert.equal(workspaceReturnPath("/projects/vinhomes-saigon-park/detail#detail-sheet-url"), "/projects/vinhomes-saigon-park/detail#detail-sheet-url");
});

test("a return destination can only point to a PlotFlow workspace page", () => {
  for (const destination of [
    "//example.test/projects", "https://example.test/projects", "/projects/../pricing",
    "/projects/../%2f%2fexample.test", "/projects\\evil.test", "/projects/studio/other",
    "/projects-elsewhere", "javascript:alert(1)", null,
  ]) assert.equal(workspaceReturnPath(destination), "/projects");
});
