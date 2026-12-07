import { addDays, addMonths, daysBetween, monthEnd, monthStart, rangeFor, weekStart, type PeriodKind, type Range } from './dates';
import type { DictKey } from '../i18n';

export type Period = { kind: PeriodKind; range: Range };
export function periodPresets(today: string, latest: string | null) {
  const presets: { id: string; label: DictKey; period: Period }[] = [];
  if (latest) presets.push({ id: 'latest', label: 'presetLatest', period: { kind: 'custom', range: { start: addDays(latest, -6), end: latest } } });
  presets.push(
    { id: 'today', label: 'presetToday', period: { kind: 'day', range: rangeFor('day', today) } },
    { id: 'yesterday', label: 'presetYesterday', period: { kind: 'day', range: rangeFor('day', addDays(today, -1)) } },
    { id: 'last7', label: 'presetLast7', period: { kind: 'custom', range: { start: addDays(today, -7), end: addDays(today, -1) } } },
    { id: 'last30', label: 'presetLast30', period: { kind: 'custom', range: { start: addDays(today, -30), end: addDays(today, -1) } } },
    { id: 'thisWeek', label: 'presetThisWeek', period: { kind: 'week', range: { start: weekStart(today), end: today } } },
    { id: 'lastWeek', label: 'presetLastWeek', period: { kind: 'week', range: rangeFor('week', addDays(weekStart(today), -1)) } },
    { id: 'thisMonth', label: 'presetThisMonth', period: { kind: 'month', range: { start: monthStart(today), end: today } } },
    { id: 'lastMonth', label: 'presetLastMonth', period: { kind: 'month', range: rangeFor('month', addMonths(today, -1)) } },
  );
  return presets;
}

export function shiftPeriod(p: Period, direction: 1 | -1): Period {
  if (p.kind === 'month') {
    const start = addMonths(p.range.start, direction);
    return { kind: 'month', range: { start, end: monthEnd(start) } };
  }
  if (p.kind === 'week') return { kind: 'week', range: rangeFor('week', addDays(p.range.start, direction * 7)) };
  const length = daysBetween(p.range.start, p.range.end);
  return { kind: p.kind, range: { start: addDays(p.range.start, direction * length), end: addDays(p.range.end, direction * length) } };
}
