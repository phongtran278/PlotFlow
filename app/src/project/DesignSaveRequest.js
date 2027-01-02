// Only retry a busy transport. Never retry a conflict or ambiguous write.
export async function runQueuedDesignSave({ getContext, save, wait, onWaiting = () => {}, maxAttempts = 240, all = false }) {
  const scope = getContext().scope;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const context = getContext();
    if (!all && context.scope !== scope) return "scope_changed";
    if (!context.writable) return "unavailable";
    if (!(all ? context.allDirty : context.dirty)) return "empty";
    const result = await save();
    if (result !== "busy") return result;
    onWaiting();
    if (attempt + 1 < maxAttempts) await wait();
  }
  return "busy";
}
