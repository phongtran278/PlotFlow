const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const posterMap = /^plotflow-(?:design-assignments-r1|lot-overlays-r1-v9|floorplan-overrides-v6|manual-floorplans-v1|unit-pin-layouts-v1|campaign-badges-by-unit-v2|quick-text-overrides-v1)$/;
const profileMap = /^plotflow:[^:]+:unit-profiles:/;
const parseMap = value => value == null ? {} : JSON.parse(value);

function choose(base, mine, cloud, location, choices, conflicts, preview = false) {
  if (same(mine, base)) return cloud;
  if (same(cloud, base) || same(mine, cloud)) return mine;
  // A choice is bound to the exact three values: a subsequent cloud change
  // must be reviewed again, never implicitly overwritten.
  const id = JSON.stringify([location, base, mine, cloud]);
  if (choices[id] === "mine") return mine;
  if (choices[id] === "cloud") return cloud;
  conflicts.push({ id, ...location, mine, cloud });
  return preview ? mine : cloud;
}
const fieldMergeKey = key => key === "plotflow-design-assignments-r1" || profileMap.test(key);
function packFields(key, value) {
  if (!profileMap.test(key)) return { ...(value || {}) };
  const { architectureCode, architectureLabel, ...rest } = value || {};
  return { ...rest, architecture: [architectureCode, architectureLabel] };
}
function unpackFields(key, value) {
  if (!profileMap.test(key)) return value;
  const { architecture, ...rest } = value;
  if (architecture?.[0] !== undefined) rest.architectureCode = architecture[0];
  if (architecture?.[1] !== undefined) rest.architectureLabel = architecture[1];
  return rest;
}
function mergeEntry(key, unit, base, mine, cloud, choices, conflicts, preview = false) {
  if (same(mine, base) || same(cloud, base) || same(mine, cloud) ||
      !fieldMergeKey(key) ||
      (base !== undefined && !object(base)) || !object(mine) || !object(cloud)) {
    return choose(base, mine, cloud, { key, unit, field: null }, choices, conflicts, preview);
  }
  const [before, ours, theirs] = [base, mine, cloud].map(value => packFields(key, value));
  const result = Object.create(null);
  for (const field of new Set([...Object.keys(before), ...Object.keys(ours), ...Object.keys(theirs)])) {
    const value = choose(before[field], ours[field], theirs[field], { key, unit, field }, choices, conflicts, preview);
    if (value !== undefined) result[field] = value;
  }
  return unpackFields(key, result);
}

// The displayed map includes remote fields that the user has not touched.
// On a subsequent edit, record only what actually changed in that view;
// otherwise newly arrived cloud fields would be mistaken for local edits.
function updateEntry(key, entry, confirmed, visible, next) {
  if (!entry || !fieldMergeKey(key) || !object(visible) || !object(next) ||
      !object(entry.value) || (entry.base !== undefined && !object(entry.base)) ||
      (confirmed !== undefined && !object(confirmed))) {
    return { base: entry ? entry.base : confirmed, value: next };
  }
  const [base, mine, current, before, after] = [entry.base, entry.value, confirmed, visible, next].map(value => packFields(key, value));
  for (const field of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (same(before[field], after[field])) continue;
    if (same(base[field], mine[field])) {
      if (current[field] === undefined) delete base[field];
      else base[field] = current[field];
    }
    if (after[field] === undefined) delete mine[field];
    else mine[field] = after[field];
  }
  return { base: unpackFields(key, base), value: unpackFields(key, mine) };
}

export function createDesignDraft() {
  const entries = new Map();
  return {
    posters: createPosterDrafts(),
    dirty: (accept = () => true) => [...entries.keys()].some(accept),
    read(key, confirmed) { return entries.has(key) ? entries.get(key).value : confirmed; },
    set(key, confirmed, value) {
      const entry = entries.get(key);
      if (entry?.value === value || (!entry && confirmed === value)) return false;
      const base = entry ? entry.base : confirmed;
      if (value === base) entries.delete(key);
      else entries.set(key, { base, value });
      return true;
    },
    capture: (accept = () => true) => new Map([...entries].filter(([key]) => accept(key))),
    plan(confirmed, batch, choices = {}) {
      const conflicts = [];
      const changes = Object.fromEntries([...batch].map(([key, {base, value}]) => [
        key, choose(base, value, confirmed[key] ?? null, { key, unit: null, field: null }, choices, conflicts),
      ]));
      return { changes, conflicts };
    },
    confirm(batch) {
      for (const [key, saved] of batch) {
        const entry = entries.get(key);
        if (!entry) continue;
        if (entry === saved) entries.delete(key);
        else entries.set(key, { base: saved.value, value: entry.value });
      }
    },
    clear(accept = () => true) { for (const key of entries.keys()) if (accept(key)) entries.delete(key); },
  };
}

function createPosterDrafts() {
  const maps = new Map();
  function selected(key, id, code) {
    return code == null || id === code || (profileMap.test(key) && id === code.replace(/^(PFCO|PFEX)-/, ""));
  }
  return {
    handles: key => posterMap.test(key) || profileMap.test(key),
    dirty(code) { return [...maps].some(([key, changes]) => [...changes.keys()].some(id => selected(key, id, code))); },
    read(key, base) {
      if (!maps.has(key)) return base;
      const map = parseMap(base);
      for (const [id, entry] of maps.get(key)) {
        const value = mergeEntry(key, id, entry.base, entry.value, map[id], {}, [], true);
        if (value === undefined) delete map[id];
        else map[id] = value;
      }
      return JSON.stringify(map);
    },
    set(key, base, value) {
      const before = parseMap(this.read(key, base)), after = parseMap(value), confirmed = parseMap(base);
      const changes = maps.get(key) || new Map();
      for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (same(before[id], after[id])) continue;
        const entry = updateEntry(key, changes.get(id), confirmed[id], before[id], after[id]);
        if (same(entry.base, entry.value)) changes.delete(id);
        else changes.set(id, entry);
      }
      if (changes.size) maps.set(key, changes);
      else maps.delete(key);
      return true;
    },
    capture(code) {
      const batch = new Map();
      for (const [key, changes] of maps) {
        const part = code
          ? new Map([...changes].filter(([id]) => selected(key, id, code)))
          : new Map(changes);
        if (part.size) batch.set(key, part);
      }
      return batch;
    },
    dirtyUnitCount() {
      const ids = new Set();
      for (const changes of maps.values()) {
        for (const id of changes.keys()) ids.add(String(id).replace(/^(?:PFCO|PFEX)-/i, ""));
      }
      return ids.size;
    },
    plan(base, batch, choices = {}) {
      const conflicts = [], changes = Object.create(null);
      for (const [key, entries] of batch) {
        const map = parseMap(base[key]);
        for (const [unit, entry] of entries) {
          const value = mergeEntry(key, unit, entry.base, entry.value, map[unit], choices, conflicts);
          if (value === undefined) delete map[unit];
          else map[unit] = value;
        }
        changes[key] = JSON.stringify(map);
      }
      return { changes, conflicts };
    },
    prepare(base, batch) {
      const { changes, conflicts } = this.plan(base, batch);
      return conflicts.length ? null : changes;
    },
    confirm(batch) {
      for (const [key, changes] of batch) {
        const current = maps.get(key);
        if (!current) continue;
        for (const [id, entry] of changes) {
          if (current.get(id) === entry) current.delete(id);
          else if (current.has(id)) current.set(id, { base: entry.value, value: current.get(id).value });
        }
        if (!current.size) maps.delete(key);
      }
    },
    clear(code) {
      if (code == null) { maps.clear(); return; }
      for (const [key, changes] of maps) {
        for (const id of changes.keys()) if (selected(key,id,code)) changes.delete(id);
        if (!changes.size) maps.delete(key);
      }
    },
  };
}

