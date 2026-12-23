export function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildSearchRegex(queryValue) {
  if (typeof queryValue !== 'string') return null;
  const trimmed = queryValue.trim().slice(0, 100);
  if (!trimmed) return null;
  return new RegExp(escapeRegex(trimmed), 'i');
}
