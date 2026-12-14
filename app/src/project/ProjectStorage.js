function safeProjectId(value = "") {
  return String(value || "default")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "") || "default";
}

function scopedKey(projectId, domain, version = 1) {
  return `plotflow:${safeProjectId(projectId)}:${domain}:v${version}`;
}

function cloneFallback(value) {
  if (Array.isArray(value)) return [...value];
  if (value && typeof value === "object") return { ...value };
  return value;
}

export function createProjectStorage(projectId, { allowLegacyFallback = false, migrateLegacyOnRead = true } = {}) {
  const id = safeProjectId(projectId);

  function getKey(domain, { version = 1, legacyKey = null, preserveLegacyKey = false } = {}) {
    if (allowLegacyFallback && preserveLegacyKey && legacyKey) return legacyKey;
    return scopedKey(id, domain, version);
  }

  function readJson(domain, { version = 1, fallback = null, legacyKey = null, preserveLegacyKey = false } = {}) {
    const key = scopedKey(id, domain, version);
    try {
      if (allowLegacyFallback && preserveLegacyKey && legacyKey) {
        const legacy = window.localStorage?.getItem(legacyKey);
        if (legacy !== null && legacy !== undefined) return JSON.parse(legacy);
        const scoped = window.localStorage?.getItem(key);
        if (scoped !== null && scoped !== undefined) return JSON.parse(scoped);
        return cloneFallback(fallback);
      }

      const scoped = window.localStorage?.getItem(key);
      if (scoped !== null && scoped !== undefined) return JSON.parse(scoped);

      if (allowLegacyFallback && legacyKey) {
        const legacy = window.localStorage?.getItem(legacyKey);
        if (legacy !== null && legacy !== undefined) {
          if (migrateLegacyOnRead) window.localStorage?.setItem(key, legacy);
          return JSON.parse(legacy);
        }
      }
    } catch {}
    return cloneFallback(fallback);
  }

  function writeJson(domain, value, { version = 1, legacyKey = null, preserveLegacyKey = false } = {}) {
    try {
      window.localStorage?.setItem(getKey(domain, { version, legacyKey, preserveLegacyKey }), JSON.stringify(value));
    } catch {}
    return value;
  }

  function remove(domain, { version = 1, legacyKey = null, preserveLegacyKey = false } = {}) {
    try { window.localStorage?.removeItem(getKey(domain, { version, legacyKey, preserveLegacyKey })); } catch {}
  }

  return {
    projectId: id,
    allowLegacyFallback,
    key: (domain, version = 1) => scopedKey(id, domain, version),
    getKey,
    readJson,
    writeJson,
    remove,
  };
}

let activeProjectStorage = null;

export function setActiveProjectStorage(storage) {
  activeProjectStorage = storage || null;
}

export function getActiveProjectStorage() {
  if (!activeProjectStorage) activeProjectStorage = createProjectStorage("default");
  return activeProjectStorage;
}

export { scopedKey as projectStorageKey };
