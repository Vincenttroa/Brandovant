import { useState } from 'react';
import { Tabs, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { Label } from '@project/components/ui/label';
import { useI18n } from '../../i18n';
import { leadsCalc } from '../../lib/sims';
import { Notice, NumField, parseNum, ResultCard, SimShell, useSimDoc } from './kit';
import { useSimFmt } from './useSimFmt';

const EMPTY = { leads: '', budget: '', cpl: '', qual: '', close: '', value: '' };

export function LeadsSim() {
  const { t } = useI18n();
  const f = useSimFmt();
  const doc = useSimDoc();
  const [mode, setMode] = useState<'leads' | 'budget'>('leads');
  const [v, setV] = useState(EMPTY);
  const set = (k: keyof typeof EMPTY) => (s: string) => setV(p => ({ ...p, [k]: s }));
  const dirty = Object.values(v).some(Boolean);
  const p = {
    leads: parseNum(v.leads, { required: dirty && mode === 'leads' }),
    budget: parseNum(v.budget, { required: dirty && mode === 'budget' }),
    cpl: parseNum(v.cpl, { required: dirty && mode === 'budget' }),
    qual: parseNum(v.qual, { percent: true }),
    close: parseNum(v.close, { percent: true }),
    value: parseNum(v.value),
  };
  const r = leadsCalc({ mode, leads: p.leads.value, budget: p.budget.value, cpl: p.cpl.value, qual: p.qual.value, close: p.close.value, value: p.value.value });
  const formulas = [
    ...(mode === 'budget' ? [`${t('sd_expLeads')} = ${t('sd_budget')} ÷ ${t('sd_cpl')}`] : []),
    `${t('sd_expQualified')} = ${t('sd_expLeads')} × ${t('sd_qual')}`,
    `${t('sd_expCustomers')} = ${t('sd_expQualified')} × ${t('sd_close')}`,
    `${t('sd_expSales')} = ${t('sd_expCustomers')} × ${t('sd_value')}`,
    ...(mode === 'budget' ? [`${t('sd_cpQualified')} = ${t('sd_budget')} ÷ ${t('sd_expQualified')}`, `${t('sd_cpCustomer')} = ${t('sd_budget')} ÷ ${t('sd_expCustomers')}`] : []),
  ];
  const results: Array<[string, string]> = r
    ? ([
        [t('sd_expLeads'), f.num(r.leads, 1)],
        [t('sd_expQualified'), r.qualified == null ? '—' : f.num(r.qualified, 1)],
        [t('sd_expCustomers'), r.customers == null ? '—' : f.num(r.customers, 1)],
        [t('sd_expSales'), r.sales == null ? '—' : f.money(r.sales)],
        ...(mode === 'budget'
          ? [
              [t('sd_cpl'), f.money(r.cpl)],
              [t('sd_cpQualified'), r.cpQualified == null ? t('simCannot') : f.money(r.cpQualified)],
              [t('sd_cpCustomer'), r.cpCustomer == null ? t('simCannot') : f.money(r.cpCustomer)],
            ]
          : []),
      ] as Array<[string, string]>)
    : [];
  return (
    <SimShell
      titleKey="sim_leads"
      dirty={dirty}
      onClear={() => setV(EMPTY)}
      formulas={formulas}
      buildDoc={() =>
        doc({
          titleKey: 'sim_leads',
          slug: 'lead-to-sale',
          inputs: [
            [t('sd_mode'), mode === 'leads' ? t('sd_modeLeads') : t('sd_modeBudget')],
            ...(mode === 'leads' ? ([[t('sd_leads'), f.num(p.leads.value)]] as Array<[string, string]>) : ([[t('sd_budget'), f.money(p.budget.value)], [t('sd_cpl'), f.money(p.cpl.value)]] as Array<[string, string]>)),
            [t('sd_qual'), f.pct(p.qual.value)],
            [t('sd_close'), f.pct(p.close.value)],
            [t('sd_value'), f.money(p.value.value)],
          ],
          results,
          formulas,
          notes: [t('sd_note'), t('simEstimate')],
          chart: r ? { title: t('simResults'), labels: [t('sd_expLeads'), t('sd_expQualified'), t('sd_expCustomers')], series: [{ name: t('simResults'), values: [r.leads, r.qualified, r.customers] }] } : undefined,
        })
      }
      inputs={
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">{t('sd_mode')}</Label>
            <Tabs value={mode} onValueChange={m => setMode(m as 'leads' | 'budget')}>
              <TabsList><TabsTrigger value="leads">{t('sd_modeLeads')}</TabsTrigger><TabsTrigger value="budget">{t('sd_modeBudget')}</TabsTrigger></TabsList>
            </Tabs>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {mode === 'leads' ? (
              <NumField label={t('sd_leads')} value={v.leads} onChange={set('leads')} parsed={p.leads} />
            ) : (
              <>
                <NumField label={t('sd_budget')} unit={f.cur} value={v.budget} onChange={set('budget')} parsed={p.budget} />
                <NumField label={t('sd_cpl')} unit={f.cur} value={v.cpl} onChange={set('cpl')} parsed={p.cpl} />
              </>
            )}
            <NumField label={t('sd_qual')} unit="%" value={v.qual} onChange={set('qual')} parsed={p.qual} />
            <NumField label={t('sd_close')} unit="%" value={v.close} onChange={set('close')} parsed={p.close} />
            <NumField label={t('sd_value')} unit={f.cur} value={v.value} onChange={set('value')} parsed={p.value} />
          </div>
        </div>
      }
      results={
        !r ? (
          <p className="text-sm text-muted-foreground">{t('simEnter')}</p>
        ) : (
          <div className="space-y-3">
            <ol className="space-y-2">
              {[
                [t('sd_expLeads'), r.leads],
                [t('sd_expQualified'), r.qualified],
                [t('sd_expCustomers'), r.customers],
              ].map(([l, n], i) => (
                <li key={String(l)} className="flex items-center gap-3">
                  <div className="h-8 rounded bg-brand/80" style={{ width: `${r.leads > 0 && n != null ? Math.max(4, ((n as number) / r.leads) * 100) : 4}%`, opacity: 1 - i * 0.25 }} />
                  <span className="whitespace-nowrap text-sm"><b className="num">{n == null ? '—' : f.num(n as number, 1)}</b> {l}</span>
                </li>
              ))}
            </ol>
            <div className="kpi-grid">{results.map(([l, val]) => <ResultCard key={l} label={l} value={val} />)}</div>
            <Notice tone="warn">{t('sd_note')} {t('simEstimate')}</Notice>
          </div>
        )
      }
    />
  );
}
