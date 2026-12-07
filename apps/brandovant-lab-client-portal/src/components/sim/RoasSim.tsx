import { useState } from 'react';
import { ChartCard, SeriesPlot } from '../report/ChartToolkit';
import { compactChartValue } from '../../lib/chart-data';
import { useI18n } from '../../i18n';
import { roasCalc } from '../../lib/sims';
import { Notice, NumField, parseNum, ResultCard, SimShell, useSimDoc } from './kit';
import { useSimFmt } from './useSimFmt';

const EMPTY = { revenue: '', spend: '', variable: '', fixed: '' };

export function RoasSim() {
  const { t, locale } = useI18n();
  const f = useSimFmt();
  const doc = useSimDoc();
  const [v, setV] = useState(EMPTY);
  const set = (k: keyof typeof EMPTY) => (s: string) => setV(p => ({ ...p, [k]: s }));
  const p = {
    revenue: parseNum(v.revenue, { required: v.revenue !== '' || v.spend !== '' }),
    spend: parseNum(v.spend, { required: v.revenue !== '' }),
    variable: parseNum(v.variable, { required: v.revenue !== '' }),
    fixed: parseNum(v.fixed),
  };
  const r = roasCalc({ revenue: p.revenue.value, spend: p.spend.value, variable: p.variable.value, fixed: p.fixed.value });
  const dirty = Object.values(v).some(Boolean);
  const formulas = [
    `m = (${t('sa_revenue')} − ${t('sa_variable')}) ÷ ${t('sa_revenue')}`,
    `${t('sa_profit')} = ${t('sa_revenue')} − ${t('sa_variable')} − ${t('sa_spend')} − ${t('sa_fixed')}`,
    `${t('sa_roas')} = ${t('sa_revenue')} ÷ ${t('sa_spend')}`,
    `${t('sa_beRevenue')} = (${t('sa_spend')} + ${t('sa_fixed')}) ÷ m`,
    `${t('sa_beRoas')} = ${t('sa_beRevenue')} ÷ ${t('sa_spend')}`,
  ];
  const cannot = t('simCannot');
  const results: Array<[string, string]> = [
    [t('sa_roas'), r.roas == null ? cannot : f.ratio(r.roas)],
    [t('sa_margin'), r.margin == null ? cannot : f.pct(r.margin)],
    [t('sa_profit'), r.profit == null ? cannot : f.money(r.profit)],
    [t('sa_beRevenue'), r.beRevenue == null ? cannot : f.money(r.beRevenue)],
    [t('sa_beRoas'), r.beRoas == null ? cannot : f.ratio(r.beRoas)],
  ];
  const warnings = [r.noSpend && t('sa_noSpend'), r.noRevenue && t('sa_noRevenue'), r.badMargin && t('sa_badMargin')].filter(Boolean) as string[];
  const chart = r.ready
    ? [
        { name: t('sa_revenue'), v: p.revenue.value ?? 0 },
        { name: t('sa_variable'), v: p.variable.value ?? 0 },
        { name: t('sa_spend'), v: p.spend.value ?? 0 },
        { name: t('sa_fixed'), v: p.fixed.value ?? 0 },
        { name: t('sa_profit'), v: r.profit ?? 0 },
      ]
    : [];
  return (
    <SimShell
      titleKey="sim_roas"
      dirty={dirty}
      onClear={() => setV(EMPTY)}
      formulas={formulas}
      buildDoc={() =>
        doc({
          titleKey: 'sim_roas',
          slug: 'roas-break-even',
          inputs: [[t('currency'), f.cur], [t('sa_revenue'), f.money(p.revenue.value)], [t('sa_spend'), f.money(p.spend.value)], [t('sa_variable'), f.money(p.variable.value)], [t('sa_fixed'), f.money(p.fixed.value ?? 0)]],
          results,
          formulas,
          notes: [...warnings, t('sa_assume'), t('sa_roasVsProfit')],
          chart: chart.length ? { title: t('simResults'), labels: chart.map(c => c.name), series: [{ name: f.cur, values: chart.map(c => c.v) }] } : undefined,
        })
      }
      inputs={
        <div className="grid gap-3 sm:grid-cols-2">
          <NumField label={t('sa_revenue')} unit={f.cur} value={v.revenue} onChange={set('revenue')} parsed={p.revenue} />
          <NumField label={t('sa_spend')} unit={f.cur} value={v.spend} onChange={set('spend')} parsed={p.spend} />
          <NumField label={t('sa_variable')} unit={f.cur} value={v.variable} onChange={set('variable')} parsed={p.variable} />
          <NumField label={t('sa_fixed')} unit={f.cur} value={v.fixed} onChange={set('fixed')} parsed={p.fixed} optional />
        </div>
      }
      results={
        !r.ready ? (
          <p className="text-sm text-muted-foreground">{t('simEnter')}</p>
        ) : (
          <div className="space-y-3">
            <div className="kpi-grid">
              {results.map(([l, val], i) => (
                <ResultCard key={l} label={l} value={val} tone={i === 2 && r.profit != null ? (r.profit >= 0 ? 'good' : 'bad') : undefined} />
              ))}
            </div>
            {r.roas != null && r.beRoas != null && <Notice tone={r.roas >= r.beRoas ? 'good' : 'bad'}>{r.roas >= r.beRoas ? t('sa_profitable') : t('sa_unprofitable')}</Notice>}
            {warnings.map(w => <Notice key={w} tone="warn">{w}</Notice>)}
            <Notice>{t('sa_roasVsProfit')}</Notice>
            <Notice>{t('sa_assume')}</Notice>
            <ChartCard title={t('simResults')} className="sim-chart">{expanded => <>
              <SeriesPlot data={chart.map((point, index) => ({ ...point, index: index + 1 }))} series={[{ key: 'v', label: f.cur, color: 'hsl(var(--chart-2))', format: value => f.money(value) }]} kind="bar" expanded={expanded}
                xKey="index" xLabel={value => '#' + value} tooltipLabel={point => String(point.name)}
                yFormat={value => compactChartValue(value, locale, f.cur, 'money')}
                cellColors={chart.map((point, index) => index === 0 ? 'hsl(var(--chart-2))' : index === 4 ? (point.v >= 0 ? 'hsl(var(--success))' : 'hsl(var(--destructive))') : 'hsl(var(--chart-3))')} />
              <ol className="mt-2 grid min-w-0 gap-1 text-[10px] text-muted-foreground sm:grid-cols-2">{chart.map((point, index) => <li key={index} className="break-words">#{index + 1} · {point.name}</li>)}</ol>
            </>}</ChartCard>
          </div>
        )
      }
    />
  );
}
