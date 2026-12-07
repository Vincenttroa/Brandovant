// Shared reporting definitions used by the server (validation) and the browser (aggregation).

export const BASE_FIELDS = [
  'spend',
  'impressions',
  'dailyReach',
  'linkClicks',
  'landingPageViews',
  'purchases',
  'purchaseValue',
  'leads',
  'messagingConversations',
  'postEngagements',
  'videoViews3s',
  'thruPlays',
] as const;
export type BaseField = (typeof BASE_FIELDS)[number];
export type DailyValues = Partial<Record<BaseField, number | null>>;

export const MONEY_FIELDS: BaseField[] = ['spend', 'purchaseValue'];

export const OUTCOMES = ['sales', 'leads', 'messages', 'awareness', 'traffic', 'engagement'] as const;
export type Outcome = (typeof OUTCOMES)[number];

/** The result metric each outcome category leads with. */
export const OUTCOME_PRIMARY: Record<Outcome, BaseField> = {
  sales: 'purchases',
  leads: 'leads',
  messages: 'messagingConversations',
  awareness: 'impressions',
  traffic: 'linkClicks',
  engagement: 'postEngagements',
};

export type DerivedKey = 'roas' | 'ctr' | 'cpc' | 'cpm' | 'cpp' | 'cpl' | 'cpmsg' | 'lpvRate';
export type MetricKey = BaseField | DerivedKey;
export type MetricKind = 'money' | 'count' | 'ratio' | 'percent';
export type Better = 'up' | 'down' | 'neutral';

export type MetricDef = { key: MetricKey; kind: MetricKind; better: Better; additive: boolean };

export const METRICS: Record<MetricKey, MetricDef> = {
  spend: { key: 'spend', kind: 'money', better: 'neutral', additive: true },
  impressions: { key: 'impressions', kind: 'count', better: 'up', additive: true },
  dailyReach: { key: 'dailyReach', kind: 'count', better: 'up', additive: false },
  linkClicks: { key: 'linkClicks', kind: 'count', better: 'up', additive: true },
  landingPageViews: { key: 'landingPageViews', kind: 'count', better: 'up', additive: true },
  purchases: { key: 'purchases', kind: 'count', better: 'up', additive: true },
  purchaseValue: { key: 'purchaseValue', kind: 'money', better: 'up', additive: true },
  leads: { key: 'leads', kind: 'count', better: 'up', additive: true },
  messagingConversations: { key: 'messagingConversations', kind: 'count', better: 'up', additive: true },
  postEngagements: { key: 'postEngagements', kind: 'count', better: 'up', additive: true },
  videoViews3s: { key: 'videoViews3s', kind: 'count', better: 'up', additive: true },
  thruPlays: { key: 'thruPlays', kind: 'count', better: 'up', additive: true },
  roas: { key: 'roas', kind: 'ratio', better: 'up', additive: false },
  ctr: { key: 'ctr', kind: 'percent', better: 'up', additive: false },
  cpc: { key: 'cpc', kind: 'money', better: 'down', additive: false },
  cpm: { key: 'cpm', kind: 'money', better: 'down', additive: false },
  cpp: { key: 'cpp', kind: 'money', better: 'down', additive: false },
  cpl: { key: 'cpl', kind: 'money', better: 'down', additive: false },
  cpmsg: { key: 'cpmsg', kind: 'money', better: 'down', additive: false },
  lpvRate: { key: 'lpvRate', kind: 'percent', better: 'up', additive: false },
};

/** numerator / denominator × factor, computed only from days where both are reported. */
const DERIVED: Record<DerivedKey, { num: BaseField; den: BaseField; factor: number }> = {
  roas: { num: 'purchaseValue', den: 'spend', factor: 1 },
  ctr: { num: 'linkClicks', den: 'impressions', factor: 100 },
  cpc: { num: 'spend', den: 'linkClicks', factor: 1 },
  cpm: { num: 'spend', den: 'impressions', factor: 1000 },
  cpp: { num: 'spend', den: 'purchases', factor: 1 },
  cpl: { num: 'spend', den: 'leads', factor: 1 },
  cpmsg: { num: 'spend', den: 'messagingConversations', factor: 1 },
  lpvRate: { num: 'landingPageViews', den: 'linkClicks', factor: 100 },
};
export const DERIVED_DEFS = DERIVED;

/** Cost-per-result metric for each outcome, where one exists. */
export const OUTCOME_COST: Partial<Record<Outcome, DerivedKey>> = {
  sales: 'cpp',
  leads: 'cpl',
  messages: 'cpmsg',
  traffic: 'cpc',
  awareness: 'cpm',
};

export type MetricValue = {
  value: number | null;
  /** Number of daily rows that reported the needed inputs. */
  coverage: number;
  /** True when some rows had the denominator but not the numerator, or vice versa. */
  partial: boolean;
};

export type Aggregate = { rows: number; values: Record<MetricKey, MetricValue> };

export type DailyRow = DailyValues & { campaignId: string; date: string };

export function aggregate(rows: DailyRow[]): Aggregate {
  const values = {} as Record<MetricKey, MetricValue>;
  for (const f of BASE_FIELDS) {
    if (f === 'dailyReach') {
      // Reach is not additive: no period total is derived from daily rows.
      values[f] = { value: null, coverage: rows.filter(r => r.dailyReach != null).length, partial: false };
      continue;
    }
    let sum = 0;
    let n = 0;
    for (const r of rows) {
      const v = r[f];
      if (v != null && Number.isFinite(v)) {
        sum += v;
        n++;
      }
    }
    values[f] = { value: n ? sum : null, coverage: n, partial: n > 0 && n < rows.length };
  }
  for (const [key, d] of Object.entries(DERIVED) as Array<[DerivedKey, (typeof DERIVED)[DerivedKey]]>) {
    let num = 0;
    let den = 0;
    let n = 0;
    let either = 0;
    for (const r of rows) {
      const a = r[d.num];
      const b = r[d.den];
      if (a != null || b != null) either++;
      if (a != null && b != null) {
        num += a;
        den += b;
        n++;
      }
    }
    values[key] = { value: n && den > 0 ? (num / den) * d.factor : null, coverage: n, partial: n > 0 && n < either };
  }
  return { rows: rows.length, values };
}

export function hasData(agg: Aggregate, key: MetricKey) {
  return agg.values[key]?.coverage > 0;
}

export type Change = {
  abs: number | null;
  pct: number | null;
  /** 'pp' when the metric itself is a percentage, so the difference is in percentage points. */
  unit: 'value' | 'pp';
  direction: 'up' | 'down' | 'flat' | null;
  favorable: boolean | null;
};

export function compareValues(key: MetricKey, current: number | null, previous: number | null): Change {
  const def = METRICS[key];
  const unit = def.kind === 'percent' ? 'pp' : 'value';
  if (current == null || previous == null) return { abs: null, pct: null, unit, direction: null, favorable: null };
  const abs = current - previous;
  const pct = def.kind !== 'percent' && previous > 0 ? (abs / previous) * 100 : null;
  const direction = Math.abs(abs) < 1e-9 ? 'flat' : abs > 0 ? 'up' : 'down';
  const favorable = def.better === 'neutral' || direction === 'flat' ? null : (def.better === 'up') === (direction === 'up');
  return { abs, pct, unit, direction, favorable };
}

export function safeDiv(a: number | null | undefined, b: number | null | undefined) {
  if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b) || b === 0) return null;
  return a / b;
}
