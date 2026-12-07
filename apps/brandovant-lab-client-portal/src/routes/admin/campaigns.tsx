import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Archive, Loader2, Pencil, Plus, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Badge } from '@project/components/ui/badge';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@project/components/ui/table';
import { PageHeader } from '../../components/AppShell';
import { BusinessSelect, campaignsQuery, EmptyHint } from '../../components/admin/shared';
import { adminSaveCampaign, adminSetCampaignStatus } from '../../lib/admin-accounts.functions';
import { BASE_FIELDS } from '../../lib/metrics';
import { useI18n, type DictKey } from '../../i18n';

export const Route = createFileRoute('/admin/campaigns')({ component: Campaigns });

type Camp = Awaited<ReturnType<ReturnType<typeof campaignsQuery>['queryFn']>>[number];
const OUTCOMES = ['sales', 'leads', 'messages', 'awareness', 'traffic', 'engagement'] as const;
const OBJECTIVES = ['OUTCOME_SALES', 'OUTCOME_LEADS', 'OUTCOME_ENGAGEMENT', 'OUTCOME_AWARENESS', 'OUTCOME_TRAFFIC', 'OUTCOME_APP_PROMOTION'];

function Campaigns() {
  const { t } = useI18n();
  const [businessId, setBusinessId] = useState('');
  const [editing, setEditing] = useState<Camp | 'new' | null>(null);
  const q = useQuery({ ...campaignsQuery(businessId), enabled: !!businessId });
  const qc = useQueryClient();
  const status = useMutation({
    mutationFn: (v: { id: string; status: 'Active' | 'Archived' }) => adminSetCampaignStatus({ data: v }),
    onSuccess: () => { toast.success('Campaign updated'); return qc.invalidateQueries({ queryKey: ['campaigns'] }); },
    onError: e => toast.error(e.message),
  });
  return (
    <div className="space-y-4">
      <PageHeader title="Campaigns" description="Meta Ads (Facebook & Instagram) campaign definitions. Archiving keeps all reporting history." actions={businessId && <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" />Add campaign</Button>} />
      <BusinessSelect value={businessId} onChange={setBusinessId} />
      {!businessId ? <EmptyHint>Select a client business to manage its campaigns.</EmptyHint> : q.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : !q.data?.length ? <EmptyHint>No campaigns yet.</EmptyHint> : (
        <div className="panel overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Campaign</TableHead><TableHead>Meta campaign ID</TableHead><TableHead>Meta objective</TableHead><TableHead>Reporting outcome</TableHead><TableHead>Primary result</TableHead><TableHead>Attribution</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {q.data.map(c => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium" dir="auto">{c.name}<div className="text-xs text-muted-foreground">{c.platform}</div></TableCell>
                  <TableCell className="font-mono text-xs" dir="ltr">{c.metaCampaignId || '—'}</TableCell>
                  <TableCell className="text-xs">{c.metaObjective || '—'}</TableCell>
                  <TableCell>{t(`out_${c.outcomeCategory}` as DictKey)}</TableCell>
                  <TableCell className="text-xs">{c.primaryResultMetric ? t(`m_${c.primaryResultMetric}` as DictKey) : '—'}</TableCell>
                  <TableCell className="text-xs">{c.attributionSetting || '—'}</TableCell>
                  <TableCell><Badge variant={c.status === 'Archived' ? 'outline' : 'default'}>{c.status}</Badge></TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Button size="icon" variant="ghost" aria-label="Edit" onClick={() => setEditing(c)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" aria-label={c.status === 'Archived' ? 'Reactivate' : 'Archive'} onClick={() => status.mutate({ id: c.id, status: c.status === 'Archived' ? 'Active' : 'Archived' })}>
                      {c.status === 'Archived' ? <RotateCcw className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {editing && <CampaignDialog businessId={businessId} camp={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

export function CampaignDialog({ businessId, camp, onClose, onSaved }: { businessId: string; camp: Camp | null; onClose: () => void; onSaved?: (id: string) => void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [f, setF] = useState({
    name: camp?.name ?? '',
    metaCampaignId: camp?.metaCampaignId ?? '',
    platform: (camp?.platform ?? 'Facebook & Instagram') as 'Facebook' | 'Instagram' | 'Facebook & Instagram',
    metaObjective: camp?.metaObjective ?? 'OUTCOME_SALES',
    outcomeCategory: (camp?.outcomeCategory ?? 'sales') as (typeof OUTCOMES)[number],
    primaryResultMetric: camp?.primaryResultMetric ?? 'purchases',
    attributionSetting: camp?.attributionSetting ?? '',
  });
  const save = useMutation({
    mutationFn: () => adminSaveCampaign({ data: { id: camp?.id, businessId, ...f } }),
    onSuccess: async (res: unknown) => {
      toast.success('Campaign saved');
      await qc.invalidateQueries({ queryKey: ['campaigns'] });
      const id = (res as { id?: string } | undefined)?.id ?? camp?.id;
      if (id) onSaved?.(id);
      onClose();
    },
    onError: e => toast.error(e.message),
  });
  const idOk = /^\d*$/.test(f.metaCampaignId);
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <form className="space-y-3" onSubmit={e => { e.preventDefault(); if (f.name.trim() && idOk) save.mutate(); }}>
          <DialogHeader><DialogTitle>{camp ? 'Edit campaign' : 'Add campaign'}</DialogTitle></DialogHeader>
          <div className="space-y-1.5"><Label htmlFor="cn">Campaign name</Label><Input id="cn" value={f.name} onChange={e => setF(p => ({ ...p, name: e.target.value }))} dir="auto" required /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cid">Meta campaign ID (digits, stored as text)</Label>
              <Input id="cid" value={f.metaCampaignId} onChange={e => setF(p => ({ ...p, metaCampaignId: e.target.value.trim() }))} inputMode="numeric" className="font-mono" dir="ltr" />
              {!idOk && <p className="text-xs text-destructive">Digits only.</p>}
            </div>
            <Pick label="Placement" value={f.platform} onChange={v => setF(p => ({ ...p, platform: v as typeof f.platform }))} options={['Facebook & Instagram', 'Facebook', 'Instagram'].map(x => [x, x])} />
            <Pick label="Actual Meta objective" value={f.metaObjective} onChange={v => setF(p => ({ ...p, metaObjective: v }))} options={OBJECTIVES.map(x => [x, x])} />
            <Pick label="Reporting outcome category" value={f.outcomeCategory} onChange={v => setF(p => ({ ...p, outcomeCategory: v as typeof f.outcomeCategory }))} options={OUTCOMES.map(o => [o, t(`out_${o}` as DictKey)])} />
            <Pick label="Primary result metric" value={f.primaryResultMetric} onChange={v => setF(p => ({ ...p, primaryResultMetric: v }))} options={BASE_FIELDS.filter(x => x !== 'spend').map(x => [x, t(`m_${x}` as DictKey)])} />
            <div className="space-y-1.5"><Label htmlFor="ca">Attribution setting</Label><Input id="ca" value={f.attributionSetting} onChange={e => setF(p => ({ ...p, attributionSetting: e.target.value }))} placeholder="7-day click, 1-day view" /></div>
          </div>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={save.isPending}>{save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: string[][] }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent>{options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );
}
