import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import { Loader2, Rocket, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Checkbox } from '@project/components/ui/checkbox';
import { Badge } from '@project/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@project/components/ui/table';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@project/components/ui/alert-dialog';
import { PageHeader } from '../../components/AppShell';
import { BusinessSelect, campaignsQuery, EmptyHint } from '../../components/admin/shared';
import { ContentEditor } from '../../components/admin/ContentEditor';
import { adminDiscardDraft, adminPendingChanges, adminPublications, adminPublish } from '../../lib/admin-data.functions';
import { BASE_FIELDS } from '../../lib/metrics';
import { fmtDateTime } from '../../lib/format';
import { useI18n, type DictKey } from '../../i18n';

export const Route = createFileRoute('/admin/publishing')({
  validateSearch: z.object({ b: z.string().optional() }),
  component: Publishing,
});

function Publishing() {
  const { b } = Route.useSearch();
  const [businessId, setBusinessId] = useState(b ?? '');
  return (
    <div className="space-y-4">
      <PageHeader title="Drafts and Publishing" description="Review drafts, then publish a selected batch as one revision. Clients switch to the new revision all at once." />
      <BusinessSelect value={businessId} onChange={setBusinessId} />
      {!businessId ? <EmptyHint>Select a client business.</EmptyHint> : (
        <Tabs defaultValue="review">
          <TabsList className="h-auto flex-wrap"><TabsTrigger value="review">Review & publish</TabsTrigger><TabsTrigger value="content">Notes, targets & reach</TabsTrigger><TabsTrigger value="history">Publication history</TabsTrigger></TabsList>
          <TabsContent value="review"><Review businessId={businessId} /></TabsContent>
          <TabsContent value="content"><ContentEditor businessId={businessId} /></TabsContent>
          <TabsContent value="history"><PubHistory businessId={businessId} /></TabsContent>
        </Tabs>
      )}
    </div>
  );
}

function Review({ businessId }: { businessId: string }) {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['drafts', businessId], queryFn: () => adminPendingChanges({ data: { businessId } }) });
  const camps = useQuery(campaignsQuery(businessId));
  const campName = (id: string | null) => (id ? camps.data?.find(c => c.id === id)?.name ?? '—' : 'All campaigns');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [label, setLabel] = useState('');
  const [confirm, setConfirm] = useState(false);
  useEffect(() => setSel(new Set([...(q.data?.daily ?? []).map(d => d.id), ...(q.data?.content ?? []).map(c => c.id)])), [q.data]);
  const toggle = (id: string) => setSel(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const publish = useMutation({
    mutationFn: () => adminPublish({ data: { businessId, label, dailyIds: (q.data?.daily ?? []).filter(d => sel.has(d.id)).map(d => d.id), contentIds: (q.data?.content ?? []).filter(c => sel.has(c.id)).map(c => c.id) } }),
    onSuccess: async r => { toast.success(`Published revision ${r.revision}`); setLabel(''); await qc.invalidateQueries(); },
    onError: e => toast.error(e.message),
  });
  const discard = useMutation({
    mutationFn: (v: { id: string; kind: 'daily' | 'content' }) => adminDiscardDraft({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['drafts'] }),
    onError: e => toast.error(e.message),
  });
  const issues = useMemo(() => (q.data?.daily ?? []).filter(d => d.values.spend == null || d.values.impressions == null).length, [q.data]);
  if (q.isLoading) return <p className="p-4 text-sm text-muted-foreground">Loading…</p>;
  const d = q.data!;
  if (!d.daily.length && !d.content.length) return <EmptyHint>No drafts waiting. Current revision: {d.pointer}{d.lastPublishedAt && ` · last published ${fmtDateTime(d.lastPublishedAt, locale, 'Asia/Manila')}`}</EmptyHint>;
  return (
    <div className="space-y-4">
      <div className="panel flex flex-wrap items-end gap-3 p-4">
        <div className="flex-1 space-y-1">
          <p className="text-sm font-semibold">{sel.size} selected · will become revision {d.pointer + 1}</p>
          {issues > 0 && <p className="text-xs text-warning">⚠ {issues} daily draft(s) have no spend or impressions — check completeness before publishing.</p>}
          <Input value={label} onChange={e => setLabel(e.target.value)} placeholder="Optional label, e.g. January week 4 results" maxLength={200} className="max-w-md" />
        </div>
        <Button onClick={() => setConfirm(true)} disabled={!sel.size || publish.isPending}>{publish.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}Publish selected</Button>
      </div>
      {d.daily.length > 0 && (
        <div className="panel overflow-x-auto p-2">
          <Table>
            <TableHeader><TableRow><TableHead className="w-8" /><TableHead>Campaign</TableHead><TableHead>Date</TableHead><TableHead>Type</TableHead><TableHead>Changes (published → draft)</TableHead><TableHead>Source</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {d.daily.map(r => {
                const changed = BASE_FIELDS.filter(f => (r.current?.values[f] ?? null) !== (r.values[f] ?? null));
                return (
                  <TableRow key={r.id}>
                    <TableCell><Checkbox checked={sel.has(r.id)} onCheckedChange={() => toggle(r.id)} aria-label="Select" /></TableCell>
                    <TableCell dir="auto">{campName(r.campaignId)}</TableCell>
                    <TableCell className="num whitespace-nowrap">{r.date}</TableCell>
                    <TableCell>{r.current ? <Badge variant="secondary">Revision</Badge> : <Badge>New</Badge>}</TableCell>
                    <TableCell className="text-xs">
                      {changed.map(f => <span key={f} className="me-2 inline-block">{t(`m_${f}` as DictKey)}: <span className="text-muted-foreground">{r.current?.values[f] ?? '∅'}</span> → <b>{r.values[f] ?? '∅'}</b></span>)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{r.source} · {r.editedBy}</TableCell>
                    <TableCell><Button size="icon" variant="ghost" aria-label="Discard draft" onClick={() => discard.mutate({ id: r.id, kind: 'daily' })}><Trash2 className="h-4 w-4" /></Button></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      {d.content.length > 0 && (
        <div className="panel overflow-x-auto p-2">
          <Table>
            <TableHeader><TableRow><TableHead className="w-8" /><TableHead>Kind</TableHead><TableHead>Scope</TableHead><TableHead>Content</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {d.content.map(c => (
                <TableRow key={c.id}>
                  <TableCell><Checkbox checked={sel.has(c.id)} onCheckedChange={() => toggle(c.id)} aria-label="Select" /></TableCell>
                  <TableCell><Badge variant="outline">{c.kind === 'reach_summary' ? 'Reach summary' : c.kind}</Badge>{c.withdrawn && <Badge variant="destructive" className="ms-1">Withdraw</Badge>}</TableCell>
                  <TableCell className="text-xs" dir="auto">{campName(c.campaignId)}{c.scopeStart && ` · ${c.scopeStart} → ${c.scopeEnd}`}</TableCell>
                  <TableCell className="max-w-md text-xs" dir="auto">{c.kind === 'note' ? <><b>{c.title}</b> {c.body.slice(0, 160)}</> : c.kind === 'target' ? `${t(`m_${c.metric}` as DictKey)} = ${c.value}` : `Reach ${c.value ?? '—'} · Frequency ${c.value2 ?? '—'}`}{c.current && <span className="block text-muted-foreground">Replaces the published version</span>}</TableCell>
                  <TableCell><Button size="icon" variant="ghost" aria-label="Discard draft" onClick={() => discard.mutate({ id: c.id, kind: 'content' })}><Trash2 className="h-4 w-4" /></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Publish {sel.size} item(s)?</AlertDialogTitle>
            <AlertDialogDescription>The client will see this batch as revision {d.pointer + 1}. Previous versions are kept in history.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => publish.mutate()}>Publish</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function PubHistory({ businessId }: { businessId: string }) {
  const { locale } = useI18n();
  const q = useQuery({ queryKey: ['publications', businessId], queryFn: () => adminPublications({ data: { businessId } }) });
  if (!q.data?.length) return <EmptyHint>Nothing published yet.</EmptyHint>;
  return (
    <div className="panel overflow-x-auto p-2">
      <Table>
        <TableHeader><TableRow><TableHead>Revision</TableHead><TableHead>Label</TableHead><TableHead>Items</TableHead><TableHead>Published by</TableHead><TableHead>When</TableHead></TableRow></TableHeader>
        <TableBody>{q.data.map(p => <TableRow key={p.id}><TableCell className="num">{p.revision}</TableCell><TableCell>{p.label}</TableCell><TableCell className="num">{p.recordCount}</TableCell><TableCell>{p.publishedBy}</TableCell><TableCell className="text-xs">{fmtDateTime(p.publishedAt, locale, 'Asia/Manila')}</TableCell></TableRow>)}</TableBody>
      </Table>
    </div>
  );
}
