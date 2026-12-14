const STORAGE_PREFIX = "plotflow-overview-camera-v1:";
const views = new Map();
const liveCameras = new WeakMap();

export function overviewCameraScope(stage) {
  const { overviewProjectId, overviewInventory, overviewGroup } = stage.dataset;
  if (!overviewProjectId || !overviewGroup) return "";
  return STORAGE_PREFIX + JSON.stringify([overviewProjectId, overviewInventory || "", overviewGroup]);
}

export function rememberOverviewCamera(scope, stage, { scale, tx, ty, focusedCode }) {
  const { clientWidth: width, clientHeight: height } = stage;
  if (!scope || !width || !height) return;
  const view = {
    scale,
    centerX: (0.5 - tx / width) / scale,
    centerY: (0.5 - ty / height) / scale,
    focusedCode,
  };
  views.set(scope, view);
  try { sessionStorage.setItem(scope, JSON.stringify(view)); }
  catch { /* The in-memory view still survives route changes. */ }
}

export function readOverviewCamera(scope) {
  if (!scope) return null;
  if (views.has(scope)) return views.get(scope);
  try {
    const view = JSON.parse(sessionStorage.getItem(scope));
    if (view && view.scale >= 0.15 && view.scale <= 54
      && [view.centerX, view.centerY].every(Number.isFinite)
      && typeof view.focusedCode === "string") return view;
  } catch { /* A missing or invalid entry starts at Fit. */ }
  return null;
}

export function setLiveOverviewCamera(stage, camera) {
  liveCameras.set(stage, camera);
}

export function getLiveOverviewCamera(stage) {
  return liveCameras.get(stage) || { scale: 1, tx: 0, ty: 0 };
}
