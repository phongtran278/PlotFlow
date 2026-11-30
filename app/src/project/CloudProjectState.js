import { canUseLegacyProjectStorage, isProjectCloudKey, validateCloudSnapshot, mergeProjectCloudStorage } from "./ProjectCloudScope.js";

const CLOUD_STATE_URL = import.meta.env.VITE_PROJECT_STATE_URL || "";
const CLOUD_PROJECT_ID = import.meta.env.VITE_CLOUD_PROJECT_ID || "vinhomes-saigon-park";
const STATE_API_BASE_URL = (import.meta.env.VITE_STATE_API_BASE_URL || "").replace(/\/$/, "");
// The dedicated Cloudflare staging UI may only use the stable staging API.
const STAGING_UI_ORIGIN = "https://plotflow-ui-staging.phongtran7076.workers.dev";
const STAGING_API_ORIGIN = "https://plotflow-state-api-staging.phongtran7076.workers.dev";
const PRODUCTION_ORIGIN = "https://plotflow.phongtran.tech";
const browserOrigin = typeof window !== "undefined" ? window.location.origin : "";
const cloudflareHost = typeof window !== "undefined" && window.location.hostname.endsWith(".workers.dev");
const stagingHost = browserOrigin === STAGING_UI_ORIGIN;
const stagingBuild = import.meta.env.VITE_PLOTFLOW_PRIVATE_STAGING === "1";
const productionBuild = import.meta.env.VITE_PLOTFLOW_PRIVATE_PRODUCTION === "1";
const productionHost = browserOrigin === PRODUCTION_ORIGIN;
const privateWorkspace = stagingHost || (productionBuild && productionHost);
const API_MODE = Boolean(STATE_API_BASE_URL) && (productionBuild
  ? productionHost && STATE_API_BASE_URL === PRODUCTION_ORIGIN && !CLOUD_STATE_URL
  : !stagingBuild && !cloudflareHost || stagingHost && STATE_API_BASE_URL === STAGING_API_ORIGIN && !CLOUD_STATE_URL);
const LEGACY_ENABLED = Boolean(CLOUD_STATE_URL) && !cloudflareHost && !stagingBuild && !productionBuild;
const STATE_API_URL = API_MODE ? `${STATE_API_BASE_URL}/v1/projects/${encodeURIComponent(CLOUD_PROJECT_ID)}/state` : "";
const TRANSPORT = (API_MODE || stagingBuild || productionBuild) ? "state-api" : "legacy";
const SAVE_DELAY_MS = 900;
const CONFIRMED_CACHE_KEY = `plotflow-confirmed-cloud-cache:${CLOUD_PROJECT_ID}`;

function storageSignature(storage) {
  return JSON.stringify(Object.entries(storage).sort(([a], [b]) => a.localeCompare(b)));
}

function isConfirmedCache(storage) {
  if (!productionBuild) return false;
  try { return window.localStorage.getItem(CONFIRMED_CACHE_KEY) === storageSignature(storage); }
  catch { return false; }
}

function rememberConfirmedCache(storage) {
  if (!productionBuild) return;
  try { window.localStorage.setItem(CONFIRMED_CACHE_KEY, storageSignature(storage)); }
  catch { /* A cache without a confirmed baseline is treated conservatively. */ }
}



let saveTimer = 0;
let saving = false;
let saveAgain = false;
let suspendTracking = false;
let installed = false;
let remoteEtag = null;
let cloudRole = null;
let remoteStorage = {};
let writeBlocked = false;
let bootstrapComplete = false;
let migrationReviewAvailable = false;
// Only expose bounded, non-sensitive diagnostic codes, never response bodies or URLs.
function cloudLoadFailure(code) {
  return Object.assign(new Error("Cloud state load failed: " + code), { cloudDiagnostic: code });
}
function notifyState(status, diagnostic = null) {
  if (typeof window !== "undefined") {
    window.__plotflowCloudStateStatus = { status, diagnostic, transport: TRANSPORT };
    window.dispatchEvent(new CustomEvent("plotflow-cloud-state-status", {
      detail: { status, diagnostic, projectId: CLOUD_PROJECT_ID, transport: TRANSPORT },
    }));
  }
}
function normalizeEtag(raw) {
  const value = String(raw || "");
  return /^"[^"\r\n]+"$/.test(value) ? value : null;
}

function shouldShareKey(key = "") {
  return isProjectCloudKey(CLOUD_PROJECT_ID, key);
}

function collectStorage({ strict = false } = {}) {
  const storage = {};
  try {
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (!shouldShareKey(key)) continue;
      const value = window.localStorage.getItem(key);
      if (value !== null) storage[key] = value;
    }
  } catch (error) {
    if (strict) throw error;
    // Local cache is optional; cloud sync must never block the app.
  }
  return storage;
}

function applyStorage(snapshot = {}) {
  suspendTracking = true;
  try {
    const currentKeys = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (shouldShareKey(key)) currentKeys.push(key);
    }
    // Avoid emitting a change in other tabs for values already in sync.
    currentKeys.forEach((key) => {
      if (!Object.hasOwn(snapshot, key)) window.localStorage.removeItem(key);
    });
    Object.entries(snapshot).forEach(([key, value]) => {
      if (shouldShareKey(key) && typeof value === "string" && window.localStorage.getItem(key) !== value) {
        window.localStorage.setItem(key, value);
      }
    });
  } catch {
    // Keep whatever local data is available when storage is restricted.
  } finally {
    suspendTracking = false;
  }
}

async function readCloudState() {
  if (!API_MODE && !LEGACY_ENABLED) return null;
  let response;
  try {
    response = await fetch(API_MODE ? STATE_API_URL : CLOUD_STATE_URL, {
      method: "GET", cache: "no-store", credentials: API_MODE ? "include" : "same-origin",
      ...(API_MODE ? { redirect: "error", signal: AbortSignal.timeout(15000) } : {}),
    });
  } catch (error) {
    if (!API_MODE) throw error;
    throw cloudLoadFailure(error?.name === "TimeoutError" || error?.name === "AbortError"
      ? "timeout" : "network_or_access");
  }
  if (!API_MODE && response.status === 404) throw new Error("Cloud snapshot missing; manual recovery required");
  if (!response.ok) {
    if (!API_MODE) throw new Error(`Cloud state GET failed (${response.status})`);
    if (response.status === 403) {
      let reason;
      if (response.headers.get("content-type")?.includes("application/json")) {
        try { reason = (await response.json())?.error; }
        catch { /* An unreadable response cannot identify the source of a denial. */ }
      }
      if (reason === "forbidden") throw cloudLoadFailure("access_denied");
      if (reason === "origin_not_allowed") throw cloudLoadFailure("origin_not_allowed");
      throw cloudLoadFailure("unclassified_forbidden");
    }
    const codes = { 401: "authentication_required", 404: "endpoint_not_found",
      502: "storage_unavailable", 503: "service_unavailable" };
    throw cloudLoadFailure(codes[response.status] || "http_error");
  }
  let value;
  try {
    value = validateCloudSnapshot(await response.json(), CLOUD_PROJECT_ID);
  } catch (error) {
    if (!API_MODE) throw error;
    throw cloudLoadFailure("invalid_snapshot");
  }
  if (API_MODE) {
    const etag = normalizeEtag(response.headers.get("x-plotflow-state-etag"));
    if (!etag) throw cloudLoadFailure("missing_read_version");
    remoteEtag = etag;
    cloudRole = response.headers.get("x-plotflow-state-role");
  }
  remoteStorage = { ...value.storage };
  return value;
}

async function writeCloudState() {
  if ((!API_MODE && !LEGACY_ENABLED) || !bootstrapComplete || writeBlocked || cloudRole === "viewer") return false;
  if (API_MODE && !remoteEtag) return false;
  if (saving) {
    saveAgain = true;
    return false;
  }

  saving = true;
  try {
    const payload = {
      version: 1,
      projectId: CLOUD_PROJECT_ID,
      updatedAt: new Date().toISOString(),
      storage: mergeProjectCloudStorage(CLOUD_PROJECT_ID, remoteStorage, collectStorage()),
    };
    const response = await fetch(API_MODE ? STATE_API_URL : CLOUD_STATE_URL, {
      method: "PUT",
      credentials: API_MODE ? "include" : "same-origin",
      headers: API_MODE ? {
        "Content-Type": "application/json; charset=utf-8",
        "If-Match": remoteEtag,
      } : {
        "Content-Type": "application/json; charset=utf-8",
        "x-ms-blob-type": "BlockBlob",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
      ...(API_MODE ? { redirect: "error", signal: AbortSignal.timeout(15000) } : {}),
    });
    if (API_MODE && response.status === 403) {
      writeBlocked = true;
      notifyState("write_access_denied");
      return false;
    }
    if (API_MODE && response.status === 412) {
      writeBlocked = true;
      notifyState("version_conflict");
      return false;
    }
    if (!response.ok) throw new Error(`Cloud state PUT failed (${response.status})`);
    if (API_MODE) {
      const nextEtag = normalizeEtag(response.headers.get("x-plotflow-state-etag") || response.headers.get("etag"));
      if (!nextEtag) {
        writeBlocked = true;
        notifyState("missing_write_version");
        return false;
      }
      remoteEtag = nextEtag;
    }
    remoteStorage = payload.storage;
    rememberConfirmedCache(Object.fromEntries(Object.entries(payload.storage).filter(([key]) => shouldShareKey(key))));
    if (API_MODE && !writeBlocked) notifyState("saved");
    window.dispatchEvent(new CustomEvent("plotflow-cloud-state-saved", {
      detail: { projectId: CLOUD_PROJECT_ID, updatedAt: payload.updatedAt },
    }));
    return true;
  } catch (error) {
    if (API_MODE) { writeBlocked = true; notifyState("save_error"); }
    console.warn("[PlotFlow] cloud state save skipped:", error);
    return false;
  } finally {
    saving = false;
    if (saveAgain) {
      saveAgain = false;
      scheduleCloudSave(250);
    }
  }
}

function scheduleCloudSave(delay = SAVE_DELAY_MS) {
  if ((!API_MODE && !LEGACY_ENABLED) || suspendTracking || !bootstrapComplete || writeBlocked || cloudRole === "viewer") return;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    saveTimer = 0;
    void writeCloudState();
  }, delay);
}

function installStorageTracking() {
  if (installed || typeof Storage === "undefined") return;
  installed = true;

  const nativeSetItem = Storage.prototype.setItem;
  const nativeRemoveItem = Storage.prototype.removeItem;
  const nativeClear = Storage.prototype.clear;

  Storage.prototype.setItem = function plotflowCloudSetItem(key, value) {
    const tracked = this === window.localStorage && shouldShareKey(key);
    const changed = tracked && this.getItem(key) !== String(value);
    nativeSetItem.call(this, key, value);
    if (changed) scheduleCloudSave();
  };

  Storage.prototype.removeItem = function plotflowCloudRemoveItem(key) {
    const changed = this === window.localStorage && shouldShareKey(key) && this.getItem(key) !== null;
    nativeRemoveItem.call(this, key);
    if (changed) scheduleCloudSave();
  };

  Storage.prototype.clear = function plotflowCloudClear() {
    const hadSharedData = this === window.localStorage && Object.keys(collectStorage()).length > 0;
    nativeClear.call(this);
    if (hadSharedData) scheduleCloudSave();
  };

  // Same-origin tabs share localStorage. Stop automatic writes when another
  // tab changes a tracked key; ETag alone cannot isolate that shared cache.
  if (API_MODE && privateWorkspace) window.addEventListener("storage", (event) => {
    if (cloudRole === "viewer" || event.storageArea !== window.localStorage || (event.key !== null && !shouldShareKey(event.key))) return;
    writeBlocked = true;
    window.clearTimeout(saveTimer);
    saveTimer = 0;
    notifyState("version_conflict");
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && saveTimer) {
      window.clearTimeout(saveTimer);
      saveTimer = 0;
      void writeCloudState();
    }
  });
}

export async function bootstrapCloudProjectState() {
  if (!API_MODE && (stagingBuild || productionBuild) && privateWorkspace) {
    writeBlocked = true;
    notifyState("load_error", "transport_config");
  }
  if ((!API_MODE && !LEGACY_ENABLED) || typeof window === "undefined" || new URLSearchParams(window.location.search).get("design-system") === "1") {
    installStorageTracking();
    return { enabled: false, projectId: CLOUD_PROJECT_ID };
  }

  if (!API_MODE && !canUseLegacyProjectStorage(CLOUD_PROJECT_ID)) {
    writeBlocked = true;
    notifyState("manual_migration_required");
    return { enabled: false, projectId: CLOUD_PROJECT_ID, transport: "legacy" };
  }

  try {
    const cloud = await readCloudState();
    const cloudStorage = cloud.storage;
    const scoped = Object.fromEntries(Object.entries(cloudStorage).filter(([key]) => shouldShareKey(key)));
    const local = collectStorage();
    const hasRemote = Object.keys(scoped).length > 0;
    const differs = Object.keys(local).length > 0 && storageSignature(local) !== storageSignature(scoped);
    if (differs && (!hasRemote || (API_MODE && privateWorkspace)) && !isConfirmedCache(local)) {
      writeBlocked = true;
      migrationReviewAvailable = API_MODE && privateWorkspace;
      notifyState(cloudRole === "viewer" ? "read_only_local_changes" : "manual_migration_required");
    } else {
      if (hasRemote || isConfirmedCache(local)) applyStorage(scoped);
      rememberConfirmedCache(scoped);
      if (API_MODE) notifyState(cloudRole === "viewer" ? "read_only" : "connected");
      if (hasRemote) console.info(`[PlotFlow] cloud project restored: ${CLOUD_PROJECT_ID}`);
    }
  } catch (error) {
    writeBlocked = true;
    if (API_MODE && error?.cloudDiagnostic === "access_denied") notifyState("access_denied");
    else notifyState("load_error", API_MODE ? error?.cloudDiagnostic || "unknown" : null);
    console.warn("[PlotFlow] cloud state unavailable; using local cache:", error);
  }

  bootstrapComplete = true;
  installStorageTracking();
  return { enabled: true, projectId: CLOUD_PROJECT_ID, transport: TRANSPORT };
}

export function canEditUnitProfiles() {
  if (!API_MODE) return !privateWorkspace && !productionBuild && !stagingBuild;
  return bootstrapComplete && !writeBlocked && (cloudRole === "editor" || cloudRole === "admin");
}

export function flushCloudProjectState() {
  return writeCloudState();
}


// Read-only review of the last verified remote snapshot and the current local
// project cache. Never expose credentials, ETag, or unrelated project keys.
export function getCloudConflictReview() {
  if (!API_MODE || !privateWorkspace || !bootstrapComplete || !writeBlocked
      || !migrationReviewAvailable || !remoteEtag) return null;
  const local = collectStorage({ strict: true });
  const remote = Object.fromEntries(Object.entries(remoteStorage).filter(([key]) => shouldShareKey(key)));
  const own = (object, key) => Object.hasOwn(object, key);
  const comparison = [...new Set([...Object.keys(local), ...Object.keys(remote)])].sort().map(key => ({
    key,
    status: !own(local, key) ? "remote_only" : !own(remote, key) ? "local_only"
      : local[key] === remote[key] ? "same" : "different",
  }));
  return {
    format: productionBuild ? "plotflow-production-conflict-backup-v1" : "plotflow-staging-conflict-backup-v1",
    projectId: CLOUD_PROJECT_ID,
    capturedAt: new Date().toISOString(),
    remoteSnapshot: "last_successful_read_this_session",
    local: { version: 1, projectId: CLOUD_PROJECT_ID, storage: local },
    remote: { version: 1, projectId: CLOUD_PROJECT_ID, storage: remote },
    comparison,
  };
}


// Reset only the backed-up, project-scoped local state. Cloud remains untouched.
// Keep writes blocked until a fresh page bootstrap reads the current cloud version.
export function resetLocalCloudConflict(expectedLocal) {
  if (!["manual_migration_required", "read_only_local_changes"].includes(window.__plotflowCloudStateStatus?.status)) return "unavailable";
  const review = getCloudConflictReview();
  if (!review || !expectedLocal || typeof expectedLocal !== "object") return "unavailable";
  const current = review.local.storage;
  const keys = Object.keys(current);
  if (keys.length !== Object.keys(expectedLocal).length ||
      keys.some(key => !Object.hasOwn(expectedLocal, key) || current[key] !== expectedLocal[key])) {
    return "backup_stale";
  }
  writeBlocked = true;
  window.clearTimeout(saveTimer);
  saveTimer = 0;
  suspendTracking = true;
  try {
    for (const key of keys) window.localStorage.removeItem(key);
    if (Object.keys(collectStorage({ strict: true })).length) throw new Error("Local reset incomplete");
    window.localStorage.removeItem(CONFIRMED_CACHE_KEY);
    migrationReviewAvailable = false;
    return "reset";
  } catch {
    // Best-effort rollback; the separately downloaded backup remains available.
    for (const key of keys) {
      try { window.localStorage.setItem(key, current[key]); } catch { /* retain backup */ }
    }
    return "storage_error";
  } finally {
    suspendTracking = false;
  }
}
