import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { aggregate, OUTCOME_COST, OUTCOME_PRIMARY, type DailyRow, type MetricKey } from '../../lib/metrics';
import { previousRange } from '../../lib/dates';
import { buildInsights, dailySeries, kpiKeys, missingDays, notesFor, outcomesFor, perCampaign, reachSummaryFor, selectRows, targetsFor, TABLE_METRICS, type Campaign, type Content } from '../../lib/report';
import { useI18n } from '../../i18n';
import { fmtNumber } from '../../lib/format';
import { dailyQuery, useReport } from './widgets';
import type { Period } from './PeriodPicker';
import { performanceDoc } from './reportDoc';

/** Everything the overview and performance pages derive from published data for a scope and period. */
export function useReportView(campaignId: string, period: Period) {
  const report = useReport();
  const { t, locale, lang, dir } = useI18n();
  const prevRange = previousRange(period.kind, period.range);
  const cur = useQuery(dailyQuery(period.range));
  const prev = useQuery(dailyQuery(prevRange));
  const campaigns = report.meta.campaigns as Campaign[];
  const content = report.meta.content as Content[];

  return useMemo(() => {
    const rows = selectRows((cur.data ?? []) as DailyRow[], campaignId);
    const prevRows = selectRows((prev.data ?? []) as DailyRow[], campaignId);
    const agg = aggregate(rows);
    const prevAgg = prev.data ? aggregate(prevRows) : null;
    const outcomes = outcomesFor(campaigns, campaignId, rows);
    const kpis = kpiKeys(outcomes, agg);
    const chartKeys = Array.from(new Set(outcomes.map(o => OUTCOME_PRIMARY[o]))).filter(k => agg.values[k].coverage > 0) as MetricKey[];
    const costKeys = Array.from(new Set(outcomes.map(o => OUTCOME_COST[o]).filter(Boolean))).filter(k => agg.values[k!].coverage > 0) as MetricKey[];
    const tableKeys = TABLE_METRICS.filter(k => agg.values[k].coverage > 0);
    const seriesKeys = Array.from(new Set<MetricKey>([...tableKeys, 'dailyReach', ...costKeys]));
    const daily = dailySeries(rows, period.range, seriesKeys);
    const missing = missingDays(rows, period.range);
    const prevMissing = missingDays(prevRows, prevRange);
    const targets = targetsFor(content, campaignId);
    const notes = notesFor(content, campaignId, period.range);
    const reach = reachSummaryFor(content, campaignId, period.range);
    const byCampaign = perCampaign(rows, campaigns);
    const insights =
      rows.length > 0
        ? buildInsights({
            t: t as never,
            cur: agg,
            prev: prevAgg && prevRows.length ? prevAgg : null,
            outcomes,
            targets,
            missing: missing.missing,
            prevMissing: prevRows.length ? prevMissing.missing : 0,
            fmt: report.fmt,
            metricName: report.metricName,
            pctFmt: v => `${fmtNumber(v, locale, 1)}%`,
          })
        : [];
    const campaignLabel = campaignId === 'all' ? t('allCampaigns') : report.campaignName(campaignId);
    const b = report.meta.business;
    const buildDoc = () =>
      performanceDoc(
        { t, locale, lang, dir, businessName: b.name, currency: b.currency, timezone: b.timezone, lastPublishedAt: b.lastPublishedAt, attributionNote: b.attributionNote, fmt: report.fmt },
        { range: period.range, campaignLabel, agg, kpis, missing, perCampaign: byCampaign.map(c => ({ name: c.campaign.name, agg: c.agg })), daily, dailyKeys: tableKeys, chartKeys, insights, notes, reach, campaignName: report.campaignName },
      );
    return { loading: cur.isLoading, updating: cur.isFetching || prev.isFetching, error: cur.error, retry: cur.refetch, rows, agg, prevAgg, prevRange, outcomes, kpis, chartKeys, costKeys, tableKeys, daily, missing, targets, notes, reach, byCampaign, insights, buildDoc, campaignLabel };
  }, [cur.data, prev.data, cur.isLoading, cur.isFetching, prev.isFetching, cur.error, cur.refetch, campaignId, period, campaigns, content, report, t, locale, lang, dir]);
}
