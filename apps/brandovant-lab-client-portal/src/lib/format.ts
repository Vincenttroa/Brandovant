import type { MetricKey } from './metrics';
import { METRICS } from './metrics';

export function fmtNumber(v: number | null | undefined, locale: string, digits = 0) {
  if (v == null || !Number.isFinite(v)) return '—';
  return new Intl.NumberFormat(locale, { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(v);
}

export function fmtMoney(v: number | null | undefined, locale: string, currency: string, digits = 2) {
  if (v == null || !Number.isFinite(v)) return '—';
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: digits, minimumFractionDigits: digits }).format(v);
  } catch {
    return `${currency} ${fmtNumber(v, locale, digits)}`;
  }
}

export function fmtPct(v: number | null | undefined, locale: string, digits = 2) {
  if (v == null || !Number.isFinite(v)) return '—';
  return `${fmtNumber(v, locale, digits)}%`;
}

export function fmtMetric(key: MetricKey, v: number | null | undefined, locale: string, currency: string) {
  const kind = METRICS[key].kind;
  if (kind === 'money') return fmtMoney(v, locale, currency);
  if (kind === 'percent') return fmtPct(v, locale);
  if (kind === 'ratio') return v == null ? '—' : `${fmtNumber(v, locale, 2)}×`;
  return fmtNumber(v, locale, 0);
}

/** Formats a calendar date string without timezone shifting. */
export function fmtDate(d: string | null | undefined, locale: string, opts: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }) {
  if (!d) return '—';
  const [y, m, day] = d.split('-').map(Number);
  return new Intl.DateTimeFormat(locale, { ...opts, timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, day)));
}

export function fmtDateTime(iso: string | null | undefined, locale: string, timeZone: string) {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(new Date(iso));
  } catch {
    return new Date(iso).toISOString();
  }
}

export const isRtlText = (s: string) => /[\u0590-\u08FF]/.test(s);
