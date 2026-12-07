import { createFileRoute } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { ChartCarousel, DashboardSkeleton } from '../../components/report/ReportMotion';
import { LoadFailure } from '../../components/LoadState';
import { ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { ChartCard, DonutPlot } from '../../components/report/ChartToolkit';
import { Button } from '@project/components/ui/button';
import { Badge } from '@project/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@project/components/ui/table';
import { PageHeader } from '../../components/AppShell';
import { ExportButtons } from '../../components/ExportButtons';
import { PeriodPicker, usePeriod } from '../../components/report/PeriodPicker';
import { CampaignSelect } from '../../components/report/CampaignSelect';
import { useReportView } from '../../components/report/useReportView';
import { Section, StatusBar, TrendChart, useReport, InfoTip } from '../../components/report/widgets';
import { useI18n, type DictKey } from '../../i18n';
import { fmtDate, fmtNumber } from '../../lib/format';
import type { MetricKey } from '../../lib/metrics';

export const Route = createFileRoute('/portal/performance')({ component: Performance });


function Performance() {
  const { t, locale } = useI18n();
  const { meta } = useReport();
  const [campaignId, setCampaignId] = useState('all');
  const [period, setPeriod] = usePeriod(meta.business.timezone, meta.coverage.last);
  const v = useReportView(campaignId, period);
  return (
    <div className="min-w-0 space-y-4" aria-busy={v.updating}>
      <PageHeader title={t('navPerformance')} description={<span dir="auto">{meta.business.name}</span>} actions={<ExportButtons build={v.buildDoc} disabled={v.loading || v.updating} />} />
      <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
        <CampaignSelect value={campaignId} onChange={setCampaignId} />
        <div className="min-w-0"><PeriodPicker value={period} onChange={setPeriod} timezone={meta.business.timezone} latest={meta.coverage.last} /></div>
      </div>
      <StatusBar missing={v.missing.missing} total={v.missing.total} />
      {v.updating && !v.loading && <p role="status" className="text-xs text-muted-foreground">{t('updatingReport')}</p>}
      {v.loading ? <DashboardSkeleton /> : v.error ? <LoadFailure title={t('errorTitle')} retryLabel={t('retry')} onRetry={() => { void v.retry(); }} /> : v.rows.length === 0 ? (
        <div className="panel p-10 text-center text-muted-foreground">{t('noDataPeriod')}</div>
      ) : (
        <>
          <Section title={t('campaignTable')}><CampaignTable byCampaign={v.byCampaign} keys={v.tableKeys} /></Section>
          <ChartCarousel label={t('navPerformance')}>
            <ChartCard title={t('spendDistribution')}>{expanded => <SpendPie byCampaign={v.byCampaign} expanded={expanded} />}</ChartCard>
            <ChartCard title={t('dailyReachChart')} actions={<InfoTip text={t('md_dailyReach')} />}>{expanded => <>
              {v.reach ? (
                <p className="mb-3 rounded-md bg-muted p-2 text-sm">
                  {t('reachSummary', { start: fmtDate(v.reach.scopeStart, locale), end: fmtDate(v.reach.scopeEnd, locale) })}: <b className="num">{fmtNumber(v.reach.value, locale)}</b>
                  {v.reach.value2 != null && <> · {t('frequency')}: <b className="num">{fmtNumber(v.reach.value2, locale, 2)}</b></>}
                </p>
              ) : (
                <p className="mb-3 text-xs text-muted-foreground">{t('reachUnavailable')}</p>
              )}
              <TrendChart data={v.daily} keys={v.daily.some(d => d.dailyReach != null) ? ['dailyReach'] : []} kind="bar" expanded={expanded} />
            </>}</ChartCard>
          </ChartCarousel>
          <Section title={t('dailyTable')}><DailyTable daily={v.daily} keys={v.tableKeys} /></Section>
        </>
      )}
    </div>
  );
}

function CampaignTable({ byCampaign, keys }: { byCampaign: ReturnType<typeof useReportView>['byCampaign']; keys: MetricKey[] }) {
  const { t } = useI18n();
  const { fmt, metricName } = useReport();
  const [sort, setSort] = useState<{ key: MetricKey | 'name'; desc: boolean }>({ key: 'spend', desc: true });
  const rows = useMemo(() => {
    const out = [...byCampaign];
    out.sort((a, b) => {
      const av = sort.key === 'name' ? a.campaign.name : (a.agg.values[sort.key].value ?? -Infinity);
      const bv = sort.key === 'name' ? b.campaign.name : (b.agg.values[sort.key].value ?? -Infinity);
      const c = typeof av === 'string' ? av.localeCompare(bv as string) : (av as number) - (bv as number);
      return sort.desc ? -c : c;
    });
    return out;
  }, [byCampaign, sort]);
  const head = (key: MetricKey | 'name', label: string) => (
    <TableHead key={key} className="whitespace-nowrap">
      <button className="inline-flex items-center gap-1 font-semibold" onClick={() => setSort(s => ({ key, desc: s.key === key ? !s.desc : true }))}>
        {label} <ArrowUpDown className="h-3 w-3 opacity-50" />
      </button>
    </TableHead>
  );
  return (
    <div className="report-table">
      <Table>
        <TableHeader>
          <TableRow>
            {head('name', t('campaign'))}
            {keys.map(k => head(k, metricName(k)))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ campaign: c, agg }) => (
            <TableRow key={c.id}>
              <TableCell className="min-w-[200px]">
                <p className="font-medium" dir="auto">{c.name}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  <Badge variant="secondary" className="text-[10px]">{t(`out_${c.outcomeCategory}` as DictKey)}</Badge>
                  {c.metaObjective && <Badge variant="outline" className="text-[10px]">{t('objective')}: {c.metaObjective}</Badge>}
                </div>
                {c.attributionSetting && <p className="mt-1 text-[11px] text-muted-foreground">{t('attribution')}: {c.attributionSetting}</p>}
              </TableCell>
              {keys.map(k => <TableCell key={k} className="whitespace-nowrap num">{fmt(k, agg.values[k].value)}</TableCell>)}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function SpendPie({ byCampaign, expanded }: { byCampaign: ReturnType<typeof useReportView>['byCampaign']; expanded: boolean }) {
  const { fmt } = useReport();
  const data = byCampaign.filter(c => (c.agg.values.spend.value ?? 0) > 0).map(c => ({ name: c.campaign.name, value: c.agg.values.spend.value! }));
  return <DonutPlot data={data} format={value => fmt('spend', value)} expanded={expanded} />;
}

function DailyTable({ daily, keys }: { daily: Array<Record<string, string | number | null>>; keys: MetricKey[] }) {
  const { t, locale } = useI18n();
  const { fmt, metricName } = useReport();
  const [page, setPage] = useState(0);
  const size = 14;
  const pages = Math.max(1, Math.ceil(daily.length / size));
  const slice = daily.slice(page * size, page * size + size);
  const cols: MetricKey[] = [...keys, ...(daily.some(d => d.dailyReach != null) ? (['dailyReach'] as MetricKey[]) : [])];
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('date')}</TableHead>
              {cols.map(k => <TableHead key={k} className="whitespace-nowrap">{metricName(k)}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {slice.map(d => {
              const empty = cols.every(k => d[k] == null);
              return (
                <TableRow key={String(d.date)} className={empty ? 'bg-warning/5' : ''}>
                  <TableCell className="whitespace-nowrap">{fmtDate(String(d.date), locale)}{empty && <Badge variant="outline" className="ms-2 text-[10px] text-warning">{t('missing')}</Badge>}</TableCell>
                  {cols.map(k => <TableCell key={k} className="whitespace-nowrap num">{d[k] == null ? <span className="text-muted-foreground">—</span> : fmt(k, d[k] as number)}</TableCell>)}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {pages > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Button variant="outline" size="icon" className="h-8 w-8" disabled={page === 0} onClick={() => setPage(p => p - 1)} aria-label="Previous"><ChevronLeft className="h-4 w-4 rtl:rotate-180" /></Button>
          <span className="num">{page + 1} / {pages}</span>
          <Button variant="outline" size="icon" className="h-8 w-8" disabled={page >= pages - 1} onClick={() => setPage(p => p + 1)} aria-label="Next"><ChevronRight className="h-4 w-4 rtl:rotate-180" /></Button>
        </div>
      )}
    </div>
  );
}
