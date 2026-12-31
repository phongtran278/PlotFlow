export const releaseReviewLimit = 48 * 1024;
const states = new Set(['building', 'testing', 'review', 'changes', 'approved', 'production']);
const screens = new Set(['project', 'detail', 'overview']);
const validText = (value, limit) => typeof value === 'string' && value.length <= limit;

export function validateReleaseReview(input) {
  if (!Number.isSafeInteger(input?.revision) || input.revision < 0 ||
      !Array.isArray(input.items) || input.items.length > 60) return false;
  const ids = new Set();
  return input.items.every(item => {
    if (typeof item?.id !== 'string' || !/^[a-z0-9-]{1,48}$/.test(item.id) || ids.has(item.id) ||
        !validText(item.title, 120) || !item.title.trim() || !states.has(item.status) ||
        !screens.has(item.screen) || !validText(item.notes, 1500) ||
        !Array.isArray(item.checks) || !item.checks.length || item.checks.length > 8 ||
        item.checks.some(check => !validText(check?.label, 160) || !check.label.trim() || typeof check.done !== 'boolean')) return false;
    if (['approved', 'production'].includes(item.status) && item.checks.some(check => !check.done)) return false;
    ids.add(item.id);
    return true;
  });
}
