import type { Block, Cell, ExportDoc } from '../../lib/export';
import { METRICS, type Aggregate, type Change, type MetricKey } from '../../lib/metrics';
import { fmtDate, fmtDateTime, fmtNumber } from '../../lib/format';
import { daysBetween, type Range } from '../../lib/dates';
import type { Content, Insight } from '../../lib/report';
import type { TFn, DictKey } from '../../i18n';

type Ctx = {
  t: TFn;
  locale: string;
  lang: string;
  dir: 'ltr' | 'rtl';
  businessName: string;
  currency: string;
  timezone: string;
  lastPublishedAt: string | null;
  attributionNote: string;
  fmt: (k: MetricKey, v: number | null) => string;
};

const NUM_FMT: Record<string, string> = { money: '#,##0.00', count: '#,##0', ratio: '0.00', percent: '0.00' };
const mName = (t: TFn, k: MetricKey) => t(`m_${k}` as DictKey);

function header(ctx: Ctx, title: string, extra: Array<[string, string]>): Pick<ExportDoc, 'title' | 'subtitle' | 'meta' | 'dir' | 'lang' | 'pageLabel'> {
  const { t } = ctx;
  return {
    title,
    subtitle: `${t('appName')} · ${t('tagline')}`,
    meta: [
      [t('exportClient'), ctx.businessName],
      ...extra,
      [t('currency'), ctx.currency],
      [t('timezone'), ctx.timezone],
      ...(ctx.lastPublishedAt ? ([[t('lastPublished', { date: '' }).replace(/[:：]?\s*$/, ''), fmtDateTime(ctx.lastPublishedAt, ctx.locale, ctx.timezone)]] as Array<[string, string]>) : []),
      [t('generatedAt', { date: '' }).replace(/\s*$/, ''), fmtDateTime(new Date().toISOString(), ctx.locale, ctx.timezone)],
    ],
    dir: ctx.dir,
    lang: ctx.lang,
    pageLabel: '',
  };
}

const rangeText = (ctx: Ctx, r: Range) => `${fmtDate(r.start, ctx.locale)} – ${fmtDate(r.end, ctx.locale)} (${ctx.t('nDays', { n: daysBetween(r.start, r.end) })})`;

function commonTail(ctx: Ctx, blocks: Block[], insights: Insight[], notes: Content[], defs: MetricKey[], campaignName: (id: string | null) => string) {
  const { t } = ctx;
  if (insights.length) {
    blocks.push({ type: 'heading', text: t('insights') });
    for (const i of insights) blocks.push({ type: 'paragraph', text: `• ${i.what} ${t('whyMatters')}: ${i.why} ${t('nextReview')}: ${i.next}` });
    blocks.push({ type: 'paragraph', text: t('ins_pattern') });
  }
  if (notes.length) {
    blocks.push({ type: 'heading', text: t('recommendations') });
    for (const n of notes)
      blocks.push({ type: 'paragraph', text: `${n.title} — ${campaignName(n.campaignId)}${n.publishedAt ? ` · ${t('publishedOn', { date: fmtDateTime(n.publishedAt, ctx.locale, ctx.timezone) })}` : ''}\n${n.body}` });
  }
  if (ctx.attributionNote) {
    blocks.push({ type: 'heading', text: t('attributionNote') });
    blocks.push({ type: 'paragraph', text: ctx.attributionNote });
  }
  blocks.push({ type: 'heading', text: t('exportDefinitions') });
  blocks.push({ type: 'kv', rows: defs.map(k => [mName(t, k), t(`md_${k}` as DictKey)]) });
  blocks.push({ type: 'paragraph', text: `${t('missing')}: "—" · ${t('reachUnavailable')}` });
}

export function performanceDoc(
  ctx: Ctx,
  opts: {
    range: Range;
    campaignLabel: string;
    agg: Aggregate;
    kpis: MetricKey[];
    missing: { missing: number; total: number };
    perCampaign: Array<{ name: string; agg: Aggregate }>;
    daily: Array<Record<string, string | number | null>>;
    dailyKeys: MetricKey[];
    chartKeys: MetricKey[];
    insights: Insight[];
    notes: Content[];
    reach?: Content;
    campaignName: (id: string | null) => string;
  },
): ExportDoc {
  const { t } = ctx;
  const blocks: Block[] = [];
  blocks.push({
    type: 'kv',
    title: t('kpis'),
    rows: opts.kpis.map(k => [mName(t, k), `${ctx.fmt(k, opts.agg.values[k].value)}${opts.agg.values[k].partial ? ` (${t('partialData')})` : ''}`]),
  });
  blocks.push({ type: 'paragraph', text: opts.missing.missing > 0 ? t('missingDays', { n: opts.missing.missing, total: opts.missing.total }) : t('completeData') });
  if (opts.reach) blocks.push({ type: 'kv', title: t('reachSummary', { start: fmtDate(opts.reach.scopeStart, ctx.locale), end: fmtDate(opts.reach.scopeEnd, ctx.locale) }), rows: [[t('value'), fmtNumber(opts.reach.value, ctx.locale)], [t('frequency'), fmtNumber(opts.reach.value2, ctx.locale, 2)]] });
  if (opts.chartKeys.length)
    blocks.push({
      type: 'chart',
      title: t('primaryResults'),
      kind: 'line',
      labels: opts.daily.map(d => fmtDate(String(d.date), ctx.locale, { month: 'short', day: 'numeric' })),
      series: opts.chartKeys.map(k => ({ name: mName(t, k), values: opts.daily.map(d => (d[k] as number | null) ?? null) })),
    });
  const tableKeys = opts.dailyKeys;
  if (opts.perCampaign.length) {
    const head = [t('campaign'), ...tableKeys.map(k => mName(t, k))];
    blocks.push({
      type: 'table',
      title: t('campaignTable'),
      head,
      rows: opts.perCampaign.map(c => [c.name, ...tableKeys.map(k => round(c.agg.values[k].value))]),
      display: opts.perCampaign.map(c => [c.name, ...tableKeys.map(k => ctx.fmt(k, c.agg.values[k].value))]),
      numFmt: [null, ...tableKeys.map(k => NUM_FMT[METRICS[k].kind])],
    });
  }
  const dailyCols: MetricKey[] = [...tableKeys, ...(opts.daily.some(d => d.dailyReach != null) ? (['dailyReach'] as MetricKey[]) : [])];
  blocks.push({
    type: 'table',
    title: t('dailyTable'),
    head: [t('date'), ...dailyCols.map(k => mName(t, k))],
    rows: opts.daily.map(d => [String(d.date), ...dailyCols.map(k => round(d[k] as number | null))] as Cell[]),
    display: opts.daily.map(d => [fmtDate(String(d.date), ctx.locale), ...dailyCols.map(k => (d[k] == null ? t('missing') : ctx.fmt(k, d[k] as number)))]),
    numFmt: [null, ...dailyCols.map(k => NUM_FMT[METRICS[k].kind])],
  });
  commonTail(ctx, blocks, opts.insights, opts.notes, Array.from(new Set([...opts.kpis, ...tableKeys])), opts.campaignName);
  return {
    ...header(ctx, t('exportReport'), [[t('period'), rangeText(ctx, opts.range)], [t('campaign'), opts.campaignLabel]]),
    fileName: `brandovant-report-${opts.range.start}_${opts.range.end}`,
    blocks,
  };
}

export function comparisonDoc(
  ctx: Ctx,
  opts: {
    a: Range;
    b: Range;
    campaignLabel: string;
    rows: Array<{ key: MetricKey; cur: number | null; prev: number | null; change: Change; avgCur: number | null; avgPrev: number | null }>;
    unequal: boolean;
    insights: Insight[];
    notes: Content[];
    chart: { labels: string[]; keys: MetricKey[]; cur: Array<Array<number | null>>; prev: Array<Array<number | null>> };
    campaignName: (id: string | null) => string;
  },
): ExportDoc {
  const { t } = ctx;
  const blocks: Block[] = [];
  if (opts.unequal) blocks.push({ type: 'paragraph', text: t('unequal', { a: daysBetween(opts.a.start, opts.a.end), b: daysBetween(opts.b.start, opts.b.end) }) });
  const head = [t('value'), t('currentPeriod'), t('comparisonPeriod'), t('change'), t('pctChange'), ...(opts.unequal ? [`${t('dailyAvg')} (${t('currentPeriod')})`, `${t('dailyAvg')} (${t('comparisonPeriod')})`] : [])];
  blocks.push({
    type: 'table',
    title: t('compareTitle'),
    head,
    rows: opts.rows.map(r => [mName(t, r.key), round(r.cur), round(r.prev), round(r.change.abs), r.change.pct == null ? null : round(r.change.pct), ...(opts.unequal ? [round(r.avgCur), round(r.avgPrev)] : [])]),
    display: opts.rows.map(r => [
      mName(t, r.key),
      ctx.fmt(r.key, r.cur),
      ctx.fmt(r.key, r.prev),
      r.change.abs == null ? t('notMeaningful') : r.change.unit === 'pp' ? `${fmtNumber(r.change.abs, ctx.locale, 2)} ${t('pp')}` : ctx.fmt(r.key, r.change.abs),
      r.change.pct == null ? t('notMeaningful') : `${fmtNumber(r.change.pct, ctx.locale, 1)}%`,
      ...(opts.unequal ? [ctx.fmt(r.key, r.avgCur), ctx.fmt(r.key, r.avgPrev)] : []),
    ]),
    numFmt: [null, ...opts.rows.map(() => '#,##0.00'), null],
  });
  opts.chart.keys.forEach((k, i) =>
    blocks.push({
      type: 'chart',
      title: mName(t, k),
      kind: 'bar',
      labels: opts.chart.labels,
      series: [
        { name: t('currentPeriod'), values: opts.chart.cur[i] },
        { name: t('comparisonPeriod'), values: opts.chart.prev[i] },
      ],
    }),
  );
  commonTail(ctx, blocks, opts.insights, opts.notes, opts.rows.map(r => r.key), opts.campaignName);
  return {
    ...header(ctx, t('exportComparison'), [[t('currentPeriod'), rangeText(ctx, opts.a)], [t('comparisonPeriod'), rangeText(ctx, opts.b)], [t('campaign'), opts.campaignLabel]]),
    fileName: `brandovant-comparison-${opts.a.start}_vs_${opts.b.start}`,
    blocks,
  };
}

function round(v: number | null | undefined) {
  return v == null || !Number.isFinite(v) ? null : Math.round(v * 10000) / 10000;
}
