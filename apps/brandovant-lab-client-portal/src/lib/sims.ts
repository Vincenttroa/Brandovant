// Pure simulator calculations. Inputs are plain numbers already normalized (percentages as fractions).
// null = not entered / cannot be calculated.

const div = (a: number, b: number) => (b === 0 ? null : a / b);

export function roasCalc(i: { revenue: number | null; spend: number | null; variable: number | null; fixed: number | null }) {
  const revenue = i.revenue ?? 0;
  const spend = i.spend ?? 0;
  const variable = i.variable ?? 0;
  const fixed = i.fixed ?? 0;
  const ready = i.revenue != null && i.spend != null && i.variable != null;
  const margin = ready && revenue > 0 ? (revenue - variable) / revenue : null;
  const roas = ready && spend > 0 ? revenue / spend : null;
  const profit = ready ? revenue - variable - spend - fixed : null;
  const marginOk = margin != null && margin > 0;
  const beRevenue = marginOk ? (spend + fixed) / margin! : null;
  const beRoas = marginOk && spend > 0 ? beRevenue! / spend : null;
  return { ready, margin, roas, profit, beRevenue, beRoas, noSpend: ready && spend <= 0, noRevenue: ready && revenue <= 0, badMargin: margin != null && margin <= 0 };
}

export type ForecastMethod = 'cpm' | 'cpc' | 'cpr';
export function forecastCalc(i: { method: ForecastMethod; budget: number | null; cpm: number | null; ctr: number | null; cvr: number | null; cpc: number | null; cpr: number | null; aov: number | null; sales: boolean }) {
  if (i.budget == null) return null;
  let impressions: number | null = null;
  let clicks: number | null = null;
  let results: number | null = null;
  if (i.method === 'cpm') {
    if (i.cpm == null || i.cpm <= 0) return null;
    impressions = (i.budget / i.cpm) * 1000;
    clicks = i.ctr != null ? impressions * i.ctr : null;
    results = clicks != null && i.cvr != null ? clicks * i.cvr : null;
  } else if (i.method === 'cpc') {
    if (i.cpc == null || i.cpc <= 0) return null;
    clicks = i.budget / i.cpc;
    results = i.cvr != null ? clicks * i.cvr : null;
  } else {
    if (i.cpr == null || i.cpr <= 0) return null;
    results = i.budget / i.cpr;
  }
  const revenue = i.sales && results != null && i.aov != null ? results * i.aov : null;
  const roas = revenue != null && i.budget > 0 ? revenue / i.budget : null;
  return { impressions, clicks, results, revenue, roas };
}

export function pricingCalc(i: { price: number | null; unitCost: number | null; packaging: number | null; shipping: number | null; fee: number | null; qty: number | null; ads: number | null; fixed: number | null; target: number | null }) {
  if (i.price == null || i.unitCost == null) return null;
  const C = i.unitCost + (i.packaging ?? 0) + (i.shipping ?? 0);
  const f = i.fee ?? 0;
  const unitContribution = i.price * (1 - f) - C;
  const margin = i.price > 0 ? unitContribution / i.price : null;
  const markup = C > 0 ? unitContribution / C : null;
  const qty = i.qty;
  const totalProfit = qty != null ? unitContribution * qty - (i.ads ?? 0) - (i.fixed ?? 0) : null;
  let targetPrice: number | null = null;
  let impossible = false;
  if (i.target != null) {
    const den = 1 - f - i.target;
    if (den <= 0) impossible = true;
    else targetPrice = C / den;
  }
  const overhead = (i.ads ?? 0) + (i.fixed ?? 0);
  const beQty = unitContribution > 0 ? Math.ceil(overhead / unitContribution) : null;
  return { C, unitContribution, margin, markup, totalProfit, targetPrice, impossible, beQty, noContribution: unitContribution <= 0 };
}

export function leadsCalc(i: { mode: 'leads' | 'budget'; leads: number | null; budget: number | null; cpl: number | null; qual: number | null; close: number | null; value: number | null }) {
  let leads: number | null = null;
  let budget: number | null = null;
  if (i.mode === 'leads') leads = i.leads;
  else if (i.budget != null && i.cpl != null && i.cpl > 0) {
    leads = i.budget / i.cpl;
    budget = i.budget;
  }
  if (leads == null) return null;
  const qualified = i.qual != null ? leads * i.qual : null;
  const customers = qualified != null && i.close != null ? qualified * i.close : null;
  const sales = customers != null && i.value != null ? customers * i.value : null;
  return {
    leads,
    qualified,
    customers,
    sales,
    cpl: budget != null ? div(budget, leads) : null,
    cpQualified: budget != null && qualified != null ? div(budget, qualified) : null,
    cpCustomer: budget != null && customers != null ? div(budget, customers) : null,
  };
}

export function allocationCalc(total: number | null, cats: Array<{ pct: number | null; unitCost: number | null }>) {
  const pctSum = cats.reduce((s, c) => s + (c.pct ?? 0), 0);
  const rows = cats.map(c => {
    const amount = total != null && c.pct != null ? total * c.pct : null;
    return { amount, results: amount != null && c.unitCost != null && c.unitCost > 0 ? amount / c.unitCost : null };
  });
  const allocated = rows.reduce((s, r) => s + (r.amount ?? 0), 0);
  return { pctSum, rows, allocated, remaining: total != null ? total - allocated : null };
}

export function inventoryCalc(i: { onHand: number | null; committed: number | null; incoming: number | null; arrival: number | null; demand: number | null; lead: number | null; review: number | null; safety: number | null; pack: number | null }) {
  if (i.onHand == null || i.demand == null) return null;
  const committed = i.committed ?? 0;
  const incoming = i.incoming ?? 0;
  const lead = i.lead ?? 0;
  const review = i.review ?? 0;
  const safety = i.safety ?? 0;
  const available = i.onHand - committed;
  const position = i.onHand + incoming - committed;
  const reorderPoint = i.demand * lead + safety;
  const targetStock = i.demand * (lead + review) + safety;
  let reorderQty = Math.max(0, targetStock - position);
  reorderQty = i.pack && i.pack > 0 ? Math.ceil(reorderQty / i.pack) * i.pack : Math.ceil(reorderQty);
  const cover = i.demand > 0 ? Math.max(0, available) / i.demand : null;
  const gapBeforeArrival = cover != null && incoming > 0 && i.arrival != null && cover < i.arrival ? i.arrival - cover : null;
  return { available, position, reorderPoint, targetStock, reorderQty, cover, gapBeforeArrival, reorderNow: position <= reorderPoint, zeroDemand: i.demand === 0 };
}
