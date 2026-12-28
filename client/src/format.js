// '2026-01-05' or a full timestamp -> '5 Jan 2026'
export function formatDate(value) {
  // A plain date has no time zone, so it is formatted as UTC to stop it moving by a day.
  const isPlainDate = value.length === 10;
  return new Date(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: isPlainDate ? 'UTC' : undefined,
  });
}

export function formatDateTime(value) {
  return new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

// Today as 'YYYY-MM-DD' on the user's own clock.
export function today() {
  return new Date().toLocaleDateString('en-CA');
}

export function formatMoney(amount) {
  return Number(amount).toLocaleString('en-IN', { style: 'currency', currency: 'INR', trailingZeroDisplay: 'stripIfInteger' });
}

// groupBy([{ subject: 'Maths' }, ...], 'subject') -> { Maths: [...], ... }
export function groupBy(items, field) {
  const groups = {};
  for (const item of items) (groups[item[field]] ??= []).push(item);
  return groups;
}

// plural(1, 'day') -> '1 day', plural(2, 'day') -> '2 days'
export function plural(count, word) {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

export function formatTime(value) {
  return new Date(value).toLocaleTimeString('en-IN', { timeStyle: 'short' });
}

// '2026-01' -> 'January 2026'
export function formatMonth(month) {
  return new Date(`${month}-01`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

// '5 minutes ago', '2 hours ago', 'yesterday', '3 days ago', and then the date.
export function timeAgo(value) {
  const minutes = Math.round((Date.now() - new Date(value)) / 60_000);
  const relative = new Intl.RelativeTimeFormat('en-IN', { numeric: 'auto' });
  if (minutes < 1) return 'just now';
  if (minutes < 60) return relative.format(-minutes, 'minute');
  if (minutes < 24 * 60) return relative.format(-Math.round(minutes / 60), 'hour');
  if (minutes < 7 * 24 * 60) return relative.format(-Math.round(minutes / 60 / 24), 'day');
  return formatDate(value);
}
