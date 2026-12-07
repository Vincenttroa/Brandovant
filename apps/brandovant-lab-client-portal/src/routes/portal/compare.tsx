import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeftRight, ChevronDown } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { ChartCarousel, DashboardSkeleton, KpiGrid } from '../../components/report/ReportMotion';
import { LoadFailure } from '../../components/LoadState';
import { ChartCard } from '../../components/report/ChartToolkit';
import { PairChart } from '../../components/report/PairChart';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@project/components/ui/table';
import { PageHeader } from '../../components/AppShell';
import { ExportButtons } from '../../components/ExportButtons';
import { PeriodPicker, usePeriod } from '../../components/report/PeriodPicker';
import { CampaignSelect } from '../../components/report/CampaignSelect';
import { ChangeBadge, dailyQuery, InsightsList, InfoTip, KpiCard, Section, useReport } from '../../components/report/widgets';
import { comparisonDoc } from '../../components/report/reportDoc';
import { aggregate, compareValues, METRICS, OUTCOME_PRIMARY, type DailyRow, type MetricKey } from '../../lib/metrics';
import { addDays, daysBetween, eachDay, previousRange, todayIn, type Range } from '../../lib/dates';
import { buildInsights, missingDays, notesFor, outcomesFor, selectRows, TABLE_METRICS, targetsFor, type Campaign, type Content } from '../../lib/report';
import { fmtNumber } from '../../lib/format';
import { useI18n } from '../../i18n';

export const Route = createFileRoute('/portal/compare')({ component: Compare });

type Mode = 'previous' | 'elapsed' | 'custom';

function Compare() {
  const { t, locale, lang, dir } = useI18n();
  const report = useReport();
  const { meta } = report;
  const tz = meta.business.timezone;
  const [campaignId, setCampaignId] = useState('all');
  const [selectedMetric, setSelectedMetric] = useState<MetricKey | null>(null);
  const [period, setPeriod] = usePeriod(tz, meta.coverage.last);
  const [mode, setMode] = useState<Mode>('previous');
  const [custom, setCustom] = useState<Range>(() => previousRange(period.kind, period.range));
  const today = todayIn(tz);
  const incomplete = period.range.end >= today && period.range.start <= today && period.kind !== 'day';

  const { a, b } = useMemo(() => {
    if (mode === 'elapsed' && incomplete) {
      const cur = { start: period.range.start, end: addDays(today, -1) < period.range.start ? period.range.start : addDays(today, -1) };
      const prev = previousRange(period.kind, period.range);
      return { a: cur, b: { start: prev.start, end: addDays(prev.start, daysBetween(cur.start, cur.end) - 1) } };
    }
    if (mode === 'custom') return { a: period.range, b: custom };
    return { a: period.range, b: previousRange(period.kind, period.range) };
  }, [mode, incomplete, period, custom, today]);

  const qa = useQuery(dailyQuery(a));
  const qb = useQuery(dailyQuery(b));
  const view = useMemo(() => {
    const ra = selectRows((qa.data ?? []) as DailyRow[], campaignId);
    const rb = selectRows((qb.data ?? []) as DailyRow[], campaignId);
    const aggA = aggregate(ra);
    const aggB = aggregate(rb);
    const lenA = daysBetween(a.start, a.end);
    const lenB = daysBetween(b.start, b.end);
    const unequal = lenA !== lenB;
    const keys = TABLE_METRICS.filter(k => aggA.values[k].coverage > 0 || aggB.values[k].coverage > 0);
    const rows = keys.map(k => {
      const cur = aggA.values[k].value;
      const prev = aggB.values[k].value;
      const additive = METRICS[k].additive;
      const avgCur = additive && cur != null ? cur / lenA : null;
      const avgPrev = additive && prev != null ? prev / lenB : null;
      // With unequal lengths, compare additive totals on a per-day basis.
      const change = unequal && additive ? compareValues(k, avgCur, avgPrev) : compareValues(k, cur, prev);
      return { key: k, cur, prev, avgCur, avgPrev, change };
    });
    const outcomes = outcomesFor(meta.campaigns as Campaign[], campaignId, [...ra, ...rb]);
    const chartKeys = Array.from(new Set([...(selectedMetric ? [selectedMetric] : []), ...outcomes.map(o => OUTCOME_PRIMARY[o])])).filter(k => keys.includes(k)) as MetricKey[];
    const series = (rows: DailyRow[], r: Range, k: MetricKey) =>
      eachDay(r.start, r.end).map(d => {
        const day = rows.filter(x => x.date === d);
        return day.length ? aggregate(day).values[k].value : null;
      });
    const n = Math.max(lenA, lenB);
    const labels = Array.from({ length: n }, (_, i) => t('dayN', { n: i + 1 }));
    const pad = (arr: Array<number | null>) => [...arr, ...Array(n - arr.length).fill(null)];
    const chart = { labels, keys: chartKeys, cur: chartKeys.map(k => pad(series(ra, a, k))), prev: chartKeys.map(k => pad(series(rb, b, k))) };
    const mA = missingDays(ra, a);
    const mB = missingDays(rb, b);
    const content = meta.content as Content[];
    const insights =
      ra.length && rb.length
        ? buildInsights({ t: t as never, cur: aggA, prev: aggB, outcomes, targets: targetsFor(content, campaignId), missing: mA.missing, prevMissing: mB.missing, fmt: report.fmt, metricName: report.metricName, pctFmt: v => `${fmtNumber(v, locale, 1)}%` })
        : [];
    return { ra, rb, rows, unequal, lenA, lenB, chart, insights, mA, mB, notes: notesFor(content, campaignId, a) };
  }, [qa.data, qb.data, campaignId, selectedMetric, a, b, meta, report, t, locale]);

  const campaignLabel = campaignId === 'all' ? t('allCampaigns') : report.campaignName(campaignId);
  const build = () =>
    comparisonDoc(
      { t, locale, lang, dir, businessName: meta.business.name, currency: meta.business.currency, timezone: tz, lastPublishedAt: meta.business.lastPublishedAt, attributionNote: meta.business.attributionNote, fmt: report.fmt },
      { a, b, campaignLabel, rows: view.rows, unequal: view.unequal, insights: view.insights, notes: view.notes, chart: view.chart, campaignName: report.campaignName },
    );

  return (
    <div className="min-w-0 space-y-4" aria-busy={qa.isFetching || qb.isFetching}>
      <PageHeader title={t('compareTitle')} description={<span dir="auto">{meta.business.name} · {t('reportingTz', { tz })}</span>} actions={<ExportButtons build={build} disabled={qa.isFetching || qb.isFetching} />} />
      <div className="grid min-w-0 gap-2 lg:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
        <CampaignSelect value={campaignId} onChange={setCampaignId} />
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_28px_minmax(0,1fr)] items-stretch gap-1 sm:gap-2">
          <PeriodPicker value={{ ...period, range: a }} onChange={p => { setPeriod(p); if (mode === 'elapsed') setMode('previous'); }} timezone={tz} latest={meta.coverage.last} label={t('currentPeriod')} navigation={false} accent />
          <Button type="button" variant="ghost" size="icon" className="h-9 w-7 self-center" aria-label={t('swapPeriods')} onClick={() => { setPeriod({ kind: 'custom', range: b }); setCustom(a); setMode('custom'); }}><ArrowLeftRight className="h-3.5 w-3.5" /></Button>
          <PeriodPicker value={{ kind: 'custom', range: b }} onChange={p => { setCustom(p.range); setMode('custom'); }} timezone={tz} latest={meta.coverage.last} label={t('comparisonPeriod')} navigation={false} />
        </div>
      </div>
      <details className="panel group min-w-0 p-3">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-xs font-medium">
          <span>{t('comparisonOptions')} <span className="ms-1 text-muted-foreground">· {t(mode === 'custom' ? 'customComparison' : mode === 'elapsed' ? 'elapsedCompare' : 'previousPeriod')}</span></span>
          <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-3 space-y-3">
          <Select value={mode} onValueChange={value => { if (value === 'custom') setCustom(b); setMode(value as Mode); }}>
            <SelectTrigger className="w-full" aria-label={t('comparisonOptions')}><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="previous">{t('previousPeriod')}</SelectItem><SelectItem value="elapsed" disabled={!incomplete}>{t('elapsedCompare')}</SelectItem><SelectItem value="custom">{t('customComparison')}</SelectItem></SelectContent>
          </Select>
          {incomplete && mode !== 'elapsed' && <p className="text-xs text-warning">{t('elapsedHint')}</p>}
          {(view.mA.missing > 0 || view.mB.missing > 0) && <div className="space-y-1 text-[11px] text-muted-foreground"><p>{t('currentPeriod')}: {t('missingDays', { n: view.mA.missing, total: view.mA.total })}</p><p>{t('comparisonPeriod')}: {t('missingDays', { n: view.mB.missing, total: view.mB.total })}</p></div>}
        </div>
      </details>
      {view.unequal && <p className="flex items-start gap-2 text-xs font-medium text-warning"><AlertTriangle className="h-4 w-4 shrink-0" />{t('unequal', { a: view.lenA, b: view.lenB })}</p>}
      {(qa.isFetching || qb.isFetching) && !qa.isLoading && !qb.isLoading && <p role="status" className="text-xs text-muted-foreground">{t('updatingReport')}</p>}
      {qa.isLoading || qb.isLoading ? <DashboardSkeleton /> : qa.isError || qb.isError ? <LoadFailure title={t('errorTitle')} retryLabel={t('retry')} onRetry={() => { void qa.refetch(); void qb.refetch(); }} /> : view.rows.length === 0 ? (
        <div className="panel p-10 text-center text-muted-foreground">{t('noDataPeriod')}</div>
      ) : (
        <>
          <KpiGrid label={t('compareTitle')}>
            {view.rows.filter(row => ['spend', 'leads', 'messagingConversations', 'cpl', 'cpmsg', 'roas', ...view.chart.keys].includes(row.key)).map(row => <KpiCard key={row.key} metric={row.key} value={row.cur} comparisonValue={row.prev} change={row.change} onSelect={() => setSelectedMetric(row.key)} selected={selectedMetric === row.key} />)}
          </KpiGrid>
          <ChartCarousel label={t('primaryResults')}>
            {view.chart.keys.map((k, i) => <ChartCard key={k} title={report.metricName(k)}>{expanded => <PairChart labels={view.chart.labels} cur={view.chart.cur[i]} prev={view.chart.prev[i]} metric={k} rowsA={view.ra} rowsB={view.rb} a={a} b={b} expanded={expanded} />}</ChartCard>)}
          </ChartCarousel>
          <details className="panel group min-w-0 p-3 sm:p-4">
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold">{t('compareTitle')}<ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" /></summary>
            <div className="mt-3"><ComparisonTable rows={view.rows} unequal={view.unequal} /></div>
          </details>
          <Section title={t('insights')}><InsightsList insights={view.insights} /></Section>
        </>
      )}
    </div>
  );
}

function ComparisonTable({ rows, unequal }: { rows: Array<{ key: MetricKey; cur: number | null; prev: number | null; avgCur: number | null; avgPrev: number | null; change: ReturnType<typeof compareValues> }>; unequal: boolean }) {
  const { t } = useI18n();
  const { fmt, metricName, metricDef } = useReport();
  return (
    <div className="report-table">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('value')}</TableHead>
            <TableHead>{t('currentPeriod')}</TableHead>
            <TableHead>{t('comparisonPeriod')}</TableHead>
            {unequal && <TableHead>{t('dailyAvg')}</TableHead>}
            <TableHead>{t('change')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(r => (
            <TableRow key={r.key}>
              <TableCell className="font-medium"><span className="inline-flex items-center gap-1.5">{metricName(r.key)}<InfoTip text={metricDef(r.key)} /></span></TableCell>
              <TableCell className="num">{fmt(r.key, r.cur)}</TableCell>
              <TableCell className="num">{fmt(r.key, r.prev)}</TableCell>
              {unequal && <TableCell className="num text-xs">{r.avgCur == null ? '—' : <><bdi>{fmt(r.key, r.avgCur)}</bdi> / <bdi>{fmt(r.key, r.avgPrev)}</bdi></>}</TableCell>}
              <TableCell><ChangeBadge change={r.change} metric={r.key} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
