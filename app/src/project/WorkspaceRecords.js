import { displayPosterCode, posterInventory } from "./InventoryPoster.js";
import { t } from "../i18n/language.js";
import { canUseArtworkWorkflow } from "./CloudProjectState.js";

const workspaceOrigins = new Set(["https://plotflow.phongtran.tech", "https://plotflow-ui-staging.phongtran7076.workers.dev"]);
export const salesPath = typeof location !== "undefined" && location.origin === "https://plotflow.phongtran.tech"
  ? "/projects/sales"
  : "/sales";
export const workspaceProjectId = "vinhomes-saigon-park";

export function canUseWorkspaceRecords(projectId) {
  return typeof location !== "undefined" && workspaceOrigins.has(location.origin) && canUseArtworkWorkflow(projectId);
}

export async function workspaceRecord(path, options = {}) {
  const response = await fetch(`/v1/projects/${workspaceProjectId}/${path}`, {
    credentials: "same-origin", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(25000), ...options,
  });
  if (!response.ok) {
    if (response.status === 403) throw new Error(t("Your project role does not allow this action."));
    if (response.status === 409) throw new Error(t("Approve the current artwork and save that version before sharing it with Sales."));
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

// Prices come from the Sheet. Revoke a published image if its approved prices
// differ from the refreshed inventory or its unit is no longer listed.
export async function checkPublishedPrices(projectId, pricesByCode, inventoryId = "common") {
  if (!canUseWorkspaceRecords(projectId)) return;
  const sales = await readWorkspaceRecord("sales");
  const items = sales.items.filter(item => posterInventory(item.code) === inventoryId);
  for (let index = 0; index < items.length; index += 400) {
    const entries = items.slice(index, index + 400).map(({ id, code }) => ({
      id, code, prices: pricesByCode.get(displayPosterCode(code)) ?? null,
    }));
    await writeWorkspaceRecord("sales", { action: "check-prices", entries });
  }
}
