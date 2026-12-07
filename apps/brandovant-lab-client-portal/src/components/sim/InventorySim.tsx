import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { useI18n } from '../../i18n';
import { inventoryCalc } from '../../lib/sims';
import { Notice, NumField, parseNum, ResultCard, SimShell, TextField, useSimDoc } from './kit';
import { useSimFmt } from './useSimFmt';

const FIELDS = ['onHand', 'committed', 'incoming', 'arrival', 'demand', 'lead', 'review', 'safety', 'pack'] as const;
type Field = (typeof FIELDS)[number];
type Product = { id: number; name: string } & Record<Field, string>;
let seq = 1;
const blank = (): Product => ({ id: seq++, name: '', onHand: '', committed: '', incoming: '', arrival: '', demand: '', lead: '', review: '', safety: '', pack: '' });
const LABEL: Record<Field, string> = { onHand: 'sf_onHand', committed: 'sf_committed', incoming: 'sf_incoming', arrival: 'sf_arrival', demand: 'sf_demand', lead: 'sf_lead', review: 'sf_review', safety: 'sf_safety', pack: 'sf_pack' };

export function InventorySim() {
  const { t } = useI18n();
  const f = useSimFmt();
  const doc = useSimDoc();
  const [products, setProducts] = useState<Product[]>(() => [blank()]);
  const dirty = products.some(p => p.name || FIELDS.some(k => p[k]));
  const update = (id: number, patch: Partial<Product>) => setProducts(ps => ps.map(p => (p.id === id ? { ...p, ...patch } : p)));
  const calc = (p: Product) => {
    const parsed = Object.fromEntries(FIELDS.map(k => [k, parseNum(p[k], { whole: k === 'pack' })])) as Record<Field, ReturnType<typeof parseNum>>;
    return { parsed, r: inventoryCalc(Object.fromEntries(FIELDS.map(k => [k, parsed[k].value])) as Record<Field, number | null>) };
  };
  const tl = (k: Field) => t(LABEL[k] as never);
  const formulas = [
    `${t('sf_position')} = ${t('sf_onHand')} + ${t('sf_incoming')} − ${t('sf_committed')}`,
    `${t('sf_available')} = ${t('sf_onHand')} − ${t('sf_committed')}`,
    `${t('sf_reorderPoint')} = ${t('sf_demand')} × ${t('sf_lead')} + ${t('sf_safety')}`,
    `${t('sf_targetStock')} = ${t('sf_demand')} × (${t('sf_lead')} + ${t('sf_review')}) + ${t('sf_safety')}`,
    `${t('sf_reorderQty')} = max(0, ${t('sf_targetStock')} − ${t('sf_position')}) ↑ ${t('sf_pack')}`,
    `${t('sf_cover')} = ${t('sf_available')} ÷ ${t('sf_demand')}`,
  ];
  const buildDoc = () => {
    const calcs = products.map(p => ({ p, ...calc(p) }));
    return doc({
      titleKey: 'sim_inventory',
      slug: 'inventory-reorder',
      inputs: calcs.flatMap(({ p, parsed }) => [[t('sf_name'), p.name || '—'] as [string, string], ...FIELDS.map(k => [`  ${tl(k)}`, parsed[k].value == null ? '—' : f.num(parsed[k].value, 2)] as [string, string])]),
      results: [],
      tables: [
        {
          title: t('simResults'),
          head: [t('sf_name'), t('sf_available'), t('sf_position'), t('sf_reorderPoint'), t('sf_targetStock'), t('sf_reorderQty'), t('sf_cover')],
          rows: calcs.map(({ p, r }) => [p.name || '—', r?.available ?? null, r?.position ?? null, r?.reorderPoint ?? null, r?.targetStock ?? null, r?.reorderQty ?? null, r?.cover == null ? null : Math.round(r.cover * 10) / 10]),
        },
      ],
      formulas,
      notes: calcs.flatMap(({ p, r }) => (r ? [`${p.name || '—'}: ${status(r)}`] : [])),
    });
  };
  function status(r: NonNullable<ReturnType<typeof inventoryCalc>>) {
    const parts = [r.reorderNow ? t('sf_reorderNow') : t('sf_ok')];
    if (r.zeroDemand) parts.push(t('sf_zeroDemand'));
    else if (r.cover != null) parts.push(t('sf_stockout', { n: f.num(r.cover, 1) }));
    if (r.gapBeforeArrival != null) parts.push(t('sf_gap', { n: f.num(r.gapBeforeArrival, 1) }));
    return parts.join(' ');
  }
  return (
    <SimShell
      titleKey="sim_inventory"
      dirty={dirty}
      onClear={() => setProducts([blank()])}
      formulas={formulas}
      buildDoc={buildDoc}
      inputs={
        <div className="space-y-4">
          {products.map((p, i) => {
            const { parsed } = calc(p);
            return (
              <fieldset key={p.id} className="space-y-2 rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <legend className="text-xs font-semibold text-muted-foreground">#{i + 1}</legend>
                  {products.length > 1 && (
                    <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={t('sf_remove')} onClick={() => setProducts(ps => ps.filter(x => x.id !== p.id))}><Trash2 className="h-3.5 w-3.5" /></Button>
                  )}
                </div>
                <TextField label={t('sf_name')} value={p.name} onChange={name => update(p.id, { name })} />
                <div className="grid gap-2 sm:grid-cols-2">
                  {FIELDS.map(k => (
                    <NumField key={k} label={tl(k)} value={p[k]} onChange={val => update(p.id, { [k]: val })} parsed={parsed[k]} optional={!['onHand', 'demand'].includes(k)} />
                  ))}
                </div>
              </fieldset>
            );
          })}
          {products.length < 20 && <Button variant="outline" size="sm" onClick={() => setProducts(ps => [...ps, blank()])}><Plus className="h-4 w-4" />{t('sf_add')}</Button>}
        </div>
      }
      results={
        <div className="space-y-4">
          {products.map((p, i) => {
            const { r } = calc(p);
            return (
              <div key={p.id} className="space-y-2 rounded-lg border p-3">
                <p className="font-semibold" dir="auto">{p.name || `#${i + 1}`}</p>
                {!r ? (
                  <p className="text-sm text-muted-foreground">{t('sf_incomplete')}</p>
                ) : (
                  <>
                    <div className="kpi-grid">
                      <ResultCard label={t('sf_available')} value={f.num(r.available, 1)} tone={r.available < 0 ? 'bad' : undefined} />
                      <ResultCard label={t('sf_position')} value={f.num(r.position, 1)} />
                      <ResultCard label={t('sf_reorderPoint')} value={f.num(r.reorderPoint, 1)} />
                      <ResultCard label={t('sf_targetStock')} value={f.num(r.targetStock, 1)} />
                      <ResultCard label={t('sf_reorderQty')} value={f.num(r.reorderQty)} tone={r.reorderQty > 0 ? 'warn' : 'good'} />
                      <ResultCard label={t('sf_cover')} value={r.cover == null ? t('simCannot') : f.num(r.cover, 1)} />
                    </div>
                    <p className={`flex items-center gap-1.5 text-sm font-medium ${r.reorderNow ? 'text-destructive' : 'text-success'}`}>
                      {r.reorderNow ? <AlertTriangle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                      {r.reorderNow ? t('sf_reorderNow') : t('sf_ok')}
                    </p>
                    {r.zeroDemand ? <Notice tone="warn">{t('sf_zeroDemand')}</Notice> : r.cover != null && <Notice>{t('sf_stockout', { n: f.num(r.cover, 1) })}</Notice>}
                    {r.gapBeforeArrival != null && <Notice tone="bad">{t('sf_gap', { n: f.num(r.gapBeforeArrival, 1) })}</Notice>}
                  </>
                )}
              </div>
            );
          })}
        </div>
      }
    />
  );
}
