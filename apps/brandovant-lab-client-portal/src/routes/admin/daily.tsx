import { createFileRoute, Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, FileUp, Loader2, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Badge } from '@project/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@project/components/ui/table';
import { PageHeader } from '../../components/AppShell';
import { BusinessSelect, businessesQuery, campaignsQuery, CampaignPicker, EmptyHint } from '../../components/admin/shared';
import { adminDiscardDraft, adminGetDaily, adminSaveDailyDrafts } from '../../lib/admin-data.functions';
import { aggregate, BASE_FIELDS, METRICS, type BaseField, type DailyValues, type DerivedKey } from '../../lib/metrics';
import { addMonths, eachDay, monthEnd, monthStart, todayIn } from '../../lib/dates';
import { fmtDate, fmtMetric } from '../../lib/format';
import { useI18n, type DictKey } from '../../i18n';

export const Route = createFileRoute('/admin/daily')({ component: Daily });

const DERIVED: DerivedKey[] = ['roas', 'ctr', 'cpc', 'cpm', 'cpp', 'cpl', 'cpmsg', 'lpvRate'];

function Daily() {
  const [businessId, setBusinessId] = useState('');
  const [campaignId, setCampaignId] = useState('');
  return (
    <div className="space-y-4">
      <PageHeader
        title="Daily Performance"
        description="Enter daily Meta Ads results per campaign. Everything saves as a draft — clients see nothing until you publish."
        actions={<Button asChild variant="outline"><Link to="/admin/import"><FileUp className="h-4 w-4" />Import CSV / Excel</Link></Button>}
      />
      <div className="flex flex-wrap gap-2">
        <BusinessSelect value={businessId} onChange={v => { setBusinessId(v); setCampaignId(''); }} />
        <CampaignPicker businessId={businessId} value={campaignId} onChange={setCampaignId} />
      </div>
      {!campaignId ? <EmptyHint>Choose a client business and campaign.</EmptyHint> : <CampaignMonth key={campaignId} businessId={businessId} campaignId={campaignId} />}
    </div>
  );
}

function CampaignMonth({ businessId, campaignId }: { businessId: string; campaignId: string }) {
  const { t, locale } = useI18n();
  const camps = useQuery(campaignsQuery(businessId));
  const camp = camps.data?.find(c => c.id === campaignId);
  const [month, setMonth] = useState(() => monthStart(todayIn('Asia/Manila')));
  const [date, setDate] = useState<string | null>(null);
  const range = { start: month, end: monthEnd(month) };
  const q = useQuery({ queryKey: ['daily', 'admin', campaignId, range.start], queryFn: () => adminGetDaily({ data: { campaignId, ...range } }) });
  const pub = useMemo(() => new Map((q.data?.published ?? []).map(p => [p.date, p])), [q.data]);
  const drafts = useMemo(() => new Map((q.data?.drafts ?? []).map(p => [p.date, p])), [q.data]);
  const bizQ = useQuery(businessesQuery);
  const currency = bizQ.data?.find(b => b.id === businessId)?.currency ?? 'PHP';
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_420px]">
      <section className="panel p-3">
        <div className="mb-2 flex items-center justify-between">
          <Button variant="ghost" size="icon" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft className="h-4 w-4" /></Button>
          <p className="font-semibold">{fmtDate(month, locale, { month: 'long', year: 'numeric' })}</p>
          <Button variant="ghost" size="icon" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}><ChevronRight className="h-4 w-4" /></Button>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Status</TableHead><TableHead>{t('m_spend')}</TableHead><TableHead>{t('m_impressions')}</TableHead><TableHead>{camp?.primaryResultMetric ? t(`m_${camp.primaryResultMetric}` as DictKey) : 'Primary result'}</TableHead></TableRow></TableHeader>
            <TableBody>
              {eachDay(range.start, range.end).map(d => {
                const row = drafts.get(d) ?? pub.get(d);
                const pr = (camp?.primaryResultMetric || 'purchases') as BaseField;
                return (
                  <TableRow key={d} className={`cursor-pointer ${date === d ? 'bg-accent' : ''}`} onClick={() => setDate(d)}>
                    <TableCell className="whitespace-nowrap">{fmtDate(d, locale, { weekday: 'short', day: 'numeric', month: 'short' })}</TableCell>
                    <TableCell>
                      {drafts.has(d) ? <Badge variant="secondary">{pub.has(d) ? 'Draft revision' : 'Draft'}</Badge> : pub.has(d) ? <Badge>Published</Badge> : <span className="text-xs text-muted-foreground">No data</span>}
                    </TableCell>
                    <TableCell className="num">{row ? fmtMetric('spend', row.values.spend, locale, currency) : '—'}</TableCell>
                    <TableCell className="num">{row ? fmtMetric('impressions', row.values.impressions, locale, currency) : '—'}</TableCell>
                    <TableCell className="num">{row ? fmtMetric(pr, row.values[pr], locale, currency) : '—'}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </section>
      {date ? (
        <EntryForm key={date + (drafts.get(date)?.id ?? '') + (pub.get(date)?.id ?? '')} businessId={businessId} campaignId={campaignId} campaignName={camp?.name ?? ''} date={date} draft={drafts.get(date) ?? null} published={pub.get(date) ?? null} currency={currency} />
      ) : (
        <EmptyHint>Select a date to enter or review its results.</EmptyHint>
      )}
    </div>
  );
}

type Row = { id: string; values: DailyValues };

function EntryForm({ businessId, campaignId, campaignName, date, draft, published, currency }: { businessId: string; campaignId: string; campaignName: string; date: string; draft: Row | null; published: Row | null; currency: string }) {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const base = draft?.values ?? published?.values ?? {};
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(BASE_FIELDS.map(f => [f, base[f] == null ? '' : String(base[f])])));
  const errors: Record<string, string> = {};
  const parsed: DailyValues = {};
  for (const f of BASE_FIELDS) {
    const s = vals[f].trim().replace(/,/g, '');
    if (!s) { parsed[f] = null; continue; }
    const n = Number(s);
    if (!Number.isFinite(n) || n < 0) errors[f] = 'Enter a number ≥ 0, or leave blank if not reported.';
    else if (METRICS[f].kind === 'count' && !Number.isInteger(n)) errors[f] = 'Whole numbers only.';
    else parsed[f] = n;
  }
  const warnings: string[] = [];
  if (parsed.linkClicks != null && parsed.impressions != null && parsed.linkClicks > parsed.impressions) warnings.push('Link clicks exceed impressions.');
  if (parsed.dailyReach != null && parsed.impressions != null && parsed.dailyReach > parsed.impressions) warnings.push('Daily reach exceeds impressions.');
  if (parsed.purchaseValue != null && parsed.purchases == null) warnings.push('Purchase value entered without purchases.');
  const filled = BASE_FIELDS.filter(f => parsed[f] != null).length;
  const agg = aggregate([{ ...parsed, campaignId, date }]);
  const changed = published ? BASE_FIELDS.filter(f => (published.values[f] ?? null) !== (parsed[f] ?? null)) : [];
  const save = useMutation({
    mutationFn: () => adminSaveDailyDrafts({ data: { businessId, source: 'manual', rows: [{ campaignId, date, values: parsed }] } }),
    onSuccess: () => { toast.success('Draft saved — publish it from Drafts and Publishing'); return qc.invalidateQueries({ queryKey: ['daily'] }).then(() => qc.invalidateQueries({ queryKey: ['admin'] })); },
    onError: e => toast.error(e.message),
  });
  const discard = useMutation({
    mutationFn: () => adminDiscardDraft({ data: { id: draft!.id, kind: 'daily' } }),
    onSuccess: () => { toast.success('Draft discarded'); return qc.invalidateQueries({ queryKey: ['daily'] }); },
    onError: e => toast.error(e.message),
  });
  return (
    <section className="panel space-y-3 p-4 xl:sticky xl:top-4 xl:self-start">
      <div className="rounded-lg bg-foreground p-3 text-background">
        <p className="text-xs uppercase tracking-wider opacity-70">Editing</p>
        <p className="font-semibold" dir="auto">{campaignName}</p>
        <p className="text-sm">{fmtDate(date, locale, { dateStyle: 'full' })}</p>
        <p className="mt-1 text-xs opacity-80">{draft ? (published ? 'Draft revision of published data' : 'Unpublished draft') : published ? 'Published — saving creates a draft revision; clients keep seeing the published version' : 'New entry'}</p>
      </div>
      <form className="space-y-3" onSubmit={e => { e.preventDefault(); if (!Object.keys(errors).length && filled) save.mutate(); }}>
        <div className="grid grid-cols-2 gap-2">
          {BASE_FIELDS.map(f => (
            <div key={f} className="space-y-1">
              <Label htmlFor={`f-${f}`} className="text-xs">{t(`m_${f}` as DictKey)}</Label>
              <Input id={`f-${f}`} inputMode="decimal" value={vals[f]} onChange={e => setVals(v => ({ ...v, [f]: e.target.value }))} placeholder="Not reported" className="num h-9" aria-invalid={!!errors[f]} />
              {errors[f] && <p className="text-[11px] text-destructive">{errors[f]}</p>}
              {published && changed.includes(f) && <p className="text-[11px] text-warning">Published: {published.values[f] ?? 'blank'}</p>}
            </div>
          ))}
        </div>
        <p className="text-[11px] text-muted-foreground">Blank means “not reported” and is never treated as zero. {filled} of {BASE_FIELDS.length} fields entered.</p>
        <div className="rounded-lg border p-3">
          <p className="mb-1 text-xs font-semibold">Calculated review</p>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
            {DERIVED.map(k => (
              <div key={k} className="flex justify-between gap-2"><dt className="text-muted-foreground">{t(`m_${k}` as DictKey)}</dt><dd className="num">{agg.values[k].value == null ? '—' : fmtMetric(k, agg.values[k].value, locale, currency)}</dd></div>
            ))}
          </dl>
        </div>
        {warnings.map(w => <p key={w} className="rounded-md bg-warning/10 p-2 text-xs text-warning">⚠ {w}</p>)}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={save.isPending || !!Object.keys(errors).length || !filled}>{save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Save draft</Button>
          {draft && <Button type="button" variant="outline" onClick={() => discard.mutate()} disabled={discard.isPending}><Trash2 className="h-4 w-4" />Discard draft</Button>}
        </div>
      </form>
    </section>
  );
}
