// Dátumkezelés 'YYYY-MM-DD' stringekkel, UTC szerint (mint a korábbi szerveren).
const DAY_MS = 86400000;
const MONTHS = ['január', 'február', 'március', 'április', 'május', 'június',
  'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];

const pad = (n, len = 2) => String(n).padStart(len, '0');
const toMs = (iso) => Date.parse(`${iso}T00:00:00Z`);

/** Érvényes dátumból 'YYYY-MM-DD' stringet ad, egyébként null-t. */
export function makeDate(year, month, day) {
  const iso = `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
  const ms = toMs(iso);
  return Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== iso ? null : iso;
}

export function parseDate(value) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value ?? '');
  return m && makeDate(+m[1], +m[2], +m[3]);
}

export const today = () => new Date().toISOString().slice(0, 10);
export const addDays = (iso, days) => new Date(toMs(iso) + days * DAY_MS).toISOString().slice(0, 10);
/** Hányadik napja a tervnek (1-től számozva). */
export const dayNumber = (iso, start) => Math.round((toMs(iso) - toMs(start)) / DAY_MS) + 1;
export const daysInMonth = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** pl. "január 15." */
export function formatMonthDay(iso) {
  const [, m, d] = iso.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}.`;
}
/** pl. "2025. január 15." */
export const formatFull = (iso) => `${+iso.slice(0, 4)}. ${formatMonthDay(iso)}`;
/** pl. "Január" */
export const monthTitle = (month) => MONTHS[month - 1][0].toUpperCase() + MONTHS[month - 1].slice(1);
