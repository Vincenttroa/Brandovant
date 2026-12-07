import { monthStart, weekStart } from './dates';
import { aggregate, type DailyRow, type MetricKey, type MetricKind } from './metrics';

export type ChartDatum = Record<string, string | number | null>;
export type ChartResolution = 'day' | 'week' | 'month';

/** Display-only buckets. Existing reporting calculations and daily records stay untouched.
 * A missing daily value leaves a gap for that metric's entire bucket, never a zero.
 */
export function aggregateChartData(daily: ChartDatum[], rows: DailyRow[], keys: MetricKey[], resolution: ChartResolution): ChartDatum[] {
  if (resolution === 'day') return daily;
  const groups = new Map<string, ChartDatum[]>();
  for (const day of daily) {
    const date = String(day.date);
    const id = resolution === 'week' ? weekStart(date) : monthStart(date);
    const group = groups.get(id) ?? [];
    group.push(day);
    groups.set(id, group);
  }
  const byDate = new Map<string, DailyRow[]>();
  for (const row of rows) {
    const list = byDate.get(row.date) ?? [];
    list.push(row);
    byDate.set(row.date, list);
  }
  return Array.from(groups.values(), days => {
    const records = days.flatMap(day => byDate.get(String(day.date)) ?? []);
    const values = aggregate(records).values;
    const point: ChartDatum = { date: String(days[0].date), endDate: String(days[days.length - 1].date) };
    for (const key of keys) {
      const complete = days.every(day => typeof day[key] === 'number' && Number.isFinite(day[key]));
      point[key] = key === 'dailyReach' || !complete ? null : values[key].value;
    }
    return point;
  });
}

export function chartTicks(data: ChartDatum[], key: string, width: number): Array<string | number> {
  if (!data.length) return [];
  const count = Math.min(data.length, Math.max(2, Math.floor(Math.max(0, width - 88) / 64)));
  const indexes = new Set(Array.from({ length: count }, (_, i) => Math.round(i * (data.length - 1) / Math.max(1, count - 1))));
  return Array.from(indexes, index => data[index][key] as string | number);
}

export type ChartWindow = { start: number; end: number };
export function zoomChartWindow(window: ChartWindow, length: number, direction: 'in' | 'out'): ChartWindow {
  if (length < 2) return { start: 0, end: Math.max(0, length - 1) };
  const span = window.end - window.start + 1;
  const next = Math.min(length, Math.max(Math.min(3, length), Math.round(span * (direction === 'in' ? 0.65 : 1.6))));
  const start = Math.max(0, Math.min(length - next, Math.round((window.start + window.end + 1 - next) / 2)));
  return { start, end: start + next - 1 };
}
export function panChartWindow(window: ChartWindow, length: number, direction: 1 | -1): ChartWindow {
  const span = window.end - window.start + 1;
  const start = Math.max(0, Math.min(length - span, window.start + direction * Math.max(1, Math.round(span / 3))));
  return { start, end: start + span - 1 };
}

export function compactChartValue(value: number, locale: string, currency: string, kind: MetricKind) {
  return new Intl.NumberFormat(locale, kind === 'money'
    ? { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 }
    : { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}
