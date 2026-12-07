import { useState } from 'react';
import { useI18n } from '../../i18n';
import { pricingCalc } from '../../lib/sims';
import { Notice, NumField, parseNum, ResultCard, SimShell, useSimDoc } from './kit';
import { useSimFmt } from './useSimFmt';

const EMPTY = { price: '', unitCost: '', packaging: '', shipping: '', fee: '', qty: '', ads: '', fixed: '', target: '' };

export function PricingSim() {
  const { t } = useI18n();
  const f = useSimFmt();
  const doc = useSimDoc();
  const [v, setV] = useState(EMPTY);
  const set = (k: keyof typeof EMPTY) => (s: string) => setV(p => ({ ...p, [k]: s }));
  const dirty = Object.values(v).some(Boolean);
  const p = {
    price: parseNum(v.price, { required: dirty }),
    unitCost: parseNum(v.unitCost, { required: dirty }),
    packaging: parseNum(v.packaging),
    shipping: parseNum(v.shipping),
    fee: parseNum(v.fee, { percent: true }),
    qty: parseNum(v.qty, { whole: true }),
    ads: parseNum(v.ads),
    fixed: parseNum(v.fixed),
    target: parseNum(v.target, { percent: true }),
  };
  const r = pricingCalc({ price: p.price.value, unitCost: p.unitCost.value, packaging: p.packaging.value, shipping: p.shipping.value, fee: p.fee.value, qty: p.qty.value, ads: p.ads.value, fixed: p.fixed.value, target: p.target.value });
  const C = `C (${t('sc_unitCost')} + ${t('sc_packaging')} + ${t('sc_shipping')})`;
  const formulas = [
    `${t('sc_unitContribution')} = ${t('sc_price')} × (1 − f) − ${C}`,
    `${t('sc_marginPct')} = ${t('sc_unitContribution')} ÷ ${t('sc_price')}`,
    `${t('sc_targetPrice')} = C ÷ (1 − f − t)`,
    `${t('sc_totalProfit')} = ${t('sc_unitContribution')} × ${t('sc_qty')} − ${t('sc_ads')} − ${t('sc_fixedCost')}`,
    `${t('sc_beQty')} = (${t('sc_ads')} + ${t('sc_fixedCost')}) ÷ ${t('sc_unitContribution')}`,
    `${t('sc_markup')} = ${t('sc_unitContribution')} ÷ C`,
  ];
  const cannot = t('simCannot');
  const results: Array<[string, string]> = r
    ? [
        [t('sc_unitContribution'), f.money(r.unitContribution)],
        [t('sc_marginPct'), r.margin == null ? cannot : f.pct(r.margin)],
        [t('sc_markup'), r.markup == null ? cannot : f.pct(r.markup)],
        [t('sc_totalProfit'), r.totalProfit == null ? cannot : f.money(r.totalProfit)],
        [t('sc_targetPrice'), r.impossible ? cannot : r.targetPrice == null ? '—' : f.money(r.targetPrice)],
        [t('sc_beQty'), r.beQty == null ? cannot : f.num(r.beQty)],
      ]
    : [];
  const notes = [r?.impossible && t('sc_impossible'), r?.noContribution && t('sc_noContribution'), t('sc_marginNote'), t('sc_included')].filter(Boolean) as string[];
  return (
    <SimShell
      titleKey="sim_pricing"
      dirty={dirty}
      onClear={() => setV(EMPTY)}
      formulas={formulas}
      buildDoc={() =>
        doc({
          titleKey: 'sim_pricing',
          slug: 'pricing-margin',
          inputs: [
            [t('currency'), f.cur],
            [t('sc_price'), f.money(p.price.value)],
            [t('sc_unitCost'), f.money(p.unitCost.value)],
            [t('sc_packaging'), f.money(p.packaging.value ?? 0)],
            [t('sc_shipping'), f.money(p.shipping.value ?? 0)],
            [t('sc_fee'), f.pct(p.fee.value ?? 0)],
            [t('sc_qty'), f.num(p.qty.value)],
            [t('sc_ads'), f.money(p.ads.value ?? 0)],
            [t('sc_fixedCost'), f.money(p.fixed.value ?? 0)],
            [t('sc_targetMargin'), f.pct(p.target.value)],
          ],
          results,
          formulas,
          notes,
        })
      }
      inputs={
        <div className="grid gap-3 sm:grid-cols-2">
          <NumField label={t('sc_price')} unit={f.cur} value={v.price} onChange={set('price')} parsed={p.price} />
          <NumField label={t('sc_unitCost')} unit={f.cur} value={v.unitCost} onChange={set('unitCost')} parsed={p.unitCost} />
          <NumField label={t('sc_packaging')} unit={f.cur} value={v.packaging} onChange={set('packaging')} parsed={p.packaging} optional />
          <NumField label={t('sc_shipping')} unit={f.cur} value={v.shipping} onChange={set('shipping')} parsed={p.shipping} optional />
          <NumField label={t('sc_fee')} unit="%" value={v.fee} onChange={set('fee')} parsed={p.fee} optional />
          <NumField label={t('sc_qty')} value={v.qty} onChange={set('qty')} parsed={p.qty} optional />
          <NumField label={t('sc_ads')} unit={f.cur} value={v.ads} onChange={set('ads')} parsed={p.ads} optional />
          <NumField label={t('sc_fixedCost')} unit={f.cur} value={v.fixed} onChange={set('fixed')} parsed={p.fixed} optional />
          <NumField label={t('sc_targetMargin')} unit="%" value={v.target} onChange={set('target')} parsed={p.target} optional />
        </div>
      }
      results={
        !r ? (
          <p className="text-sm text-muted-foreground">{t('simEnter')}</p>
        ) : (
          <div className="space-y-3">
            <div className="kpi-grid">
              {results.map(([l, val], i) => <ResultCard key={l} label={l} value={val} tone={i === 0 || i === 3 ? (val.startsWith('-') || val.includes('−') ? 'bad' : undefined) : undefined} />)}
            </div>
            {r.impossible && <Notice tone="bad">{t('sc_impossible')}</Notice>}
            {r.noContribution && <Notice tone="bad">{t('sc_noContribution')}</Notice>}
            <Notice>{t('sc_marginNote')}</Notice>
            <Notice>{t('sc_included')}</Notice>
          </div>
        )
      }
    />
  );
}
