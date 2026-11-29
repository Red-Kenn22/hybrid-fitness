/**
 * Date helpers keyed on the user's LOCAL calendar day.
 * Never use `toISOString()` for day keys — it is UTC and files late-evening UK logs
 * (during BST) under the wrong day.
 */

const pad = (n: number) => String(n).padStart(2, '0');

export function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Parses YYYY-MM-DD as local midday (midday avoids DST edge cases). */
export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12, 0, 0, 0);
}

export function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return toDateKey(parseDateKey(value)) === value;
}

export function todayKey(now: Date = new Date()): string {
  return toDateKey(now);
}

export function addDays(key: string, days: number): string {
  const d = parseDateKey(key);
  d.setDate(d.getDate() + days);
  return toDateKey(d);
}

/** Whole days from `a` to `b` (positive when b is later). */
export function diffDays(a: string, b: string): number {
  const ms = parseDateKey(b).getTime() - parseDateKey(a).getTime();
  return Math.round(ms / 86_400_000);
}

/** DD/MM/YYYY */
export function formatUK(key: string): string {
  const [y, m, d] = key.split('-');
  return `${d}/${m}/${y}`;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function weekdayShort(key: string): string {
  return WEEKDAYS[parseDateKey(key).getDay()] ?? '';
}

/** "Sat 28 Nov" */
export function formatFriendly(key: string): string {
  const d = parseDateKey(key);
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** "28/11" — compact chart axis label. */
export function formatDayMonth(key: string): string {
  const [, m, d] = key.split('-');
  return `${d}/${m}`;
}

export function monthLabel(year: number, monthIndex: number): string {
  return `${MONTHS_LONG[monthIndex]} ${year}`;
}

/** Inclusive list of date keys from `from` to `to`. */
export function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}

/** For sentences: "today", "yesterday", "tomorrow", otherwise "Fri 27 Nov". */
export function dayPhrase(key: string, today: string = todayKey()): string {
  const rel = relativeDayLabel(key, today);
  return rel === 'Today' || rel === 'Yesterday' || rel === 'Tomorrow' ? rel.toLowerCase() : rel;
}

export function relativeDayLabel(key: string, today: string = todayKey()): string {
  const diff = diffDays(today, key);
  if (diff === 0) return 'Today';
  if (diff === -1) return 'Yesterday';
  if (diff === 1) return 'Tomorrow';
  return formatFriendly(key);
}

/** "Nov 26" — month axis label for long chart ranges. */
export function formatMonthYearShort(key: string): string {
  const d = parseDateKey(key);
  return `${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`;
}

/** Monday of the week containing `key`. */
export function mondayOf(key: string): string {
  const day = parseDateKey(key).getDay(); // 0 = Sunday
  return addDays(key, -((day + 6) % 7));
}

/** ISO-8601 week id, e.g. "2026-W49" (weeks start Monday; week 1 contains 4 January). */
export function isoWeekId(key: string): string {
  const monday = mondayOf(key);
  const thursday = addDays(monday, 3);
  const year = Number(thursday.slice(0, 4));
  const week1Monday = mondayOf(`${year}-01-04`);
  const week = diffDays(week1Monday, monday) / 7 + 1;
  return `${year}-W${String(week).padStart(2, '0')}`;
}
