import { useMemo, useState } from 'react';
import { useI18n } from '../../i18n';
import { addDays, type Range } from '../../lib/dates';
import { aggregateChartData, compactChartValue, type ChartDatum, type ChartResolution } from '../../lib/chart-data';
import { METRICS, type DailyRow, type MetricKey } from '../../lib/metrics';
import { fmtDate } from '../../lib/format';
import { CHART_COLORS, ResolutionControl, SeriesPlot } from './ChartToolkit';
import { useReport } from './widgets';

export function PairChart({ labels, cur, prev, metric, rowsA, rowsB, a, b, expanded = false }: {
  labels: string[]; cur: Array<number | null>; prev: Array<number | null>; metric: MetricKey;
  rowsA: DailyRow[]; rowsB: DailyRow[]; a: Range; b: Range; expanded?: boolean;
}) {
  const { t, locale } = useI18n();
  const { fmt, meta } = useReport();
  const [resolution, setResolution] = useState<ChartResolution>('day');
  const effective = labels.length > 14 && metric !== 'dailyReach' ? resolution : 'day';
  const data = useMemo(() => {
    const make = (values: Array<number | null>, range: Range, rows: DailyRow[]) => {
      const daily: ChartDatum[] = values.map((value, index) => ({ date: addDays(range.start, index), [metric]: value })).filter(point => String(point.date) <= range.end);
      return aggregateChartData(daily, rows, [metric], effective);
    };
    const current = make(cur, a, rowsA), previous = make(prev, b, rowsB);
    return Array.from({ length: Math.max(current.length, previous.length) }, (_, i) => {
      const formatRange = (point?: ChartDatum) => point ? fmtDate(String(point.date), locale) + (point.endDate && point.endDate !== point.date ? ' – ' + fmtDate(String(point.endDate), locale) : '') : t('missing');
      return { index: i + 1, a: (current[i]?.[metric] ?? null) as number | null, b: (previous[i]?.[metric] ?? null) as number | null, aLabel: formatRange(current[i]), bLabel: formatRange(previous[i]) };
    });
  }, [cur, prev, metric, rowsA, rowsB, a, b, effective, locale, t]);
  return <div className="chart-content min-w-0 space-y-2">
    <SeriesPlot data={data} toolbar={labels.length > 14 && metric !== 'dailyReach' ? <ResolutionControl value={effective} onChange={setResolution} /> : undefined} series={[
      { key: 'a', label: t('currentPeriod'), color: CHART_COLORS[0], format: value => fmt(metric, value) },
      { key: 'b', label: t('comparisonPeriod'), color: CHART_COLORS[1], format: value => fmt(metric, value) },
    ]} kind="bar" expanded={expanded} xKey="index" xLabel={value => t(effective === 'day' ? 'dayN' : effective === 'week' ? 'weekN' : 'monthN', { n: value })}
      yFormat={value => compactChartValue(value, locale, meta.business.currency, METRICS[metric].kind)}
      tooltipLabel={point => t('currentPeriod') + ': ' + point.aLabel + ' · ' + t('comparisonPeriod') + ': ' + point.bLabel}
      syncId={'compare-' + effective} />
    {effective !== 'day' && <p className="chart-aggregation-note text-[10px] leading-relaxed text-muted-foreground">{t('chartAggregateNote')}</p>}
  </div>;
}
