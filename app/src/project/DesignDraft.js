export function createDesignDraft() {
  const entries = new Map();
  return {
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
