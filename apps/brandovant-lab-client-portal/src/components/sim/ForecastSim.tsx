import { useState } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { Label } from '@project/components/ui/label';
import { Tabs, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { useI18n, type DictKey } from '../../i18n';
import { forecastCalc, type ForecastMethod } from '../../lib/sims';
import { Notice, NumField, parseNum, ResultCard, SimShell, useSimDoc } from './kit';
import { useSimFmt } from './useSimFmt';

const EMPTY = { budget: '', cpm: '', ctr: '', cvr: '', cpc: '', cpr: '', aov: '' };
const OUTCOMES = ['sales', 'leads', 'messages', 'traffic', 'awareness'] as const;

export function ForecastSim() {
  const { t } = useI18n();
  const f = useSimFmt();
  const doc = useSimDoc();
  const [method, setMethod] = useState<ForecastMethod>('cpm');
  const [outcome, setOutcome] = useState<(typeof OUTCOMES)[number]>('sales');
  const [v, setV] = useState(EMPTY);
  const set = (k: keyof typeof EMPTY) => (s: string) => setV(p => ({ ...p, [k]: s }));
  const p = {
    budget: parseNum(v.budget, { required: true }),
    cpm: parseNum(v.cpm, { required: method === 'cpm' }),
    ctr: parseNum(v.ctr, { percent: true }),
    cvr: parseNum(v.cvr, { percent: true }),
    cpc: parseNum(v.cpc, { required: method === 'cpc' }),
    cpr: parseNum(v.cpr, { required: method === 'cpr' }),
    aov: parseNum(v.aov),
  };
  const sales = outcome === 'sales';
  const r = forecastCalc({ method, budget: p.budget.value, cpm: p.cpm.value, ctr: p.ctr.value, cvr: p.cvr.value, cpc: p.cpc.value, cpr: p.cpr.value, aov: p.aov.value, sales });
  const dirty = Object.values(v).some(Boolean);
  const resultName = `${t('sb_conversions')} (${t(`out_${outcome}` as DictKey)})`;
  const formulas =
    method === 'cpm'
      ? [`${t('sb_impressions')} = ${t('sb_budget')} ÷ CPM × 1,000`, `${t('sb_clicks')} = ${t('sb_impressions')} × CTR`, `${t('sb_conversions')} = ${t('sb_clicks')} × CVR`]
      : method === 'cpc'
        ? [`${t('sb_clicks')} = ${t('sb_budget')} ÷ CPC`, `${t('sb_conversions')} = ${t('sb_clicks')} × CVR`]
        : [`${t('sb_conversions')} = ${t('sb_budget')} ÷ ${t('sb_cpr')}`];
  if (sales) formulas.push(`${t('sb_revenue')} = ${t('sb_conversions')} × ${t('sb_aov')}`);
  const results: Array<[string, string]> = r
    ? ([
        r.impressions != null && [t('sb_impressions'), f.num(r.impressions)],
        r.clicks != null && [t('sb_clicks'), f.num(r.clicks)],
        r.results != null && [resultName, f.num(r.results, 1)],
        r.revenue != null && [t('sb_revenue'), f.money(r.revenue)],
        r.roas != null && [t('sb_roas'), f.ratio(r.roas)],
      ].filter(Boolean) as Array<[string, string]>)
    : [];
  const methodInputs: Array<[string, string]> =
    method === 'cpm'
      ? [[t('sb_cpm'), f.money(p.cpm.value)], [t('sb_ctr'), f.pct(p.ctr.value)], [t('sb_cvr'), f.pct(p.cvr.value)]]
      : method === 'cpc'
        ? [[t('sb_cpc'), f.money(p.cpc.value)], [t('sb_cvr'), f.pct(p.cvr.value)]]
        : [[t('sb_cpr'), f.money(p.cpr.value)]];
  return (
    <SimShell
      titleKey="sim_forecast"
      dirty={dirty}
      onClear={() => setV(EMPTY)}
      formulas={formulas}
      buildDoc={() =>
        doc({
          titleKey: 'sim_forecast',
          slug: 'budget-forecast',
          inputs: [[t('sb_method'), t(method === 'cpm' ? 'sb_mCpm' : method === 'cpc' ? 'sb_mCpc' : 'sb_mCpr')], [t('sb_outcome'), t(`out_${outcome}` as DictKey)], [t('sb_budget'), f.money(p.budget.value)], ...methodInputs, ...(sales ? ([[t('sb_aov'), f.money(p.aov.value)]] as Array<[string, string]>) : [])],
          results,
          formulas,
          notes: [t('simEstimate')],
        })
      }
      inputs={
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">{t('sb_method')}</Label>
            <Tabs value={method} onValueChange={m => setMethod(m as ForecastMethod)}>
              <TabsList className="h-auto flex-wrap">
                <TabsTrigger value="cpm">{t('sb_mCpm')}</TabsTrigger>
                <TabsTrigger value="cpc">{t('sb_mCpc')}</TabsTrigger>
                <TabsTrigger value="cpr">{t('sb_mCpr')}</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">{t('sb_outcome')}</Label>
            <Select value={outcome} onValueChange={o => setOutcome(o as typeof outcome)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{OUTCOMES.map(o => <SelectItem key={o} value={o}>{t(`out_${o}` as DictKey)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <NumField label={t('sb_budget')} unit={f.cur} value={v.budget} onChange={set('budget')} parsed={dirty ? p.budget : undefined} />
            {method === 'cpm' && <NumField label={t('sb_cpm')} unit={f.cur} value={v.cpm} onChange={set('cpm')} parsed={dirty ? p.cpm : undefined} />}
            {method === 'cpm' && <NumField label={t('sb_ctr')} unit="%" value={v.ctr} onChange={set('ctr')} parsed={p.ctr} />}
            {method === 'cpc' && <NumField label={t('sb_cpc')} unit={f.cur} value={v.cpc} onChange={set('cpc')} parsed={dirty ? p.cpc : undefined} />}
            {method !== 'cpr' && <NumField label={t('sb_cvr')} unit="%" value={v.cvr} onChange={set('cvr')} parsed={p.cvr} />}
            {method === 'cpr' && <NumField label={t('sb_cpr')} unit={f.cur} value={v.cpr} onChange={set('cpr')} parsed={dirty ? p.cpr : undefined} />}
            {sales && <NumField label={t('sb_aov')} unit={f.cur} value={v.aov} onChange={set('aov')} parsed={p.aov} hint={t('sb_aovHint')} optional />}
          </div>
        </div>
      }
      results={
        !r ? (
          <p className="text-sm text-muted-foreground">{t('simEnter')}</p>
        ) : (
          <div className="space-y-3">
            <div className="kpi-grid">{results.map(([l, val]) => <ResultCard key={l} label={l} value={val} />)}</div>
            <Notice tone="warn">{t('simEstimate')}</Notice>
          </div>
        )
      }
    />
  );
}
