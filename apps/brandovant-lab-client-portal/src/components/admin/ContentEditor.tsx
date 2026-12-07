import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Loader2, Pencil, Plus, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Textarea } from '@project/components/ui/textarea';
import { Badge } from '@project/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { adminListContent, adminSaveContentDraft } from '../../lib/admin-data.functions';
import { METRICS, type MetricKey } from '../../lib/metrics';
import { useI18n, type DictKey } from '../../i18n';
import { campaignsQuery, EmptyHint } from './shared';

type Kind = 'note' | 'target' | 'reach_summary';
type Item = Awaited<ReturnType<typeof adminListContent>>['drafts'][number];
const TARGET_METRICS = (Object.keys(METRICS) as MetricKey[]).filter(k => k !== 'dailyReach');

export function ContentEditor({ businessId }: { businessId: string }) {
  const q = useQuery({ queryKey: ['content', 'admin', businessId], queryFn: () => adminListContent({ data: { businessId } }) });
  const camps = useQuery(campaignsQuery(businessId));
  const { t } = useI18n();
  const [editing, setEditing] = useState<{ kind: Kind; item?: Item } | null>(null);
  const campName = (id: string | null) => (id ? camps.data?.find(c => c.id === id)?.name ?? '—' : 'All campaigns');
  const draftKeys = new Set((q.data?.drafts ?? []).map(d => d.contentKey));
  const all = [...(q.data?.drafts ?? []).map(d => ({ ...d, isDraft: true })), ...(q.data?.published ?? []).filter(p => !draftKeys.has(p.contentKey)).map(p => ({ ...(p as unknown as Item), isDraft: false }))];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => setEditing({ kind: 'note' })}><Plus className="h-4 w-4" />Note / recommendation</Button>
        <Button size="sm" variant="outline" onClick={() => setEditing({ kind: 'target' })}><Plus className="h-4 w-4" />Target</Button>
        <Button size="sm" variant="outline" onClick={() => setEditing({ kind: 'reach_summary' })}><Plus className="h-4 w-4" />Meta reach / frequency summary</Button>
      </div>
      <p className="text-xs text-muted-foreground">Everything here saves as a draft and only reaches the client when published from the Review tab.</p>
      {!all.length ? <EmptyHint>No notes, targets or reach summaries yet.</EmptyHint> : (
        <ul className="grid gap-3 md:grid-cols-2">
          {all.map(c => (
            <li key={c.id} className="panel space-y-1.5 p-3 text-sm">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="outline">{c.kind === 'reach_summary' ? 'Reach summary' : c.kind}</Badge>
                <Badge variant={c.isDraft ? 'secondary' : 'default'}>{c.isDraft ? 'Draft' : 'Published'}</Badge>
                {c.withdrawn && <Badge variant="destructive">Withdrawn</Badge>}
                <span className="text-xs text-muted-foreground" dir="auto">{campName(c.campaignId)}{c.scopeStart && ` · ${c.scopeStart} → ${c.scopeEnd}`}</span>
              </div>
              {c.kind === 'note' && <><p className="font-semibold" dir="auto">{c.title}</p><p className="line-clamp-3 whitespace-pre-wrap text-muted-foreground" dir="auto">{c.body}</p></>}
              {c.kind === 'target' && <p>{t(`m_${c.metric}` as DictKey)} target: <b className="num">{c.value}</b></p>}
              {c.kind === 'reach_summary' && <p>Reach <b className="num">{c.value ?? '—'}</b> · Frequency <b className="num">{c.value2 ?? '—'}</b></p>}
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => setEditing({ kind: c.kind, item: c })}><Pencil className="h-3.5 w-3.5" />Edit</Button>
                {!c.withdrawn && !c.isDraft && <WithdrawButton businessId={businessId} item={c} />}
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && <ContentDialog businessId={businessId} kind={editing.kind} item={editing.item} onClose={() => setEditing(null)} camps={camps.data ?? []} />}
    </div>
  );
}

function payload(businessId: string, kind: Kind, f: { campaignId: string; title: string; body: string; metric: string; value: string; value2: string; scopeStart: string; scopeEnd: string }, contentKey?: string, withdrawn = false) {
  const num = (s: string) => (s.trim() === '' ? null : Number(s));
  return { businessId, kind, contentKey, campaignId: f.campaignId === 'all' ? null : f.campaignId, title: f.title, body: f.body, metric: f.metric, value: num(f.value), value2: num(f.value2), scopeStart: f.scopeStart, scopeEnd: f.scopeEnd, withdrawn };
}

function WithdrawButton({ businessId, item }: { businessId: string; item: Item }) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: () => adminSaveContentDraft({ data: payload(businessId, item.kind, { campaignId: item.campaignId ?? 'all', title: item.title, body: item.body, metric: item.metric, value: item.value == null ? '' : String(item.value), value2: item.value2 == null ? '' : String(item.value2), scopeStart: item.scopeStart, scopeEnd: item.scopeEnd }, item.contentKey, true) }),
    onSuccess: () => { toast.success('Withdrawal saved as a draft — publish to remove it for the client'); return qc.invalidateQueries(); },
    onError: e => toast.error(e.message),
  });
  return <Button size="sm" variant="ghost" onClick={() => m.mutate()} disabled={m.isPending}><Undo2 className="h-3.5 w-3.5" />Withdraw</Button>;
}

function ContentDialog({ businessId, kind, item, onClose, camps }: { businessId: string; kind: Kind; item?: Item; onClose: () => void; camps: { id: string; name: string }[] }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [f, setF] = useState({
    campaignId: item?.campaignId ?? 'all', title: item?.title ?? '', body: item?.body ?? '', metric: item?.metric || 'roas',
    value: item?.value == null ? '' : String(item.value), value2: item?.value2 == null ? '' : String(item.value2), scopeStart: item?.scopeStart ?? '', scopeEnd: item?.scopeEnd ?? '',
  });
  const set = (k: keyof typeof f) => (v: string) => setF(p => ({ ...p, [k]: v }));
  const errs: string[] = [];
  if (kind === 'note' && (!f.title.trim() || !f.body.trim())) errs.push('Title and text are required.');
  if (kind === 'target' && !(Number(f.value) >= 0 && f.value.trim())) errs.push('Enter a target value ≥ 0.');
  if (kind === 'reach_summary') {
    if (!f.scopeStart || !f.scopeEnd || f.scopeEnd < f.scopeStart) errs.push('Enter the exact date range Meta reported.');
    if (!f.value.trim() || !(Number(f.value) >= 0)) errs.push('Enter the Meta-reported reach.');
  }
  if ((f.scopeStart && !/^\d{4}-\d{2}-\d{2}$/.test(f.scopeStart)) || (f.scopeEnd && !/^\d{4}-\d{2}-\d{2}$/.test(f.scopeEnd))) errs.push('Dates must be YYYY-MM-DD.');
  const save = useMutation({
    mutationFn: () => adminSaveContentDraft({ data: payload(businessId, kind, f, item?.contentKey) }),
    onSuccess: async () => { toast.success('Saved as draft'); await qc.invalidateQueries(); onClose(); },
    onError: e => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <form className="space-y-3" onSubmit={e => { e.preventDefault(); if (!errs.length) save.mutate(); }}>
          <DialogHeader>
            <DialogTitle>{kind === 'note' ? 'Note / recommendation' : kind === 'target' ? 'Target' : 'Meta-reported reach & frequency'}</DialogTitle>
            <DialogDescription>{kind === 'reach_summary' ? 'Enter the unique reach and frequency Meta reports for this exact campaign scope and date range. Clients only see period reach when it matches exactly.' : 'Saved as a draft until published.'}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>Campaign scope</Label>
            <Select value={f.campaignId} onValueChange={set('campaignId')}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">All campaigns</SelectItem>{camps.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {kind === 'note' && (
            <>
              <div className="space-y-1.5"><Label htmlFor="nt">Title</Label><Input id="nt" value={f.title} onChange={e => set('title')(e.target.value)} dir="auto" maxLength={200} /></div>
              <div className="space-y-1.5"><Label htmlFor="nb">Text (shown in the language you write it)</Label><Textarea id="nb" value={f.body} onChange={e => set('body')(e.target.value)} rows={6} dir="auto" maxLength={8000} /></div>
            </>
          )}
          {kind === 'target' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Metric</Label>
                <Select value={f.metric} onValueChange={set('metric')}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{TARGET_METRICS.map(k => <SelectItem key={k} value={k}>{t(`m_${k}` as DictKey)}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5"><Label htmlFor="tv">Target value {METRICS[f.metric as MetricKey]?.kind === 'percent' ? '(%)' : ''}</Label><Input id="tv" inputMode="decimal" value={f.value} onChange={e => set('value')(e.target.value)} /></div>
            </div>
          )}
          {kind === 'reach_summary' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor="rr">Reach (unique accounts)</Label><Input id="rr" inputMode="numeric" value={f.value} onChange={e => set('value')(e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="rf">Frequency (optional)</Label><Input id="rf" inputMode="decimal" value={f.value2} onChange={e => set('value2')(e.target.value)} /></div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="ss">{kind === 'reach_summary' ? 'Range start' : 'Applies from (optional)'}</Label><Input id="ss" type="date" value={f.scopeStart} onChange={e => set('scopeStart')(e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="se">{kind === 'reach_summary' ? 'Range end' : 'Applies to (optional)'}</Label><Input id="se" type="date" value={f.scopeEnd} onChange={e => set('scopeEnd')(e.target.value)} /></div>
          </div>
          {errs.map(e => <p key={e} className="text-xs text-destructive">{e}</p>)}
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={save.isPending || !!errs.length}>{save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Save draft</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
