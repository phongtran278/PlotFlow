const DATABASE = "plotflow-policy-image-originals";
const STORE = "images";

async function transact(mode, action) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error || request.error);
    });
  } finally {
    db.close();
  }
}

export async function savePolicyImageOriginal(blob) {
  const id = crypto.randomUUID();
  await transact("readwrite", store => store.add(blob, id));
  return id;
}

export async function readPolicyImageOriginal(id) {
  if (!id) return null;
  try {
    const blob = await transact("readonly", store => store.get(id));
    return blob instanceof Blob ? blob : null;
  } catch {
    return null;
  }
}
