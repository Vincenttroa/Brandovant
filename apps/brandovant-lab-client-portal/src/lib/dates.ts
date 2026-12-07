// Calendar-date helpers. Dates are plain 'YYYY-MM-DD' strings in the client's reporting timezone,
// manipulated as UTC midnights so the browser's own timezone never shifts them.

export const DAY_MS = 86_400_000;

export function toUtc(d: string) {
  const [y, m, day] = d.split('-').map(Number);
  return Date.UTC(y, m - 1, day);
}
export function fromUtc(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}
export const addDays = (d: string, n: number) => fromUtc(toUtc(d) + n * DAY_MS);
export const daysBetween = (a: string, b: string) => Math.round((toUtc(b) - toUtc(a)) / DAY_MS) + 1;
export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUtc(s)) && fromUtc(toUtc(s)) === s;

export function todayIn(timeZone: string) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/** Monday of the week containing d. */
export function weekStart(d: string) {
  const dow = new Date(toUtc(d)).getUTCDay(); // 0 = Sunday
  return addDays(d, -((dow + 6) % 7));
}
export function monthStart(d: string) {
  return `${d.slice(0, 7)}-01`;
}
export function monthEnd(d: string) {
  const [y, m] = d.split('-').map(Number);
  return fromUtc(Date.UTC(y, m, 0));
}
export function addMonths(d: string, n: number) {
  const [y, m] = d.split('-').map(Number);
  return fromUtc(Date.UTC(y, m - 1 + n, 1));
}
export function eachDay(start: string, end: string) {
  const out: string[] = [];
  for (let t = toUtc(start); t <= toUtc(end); t += DAY_MS) out.push(fromUtc(t));
  return out;
}

export type Range = { start: string; end: string };
export type PeriodKind = 'day' | 'week' | 'month' | 'custom';

export function rangeFor(kind: PeriodKind, anchor: string): Range {
  if (kind === 'day') return { start: anchor, end: anchor };
  if (kind === 'week') {
    const s = weekStart(anchor);
    return { start: s, end: addDays(s, 6) };
  }
  if (kind === 'month') return { start: monthStart(anchor), end: monthEnd(anchor) };
  return { start: anchor, end: anchor };
}

/** The period immediately before r of the same kind (calendar-aligned for week/month). */
export function previousRange(kind: PeriodKind, r: Range): Range {
  if (kind === 'month') {
    const s = addMonths(r.start, -1);
    return { start: s, end: monthEnd(s) };
  }
  const len = daysBetween(r.start, r.end);
  return { start: addDays(r.start, -len), end: addDays(r.start, -1) };
}
