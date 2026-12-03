export const LEGACY_PROJECT_ID = "vinhomes-saigon-park";
const EXACT_SHARED_KEYS = new Set([
  "plotflow-design-assignments-r1",
  "plotflow-lot-overlays-r1-v9",
  "plotflow-floorplan-overrides-v6",
  "plotflow-manual-floorplans-v1",
  "plotflow-unit-pin-layouts-v1",
  "plotflow-campaign-badges-by-unit-v2",
  "plotflow-quick-text-overrides-v1",
  "plotflow-policy-images-r2",
  "plotflow-layout-round1-v9",
  "plotflow-grid-round1-v9",
  "plotflow-overview-precision-arrange-v3",
  "plotflow-overview-group-style-v1",
  "plotflow-sheet-history-r1",
  "phongflow-overview-card-layout-v2",
  "phongflow-overview-anchor-layout-v2",
  "phongflow-overview-pen-shapes-v1",
  "phongflow-overview-pen-style-v4",
]);

export function canUseLegacyProjectStorage(projectId) {
  return projectId === LEGACY_PROJECT_ID;
}

export function isProjectCloudKey(projectId, key) {
  if (typeof projectId !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(projectId) || typeof key !== "string" || !key) return false;
  return key.startsWith(`plotflow:${projectId}:`) || (canUseLegacyProjectStorage(projectId) && EXACT_SHARED_KEYS.has(key));
}

export function validateCloudSnapshot(value, projectId) {
  if (!value || typeof value !== "object" || Array.isArray(value)
      || value.version !== 1 || value.projectId !== projectId
      || !value.storage || typeof value.storage !== "object" || Array.isArray(value.storage)
      || !Object.values(value.storage).every(v => typeof v === "string")) {
    throw new Error("Cloud snapshot schema or project mismatch");
  }
  return value;
}

// Unknown keys are preserved from the remote snapshot, but never imported into
// local storage by a different project. The caller supplies only scoped keys.
export function mergeProjectCloudStorage(projectId, remote, local) {
  return {
    ...Object.fromEntries(Object.entries(remote).filter(([key]) => !isProjectCloudKey(projectId,key))),
    ...Object.fromEntries(Object.entries(local).filter(([key,value]) => isProjectCloudKey(projectId,key) && typeof value === "string")),
  };
}

// Keep the map image, crop and highlight together for each Vinhomes Saigon Park unit.
const UNIT_SECTIONS = [
  { label: "Ảnh mẫu và thiết lập thiết kế", keys: ["plotflow-design-assignments-r1"] },
  { label: "Vị trí và kích thước ghim", keys: ["plotflow-unit-pin-layouts-v1"] },
  {
    label: "Khung bản đồ và vùng tô lô",
    keys: ["plotflow-floorplan-overrides-v6", "plotflow-lot-overlays-r1-v9", "plotflow-manual-floorplans-v1"],
  },
  { label: "Nhãn khuyến mãi", keys: ["plotflow-campaign-badges-by-unit-v2"] },
  { label: "Nội dung chỉnh tay", keys: ["plotflow-quick-text-overrides-v1"] },
];
const UNIT_KEYS = new Set(UNIT_SECTIONS.flatMap(({ keys }) => keys));
const validUnitCode = /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/;

function parseUnitMap(value) {
  if (value === undefined) return {};
  try {
    const data = JSON.parse(value);
    if (data && typeof data === "object" && !Array.isArray(data) &&
        Object.entries(data).every(([code, entry]) => validUnitCode.test(code) &&
          entry && typeof entry === "object" && !Array.isArray(entry))) return data;
  } catch { /* Keep opaque or invalid legacy data on the existing conflict path. */ }
  return null;
}

function mergeDesignFields(base = {}, local, cloud, preferSavedAmenities) {
  if (!local || !cloud) return null;
  const merged = Object.create(null);
  let archiveDraft = false;
  for (const field of new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(cloud)])) {
    const before = JSON.stringify(base[field]);
    const ours = JSON.stringify(local[field]);
    const theirs = JSON.stringify(cloud[field]);
    const overlaps = ours !== before && theirs !== before && ours !== theirs;
    if (overlaps && (!preferSavedAmenities || (field !== "amenity1Id" && field !== "amenity2Id"))) return null;
    archiveDraft ||= overlaps;
    const value = !overlaps && ours !== before ? local[field] : cloud[field];
    if (value !== undefined) merged[field] = value;
  }
  return { merged, archiveDraft };
}

export function reconcileProjectStorage(base, local, cloud, { live = false, designFields = false, preferSavedAmenities = false } = {}) {
  const storage = Object.create(null);
  const conflicts = [];
  let localUnitEdit = false;
  let needsReview = false;
  let archiveDraft = false;
  const keys = new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(cloud)]);

  for (const key of keys) {
    if (UNIT_KEYS.has(key)) continue;
    const changed = local[key] !== base[key];
    if (cloud[key] !== base[key] && (live || changed && cloud[key] !== local[key])) {
      needsReview = true;
    }
    const value = changed ? local[key] : cloud[key];
    if (value !== undefined) storage[key] = value;
  }

  for (const { label, keys: sectionKeys } of UNIT_SECTIONS) {
    const localChanged = sectionKeys.some(key => local[key] !== base[key]);
    const cloudChanged = sectionKeys.some(key => cloud[key] !== base[key]);
    if (!localChanged || !cloudChanged || sectionKeys.every(key => local[key] === cloud[key])) {
      const selected = localChanged ? local : cloud;
      for (const key of sectionKeys) if (selected[key] !== undefined) storage[key] = selected[key];
      if (localChanged) {
        localUnitEdit ||= sectionKeys.some(key => {
          const before = parseUnitMap(base[key]);
          const after = parseUnitMap(local[key]);
          return before && after && new Set([...Object.keys(before), ...Object.keys(after)]).size > 0;
        });
      }
      continue;
    }

    const maps = [base, local, cloud].map(snapshot => sectionKeys.map(key => parseUnitMap(snapshot[key])));
    if (maps.some(group => group.includes(null))) {
      needsReview = true;
      continue;
    }
    const [before, pending, latest] = maps;
    const codes = new Set(maps.flat().flatMap(map => Object.keys(map)));
    const merged = sectionKeys.map(() => Object.create(null));
    const at = (group, code) => group.map(map => map[code]);
    for (const code of codes) {
      const left = at(pending, code);
      const right = at(latest, code);
      const initialVersion = JSON.stringify(at(before, code));
      const localVersion = JSON.stringify(left);
      const cloudVersion = JSON.stringify(right);
      const changed = initialVersion !== localVersion;
      localUnitEdit ||= changed;
      if (changed && initialVersion !== cloudVersion && localVersion !== cloudVersion) {
        if (designFields && sectionKeys[0] === "plotflow-design-assignments-r1") {
          const combined = mergeDesignFields(at(before, code)[0], left[0], right[0], preferSavedAmenities);
          if (combined) {
            merged[0][code] = combined.merged;
            archiveDraft ||= combined.archiveDraft;
            continue;
          }
        }
        conflicts.push({ unitCode: code, section: label });
        continue;
      }
      (changed ? left : right).forEach((value, index) => {
        if (value !== undefined) merged[index][code] = value;
      });
    }
    sectionKeys.forEach((key, index) => {
      if (local[key] !== undefined || cloud[key] !== undefined || Object.keys(merged[index]).length) {
        storage[key] = JSON.stringify(merged[index]);
      }
    });
  }
  return { storage: needsReview || conflicts.length ? null : storage, conflicts, localUnitEdit, archiveDraft };
}

export function collectVspUnitChanges(base, local, revisions) {
  const keys = new Set([...Object.keys(base), ...Object.keys(local)]);
  const before = new Map();
  const after = new Map();
  const codes = new Set();

  for (const key of keys) {
    if (!UNIT_KEYS.has(key)) {
      if (base[key] !== local[key]) return null;
      continue;
    }
    const previous = parseUnitMap(base[key]);
    const current = parseUnitMap(local[key]);
    if (!previous || !current) return null;
    before.set(key, previous);
    after.set(key, current);
    if (base[key] !== local[key]) {
      for (const code of [...Object.keys(previous), ...Object.keys(current)]) codes.add(code);
    }
  }

  const changes = [];
  for (const code of codes) {
    const previous = {};
    const data = {};
    for (const key of after.keys()) {
      if (Object.hasOwn(before.get(key), code)) previous[key] = before.get(key)[code];
      if (Object.hasOwn(after.get(key), code)) data[key] = after.get(key)[code];
    }
    if (JSON.stringify(previous) === JSON.stringify(data)) continue;
    const revision = revisions[code] ?? null;
    // A populated confirmed unit must have a revision. Leave older snapshots
    // on the project-level save path.
    if (code.length > 128 || (Object.keys(previous).length && revision === null)) return null;
    changes.push({ code, revision, data });
  }
  return changes.length > 100 ? null : changes;
}
