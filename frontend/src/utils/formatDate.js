/**
 * Formats an ISO date string as DD/MM/YYYY using UTC getters
 * so midnight-UTC stored dates never shift across local timezones.
 */
export function formatDateUTC(dateValue) {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '—';

  const day = String(date.getUTCDate()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const year = date.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

/**
 * Formats today's live date for the page header (e.g. "Tuesday, 8 Dec 2026").
 */
export function formatLiveDate(now = new Date()) {
  return now.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Returns today's date in YYYY-MM-DD (UTC) for date input defaults and min validation.
 */
export function getTodayUTCInput() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Returns initials (up to 2 characters) from a full name for circular avatars.
 */
export function getInitials(name = '') {
  const parts = name
    .replace(/^Dr\.\s*/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) return 'MS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
