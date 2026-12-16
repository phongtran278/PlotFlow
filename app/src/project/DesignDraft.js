export function createDesignDraft() {
  const entries = new Map();
  return {
    posters: createPosterDrafts(),
    dirty: () => entries.size > 0,
    read(key, confirmed) {
      return entries.has(key) ? entries.get(key).value : confirmed;
    },
    set(key, confirmed, value) {
      const entry = entries.get(key);
      if (entry?.value === value || (!entry && confirmed === value)) return false;
      const base = entry ? entry.base : confirmed;
      if (value === confirmed) entries.delete(key);
      else entries.set(key, { base, value });
      return true;
    },
    prepare(confirmed) {
      for (const [key, entry] of entries) {
        if (entry.base !== (confirmed[key] ?? null) && entry.value !== (confirmed[key] ?? null)) return null;
      }
      return Object.fromEntries([...entries].map(([key, entry]) => [key, entry.value]));
    },
    confirm(saved) {
      for (const [key, value] of Object.entries(saved)) {
        const entry = entries.get(key);
        if (!entry) continue;
        if (entry.value === value) entries.delete(key);
        else entries.set(key, { base: value, value: entry.value });
      }
    },
    clear() { entries.clear(); },
  };
}

const posterMap = /^plotflow-(?:design-assignments-r1|lot-overlays-r1-v9|floorplan-overrides-v6|manual-floorplans-v1|unit-pin-layouts-v1|campaign-badges-by-unit-v2|quick-text-overrides-v1)$/;
const profileMap = /^plotflow:[^:]+:unit-profiles:/;
const parseMap = value => value == null ? {} : JSON.parse(value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function createPosterDrafts() {
  const maps = new Map();
  function selected(key, id, code) {
    return code == null || id === code || (profileMap.test(key) && id === code.replace(/^(PFCO|PFEX)-/, ""));
  }
  function overlay(base, changes) {
    const map = parseMap(base);
    for (const [id, value] of changes) {
      if (value === undefined) delete map[id];
      else map[id] = value;
    }
    return JSON.stringify(map);
  }
  return {
    handles: key => posterMap.test(key) || profileMap.test(key),
    dirty(code) {
      return [...maps].some(([key, changes]) => [...changes.keys()].some(id => selected(key, id, code)));
    },
    read(key, base) { return maps.has(key) ? overlay(base, maps.get(key)) : base; },
    set(key, base, value) {
      const before = parseMap(this.read(key, base)), after = parseMap(value), confirmed = parseMap(base);
      const changes = maps.get(key) || new Map();
      for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (same(before[id], after[id])) continue;
        if (same(confirmed[id], after[id])) changes.delete(id);
        else changes.set(id, after[id]);
      }
      if (changes.size) maps.set(key, changes);
      else maps.delete(key);
      return true;
    },
    capture(code) {
      const batch = new Map();
      for (const [key, changes] of maps) {
        const part = new Map([...changes].filter(([id]) => selected(key, id, code)));
        if (part.size) batch.set(key, part);
      }
      return batch;
    },
    prepare(base, batch) {
      return Object.fromEntries([...batch].map(([key, changes]) => [key, overlay(base[key], changes)]));
    },
    confirm(batch) {
      for (const [key, changes] of batch) {
        const current = maps.get(key);
        if (!current) continue;
        for (const [id, value] of changes) if (current.get(id) === value) current.delete(id);
        if (!current.size) maps.delete(key);
      }
    },
    clear() { maps.clear(); },
  };
}
