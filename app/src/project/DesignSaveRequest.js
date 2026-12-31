// Only retry a busy transport. Never retry a conflict or ambiguous write.
export async function runQueuedDesignSave({ getContext, save, wait, onWaiting = () => {}, maxAttempts = 240 }) {
  const scope = getContext().scope;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const context = getContext();
    if (context.scope !== scope) return "scope_changed";
    if (!context.writable) return "unavailable";
    if (!context.dirty) return "empty";
    const result = await save();
    if (result !== "busy") return result;
    onWaiting();
    if (attempt + 1 < maxAttempts) await wait();
  }
  return "busy";
}
