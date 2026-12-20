// Dates use the device's own time zone. Days are 'YYYY-MM-DD', times are 'HH:MM' (24 hour).
const p2 = (n) => String(n).padStart(2, '0');
export const localDateStr = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const localTimeStr = (d = new Date()) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;

const noon = (ymd) => new Date(`${ymd}T12:00:00Z`);
export const longDate = (ymd) => (ymd ? noon(ymd).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : '');
export const shortDate = (ymd) => (ymd ? noon(ymd).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }) : '');
export function addDays(ymd, n) {
  const d = noon(ymd);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const daysBetween = (from, to) => Math.round((noon(to) - noon(from)) / 86400000) + 1;
// Monday on or before ymd.
export const weekStart = (ymd) => addDays(ymd, -((noon(ymd).getUTCDay() + 6) % 7));
export const isValidDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(noon(s).getTime()) && noon(s).toISOString().slice(0, 10) === s;
export const isValidTime = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
// Local day + time on this device -> Date.
export function localToDate(ymd, hm = '00:00') {
  const [y, m, d] = ymd.split('-').map(Number);
  const [hh, mm] = hm.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm);
}
export const stamp = (iso) => new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
