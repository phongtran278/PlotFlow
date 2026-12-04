import { t } from "../i18n/language.js";
import { canUseArtworkWorkflow } from "./CloudProjectState.js";

const stagingOrigin = "https://plotflow-ui-staging.phongtran7076.workers.dev";
export const workspaceProjectId = "vinhomes-saigon-park";

export function canUseWorkspaceRecords(projectId) {
  return typeof location !== "undefined" && location.origin === stagingOrigin && canUseArtworkWorkflow(projectId);
}

export async function workspaceRecord(path, options = {}) {
  const response = await fetch(`/v1/projects/${workspaceProjectId}/${path}`, {
    credentials: "same-origin", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(25000), ...options,
  });
  if (!response.ok) {
    if (response.status === 403) throw new Error(t("Your project role does not allow this action."));
    if (response.status === 413) throw new Error(t("The artwork is too large to save as a version."));
    throw new Error(t("Unable to complete this action. Please try again."));
  }
  return response;
}

export async function readWorkspaceRecord(path, options) {
  return (await workspaceRecord(path, options)).json();
}

export function writeWorkspaceRecord(path, body) {
  return readWorkspaceRecord(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}
