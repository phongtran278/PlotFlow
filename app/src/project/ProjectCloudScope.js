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
const LEGACY_UNIT_SECTIONS = [
  { label: "Ảnh mẫu và thiết lập thiết kế", keys: ["plotflow-design-assignments-r1"] },
  { label: "Vị trí và kích thước ghim", keys: ["plotflow-unit-pin-layouts-v1"] },
  {
    label: "Khung bản đồ và vùng tô lô",
    keys: ["plotflow-floorplan-overrides-v6", "plotflow-lot-overlays-r1-v9", "plotflow-manual-floorplans-v1"],
  },
  { label: "Nhãn khuyến mãi", keys: ["plotflow-campaign-badges-by-unit-v2"] },
  { label: "Nội dung chỉnh tay", keys: ["plotflow-quick-text-overrides-v1"] },
];
const UNIT_PATCH_KEYS = new Set(LEGACY_UNIT_SECTIONS.flatMap(({ keys }) => keys));
const PROFILE_KEY = "plotflow:vinhomes-saigon-park:unit-profiles:v1";
const UNIT_SECTIONS = [...LEGACY_UNIT_SECTIONS, { label: "Hồ sơ căn", keys: [PROFILE_KEY] }];
const UNIT_KEYS = new Set([...UNIT_PATCH_KEYS, PROFILE_KEY]);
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

function mergeUnitProfile(base, local, cloud, archiveConflicts) {
  if (!local || !cloud) return null;
  // Architecture code and label describe the same manual choice.
  const pack = ({ architectureCode, architectureLabel, ...fields } = {}) => ({
    ...fields, architecture: [architectureCode, architectureLabel],
  });
  const previous = pack(base), ours = pack(local), theirs = pack(cloud);
  const merged = Object.create(null);
  let archiveDraft = false;
  for (const key of new Set([...Object.keys(previous), ...Object.keys(ours), ...Object.keys(theirs)])) {
    const [original, left, right] = [previous, ours, theirs].map(item => JSON.stringify(item[key]));
    const overlap = left !== original && right !== original && left !== right;
    if (overlap && !archiveConflicts) return null;
    archiveDraft ||= overlap;
    const value = left !== original && !overlap ? ours[key] : theirs[key];
    if (value === undefined) continue;
    if (key === "architecture") {
      if (value[0] !== undefined) merged.architectureCode = value[0];
      if (value[1] !== undefined) merged.architectureLabel = value[1];
    } else merged[key] = value;
  }
  return { merged, archiveDraft };
}

function reconcilePolicyGroups(base, local, cloud, archiveConflicts) {
  const maps = [base, local, cloud].map(readPolicyMap);
  if (maps.some(map => map === null)) return null;
  const [before, pending, latest] = maps;
  const storage = Object.create(null);
  const conflicts = [];
  for (const key of new Set(maps.flatMap(Object.keys))) {
    const [original, ours, theirs] = maps.map(map => JSON.stringify(map[key]));
    const overlap = ours !== original && theirs !== original && ours !== theirs;
    if (overlap) conflicts.push({ unitCode: key, section: "Ảnh chính sách bán hàng" });
    const value = ours !== original && !overlap ? pending[key] : latest[key];
    if (value !== undefined) storage[key] = value;
  }
  return { value: conflicts.length && !archiveConflicts ? null : JSON.stringify(storage), conflicts };
}

export function reconcileProjectStorage(base, local, cloud, { live = false, designFields = false, preferSavedAmenities = false, archiveConflicts = false } = {}) {
  const storage = Object.create(null);
  const conflicts = [];
  let localUnitEdit = false;
  let needsReview = false;
  let archiveDraft = false;
  const keys = new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(cloud)]);

  for (const key of keys) {
    if (UNIT_KEYS.has(key)) continue;
    const changed = local[key] !== base[key];
    const cloudChanged = cloud[key] !== base[key];
    if (key === POLICY_KEY && cloudChanged && local[key] !== cloud[key]) {
      const policy = reconcilePolicyGroups(base[key], local[key], cloud[key], archiveConflicts);
      if (policy) {
        localUnitEdit ||= changed;
        conflicts.push(...policy.conflicts);
        if (policy.value !== null) storage[key] = policy.value;
        continue;
      }
    }
    const overlap = changed && cloudChanged && cloud[key] !== local[key];
    if (!archiveConflicts && (overlap || (live && cloudChanged && !changed))) needsReview = true;
    if (archiveConflicts && overlap) archiveDraft = true;
    const value = changed && !overlap ? local[key] : cloud[key];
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
      if (archiveConflicts) {
        archiveDraft = true;
        for (const key of sectionKeys) if (cloud[key] !== undefined) storage[key] = cloud[key];
      } else needsReview = true;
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
        if (sectionKeys[0] === PROFILE_KEY || (designFields && sectionKeys[0] === "plotflow-design-assignments-r1")) {
          const combined = sectionKeys[0] === PROFILE_KEY
            ? mergeUnitProfile(at(before, code)[0], left[0], right[0], archiveConflicts)
            : mergeDesignFields(at(before, code)[0], left[0], right[0], preferSavedAmenities);
          if (combined) {
            merged[0][code] = combined.merged;
            archiveDraft ||= combined.archiveDraft;
            if (archiveConflicts && combined.archiveDraft) conflicts.push({ unitCode: code, section: label });
            continue;
          }
        }
        conflicts.push({ unitCode: code, section: label });
        if (archiveConflicts) right.forEach((value, index) => {
          if (value !== undefined) merged[index][code] = value;
        });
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
  archiveDraft ||= archiveConflicts && conflicts.length > 0;
  return { storage: needsReview || (!archiveConflicts && conflicts.length) ? null : storage, conflicts, localUnitEdit, archiveDraft };
}

export function collectVspUnitChanges(base, local, revisions) {
  const keys = new Set([...Object.keys(base), ...Object.keys(local)]);
  const before = new Map();
  const after = new Map();
  const codes = new Set();

  for (const key of keys) {
    if (!UNIT_PATCH_KEYS.has(key)) {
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

const POLICY_KEY = "plotflow-policy-images-r2";
const POLICIES = ["THO", "GIAN_XAY", "HOAN_THIEN", "ALL"];

function readPolicyMap(value) {
  try {
    const entries = JSON.parse(value ?? "{}");
    return entries && typeof entries === "object" && !Array.isArray(entries) ? entries : null;
  } catch {
    return null;
  }
}

export function recoverMissingProjectDraft(draft, saved) {
  const storage = { ...saved };
  const restored = [];
  const conflicts = [];
  for (const { label, keys } of UNIT_SECTIONS) {
    const archived = keys.map(key => parseUnitMap(draft[key]));
    const current = keys.map(key => parseUnitMap(saved[key]));
    if (archived.includes(null) || current.includes(null)) continue;
    const modified = new Set();
    for (const code of new Set(archived.flatMap(map => Object.keys(map)))) {
      const fromDraft = archived.map(map => map[code]);
      const fromCloud = current.map(map => map[code]);
      if (fromCloud.some(value => value !== undefined)) {
        if (JSON.stringify(fromDraft) !== JSON.stringify(fromCloud)) conflicts.push({ code, label });
        continue;
      }
      fromDraft.forEach((value, index) => {
        if (value === undefined) return;
        current[index][code] = value;
        modified.add(index);
      });
      restored.push({ code, label });
    }
    for (const index of modified) storage[keys[index]] = JSON.stringify(current[index]);
  }

  const archivedPolicies = readPolicyMap(draft[POLICY_KEY]);
  const savedPolicies = readPolicyMap(saved[POLICY_KEY]);
  if (archivedPolicies && savedPolicies) {
    const label = "Ảnh chính sách bán hàng";
    const hasCloudImages = POLICIES.some(key => savedPolicies[key]?.dataUrl);
    let changed = false;
    for (const code of POLICIES) {
      const original = archivedPolicies[code];
      if (typeof original?.dataUrl !== "string" || !/^data:image\/(?:png|jpeg|webp);base64,/.test(original.dataUrl)) continue;
      const current = savedPolicies[code];
      if (current?.dataUrl) {
        if (current.dataUrl !== original.dataUrl) conflicts.push({ code, label });
        continue;
      }
      savedPolicies[code] = {
        ...original,
        ...current,
        dataUrl: original.dataUrl,
        name: original.name,
        aspect: original.aspect,
        updatedAt: original.updatedAt,
        ...(code === "ALL" && { enabled: current?.enabled ?? (!hasCloudImages && original.enabled === true) }),
      };
      changed = true;
      restored.push({ code, label });
    }
    if (changed) storage[POLICY_KEY] = JSON.stringify(savedPolicies);
  }
  return { storage, restored, conflicts };
}
