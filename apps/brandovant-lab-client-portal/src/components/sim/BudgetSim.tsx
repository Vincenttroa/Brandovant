import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ChartCard, DonutPlot } from '../report/ChartToolkit';
import { Button } from '@project/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@project/components/ui/table';
import { useI18n } from '../../i18n';
import { allocationCalc } from '../../lib/sims';
import { Notice, NumField, parseNum, ResultCard, SimShell, TextField, useSimDoc } from './kit';
import { useSimFmt } from './useSimFmt';

type Cat = { id: number; name: string; pct: string; unitCost: string; unitLabel: string };
type Scenario = { id: number; name: string; cats: Cat[] };
let seq = 1;
const newCat = (): Cat => ({ id: seq++, name: '', pct: '', unitCost: '', unitLabel: '' });
const newScenario = (n: number): Scenario => ({ id: seq++, name: `${n}`, cats: [newCat(), newCat()] });
const COLORS = ['hsl(var(--chart-1))', 'hsl(var(--chart-2))', 'hsl(var(--chart-4))', 'hsl(var(--chart-5))', 'hsl(var(--chart-3))'];

export function BudgetSim() {
  const { t } = useI18n();
  const f = useSimFmt();
  const doc = useSimDoc();
  const [total, setTotal] = useState('');
  const [scenarios, setScenarios] = useState<Scenario[]>(() => [newScenario(1)]);
  const [activeId, setActiveId] = useState(scenarios[0].id);
  const active = scenarios.find(s => s.id === activeId) ?? scenarios[0];
  const totalP = parseNum(total, { required: false });
  const dirty = !!total || scenarios.some(s => s.cats.some(c => c.name || c.pct || c.unitCost));

  const updateCat = (cid: number, patch: Partial<Cat>) =>
    setScenarios(ss => ss.map(s => (s.id === active.id ? { ...s, cats: s.cats.map(c => (c.id === cid ? { ...c, ...patch } : c)) } : s)));
  const calcFor = (s: Scenario) => allocationCalc(totalP.value, s.cats.map(c => ({ pct: parseNum(c.pct, { percent: true }).value, unitCost: parseNum(c.unitCost).value })));
  const r = calcFor(active);
  const sumPct = Math.round(r.pctSum * 10000) / 100;
  const scenarioName = (s: Scenario) => `${t('se_scenario')} ${s.name}`;
  const formulas = [`${t('se_amount')} = ${t('se_total')} × ${t('se_pct')}`, `${t('se_remaining')} = ${t('se_total')} − Σ ${t('se_amount')}`, `${t('se_estResults')} = ${t('se_amount')} ÷ ${t('se_unitCost')}`];

  const buildDoc = () =>
    doc({
      titleKey: 'sim_budget',
      slug: 'budget-allocation',
      inputs: [[t('se_total'), f.money(totalP.value)]],
      results: scenarios.map(s => {
        const c = calcFor(s);
        return [scenarioName(s), `${t('se_allocated')}: ${f.money(c.allocated)} · ${t('se_remaining')}: ${f.money(c.remaining)} · ${Math.round(c.pctSum * 10000) / 100}%`] as [string, string];
      }),
      tables: scenarios.map(s => {
        const c = calcFor(s);
        return {
          title: scenarioName(s),
          head: [t('se_category'), t('se_pct'), t('se_amount'), t('se_unitCost'), t('se_estResults')],
          rows: s.cats.map((cat, i) => [cat.name || '—', parseNum(cat.pct, { percent: true }).value != null ? parseNum(cat.pct).value : null, c.rows[i].amount, parseNum(cat.unitCost).value, c.rows[i].results]),
          display: s.cats.map((cat, i) => [cat.name || '—', cat.pct ? `${cat.pct}%` : '—', f.money(c.rows[i].amount), f.money(parseNum(cat.unitCost).value), c.rows[i].results == null ? '—' : `${f.num(c.rows[i].results!, 1)} ${cat.unitLabel}`]),
        };
      }),
      formulas,
      notes: [t('se_noAdd'), t('se_noChange')],
    });

  const pie = active.cats.map((c, i) => ({ name: c.name || `#${i + 1}`, value: r.rows[i].amount ?? 0 })).filter(d => d.value > 0);
  if ((r.remaining ?? 0) > 0) pie.push({ name: t('se_remaining'), value: r.remaining! });

  return (
    <SimShell
      titleKey="sim_budget"
      dirty={dirty}
      onClear={() => {
        setTotal('');
        const s = newScenario(1);
        setScenarios([s]);
        setActiveId(s.id);
      }}
      formulas={formulas}
      buildDoc={buildDoc}
      inputs={
        <div className="space-y-4">
          <NumField label={t('se_total')} unit={f.cur} value={total} onChange={setTotal} parsed={totalP} />
          <div className="flex flex-wrap items-center gap-2">
            <Tabs value={String(active.id)} onValueChange={v => setActiveId(Number(v))}>
              <TabsList className="h-auto flex-wrap">{scenarios.map(s => <TabsTrigger key={s.id} value={String(s.id)}>{scenarioName(s)}</TabsTrigger>)}</TabsList>
            </Tabs>
            {scenarios.length < 4 && (
              <Button variant="outline" size="sm" onClick={() => { const s = { ...newScenario(scenarios.length + 1), cats: active.cats.map(c => ({ ...c, id: seq++ })) }; setScenarios(ss => [...ss, s]); setActiveId(s.id); }}>
                <Plus className="h-4 w-4" />{t('se_addScenario')}
              </Button>
            )}
            {scenarios.length > 1 && (
              <Button variant="ghost" size="sm" onClick={() => { const rest = scenarios.filter(s => s.id !== active.id); setScenarios(rest); setActiveId(rest[0].id); }}>
                <Trash2 className="h-4 w-4" />{t('se_removeScenario')}
              </Button>
            )}
          </div>
          {active.cats.map((c, i) => (
            <fieldset key={c.id} className="space-y-2 rounded-lg border p-3">
              <div className="flex items-center justify-between">
                <legend className="text-xs font-semibold text-muted-foreground">{t('se_category')} {i + 1}</legend>
                {active.cats.length > 1 && (
                  <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={t('se_remove')} onClick={() => setScenarios(ss => ss.map(s => (s.id === active.id ? { ...s, cats: s.cats.filter(x => x.id !== c.id) } : s)))}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <TextField label={t('se_category')} value={c.name} onChange={name => updateCat(c.id, { name })} />
                <NumField label={t('se_pct')} unit="%" value={c.pct} onChange={pct => updateCat(c.id, { pct })} parsed={parseNum(c.pct, { percent: true })} />
                <NumField label={t('se_unitCost')} unit={f.cur} value={c.unitCost} onChange={unitCost => updateCat(c.id, { unitCost })} parsed={parseNum(c.unitCost)} optional />
                <TextField label={t('se_unitLabel')} value={c.unitLabel} onChange={unitLabel => updateCat(c.id, { unitLabel })} />
              </div>
            </fieldset>
          ))}
          {active.cats.length < 12 && (
            <Button variant="outline" size="sm" onClick={() => setScenarios(ss => ss.map(s => (s.id === active.id ? { ...s, cats: [...s.cats, newCat()] } : s)))}>
              <Plus className="h-4 w-4" />{t('se_addCategory')}
            </Button>
          )}
        </div>
      }
      results={
        totalP.value == null ? (
          <p className="text-sm text-muted-foreground">{t('simEnter')}</p>
        ) : (
          <div className="space-y-3">
            <div className="kpi-grid">
              <ResultCard label={t('se_allocated')} value={f.money(r.allocated)} />
              <ResultCard label={t('se_remaining')} value={f.money(r.remaining)} tone={(r.remaining ?? 0) < 0 ? 'bad' : undefined} />
              <ResultCard label={t('se_pct')} value={`${sumPct}%`} tone={sumPct > 100 ? 'bad' : sumPct < 100 ? 'warn' : 'good'} />
            </div>
            {sumPct > 100 ? <Notice tone="bad">{t('se_over', { pct: sumPct })}</Notice> : sumPct < 100 ? <Notice tone="warn">{t('se_under', { pct: Math.round((100 - sumPct) * 100) / 100 })}</Notice> : <Notice tone="good">{t('se_exact')}</Notice>}
            {pie.length > 0 && (
              <ChartCard title={t('sim_budget')} className="sim-chart">{expanded => <DonutPlot expanded={expanded} data={pie.map((point, index) => ({ ...point, color: point.name === t('se_remaining') ? 'hsl(var(--muted))' : COLORS[index % COLORS.length] }))} format={value => f.money(value)} />}</ChartCard>
            )}
            <div className="overflow-x-auto">
              <Table>
                <TableHeader><TableRow><TableHead>{t('se_category')}</TableHead><TableHead>{t('se_amount')}</TableHead><TableHead>{t('se_estResults')}</TableHead></TableRow></TableHeader>
                <TableBody>
                  {active.cats.map((c, i) => (
                    <TableRow key={c.id}>
                      <TableCell dir="auto">{c.name || `#${i + 1}`}</TableCell>
                      <TableCell className="num">{f.money(r.rows[i].amount)}</TableCell>
                      <TableCell className="num">{r.rows[i].results == null ? '—' : <>{f.num(r.rows[i].results!, 1)} <span dir="auto">{c.unitLabel}</span></>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {scenarios.length > 1 && (
              <div className="space-y-1">
                <p className="text-sm font-semibold">{t('se_compare')}</p>
                {scenarios.map(s => { const c = calcFor(s); return <p key={s.id} className="text-xs num">{scenarioName(s)}: {t('se_allocated')} {f.money(c.allocated)} · {t('se_remaining')} {f.money(c.remaining)}</p>; })}
              </div>
            )}
            <Notice>{t('se_noAdd')}</Notice>
            <Notice>{t('se_noChange')}</Notice>
          </div>
        )
      }
    />
  );
}
