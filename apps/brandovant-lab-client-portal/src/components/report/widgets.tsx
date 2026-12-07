import { keepPreviousData, queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { useMemo, useState, type ReactNode } from 'react';
import { AnimatedNumber, FittedValue } from './ReportMotion';
import { CHART_COLORS, ResolutionControl, SeriesPlot } from './ChartToolkit';
import { aggregateChartData, compactChartValue, type ChartResolution } from '../../lib/chart-data';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, CheckCircle2, Info, Minus, ChevronDown, Target, TrendingDown, TrendingUp } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@project/components/ui/tooltip';
import { Progress } from '@project/components/ui/progress';
import { cn } from '@project/components/lib/utils';
import { clientDaily, clientMeta } from '../../lib/client.functions';
import { useI18n, type DictKey } from '../../i18n';
import { METRICS, type Change, type DailyRow, type MetricKey } from '../../lib/metrics';
import { fmtDate, fmtDateTime, fmtMetric, fmtNumber } from '../../lib/format';
import type { Range } from '../../lib/dates';
import type { Content, Insight } from '../../lib/report';

export const metaQuery = queryOptions({ queryKey: ['report', 'meta'], queryFn: () => clientMeta() });
export const dailyQuery = (r: Range) => queryOptions({ queryKey: ['report', 'daily', r.start, r.end], queryFn: () => clientDaily({ data: r }), placeholderData: keepPreviousData });

export function useReport() {
  // Metadata is loaded by the portal route; opening chart viewers must reuse it.
  const { data: meta } = useSuspenseQuery({ ...metaQuery, refetchOnMount: false });
  const { t, locale } = useI18n();
  return useMemo(() => {
    const cur = meta.business.currency;
    return {
      meta,
      fmt: (k: MetricKey, v: number | null) => fmtMetric(k, v, locale, cur),
      metricName: (k: MetricKey) => t(`m_${k}` as DictKey),
      metricDef: (k: MetricKey) => t(`md_${k}` as DictKey),
      campaignName: (id: string | null) => (id ? (meta.campaigns.find(c => c.id === id)?.name ?? '—') : t('scopeAll')),
    };
  }, [meta, t, locale]);
}

export function StatusBar({ missing, total, compact = false }: { missing: number; total: number; compact?: boolean }) {
  const { t, locale } = useI18n();
  const { meta } = useReport();
  const b = meta.business;
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
      <span>{t('reportingTz', { tz: b.timezone })}</span>
      <span>{t('reportingCurrency', { cur: b.currency })}</span>
      {!compact && b.lastPublishedAt && <span>{t('lastPublished', { date: fmtDateTime(b.lastPublishedAt, locale, b.timezone) })}</span>}
      {!compact && meta.coverage.first && meta.coverage.last && (
        <span>{t('coverage', { start: fmtDate(meta.coverage.first, locale), end: fmtDate(meta.coverage.last, locale) })}</span>
      )}
      {!compact && total > 0 &&
        (missing > 0 ? (
          <span className="inline-flex items-center gap-1 font-medium text-warning"><AlertTriangle className="h-3.5 w-3.5" />{t('missingDays', { n: missing, total })}</span>
        ) : (
          <span className="inline-flex items-center gap-1 text-success"><CheckCircle2 className="h-3.5 w-3.5" />{t('completeData')}</span>
        ))}
    </div>
  );
}

export function InfoTip({ text }: { text: string }) {
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger type="button" className="shrink-0 text-muted-foreground hover:text-foreground" aria-label={text}>
          <Info className="h-3.5 w-3.5" />
        </TooltipTrigger>
        <TooltipContent className="max-w-xs text-xs">{text}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export function ChangeBadge({ change, metric }: { change: Change; metric: MetricKey }) {
  const { t, locale } = useI18n();
  const { fmt } = useReport();
  if (change.abs == null) return <span className="text-xs text-muted-foreground">{t('notMeaningful')}</span>;
  const Icon = change.direction === 'up' ? ArrowUpRight : change.direction === 'down' ? ArrowDownRight : Minus;
  const tone = change.favorable == null ? 'text-muted-foreground' : change.favorable ? 'text-success' : 'text-destructive';
  const label = change.favorable == null ? t('neutralChange') : change.favorable ? t('favorable') : t('unfavorable');
  const abs = change.unit === 'pp' ? `${change.abs > 0 ? '+' : ''}${fmtNumber(change.abs, locale, 2)} ${t('pp')}` : `${change.abs > 0 ? '+' : ''}${fmt(metric, change.abs)}`;
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-1 text-xs font-medium num', tone)}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      <bdi className="whitespace-nowrap">{abs}</bdi>
      {change.pct != null && <bdi className="whitespace-nowrap">({change.pct > 0 ? '+' : ''}{fmtNumber(change.pct, locale, 1)}%)</bdi>}
      <span className="sr-only sm:not-sr-only sm:text-muted-foreground">· {label}</span>
    </span>
  );
}

export function KpiCard({ metric, value, partial, change, emphasis, selected, onSelect, comparisonValue }: {
  metric: MetricKey; value: number | null; partial?: boolean; change?: Change; emphasis?: boolean;
  selected?: boolean; onSelect?: () => void; comparisonValue?: number | null;
}) {
  const { t } = useI18n();
  const { fmt, metricName, metricDef } = useReport();
  const better = METRICS[metric].better;
  return (
    <div className={cn('panel kpi-card relative min-w-0', emphasis && 'border-foreground/20', selected && 'ring-1 ring-brand/50')}>
      {emphasis && <span aria-hidden className="absolute inset-y-0 start-0 w-0.5 bg-brand" />}
      <div className="kpi-title flex min-w-0 items-start gap-1.5 text-xs font-medium text-muted-foreground">
        <span className="min-w-0 flex-1 break-words">{metricName(metric)}</span><InfoTip text={metricDef(metric)} />
      </div>
      <button type="button" disabled={!onSelect} onClick={onSelect} aria-pressed={onSelect ? selected : undefined} aria-label={onSelect ? t('selectChart') + ': ' + metricName(metric) : undefined} className="mt-2 w-full min-w-0 text-start disabled:cursor-default">
        <FittedValue text={value == null ? t('notAvailable') : fmt(metric, value)} className="kpi-value font-bold tracking-tight">
          {value == null ? <span className="text-muted-foreground">{t('notAvailable')}</span> : <AnimatedNumber value={value} format={v => fmt(metric, v)} />}
        </FittedValue>
      </button>
      {comparisonValue !== undefined && <div className="mt-2 min-w-0 text-[10px] text-muted-foreground"><p className="break-words">{t('comparisonPeriod')}</p><FittedValue text={fmt(metric, comparisonValue)} /></div>}
      <div className="mt-auto flex min-h-7 flex-wrap items-center gap-1.5 pt-2">
        {change && <ChangeBadge change={change} metric={metric} />}
        {better !== 'neutral' && !change && <span className="text-[11px] text-muted-foreground">{better === 'down' ? t('lowerIsBetter') : t('higherIsBetter')}</span>}
      </div>
      {partial && <p className="mt-1 flex items-center gap-1 text-[11px] text-warning"><AlertTriangle className="h-3 w-3" />{t('partialData')}</p>}
    </div>
  );
}

export function Section({ title, actions, children, className }: { title: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('panel min-w-0 w-full p-3 sm:p-4', className)}>
      <div className="mb-3 flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h2 className="min-w-0 break-words text-sm font-semibold sm:text-base">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function TrendChart({ data, keys, kind = 'line', xKey = 'date', labels, rows, expanded = false }: {
  data: Array<Record<string, string | number | null>>; keys: MetricKey[]; kind?: 'line' | 'bar';
  xKey?: string; labels?: Record<string, string>; rows?: DailyRow[]; expanded?: boolean;
}) {
  const { locale, t } = useI18n();
  const { fmt, metricName, meta } = useReport();
  const [resolution, setResolution] = useState<ChartResolution>('day');
  const canAggregate = !!rows && xKey === 'date' && data.length > 14 && !keys.includes('dailyReach');
  const effective = canAggregate ? resolution : 'day';
  const grouped = useMemo(() => aggregateChartData(data, rows ?? [], keys, effective), [data, rows, keys.join('|'), effective]);
  const tick = (value: string) => xKey === 'date' ? fmtDate(value, locale, { month: 'short', day: 'numeric' }) : labels?.[value] ?? value;
  return <div className="chart-content min-w-0 space-y-2">
    <SeriesPlot data={grouped} toolbar={canAggregate ? <ResolutionControl value={effective} onChange={setResolution} /> : undefined} series={keys.map((key, index) => ({ key, label: metricName(key), color: CHART_COLORS[index % CHART_COLORS.length], format: value => fmt(key, value) }))} kind={kind} expanded={expanded} xKey={xKey} xLabel={tick}
      yFormat={value => compactChartValue(value, locale, meta.business.currency, keys[0] ? METRICS[keys[0]].kind : 'count')}
      tooltipLabel={point => xKey === 'date' ? fmtDate(String(point.date), locale) + (point.endDate && point.endDate !== point.date ? ' – ' + fmtDate(String(point.endDate), locale) : '') : tick(String(point[xKey]))}
      syncId={xKey === 'date' ? 'report-' + effective : undefined} />
    {effective !== 'day' && <p className="chart-aggregation-note text-[10px] leading-relaxed text-muted-foreground">{t('chartAggregateNote')}</p>}
  </div>;
}

export function InsightsList({ insights }: { insights: Insight[] }) {
  const { t } = useI18n();
  if (!insights.length) return <p className="text-sm text-muted-foreground">{t('ins_none')}</p>;
  return (
    <div className="space-y-3">
      <ul className="grid gap-3 md:grid-cols-2">
        {insights.map((i, idx) => {
          const Icon = i.tone === 'good' ? TrendingUp : i.tone === 'bad' ? TrendingDown : i.tone === 'warn' ? AlertTriangle : Info;
          const color = i.tone === 'good' ? 'text-success' : i.tone === 'bad' ? 'text-destructive' : i.tone === 'warn' ? 'text-warning' : 'text-muted-foreground';
          return (
            <li key={idx} className="min-w-0 rounded-lg border bg-background/60 p-3 text-sm">
              <details className="group">
                <summary className="flex cursor-pointer list-none items-start gap-2 font-medium">
                  <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', color)} aria-hidden /><span className="min-w-0 flex-1 break-words num">{i.what}</span><ChevronDown className="mt-0.5 h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
                </summary>
                <dl className="mt-3 space-y-2 ps-6 text-xs leading-relaxed text-muted-foreground">
                  <div><dt className="inline font-semibold">{t('whyMatters')}: </dt><dd className="inline">{i.why}</dd></div>
                  <div><dt className="inline font-semibold">{t('nextReview')}: </dt><dd className="inline">{i.next}</dd></div>
                </dl>
              </details>
            </li>
          );
        })}
      </ul>
      <p className="text-xs italic text-muted-foreground">{t('ins_pattern')}</p>
    </div>
  );
}

export function Recommendations({ notes }: { notes: Content[] }) {
  const { t, locale } = useI18n();
  const { meta, campaignName } = useReport();
  if (!notes.length) return <p className="text-sm text-muted-foreground">{t('noRecommendations')}</p>;
  return (
    <ul className="space-y-3">
      {notes.map(n => (
        <li key={n.id} className="rounded-lg border-s-2 border-brand bg-background/60 p-3">
          <p className="font-semibold" dir="auto">{n.title}</p>
          <p className="mt-1 whitespace-pre-line text-sm" dir="auto">{n.body}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            {campaignName(n.campaignId)}
            {n.scopeStart && <> · <bdi>{fmtDate(n.scopeStart, locale)}</bdi>{n.scopeEnd && <> – <bdi>{fmtDate(n.scopeEnd, locale)}</bdi></>}</>}
            {n.publishedAt && <> · {t('publishedOn', { date: fmtDateTime(n.publishedAt, locale, meta.business.timezone) })}</>}
          </p>
        </li>
      ))}
    </ul>
  );
}

export function GoalProgress({ targets, values }: { targets: Content[]; values: Record<string, { value: number | null }> }) {
  const { t } = useI18n();
  const { fmt, metricName } = useReport();
  const valid = targets.filter(x => x.metric in METRICS && x.value != null);
  if (!valid.length) return <p className="text-sm text-muted-foreground">{t('noTargets')}</p>;
  return (
    <ul className="space-y-4">
      {valid.map(g => {
        const key = g.metric as MetricKey;
        const v = values[key]?.value ?? null;
        const target = g.value!;
        const better = METRICS[key].better;
        const met = v != null && (better === 'down' ? v <= target : v >= target);
        // Progress shown only for "higher is better" totals; for costs we show met/not met against the target.
        const pct = v != null && better === 'up' && target > 0 ? Math.min(100, (v / target) * 100) : null;
        return (
          <li key={g.id} className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="flex items-center gap-1.5 font-medium"><Target className="h-4 w-4 text-brand" />{metricName(key)}</span>
              <span className="num text-muted-foreground"><bdi>{fmt(key, v)}</bdi> / {t('target')} <bdi>{fmt(key, target)}</bdi></span>
            </div>
            {pct != null && <Progress value={pct} aria-label={metricName(key)} />}
            <p className={cn('text-xs font-medium', v == null ? 'text-muted-foreground' : met ? 'text-success' : 'text-destructive')}>
              {v == null ? t('notAvailable') : met ? (v === target ? t('ofTargetMet') : t('ofTargetAbove')) : t('ofTargetBelow')}
              {' · '}
              {better === 'down' ? t('lowerIsBetter') : t('higherIsBetter')}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

export function Definitions({ keys }: { keys: MetricKey[] }) {
  const { metricName, metricDef } = useReport();
  return (
    <dl className="grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2">
      {keys.map(k => (
        <div key={k}>
          <dt className="font-semibold">{metricName(k)}</dt>
          <dd className="text-muted-foreground">{metricDef(k)}</dd>
        </div>
      ))}
    </dl>
  );
}
