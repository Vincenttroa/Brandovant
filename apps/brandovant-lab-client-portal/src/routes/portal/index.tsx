import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { FileBarChart } from 'lucide-react';
import { ChartCarousel, DashboardSkeleton, KpiGrid } from '../../components/report/ReportMotion';
import { ChartCard } from '../../components/report/ChartToolkit';
import { LoadFailure } from '../../components/LoadState';
import type { MetricKey } from '../../lib/metrics';
import { PageHeader } from '../../components/AppShell';
import { ExportButtons } from '../../components/ExportButtons';
import { PeriodPicker, usePeriod } from '../../components/report/PeriodPicker';
import { CampaignSelect } from '../../components/report/CampaignSelect';
import { useReportView } from '../../components/report/useReportView';
import { Definitions, GoalProgress, InsightsList, KpiCard, Recommendations, Section, StatusBar, TrendChart, useReport } from '../../components/report/widgets';
import { compareValues, OUTCOME_PRIMARY } from '../../lib/metrics';
import { useI18n, type DictKey } from '../../i18n';

export const Route = createFileRoute('/portal/')({ component: Overview });

function Overview() {
  const { t } = useI18n();
  const { meta } = useReport();
  const [campaignId, setCampaignId] = useState('all');
  const [selectedMetric, setSelectedMetric] = useState<MetricKey | null>(null);
  const [period, setPeriod] = usePeriod(meta.business.timezone, meta.coverage.last);
  const v = useReportView(campaignId, period);
  const chartMetric = selectedMetric && v.kpis.includes(selectedMetric) ? selectedMetric : null;

  if (meta.business.revision === 0) {
    return (
      <>
        <PageHeader title={t('navOverview')} description={meta.business.name} />
        <div className="panel flex flex-col items-center gap-3 p-12 text-center">
          <FileBarChart className="h-10 w-10 text-muted-foreground" />
          <p className="max-w-md text-muted-foreground">{t('noPublished')}</p>
        </div>
      </>
    );
  }

  return (
    <div className="min-w-0 space-y-4" aria-busy={v.updating}>
      <PageHeader
        title={t('navOverview')}
        description={<span dir="auto">{meta.business.name}</span>}
        actions={<ExportButtons build={v.buildDoc} disabled={v.loading || v.updating} />}
      />
      <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
        <CampaignSelect value={campaignId} onChange={setCampaignId} />
        <div className="min-w-0"><PeriodPicker value={period} onChange={setPeriod} timezone={meta.business.timezone} latest={meta.coverage.last} /></div>
      </div>
      <StatusBar missing={v.missing.missing} total={v.missing.total} compact />
      {v.updating && !v.loading && <p role="status" className="text-xs text-muted-foreground">{t('updatingReport')}</p>}
      {v.loading ? (
        <DashboardSkeleton />
      ) : v.error ? (
        <LoadFailure onRetry={() => { void v.retry(); }} title={t('errorTitle')} retryLabel={t('retry')} />
      ) : v.rows.length === 0 ? (
        <div className="panel p-10 text-center text-muted-foreground">{t('noDataPeriod')}</div>
      ) : (
        <>
          {v.outcomes.length > 0 && (
            <p className="text-sm">
              <span className="text-muted-foreground">{t('outcome')}: </span>
              <span className="font-semibold">{v.outcomes.map(o => t(`out_${o}` as DictKey)).join(' · ')}</span>
            </p>
          )}
          <KpiGrid label={t('primaryResults')}>
            {v.kpis.map(k => (
              <KpiCard
                key={k}
                metric={k}
                selected={chartMetric === k}
                onSelect={() => setSelectedMetric(k)}
                value={v.agg.values[k].value}
                partial={v.agg.values[k].partial}
                emphasis={v.outcomes.some(o => OUTCOME_PRIMARY[o] === k)}
                change={v.prevAgg && v.prevAgg.rows ? compareValues(k, v.agg.values[k].value, v.prevAgg.values[k].value) : undefined}
              />
            ))}
          </KpiGrid>
          <p className="text-xs text-muted-foreground">{t('previousPeriod')}: <bdi>{v.prevRange.start}</bdi> – <bdi>{v.prevRange.end}</bdi></p>
          <ChartCarousel label={t('primaryResults')}>
            <ChartCard title={chartMetric ? t(`m_${chartMetric}` as DictKey) : t('primaryResults')}>{expanded => <TrendChart data={v.daily} rows={v.rows} keys={chartMetric ? [chartMetric] : v.chartKeys} expanded={expanded} />}</ChartCard>
            <ChartCard title={t('spendOverTime')}>{expanded => <TrendChart data={v.daily} rows={v.rows} keys={['spend']} kind="bar" expanded={expanded} />}</ChartCard>
            {v.agg.values.roas.coverage > 0 && <ChartCard title={t('roasTrend')}>{expanded => <TrendChart data={v.daily} rows={v.rows} keys={['roas']} expanded={expanded} />}</ChartCard>}
            {v.costKeys.length > 0 && <ChartCard title={t('costTrend')}>{expanded => <TrendChart data={v.daily} rows={v.rows} keys={v.costKeys.slice(0, 2)} expanded={expanded} />}</ChartCard>}
          </ChartCarousel>
          <p className="text-xs text-muted-foreground">{t('gapNote')}</p>
          <div className="grid gap-5 xl:grid-cols-2">
            <Section title={t('goalProgress')}><GoalProgress targets={v.targets} values={v.agg.values} /></Section>
            <Section title={t('recommendations')}><Recommendations notes={v.notes} /></Section>
          </div>
          <Section title={t('insights')}><InsightsList insights={v.insights} /></Section>
        </>
      )}
      {meta.business.attributionNote && (
        <Section title={t('attributionNote')}><p className="whitespace-pre-line text-sm" dir="auto">{meta.business.attributionNote}</p></Section>
      )}
      {v.kpis.length > 0 && <Section title={t('metricDefinitions')}><Definitions keys={v.kpis} /></Section>}
    </div>
  );
}
