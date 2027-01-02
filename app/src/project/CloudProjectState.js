import { createDesignDraft } from "./DesignDraft.js";
import { captureDesignScope, designScopeKey, discardDesignScope, isOverviewDesignKey } from "./DesignSaveScope.js";
import { runQueuedDesignSave } from "./DesignSaveRequest.js";
import { isDesignStorageKey } from "../../../services/state-api/src/design-storage.js";
import { canUseLegacyProjectStorage, isProjectCloudKey, validateCloudSnapshot, mergeProjectCloudStorage, reconcileProjectStorage, collectVspUnitChanges, recoverMissingProjectDraft } from "./ProjectCloudScope.js";

const CLOUD_STATE_URL = import.meta.env.VITE_PROJECT_STATE_URL || "";
const CLOUD_PROJECT_ID = import.meta.env.VITE_CLOUD_PROJECT_ID || "vinhomes-saigon-park";
const STATE_API_BASE_URL = (import.meta.env.VITE_STATE_API_BASE_URL || "").replace(/\/$/, "");
// Staging and production use their own origin and Access application.
const STAGING_UI_ORIGIN = "https://plotflow-ui-staging.phongtran7076.workers.dev";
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
  : !stagingBuild && !cloudflareHost || stagingHost && STATE_API_BASE_URL === STAGING_UI_ORIGIN && !CLOUD_STATE_URL);
const LEGACY_ENABLED = Boolean(CLOUD_STATE_URL) && !cloudflareHost && !stagingBuild && !productionBuild;
const STATE_API_URL = API_MODE ? `${STATE_API_BASE_URL}/v1/projects/${encodeURIComponent(CLOUD_PROJECT_ID)}/state` : "";
const TRANSPORT = (API_MODE || stagingBuild || productionBuild) ? "state-api" : "legacy";
const SAVE_DELAY_MS = 900;
const CONFIRMED_CACHE_KEY = `plotflow-confirmed-cloud-cache:${CLOUD_PROJECT_ID}`;
const VSP_WORKSPACE = API_MODE && privateWorkspace && CLOUD_PROJECT_ID === "vinhomes-saigon-park";
const RECOVERY_DRAFTS_KEY = `plotflow-cloud-recovery-drafts:${CLOUD_PROJECT_ID}`;

function storageSignature(storage) {
  return JSON.stringify(Object.entries(storage).sort(([a], [b]) => a.localeCompare(b)));
}

function readConfirmedCache() {
  if (!privateWorkspace) return null;
  try {
    const entries = JSON.parse(window.localStorage.getItem(CONFIRMED_CACHE_KEY));
    if (!Array.isArray(entries)) return null;
    const confirmed = Object.create(null);
    for (const entry of entries) {
      if (!Array.isArray(entry) || entry.length !== 2 || !shouldShareKey(entry[0])
          || typeof entry[1] !== "string" || Object.hasOwn(confirmed, entry[0])) return null;
      confirmed[entry[0]] = entry[1];
    }
    return confirmed;
  } catch {
    return null;
  }
}

function rememberConfirmedCache(storage) {
  if (!privateWorkspace) return;
  try { window.localStorage.setItem(CONFIRMED_CACHE_KEY, storageSignature(storage)); }
  catch { /* A cache without a confirmed baseline is treated conservatively. */ }
}



let saveTimer = 0;
let saving = false;
let saveAgain = false;
let suspendTracking = false;
let installed = false;
let confirmedStorageRead = null;
let remoteEtag = null;
let unitRevisions = null;
let cloudRole = null;
let remoteStorage = {};
let writeBlocked = false;
let bootstrapComplete = false;
let migrationReviewAvailable = false;
const designDraft = createDesignDraft();
const posters = designDraft.posters;
let activePoster = null;
let designView = { mode: "detail", projectId: CLOUD_PROJECT_ID, inventoryId: "", group: "", inventoryLabel: "" };
let designSaveScope = 0;
const savedByScope = new Map();
function designContext() { return { ...designView, poster: activePoster }; }
export function setDesignDraftView(view) {
  const previous = designScopeKey(designContext());
  designView = view;
  if (previous !== designScopeKey(designContext())) { designSaveScope += 1; designConflicts = []; }
  notifyDesignDraft();
}
export function setDesignDraftPoster(code) {
  const previous = designScopeKey(designContext());
  activePoster = code;
  if (previous !== designScopeKey(designContext())) { designSaveScope += 1; designConflicts = []; }
  notifyDesignDraft();
}
function draftFor(key) { return posters.handles(key) ? posters : designDraft; }
const DESIGN_SAVE_META = "plotflow-design-save-meta-v1";
let designSaveSupported = false;
let designSaveInProgress = false;
let designSaveRequested = false;
let designSaveWaiting = false;
let designConflicts = [];
let failedDraftArchive = false;
function manualSaveAllowed() {
  // A same-origin cache event stops general writes, but a versioned design
  // patch can still be checked against the authoritative cloud snapshot.
  return !writeBlocked || window.__plotflowCloudStateStatus?.status === "version_conflict";
}

export function usesManualDesignSave() {
  return VSP_WORKSPACE && (stagingHost || productionHost) && designSaveSupported;
}

function notifyDesignDraft() {
  if (usesManualDesignSave() && bootstrapComplete && !designSaveInProgress) {
    try {
      const { shared, batch } = captureDesignScope(designDraft, designContext());
      designConflicts = [
        ...designDraft.plan(remoteStorage, shared).conflicts,
        ...posters.plan(remoteStorage, batch).conflicts,
      ];
    } catch { /* Preserve the existing review if an opaque legacy map cannot be parsed. */ }
  }
  window.dispatchEvent(new Event("plotflow-design-draft"));
}

function readProjectSaveMeta() {
  const raw = remoteStorage?.[DESIGN_SAVE_META]
    || (typeof window !== "undefined" ? window.localStorage?.getItem(DESIGN_SAVE_META) : null);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && parsed.by && parsed.at ? parsed : null;
  } catch {
    return null;
  }
}

export function getDesignDraftStatus() {
  const context = designContext();
  const { shared, batch } = captureDesignScope(designDraft, context);
  const dirty = Boolean(shared.size || batch.size);
  return { dirty, saving: designSaveInProgress, requesting: designSaveRequested, waiting: designSaveWaiting,
    context, scope: designSaveScope, conflicts: designConflicts, failedDraftArchive,
    allDirty: designDraft.dirty() || posters.dirty(),
    dirtyUnitCount: posters.dirtyUnitCount(),
    overviewDirty: designDraft.dirty(isOverviewDesignKey),
    otherDirty: context.mode === "overview"
      ? designDraft.dirty(key => !isOverviewDesignKey(key)) || posters.dirty()
      : designDraft.dirty(isOverviewDesignKey) || (posters.dirty() && !batch.size) || posters.dirtyUnitCount() > (batch.size ? 1 : 0),
    lastSaved: savedByScope.get(designScopeKey(context)) || null,
    projectLastSaved: readProjectSaveMeta(),
    writable: context.projectId === CLOUD_PROJECT_ID && Boolean(designScopeKey(context)) && bootstrapComplete && manualSaveAllowed() && cloudRole !== null && cloudRole !== "viewer" };
}
// Only expose bounded, non-sensitive diagnostic codes, never response bodies or URLs.
function cloudLoadFailure(code, retryable = false) {
  return Object.assign(new Error("Cloud state load failed: " + code), { cloudDiagnostic: code, retryable });
}
function notifyState(status, diagnostic = null, conflicts = []) {
  if (typeof window !== "undefined") {
    window.__plotflowCloudStateStatus = { status, diagnostic, conflicts, transport: TRANSPORT };
    window.dispatchEvent(new CustomEvent("plotflow-cloud-state-status", {
      detail: { status, diagnostic, conflicts, projectId: CLOUD_PROJECT_ID, transport: TRANSPORT },
    }));
  }
}
function normalizeEtag(raw) {
  const value = String(raw || "");
  return /^"[^"\r\n]+"$/.test(value) ? value : null;
}

function shouldShareKey(key = "") {
  return isProjectCloudKey(CLOUD_PROJECT_ID, key)
    || (usesManualDesignSave() && isDesignStorageKey(CLOUD_PROJECT_ID, key));
}

function collectStorage({ strict = false } = {}) {
  const storage = {};
  const localStorage = window.localStorage;
  const readConfirmed = confirmedStorageRead || ((key) => localStorage.getItem(key));
  try {
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (!shouldShareKey(key)) continue;
      const value = readConfirmed(key);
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

async function readCloudState({ timeoutMs = 15000 } = {}) {
  if (!API_MODE && !LEGACY_ENABLED) return null;
  let response;
  try {
    response = await fetch(API_MODE ? STATE_API_URL : CLOUD_STATE_URL, {
      method: "GET", cache: "no-store", credentials: API_MODE ? "include" : "same-origin",
      ...(API_MODE ? { redirect: "error", signal: AbortSignal.timeout(timeoutMs) } : {}),
    });
  } catch (error) {
    if (!API_MODE) throw error;
    throw cloudLoadFailure(error?.name === "TimeoutError" || error?.name === "AbortError"
      ? "timeout" : "network_or_access", true);
  }
  if (!API_MODE && response.status === 404) throw new Error("Cloud snapshot missing; manual recovery required");
  if (!response.ok) {
    if (!API_MODE) throw new Error(`Cloud state GET failed (${response.status})`);
    const codes = { 401: "authentication_required", 403: "access_denied", 404: "endpoint_not_found",
      502: "storage_unavailable", 503: "service_unavailable" };
    throw cloudLoadFailure(codes[response.status] || "http_error", [500, 502, 503, 504].includes(response.status));
  }
  let value;
  try {
    value = validateCloudSnapshot(await response.json(), CLOUD_PROJECT_ID);
  } catch (error) {
    if (!API_MODE) throw error;
    if (error?.name === "TimeoutError" || error?.name === "AbortError") throw cloudLoadFailure("timeout", true);
    throw cloudLoadFailure("invalid_snapshot");
  }
  if (API_MODE) {
    const etag = normalizeEtag(response.headers.get("x-plotflow-state-etag"));
    if (!etag) throw cloudLoadFailure("missing_read_version");
    remoteEtag = etag;
    cloudRole = response.headers.get("x-plotflow-state-role");
  }
  designSaveSupported = response.headers.get("x-plotflow-design-save") === "1";
  unitRevisions = readUnitRevisions(value.unitRevisions, remoteEtag);
  remoteStorage = { ...value.storage };
  return value;
}

// Retry only an initial, read-only State API request. The existing version
// reconciliation still runs once, after a validated snapshot arrives.
const STARTUP_RETRY_DELAYS = [750, 1750];
async function readCloudStateAtStartup() {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return { cloud: await readCloudState({ timeoutMs: attempt === 0 ? 15000 : 5000 }), retried: attempt > 0 };
    } catch (error) {
      if (!VSP_WORKSPACE || !error?.retryable || attempt >= STARTUP_RETRY_DELAYS.length) throw error;
      notifyState("reconnecting");
      await new Promise(resolve => window.setTimeout(resolve, STARTUP_RETRY_DELAYS[attempt]));
    }
  }
}

function scopedStorage(storage) {
  return Object.fromEntries(Object.entries(storage).filter(([key]) => shouldShareKey(key)));
}

function reconcileCloudStorage(base, local, cloud, { live = false } = {}) {
  const options = { live, designFields: VSP_WORKSPACE };
  if (!unitRevisions) return reconcileProjectStorage(base, local, cloud, options);
  const result = reconcileProjectStorage(base, local, cloud, { ...options, preferSavedAmenities: stagingHost });
  if (result.storage && result.archiveDraft) {
    try {
      archiveLocalDraft(local);
    } catch {
      return reconcileProjectStorage(base, local, cloud, options);
    }
  }
  return result;
}

async function recoverUnitEdits(base, { live = true } = {}) {
  const cloud = scopedStorage((await readCloudState()).storage);
  // Another same-browser tab may have changed the shared cache while fetching.
  if (writeBlocked || cloudRole === "viewer") return false;
  const { storage, conflicts, localUnitEdit, archiveDraft } = reconcileCloudStorage(
    base, collectStorage({ strict: true }), cloud, { live },
  );
  if (!storage || !localUnitEdit) {
    writeBlocked = true;
    migrationReviewAvailable = true;
    notifyState("manual_migration_required", conflicts.length ? "overlapping_edits" : "merge_unavailable", conflicts);
    return false;
  }
  applyStorage(storage);
  if (storageSignature(collectStorage({ strict: true })) !== storageSignature(storage)) {
    throw cloudLoadFailure("local_cache_unavailable");
  }
  rememberConfirmedCache(cloud);
  if (archiveDraft) notifyState("recovery_archived");
  window.dispatchEvent(new CustomEvent("plotflow-unit-settings-reconciled"));
  window.dispatchEvent(new CustomEvent("plotflow-unit-pin-updated"));
  return true;
}

function readUnitRevisions(value, etag) {
  return VSP_WORKSPACE && (stagingHost || etag?.startsWith('"pg-unit-'))
    && value && typeof value === "object" && !Array.isArray(value)
    ? value
    : null;
}

function pauseForUnitConflict(codes) {
  writeBlocked = true;
  migrationReviewAvailable = true;
  notifyState("manual_migration_required", "overlapping_edits", codes.map(unitCode => ({
    unitCode, section: "Dữ liệu đã lưu của căn",
  })));
}

async function saveCloudUnitChanges(changes, localAtSend, retryBase) {
  const response = await fetch(STATE_API_URL, {
    method: "PATCH", credentials: "include",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ changes }),
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
  });
  if (response.status === 412) {
    const { unitCodes } = await response.json().catch(() => ({}));
    if (retryBase) {
      try { return await recoverUnitEdits(retryBase, { live: false }) ? "retry" : false; }
      catch { /* Preserve the server's conflict report if the newer version is unavailable. */ }
    }
    pauseForUnitConflict(Array.isArray(unitCodes) ? unitCodes : changes.map(change => change.code));
    return false;
  }
  if (!response.ok) throw new Error(`Cloud unit PATCH failed (${response.status})`);
  const state = validateCloudSnapshot(await response.json(), CLOUD_PROJECT_ID);
  const nextEtag = normalizeEtag(response.headers.get("x-plotflow-state-etag"));
  const nextRevisions = readUnitRevisions(state.unitRevisions, nextEtag);
  if (!nextEtag || !nextRevisions) throw cloudLoadFailure("missing_write_version");

  remoteStorage = { ...state.storage };
  remoteEtag = nextEtag;
  unitRevisions = nextRevisions;
  const cloud = scopedStorage(state.storage);
  rememberConfirmedCache(cloud);
  if (writeBlocked) return false;

  // Keep input entered after the save started while adopting changes from
  // other people that were committed before this response.
  const pending = collectStorage({ strict: true });
  const { storage, conflicts, archiveDraft } = reconcileCloudStorage(localAtSend, pending, cloud);
  if (!storage) {
    pauseForUnitConflict([...new Set(conflicts.map(item => item.unitCode))]);
    return false;
  }
  const pendingSignature = storageSignature(pending);
  const mergedSignature = storageSignature(storage);
  if (pendingSignature !== mergedSignature) {
    applyStorage(storage);
    if (storageSignature(collectStorage({ strict: true })) !== mergedSignature) {
      throw cloudLoadFailure("local_cache_unavailable");
    }
    window.dispatchEvent(new CustomEvent("plotflow-unit-settings-reconciled"));
    window.dispatchEvent(new CustomEvent("plotflow-unit-pin-updated"));
  }
  if (mergedSignature !== storageSignature(cloud)) saveAgain = true;
  notifyState(archiveDraft ? "recovery_archived" : "saved");
  window.dispatchEvent(new CustomEvent("plotflow-cloud-state-saved", {
    detail: { projectId: CLOUD_PROJECT_ID, updatedAt: state.updatedAt },
  }));
  return true;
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
    let payload;
    let response;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const base = scopedStorage(remoteStorage);
      const local = collectStorage({ strict: API_MODE && privateWorkspace });
      const unitChanges = unitRevisions && collectVspUnitChanges(base, local, unitRevisions);
      if (unitChanges?.length) {
        const outcome = await saveCloudUnitChanges(unitChanges, local, attempt === 0 && VSP_WORKSPACE ? base : null);
        if (outcome === "retry") continue;
        return outcome;
      }
      if (unitChanges) return true;
      payload = {
        version: 1,
        projectId: CLOUD_PROJECT_ID,
        updatedAt: new Date().toISOString(),
        storage: mergeProjectCloudStorage(CLOUD_PROJECT_ID, remoteStorage, local),
      };
      response = await fetch(API_MODE ? STATE_API_URL : CLOUD_STATE_URL, {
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
      if (!API_MODE || response.status !== 412) break;
      if (attempt === 0 && privateWorkspace && !writeBlocked &&
          reconcileProjectStorage(base, local, base).localUnitEdit) {
        if (!await recoverUnitEdits(base)) return false;
        continue;
      }
      writeBlocked = true;
      notifyState("version_conflict");
      return false;
    }
    if (!response.ok) {
      if (API_MODE && (response.status === 401 || response.status === 403)) {
        throw cloudLoadFailure(response.status === 401 ? "authentication_required" : "access_denied");
      }
      throw new Error(`Cloud state PUT failed (${response.status})`);
    }
    if (API_MODE) {
      const nextEtag = normalizeEtag(response.headers.get("x-plotflow-state-etag") || response.headers.get("etag"));
      if (!nextEtag) {
        writeBlocked = true;
        notifyState("missing_write_version");
        return false;
      }
      remoteEtag = nextEtag;
      if (VSP_WORKSPACE) {
        const result = await response.json().catch(() => null);
        unitRevisions = readUnitRevisions(result?.unitRevisions, nextEtag);
      }
    }
    remoteStorage = payload.storage;
    rememberConfirmedCache(scopedStorage(payload.storage));
    if (API_MODE && !writeBlocked) notifyState("saved");
    window.dispatchEvent(new CustomEvent("plotflow-cloud-state-saved", {
      detail: { projectId: CLOUD_PROJECT_ID, updatedAt: payload.updatedAt },
    }));
    return true;
  } catch (error) {
    if (API_MODE) { writeBlocked = true; notifyState("save_error", error?.cloudDiagnostic); }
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

  const nativeGetItem = Storage.prototype.getItem;
  const nativeSetItem = Storage.prototype.setItem;
  confirmedStorageRead = key => nativeGetItem.call(window.localStorage, key);
  const nativeRemoveItem = Storage.prototype.removeItem;
  const nativeClear = Storage.prototype.clear;

  function isDraftEdit(storage, key) {
    return storage === window.localStorage && usesManualDesignSave() && !suspendTracking
      && isDesignStorageKey(CLOUD_PROJECT_ID, key);
  }

  Storage.prototype.getItem = function plotflowCloudGetItem(key) {
    const confirmed = nativeGetItem.call(this, key);
    return isDraftEdit(this, key) ? draftFor(key).read(key, remoteStorage[key] ?? null) : confirmed;
  };

  Storage.prototype.setItem = function plotflowCloudSetItem(key, value) {
    if (isDraftEdit(this, key)) {
      if (draftFor(key).set(key, remoteStorage[key] ?? null, String(value))) notifyDesignDraft();
      return;
    }
    const tracked = this === window.localStorage && shouldShareKey(key);
    const changed = tracked && this.getItem(key) !== String(value);
    nativeSetItem.call(this, key, value);
    if (changed) scheduleCloudSave();
  };

  Storage.prototype.removeItem = function plotflowCloudRemoveItem(key) {
    if (isDraftEdit(this, key)) {
      if (draftFor(key).set(key, remoteStorage[key] ?? null, null)) notifyDesignDraft();
      return;
    }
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
    if (event.storageArea !== window.localStorage || (event.key !== null && !shouldShareKey(event.key))) return;
    if (usesManualDesignSave() && event.key && isDesignStorageKey(CLOUD_PROJECT_ID, event.key)) return;
    if (usesManualDesignSave() && event.key && event.newValue === (remoteStorage[event.key] ?? null)) return;
    writeBlocked = true;
    window.clearTimeout(saveTimer);
    saveTimer = 0;
    notifyState("version_conflict");
  });

  if (usesManualDesignSave()) window.addEventListener("beforeunload", (event) => {
    if (!designDraft.dirty() && !posters.dirty()) return;
    event.preventDefault();
    event.returnValue = "";
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && saveTimer) {
      window.clearTimeout(saveTimer);
      saveTimer = 0;
      void writeCloudState();
    }
  });
}

let refreshingCloud = false;

// Manual design changes live in the tab, never in the shared storage cache.
// Adopt validated cloud design keys independently of that cache, and always
// publish a view update when the confirmed revision changes—even when another
// tab has already written the same bytes to localStorage.
function adoptManualCloudSnapshot(snapshot, nextEtag, role) {
  const base = scopedStorage(remoteStorage);
  const local = collectStorage({ strict: true });
  const latest = scopedStorage(snapshot.storage);
  const nonDesign = source => Object.fromEntries(Object.entries(source)
    .filter(([key]) => !isDesignStorageKey(CLOUD_PROJECT_ID, key)));
  const baseOther = nonDesign(base), localOther = nonDesign(local), latestOther = nonDesign(latest);
  const localOtherMatches = storageSignature(localOther) === storageSignature(latestOther);
  let other = localOther;
  if (!writeBlocked) {
    const reconciled = reconcileProjectStorage(baseOther, localOther, latestOther);
    if (reconciled.storage) other = reconciled.storage;
    else {
      writeBlocked = true;
      window.clearTimeout(saveTimer);
      saveTimer = 0;
      notifyState("version_conflict");
    }
  } else if (localOtherMatches && window.__plotflowCloudStateStatus?.status === "version_conflict") {
    writeBlocked = false;
    migrationReviewAvailable = false;
    notifyState("saved");
  }
  const next = { ...other, ...Object.fromEntries(Object.entries(latest)
    .filter(([key]) => isDesignStorageKey(CLOUD_PROJECT_ID, key))) };
  applyStorage(next);
  if (storageSignature(collectStorage({ strict: true })) !== storageSignature(next)) {
    writeBlocked = true;
    notifyState("load_error", "local_cache_unavailable");
    return false;
  }
  remoteStorage = { ...snapshot.storage };
  remoteEtag = nextEtag;
  unitRevisions = readUnitRevisions(snapshot.unitRevisions, nextEtag);
  if (role) cloudRole = role;
  rememberConfirmedCache(latest);
  // Do not publish unsaved design drafts; the normal save queue continues to
  // cover independent non-design changes only.
  if (!writeBlocked && storageSignature(other) !== storageSignature(latestOther)) scheduleCloudSave();
  notifyDesignDraft();
  window.dispatchEvent(new CustomEvent("plotflow-unit-settings-reconciled"));
  window.dispatchEvent(new CustomEvent("plotflow-unit-pin-updated"));
  return true;
}

export async function refreshCloudProjectState(projectId, signal) {
  const canReadWhileBlocked = usesManualDesignSave() && manualSaveAllowed();
  if (!VSP_WORKSPACE || projectId !== CLOUD_PROJECT_ID
    || !bootstrapComplete || !remoteEtag || (writeBlocked && !canReadWhileBlocked) || saving || refreshingCloud) return false;
  const baseEtag = remoteEtag;
  const base = scopedStorage(remoteStorage);
  refreshingCloud = true;
  try {
    const response = await fetch(STATE_API_URL, {
      credentials: "include", cache: "no-store", redirect: "error", signal,
      headers: { "If-None-Match": baseEtag },
    });
    if (!response.ok) return false;
    const nextEtag = normalizeEtag(response.headers.get("x-plotflow-state-etag"));
    if (!nextEtag || nextEtag === baseEtag) return false;
    const snapshot = validateCloudSnapshot(await response.json(), CLOUD_PROJECT_ID);
    // Another save or a tab change may have completed while the GET was pending.
    if (signal?.aborted || remoteEtag !== baseEtag || (writeBlocked && !canReadWhileBlocked) || saving) return false;
    if (usesManualDesignSave()) return adoptManualCloudSnapshot(snapshot, nextEtag, response.headers.get("x-plotflow-state-role"));

    const latest = scopedStorage(snapshot.storage);
    const local = collectStorage({ strict: true });
    remoteEtag = nextEtag;
    remoteStorage = { ...snapshot.storage };
    unitRevisions = readUnitRevisions(snapshot.unitRevisions, nextEtag);
    cloudRole = response.headers.get("x-plotflow-state-role");
    const { storage, conflicts, archiveDraft } = reconcileCloudStorage(base, local, latest);
    if (!storage) {
      writeBlocked = true;
      migrationReviewAvailable = true;
      notifyState("manual_migration_required", conflicts.length ? "overlapping_edits" : "merge_unavailable", conflicts);
      return false;
    }

    if (storageSignature(storage) !== storageSignature(local)) {
      applyStorage(storage);
      if (storageSignature(collectStorage({ strict: true })) !== storageSignature(storage)) {
        writeBlocked = true;
        notifyState("load_error", "local_cache_unavailable");
        return false;
      }
      window.dispatchEvent(new CustomEvent("plotflow-unit-settings-reconciled"));
      window.dispatchEvent(new CustomEvent("plotflow-unit-pin-updated"));
    }
    rememberConfirmedCache(latest);
    if (archiveDraft) notifyState("recovery_archived");
    if (usesManualDesignSave()) notifyDesignDraft();
    if (storageSignature(storage) !== storageSignature(latest)) scheduleCloudSave();
    return true;
  } catch {
    return false;
  } finally {
    refreshingCloud = false;
  }
}

export function watchCloudProjectState(projectId) {
  if (!VSP_WORKSPACE || projectId !== CLOUD_PROJECT_ID) return;
  const controller = new AbortController();
  function check() {
    if (!document.hidden) {
      void refreshCloudProjectState(projectId, AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]));
    }
  }
  const timer = window.setInterval(check, 2500);
  document.addEventListener("visibilitychange", check);
  check();
  return () => {
    controller.abort();
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", check);
  };
}

export function readCloudRecoveryDrafts() {
  if (!VSP_WORKSPACE) return [];
  try {
    const archive = JSON.parse(window.localStorage.getItem(RECOVERY_DRAFTS_KEY));
    return Array.isArray(archive?.drafts) && archive.projectId === CLOUD_PROJECT_ID ? archive.drafts : [];
  } catch {
    return [];
  }
}

export function previewLatestDraftRecovery() {
  const latest = readCloudRecoveryDrafts().at(-1);
  if (!latest?.storage || !canEditUnitProfiles()) return null;
  const plan = recoverMissingProjectDraft(scopedStorage(latest.storage), collectStorage({ strict: true }));
  return { capturedAt: latest.capturedAt, restored: plan.restored, conflicts: plan.conflicts };
}

export async function recoverLatestDraft(expected) {
  const latest = readCloudRecoveryDrafts().at(-1);
  if (!latest?.storage || !expected || latest.capturedAt !== expected.capturedAt
      || !canEditUnitProfiles() || saving || refreshingCloud || saveTimer) return "stale";
  const local = collectStorage({ strict: true });
  const signature = storageSignature(local);
  if (signature !== storageSignature(scopedStorage(remoteStorage))) return "stale";

  refreshingCloud = true;
  const previousRemote = { storage: remoteStorage, etag: remoteEtag, revisions: unitRevisions, role: cloudRole };
  let plan;
  try {
    const snapshot = await readCloudState();
    if (signature !== storageSignature(collectStorage({ strict: true }))
        || signature !== storageSignature(scopedStorage(snapshot.storage)) || !canEditUnitProfiles()) {
      remoteStorage = previousRemote.storage;
      remoteEtag = previousRemote.etag;
      unitRevisions = previousRemote.revisions;
      cloudRole = previousRemote.role;
      return "stale";
    }
    plan = recoverMissingProjectDraft(scopedStorage(latest.storage), local);
    if (JSON.stringify(plan.restored) !== JSON.stringify(expected.restored)) return "stale";
    if (!plan.restored.length) return "empty";
    const payload = { version: 1, projectId: CLOUD_PROJECT_ID, updatedAt: new Date().toISOString(),
      storage: mergeProjectCloudStorage(CLOUD_PROJECT_ID, snapshot.storage, plan.storage) };
    if (new TextEncoder().encode(JSON.stringify(payload)).byteLength > 256 * 1024) return "too-large";
    applyStorage(plan.storage);
    if (storageSignature(collectStorage({ strict: true })) !== storageSignature(plan.storage)) {
      applyStorage(local);
      return "stale";
    }
  } finally {
    refreshingCloud = false;
  }

  window.dispatchEvent(new CustomEvent("plotflow-unit-settings-reconciled"));
  window.dispatchEvent(new CustomEvent("plotflow-unit-pin-updated"));
  if (!await writeCloudState()) return "local";
  return "saved";
}

function archiveLocalDraft(local) {
  const drafts = readCloudRecoveryDrafts();
  const signature = storageSignature(local);
  if (drafts.some(item => storageSignature(item.storage) === signature)) return;
  const archived = JSON.stringify({
    version: 1, projectId: CLOUD_PROJECT_ID,
    drafts: [...drafts, { capturedAt: new Date().toISOString(), storage: local }],
  });
  const storage = window.localStorage;
  storage.setItem(RECOVERY_DRAFTS_KEY, archived);
  if (storage.getItem(RECOVERY_DRAFTS_KEY) !== archived) throw cloudLoadFailure("local_cache_unavailable");
}

export async function useLatestCloudVersion() {
  if (!VSP_WORKSPACE || saving || refreshingCloud || designSaveRequested ||
      (!getCloudConflictReview() && window.__plotflowCloudStateStatus?.status !== "version_conflict")) return false;
  refreshingCloud = true;
  try {
    const local = collectStorage({ strict: true });
    const signature = storageSignature(local);
    const confirmed = readConfirmedCache();
    const snapshot = await readCloudState();
    if (storageSignature(collectStorage({ strict: true })) !== signature) return false;

    archiveLocalDraft(local);
    const latest = scopedStorage(snapshot.storage);
    // Keep independent edits when we know what this browser previously saved.
    const merged = window.__plotflowCloudStateStatus?.status === "version_conflict" ? latest : confirmed
      ? reconcileProjectStorage(confirmed, local, latest, { designFields: true, archiveConflicts: true }).storage || latest
      : latest;
    applyStorage(merged);
    if (storageSignature(collectStorage({ strict: true })) !== storageSignature(merged)) return false;
    rememberConfirmedCache(latest);
    writeBlocked = false;
    migrationReviewAvailable = false;
    if (storageSignature(merged) !== storageSignature(latest)) {
      notifyState("recovering");
      scheduleCloudSave();
    } else {
      notifyState("recovery_archived");
    }
    window.dispatchEvent(new CustomEvent("plotflow-unit-settings-reconciled"));
    window.dispatchEvent(new CustomEvent("plotflow-unit-pin-updated"));
    return true;
  } finally {
    refreshingCloud = false;
  }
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

  let recoveredLocalEdits = false;
  try {
    const { cloud, retried } = await readCloudStateAtStartup();
    const scoped = scopedStorage(cloud.storage);
    const local = collectStorage({ strict: API_MODE && privateWorkspace });
    const hasRemote = Object.keys(scoped).length > 0;
    const differs = storageSignature(local) !== storageSignature(scoped);
    const confirmed = API_MODE && privateWorkspace ? readConfirmedCache() : null;
    const reconciliation = confirmed && reconcileCloudStorage(confirmed, local, scoped);
    const recovered = reconciliation?.storage;
    // A partial cache may be missing cloud keys without containing any edits.
    // Only skip review when every value already on this browser matches.
    const hasLocalDifferences = Object.entries(local).some(([key, value]) => scoped[key] !== value);
    const uncertain = differs && (confirmed ? !recovered : (
      hasLocalDifferences && (!hasRemote || (API_MODE && privateWorkspace))
    ));
    let archivedLegacyDraft = false;
    if (uncertain && !confirmed && hasRemote && unitRevisions) {
      try {
        archiveLocalDraft(local);
        archivedLegacyDraft = true;
      } catch { /* Keep both sources in review when browser storage cannot hold a backup. */ }
    }
    if (uncertain && !archivedLegacyDraft) {
      writeBlocked = true;
      migrationReviewAvailable = API_MODE && privateWorkspace;
      notifyState("manual_migration_required", confirmed ? "overlapping_edits" : "no_confirmed_base", reconciliation?.conflicts);
    } else {
      const next = recovered || scoped;
      if (usesManualDesignSave() && recovered) {
        for (const key of new Set([...Object.keys(next), ...Object.keys(scoped)])) {
          if (!isDesignStorageKey(CLOUD_PROJECT_ID, key) || next[key] === scoped[key]) continue;
          draftFor(key).set(key, scoped[key] ?? null, next[key] ?? null);
          if (Object.hasOwn(scoped, key)) next[key] = scoped[key];
          else delete next[key];
        }
      }
      if (hasRemote || confirmed) {
        applyStorage(next);
        if (API_MODE && privateWorkspace && storageSignature(collectStorage({ strict: true })) !== storageSignature(next)) {
          throw cloudLoadFailure("local_cache_unavailable");
        }
      }
      rememberConfirmedCache(scoped);
      if (archivedLegacyDraft || readCloudRecoveryDrafts().length) notifyState("recovery_archived");
      else if (retried) notifyState("connected");
      recoveredLocalEdits = Boolean(recovered && storageSignature(recovered) !== storageSignature(scoped));
      if (hasRemote) console.info(`[PlotFlow] cloud project restored: ${CLOUD_PROJECT_ID}`);
    }
  } catch (error) {
    writeBlocked = true;
    notifyState("load_error", API_MODE ? error?.cloudDiagnostic || "unknown" : null);
    console.warn("[PlotFlow] cloud state unavailable; using local cache:", error);
  }

  bootstrapComplete = true;
  installStorageTracking();
  if (usesManualDesignSave()) notifyDesignDraft();
  if (recoveredLocalEdits) {
    notifyState("recovering");
    scheduleCloudSave();
  }
  return { enabled: true, projectId: CLOUD_PROJECT_ID, transport: TRANSPORT };
}

export function canUseArtworkWorkflow(projectId) {
  return VSP_WORKSPACE && projectId === CLOUD_PROJECT_ID;
}

export async function readArtworkProfile(projectId, unit = "") {
  if (!canUseArtworkWorkflow(projectId)) return null;
  const query = new URLSearchParams({ workflow: "1", ...(unit && { unit }) });
  const response = await fetch(`${STATE_API_URL}?${query}`, {
    credentials: "include", cache: "no-store", redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("Chưa đọc được thông tin duyệt artwork.");
  return validateArtworkProfile(await response.json());
}

function validateArtworkProfile(profile) {
  if (typeof profile?.actor?.name !== "string" || !["viewer", "editor", "admin"].includes(profile.actor.role)
      || !Array.isArray(profile.badges) || !Array.isArray(profile.contributions)) {
    throw new Error("Chưa tải được hồ sơ thành viên. Vui lòng thử lại.");
  }
  return profile;
}

export async function saveArtworkAction(projectId, payload) {
  if (!canUseArtworkWorkflow(projectId) || !bootstrapComplete || writeBlocked || !remoteEtag || saving) {
    throw new Error("Chưa thể cập nhật artwork. Hãy kiểm tra trạng thái lưu cloud rồi thử lại.");
  }
  if (saveTimer) {
    window.clearTimeout(saveTimer);
    saveTimer = 0;
    if (!await writeCloudState() || saveTimer || saving || writeBlocked) {
      throw new Error("Hãy chờ lưu xong bản đang chỉnh rồi thử lại.");
    }
  }
  saving = true;
  try {
    const latest = await fetch(`${STATE_API_URL}?workflow=1`, {
      credentials: "include", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
    });
    const latestEtag = normalizeEtag(latest.headers.get("x-plotflow-state-etag"));
    if (!latest.ok || !latestEtag) throw new Error("Chưa đọc được bản cloud mới nhất.");
    if (latestEtag !== remoteEtag) {
      const keys = Object.keys(remoteStorage).sort().filter(key => key !== "plotflow-artwork-workflow-v1");
      const bytes = new TextEncoder().encode(JSON.stringify(keys.map(key => [key, remoteStorage[key]])));
      const hash = await crypto.subtle.digest("SHA-256", bytes);
      const baseRevision = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
      if ((await latest.json()).baseRevision !== baseRevision) {
        writeBlocked = true;
        notifyState("version_conflict");
        throw new Error("Bản thiết kế trên cloud vừa thay đổi. Hãy đối chiếu và tải lại trước khi duyệt.");
      }
      remoteEtag = latestEtag;
    }
    if (writeBlocked || saveTimer) throw new Error("Bản đang chỉnh vừa thay đổi. Hãy chờ đồng bộ rồi thử lại.");
    const response = await fetch(`${STATE_API_URL}?workflow=1`, {
      method: "POST", credentials: "include", cache: "no-store", redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: { "Content-Type": "application/json", "If-Match": remoteEtag },
      body: JSON.stringify(payload),
    });
    if (response.status === 412) {
      writeBlocked = true;
      notifyState("version_conflict");
      throw new Error("Cloud vừa thay đổi. Hãy đối chiếu bản đang sửa và tải lại trước khi thao tác tiếp.");
    }
    if (response.status === 409) throw new Error("Phiên bản artwork đã thay đổi hoặc đã được xử lý. Hãy mở lại bảng duyệt.");
    if (!response.ok) throw new Error("Cloud chưa xác nhận thao tác artwork.");
    const nextEtag = normalizeEtag(response.headers.get("x-plotflow-state-etag"));
    if (!nextEtag) {
      writeBlocked = true;
      notifyState("missing_write_version");
      throw new Error("Cloud chưa xác nhận phiên bản mới. Hãy kiểm tra trước khi thử lại.");
    }
    remoteEtag = nextEtag;
    if (!writeBlocked) notifyState("saved");
    return validateArtworkProfile(await response.json());
  } finally {
    saving = false;
    if (saveAgain) {
      saveAgain = false;
      scheduleCloudSave(250);
    }
  }
}

export function canEditWorkspaceDrafts() {
  if (!API_MODE) return !privateWorkspace && !productionBuild && !stagingBuild;
  return bootstrapComplete && (cloudRole === "editor" || cloudRole === "admin");
}

export function canEditUnitProfiles() {
  return canEditWorkspaceDrafts() && (!API_MODE || !writeBlocked);
}

// Give in-flight writes a chance to finish before clearing the Access session.
export async function prepareWorkspaceLogout() {
  if (usesManualDesignSave() && (designDraft.dirty() || posters.dirty())) return false;
  if (!bootstrapComplete || cloudRole === "viewer") return true;
  const deadline = Date.now() + 15000;
  while (saving && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 100));
  const synced = () => storageSignature(collectStorage()) === storageSignature(scopedStorage(remoteStorage));
  if (!saving && synced()) return true;
  if (saving || writeBlocked) return false;
  if (saveTimer) {
    window.clearTimeout(saveTimer);
    saveTimer = 0;
  }
  return await writeCloudState() && synced();
}

// One queued request per workspace; the captured scope prevents a delayed save
// from committing a different poster if navigation changes the active unit.
export async function requestDesignSave(choices = {}, { all = false } = {}) {
  if (designSaveRequested) return "busy";
  if (!usesManualDesignSave()) return "unavailable";
  designSaveRequested = true;
  notifyDesignDraft();
  try {
    return await runQueuedDesignSave({
      getContext: getDesignDraftStatus,
      save: () => saveDesignDraft(choices, { all }),
      all,
      wait: () => new Promise(resolve => window.setTimeout(resolve, 250)),
      onWaiting: () => {
        if (!designSaveWaiting) {
          designSaveWaiting = true;
          notifyDesignDraft();
        }
      },
    });
  } finally {
    designSaveRequested = false;
    designSaveWaiting = false;
    notifyDesignDraft();
  }
}

export async function saveDesignDraft(choices = {}, { all = false } = {}) {
  if (!usesManualDesignSave() || !getDesignDraftStatus().writable || !designSaveSupported) return "unavailable";
  if (saving || refreshingCloud || designSaveInProgress) return "busy";
  const base = remoteStorage;
  const context = designContext();
  const scopeKey = designScopeKey(context);
  const { shared, batch } = all
    ? { shared: designDraft.capture(() => true), batch: posters.capture() }
    : captureDesignScope(designDraft, context);
  if (!batch.size && !shared.size) return "empty";
  designSaveInProgress = true;
  saving = true;
  designConflicts = [];
  failedDraftArchive = false;
  notifyDesignDraft();
  let outcome = "failed";
  try {
    let conflicts = [];
    const plan = snapshot => {
      const a = designDraft.plan(snapshot, shared, choices);
      const b = posters.plan(snapshot, batch, choices);
      conflicts = [...a.conflicts, ...b.conflicts];
      if (designScopeKey(designContext()) === scopeKey) designConflicts = conflicts;
      return { ...a.changes, ...b.changes };
    };
    let pending = plan(base);
    if (conflicts.length) return outcome = "conflict";
    const send = etag => fetch(STATE_API_URL + "?design-save=1", {
      method: "PUT", credentials: "include", cache: "no-store", redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: { "Content-Type": "application/json", "If-Match": etag },
      body: JSON.stringify({ changes: pending }),
    });
    let response = writeBlocked ? null : await send(remoteEtag);
    if (!response || response.status === 412) {
      const latest = await fetch(STATE_API_URL, { method: "GET", credentials: "include", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000) });
      if (!latest.ok) return outcome = "failed";
      const tag = normalizeEtag(latest.headers.get("x-plotflow-state-etag"));
      if (!tag) return outcome = "unconfirmed";
      const snapshot = validateCloudSnapshot(await latest.json(), CLOUD_PROJECT_ID);
      if (!adoptManualCloudSnapshot(snapshot, tag, latest.headers.get("x-plotflow-state-role"))) return outcome = "failed";
      if (cloudRole === "viewer") return outcome = "unavailable";
      pending = plan(snapshot.storage);
      if (conflicts.length) return outcome = "conflict";
      response = await send(tag);
    }
    if (response.status === 412) return outcome = "conflict";
    if (!response.ok) return outcome = "failed";
    const etag = normalizeEtag(response.headers.get("x-plotflow-state-etag"));
    const state = validateCloudSnapshot(await response.json(), CLOUD_PROJECT_ID);
    if (!etag || !state.storage[DESIGN_SAVE_META]) return outcome = "unconfirmed";

    const current = collectStorage({ strict: true });
    const savedKeys = scopedStorage(state.storage);
    // Adopt all confirmed design keys, not just the one just saved; otherwise
    // refreshing another poster can retain an outdated shared map.
    for (const key of new Set([...Object.keys(current), ...Object.keys(savedKeys)])) {
      if (!isDesignStorageKey(CLOUD_PROJECT_ID, key)) continue;
      if (Object.hasOwn(savedKeys, key)) current[key] = savedKeys[key];
      else delete current[key];
    }
    // Never make an old non-design cache authoritative merely because a
    // design patch succeeded. Preserve unsynced non-design edits separately.
    const nonDesign = source => Object.fromEntries(Object.entries(scopedStorage(source))
      .filter(([key]) => !isDesignStorageKey(CLOUD_PROJECT_ID, key)));
    const previousNonDesign = nonDesign(remoteStorage);
    const localNonDesign = nonDesign(current);
    const savedNonDesign = nonDesign(savedKeys);
    if (!writeBlocked && storageSignature(localNonDesign) === storageSignature(previousNonDesign)) {
      for (const key of Object.keys(localNonDesign)) delete current[key];
      Object.assign(current, savedNonDesign);
    } else if (!writeBlocked && storageSignature(savedNonDesign) !== storageSignature(previousNonDesign) &&
        storageSignature(localNonDesign) !== storageSignature(savedNonDesign)) {
      writeBlocked = true;
      window.clearTimeout(saveTimer);
      saveTimer = 0;
      notifyState("version_conflict");
    }
    applyStorage(current);
    remoteStorage = state.storage;
    remoteEtag = etag;
    unitRevisions = readUnitRevisions(state.unitRevisions, etag);
    rememberConfirmedCache(savedKeys);
    designDraft.confirm(shared);
    posters.confirm(batch);
    try { savedByScope.set(scopeKey, JSON.parse(state.storage[DESIGN_SAVE_META])); }
    catch { /* The server confirmed the save even if older metadata is malformed. */ }
    if (!writeBlocked) notifyState("saved");
    window.dispatchEvent(new CustomEvent("plotflow-unit-settings-reconciled"));
    window.dispatchEvent(new CustomEvent("plotflow-unit-pin-updated"));
    window.dispatchEvent(new CustomEvent("plotflow-cloud-state-saved", {
      detail: { projectId: CLOUD_PROJECT_ID, updatedAt: state.updatedAt },
    }));
    return outcome = "saved";
  } catch {
    return outcome = "failed";
  } finally {
    // Only save an emergency recovery copy after an explicit failed Save.
    // Ordinary trial edits remain in memory and are discarded on reload.
    if (outcome !== "saved") {
      try {
        const backup = scopedStorage(base);
        for (const [key, entry] of shared) {
          if (entry.value === null) delete backup[key]; else backup[key] = entry.value;
        }
        for (const [key, entries] of batch) {
          const map = JSON.parse(base[key] ?? "{}");
          for (const [id, entry] of entries) {
            if (entry.value === undefined) delete map[id]; else map[id] = entry.value;
          }
          backup[key] = JSON.stringify(map);
        }
        archiveLocalDraft(backup);
        failedDraftArchive = true;
      } catch { /* Live draft stays open even if the browser archive is full. */ }
    }
    saving = false;
    designSaveInProgress = false;
    if (saveAgain) {
      saveAgain = false;
      scheduleCloudSave(250);
    }
    notifyDesignDraft();
  }
}

export function discardCurrentDesignDraft({ all = false } = {}) {
  if (designSaveInProgress || designSaveRequested) return false;
  if (all) {
    designDraft.clear();
    posters.clear();
  } else {
    discardDesignScope(designDraft, designContext());
  }
  designConflicts = [];
  failedDraftArchive = false;
  notifyDesignDraft();
  window.dispatchEvent(new CustomEvent("plotflow-unit-settings-reconciled"));
  window.dispatchEvent(new CustomEvent("plotflow-unit-pin-updated"));
  return true;
}

export function discardDesignDraft() {
  if (designSaveInProgress || designSaveRequested) return;
  if (discardCurrentDesignDraft({ all: true })) window.location.reload();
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
  if (window.__plotflowCloudStateStatus?.status !== "manual_migration_required") return "unavailable";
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

