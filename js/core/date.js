/** Local-calendar date helpers. Never derive a user's calendar day from UTC ISO strings. */
export function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDate(key) {
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(String(key))) return null;
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? date
    : null;
}

export function formatLocalDate(key, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  const date = parseLocalDate(key);
  return date ? date.toLocaleDateString('ru-RU', options) : '';
}

export function addDays(key, amount) {
  const date = parseLocalDate(key);
  if (!date || !Number.isInteger(amount)) return null;
  date.setDate(date.getDate() + amount);
  return localDateKey(date);
}
