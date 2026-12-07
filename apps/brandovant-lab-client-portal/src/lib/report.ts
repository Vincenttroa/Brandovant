import { aggregate, compareValues, METRICS, OUTCOME_COST, OUTCOME_PRIMARY, type Aggregate, type DailyRow, type MetricKey, type Outcome } from './metrics';
import { eachDay, daysBetween, type Range } from './dates';

export type Campaign = { id: string; name: string; outcomeCategory: string; metaObjective: string; primaryResultMetric: string; attributionSetting: string; archived: boolean; platform: string };
export type Content = {
  id: string;
  kind: 'note' | 'target' | 'reach_summary';
  campaignId: string | null;
  title: string;
  body: string;
  metric: string;
  value: number | null;
  value2: number | null;
  scopeStart: string;
  scopeEnd: string;
  publishedAt?: string | null;
  updatedAt?: string | null;
};

export const KPI_BY_OUTCOME: Record<Outcome, MetricKey[]> = {
  sales: ['purchases', 'purchaseValue', 'roas', 'cpp'],
  leads: ['leads', 'cpl', 'linkClicks', 'ctr'],
  messages: ['messagingConversations', 'cpmsg', 'linkClicks', 'ctr'],
  awareness: ['impressions', 'cpm'],
  traffic: ['linkClicks', 'landingPageViews', 'cpc', 'ctr', 'lpvRate'],
  engagement: ['postEngagements', 'videoViews3s', 'thruPlays'],
};

export const TABLE_METRICS: MetricKey[] = [
  'spend', 'impressions', 'linkClicks', 'ctr', 'cpc', 'cpm', 'landingPageViews', 'purchases', 'purchaseValue', 'roas', 'cpp',
  'leads', 'cpl', 'messagingConversations', 'cpmsg', 'postEngagements', 'videoViews3s', 'thruPlays',
];

export const asOutcome = (s: string): Outcome => (['sales', 'leads', 'messages', 'awareness', 'traffic', 'engagement'].includes(s) ? (s as Outcome) : 'sales');

export function selectRows(rows: DailyRow[], campaignId: string) {
  return campaignId === 'all' ? rows : rows.filter(r => r.campaignId === campaignId);
}

export function outcomesFor(campaigns: Campaign[], campaignId: string, rows: DailyRow[]): Outcome[] {
  const active = campaignId === 'all' ? campaigns.filter(c => rows.some(r => r.campaignId === c.id)) : campaigns.filter(c => c.id === campaignId);
  const set = new Set(active.map(c => asOutcome(c.outcomeCategory)));
  const order: Outcome[] = ['sales', 'leads', 'messages', 'traffic', 'engagement', 'awareness'];
  return order.filter(o => set.has(o));
}

/** KPI list led by the campaign objective(s); spend last-but-present; only metrics backed by data. */
export function kpiKeys(outcomes: Outcome[], agg: Aggregate): MetricKey[] {
  const keys: MetricKey[] = [];
  for (const o of outcomes) for (const k of KPI_BY_OUTCOME[o]) if (!keys.includes(k)) keys.push(k);
  if (!keys.includes('spend')) keys.push('spend');
  return keys.filter(k => agg.values[k].coverage > 0);
}

export function dailySeries(rows: DailyRow[], range: Range, keys: MetricKey[]) {
  const byDate = new Map<string, DailyRow[]>();
  for (const r of rows) byDate.set(r.date, [...(byDate.get(r.date) ?? []), r]);
  return eachDay(range.start, range.end).map(date => {
    const day = byDate.get(date);
    const point: Record<string, string | number | null> = { date };
    const agg = day ? aggregate(day) : null;
    for (const k of keys) point[k] = agg ? agg.values[k].value : null; // null = gap, never a false zero
    return point;
  });
}

export function missingDays(rows: DailyRow[], range: Range) {
  const have = new Set(rows.map(r => r.date));
  const days = eachDay(range.start, range.end);
  return { missing: days.filter(d => !have.has(d)).length, total: days.length };
}

export function perCampaign(rows: DailyRow[], campaigns: Campaign[]) {
  return campaigns
    .map(c => ({ campaign: c, agg: aggregate(rows.filter(r => r.campaignId === c.id)) }))
    .filter(x => x.agg.rows > 0);
}

/** Admin-published targets that apply to the selected campaign scope. */
export function targetsFor(content: Content[], campaignId: string) {
  // Business-wide targets apply to the all-campaigns view; campaign targets apply to that campaign.
  return content.filter(c => c.kind === 'target' && (c.campaignId ?? 'all') === campaignId);
}

export function notesFor(content: Content[], campaignId: string, range: Range) {
  return content.filter(
    c =>
      c.kind === 'note' &&
      (campaignId === 'all' || c.campaignId === null || c.campaignId === campaignId) &&
      (!c.scopeStart || c.scopeStart <= range.end) &&
      (!c.scopeEnd || c.scopeEnd >= range.start),
  );
}

/** Meta-reported reach summary for exactly this scope and range, if published. */
export function reachSummaryFor(content: Content[], campaignId: string, range: Range) {
  return content.find(
    c => c.kind === 'reach_summary' && (c.campaignId ?? 'all') === campaignId && c.scopeStart === range.start && c.scopeEnd === range.end,
  );
}

export type Insight = { tone: 'good' | 'bad' | 'neutral' | 'warn'; what: string; why: string; next: string };

type Fmt = (k: MetricKey, v: number | null) => string;
type T = (key: never, params?: Record<string, string | number>) => string;

/** Deterministic, template-based explanations from published data only. */
export function buildInsights(opts: {
  t: T;
  cur: Aggregate;
  prev: Aggregate | null;
  outcomes: Outcome[];
  targets: Content[];
  missing: number;
  prevMissing: number;
  fmt: Fmt;
  metricName: (k: MetricKey) => string;
  pctFmt: (v: number) => string;
}): Insight[] {
  const { cur, prev, outcomes, fmt, metricName, pctFmt } = opts;
  const t = opts.t as unknown as (k: string, p?: Record<string, string | number>) => string;
  const out: Insight[] = [];
  const dir = (d: string | null) => t(`dir_${d ?? 'flat'}`);
  if (prev) {
    for (const o of outcomes) {
      const primary = OUTCOME_PRIMARY[o];
      const c = compareValues(primary, cur.values[primary].value, prev.values[primary].value);
      if (c.abs != null && c.direction !== 'flat') {
        out.push({
          tone: c.favorable ? 'good' : 'bad',
          what: t('ins_result', {
            metric: metricName(primary),
            dir: dir(c.direction),
            prev: fmt(primary, prev.values[primary].value),
            cur: fmt(primary, cur.values[primary].value),
            pct: c.pct != null ? ` (${c.pct > 0 ? '+' : ''}${pctFmt(c.pct)})` : '',
          }),
          why: t('ins_result_why'),
          next: t('ins_result_next'),
        });
      }
      const costKey = OUTCOME_COST[o];
      if (costKey) {
        const cc = compareValues(costKey, cur.values[costKey].value, prev.values[costKey].value);
        if (cc.abs != null && cc.direction !== 'flat') {
          out.push({
            tone: cc.favorable ? 'good' : 'bad',
            what: t('ins_cost', {
              metric: metricName(costKey),
              dir: dir(cc.direction),
              prev: fmt(costKey, prev.values[costKey].value),
              cur: fmt(costKey, cur.values[costKey].value),
              pct: cc.pct != null ? ` (${cc.pct > 0 ? '+' : ''}${pctFmt(cc.pct)})` : '',
            }),
            why: t('ins_cost_why'),
            next: t('ins_cost_next'),
          });
        }
      }
    }
    const v = compareValues('purchaseValue', cur.values.purchaseValue.value, prev.values.purchaseValue.value);
    const s = compareValues('spend', cur.values.spend.value, prev.values.spend.value);
    if (v.pct != null && s.pct != null && Math.abs(v.pct - s.pct) > 0.5) {
      const faster = v.pct > s.pct;
      out.push({
        tone: faster ? 'good' : 'bad',
        what: t(faster ? 'ins_value_faster' : 'ins_value_slower', { valuePct: `${v.pct > 0 ? '+' : ''}${pctFmt(v.pct)}`, spendPct: `${s.pct > 0 ? '+' : ''}${pctFmt(s.pct)}` }),
        why: t('ins_value_why'),
        next: t('ins_value_next'),
      });
    }
  }
  for (const target of opts.targets) {
    const key = target.metric as MetricKey;
    if (!(key in METRICS) || target.value == null) continue;
    const value = cur.values[key]?.value;
    if (value == null) continue;
    const better = METRICS[key].better;
    if (better === 'neutral') continue;
    const above = better === 'up' ? value >= target.value : value <= target.value;
    out.push({
      tone: above ? 'good' : 'bad',
      what: t(above ? 'ins_target_above' : 'ins_target_below', { metric: metricName(key), cur: fmt(key, value), target: fmt(key, target.value) }),
      why: t('ins_target_why'),
      next: t('ins_target_next'),
    });
  }
  const totalMissing = opts.missing + opts.prevMissing;
  if (totalMissing > 0) out.push({ tone: 'warn', what: t('ins_missing', { n: totalMissing }), why: t('ins_missing_why'), next: t('ins_missing_next') });
  return out;
}

export const rangeLength = (r: Range) => daysBetween(r.start, r.end);
