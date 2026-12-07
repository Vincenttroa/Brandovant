import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Archive, KeyRound, Loader2, Pencil, Plus, Power, RotateCcw, Search, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Textarea } from '@project/components/ui/textarea';
import { Badge } from '@project/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@project/components/ui/alert-dialog';
import { PageHeader } from '../../components/AppShell';
import { businessesQuery, EmptyHint } from '../../components/admin/shared';
import { NewPasswordField } from '../../components/admin/NewPasswordField';
import { adminCreateClientAccount, adminResetPassword, adminSaveBusiness, adminSetAccountActive, adminSetBusinessStatus } from '../../lib/admin-accounts.functions';
import { fmtDateTime } from '../../lib/format';
import { useI18n } from '../../i18n';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { currencyLabel, reportingCurrencies, reportingTimezones } from '../../lib/reporting-options';

export const Route = createFileRoute('/admin/clients')({ component: Clients });

type Biz = Awaited<ReturnType<typeof businessesQuery.queryFn>>[number];

function useInvalidate() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: ['businesses'] }), qc.invalidateQueries({ queryKey: ['admin'] })]);
}

function Clients() {
  const q = useQuery(businessesQuery);
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<Biz | 'new' | null>(null);
  const [account, setAccount] = useState<{ biz: Biz; mode: 'create' | 'reset' } | null>(null);
  const list = (q.data ?? []).filter(b => (showArchived || b.status !== 'Archived') && b.name.toLowerCase().includes(search.toLowerCase()));
  return (
    <div className="space-y-4">
      <PageHeader title="Clients and Accounts" description="Each client business has exactly one shared username/password login." actions={<Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" />Add client</Button>} />
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search clients" className="ps-9" aria-label="Search clients" />
        </div>
        <Button variant="outline" size="sm" onClick={() => setShowArchived(s => !s)}>{showArchived ? 'Hide archived' : 'Show archived'}</Button>
      </div>
      {q.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : !list.length ? <EmptyHint>No clients match.</EmptyHint> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {list.map(b => <ClientCard key={b.id} b={b} onEdit={() => setEditing(b)} onAccount={mode => setAccount({ biz: b, mode })} />)}
        </div>
      )}
      {editing && <BusinessDialog biz={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {account && <AccountDialog biz={account.biz} mode={account.mode} onClose={() => setAccount(null)} />}
    </div>
  );
}

function ClientCard({ b, onEdit, onAccount }: { b: Biz; onEdit: () => void; onAccount: (m: 'create' | 'reset') => void }) {
  const { locale } = useI18n();
  const invalidate = useInvalidate();
  const [confirm, setConfirm] = useState<null | 'archive' | 'deactivate'>(null);
  const status = useMutation({
    mutationFn: (s: 'Active' | 'Archived') => adminSetBusinessStatus({ data: { id: b.id, status: s } }),
    onSuccess: () => { toast.success('Client updated'); return invalidate(); },
    onError: e => toast.error(e.message),
  });
  const active = useMutation({
    mutationFn: (v: boolean) => adminSetAccountActive({ data: { accountId: b.account!.id, active: v } }),
    onSuccess: () => { toast.success('Login updated'); return invalidate(); },
    onError: e => toast.error(e.message),
  });
  return (
    <div className="panel min-w-0 w-full space-y-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="break-words font-semibold" dir="auto">{b.name}</h2>
          <p className="break-words text-xs text-muted-foreground">{b.currency} · {b.timezone} · {b.campaignCount} campaign(s) · revision {b.publishedRevision}</p>
        </div>
        <Badge variant={b.status === 'Archived' ? 'outline' : 'default'}>{b.status}</Badge>
      </div>
      <div className="rounded-lg border bg-muted/40 p-3 text-sm">
        {b.account ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-sm" dir="ltr">{b.account.username}</p>
              <p className="text-xs text-muted-foreground">{b.account.active ? 'Active' : 'Deactivated'} · last sign-in {b.account.lastLoginAt ? fmtDateTime(b.account.lastLoginAt, locale, b.timezone) : 'never'}</p>
            </div>
            <div className="flex max-w-full flex-wrap gap-1.5">
              <Button size="sm" variant="outline" onClick={() => onAccount('reset')}><KeyRound className="h-4 w-4" />Reset password</Button>
              <Button size="sm" variant="outline" disabled={active.isPending} onClick={() => (b.account!.active ? setConfirm('deactivate') : active.mutate(true))}>
                <Power className="h-4 w-4" />{b.account.active ? 'Deactivate' : 'Activate'}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <p className="text-muted-foreground">No login yet.</p>
            <Button size="sm" onClick={() => onAccount('create')}><UserPlus className="h-4 w-4" />Create login</Button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" variant="ghost" onClick={onEdit}><Pencil className="h-4 w-4" />Edit details</Button>
        {b.status === 'Archived' ? (
          <Button size="sm" variant="ghost" onClick={() => status.mutate('Active')}><RotateCcw className="h-4 w-4" />Reactivate</Button>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => setConfirm('archive')}><Archive className="h-4 w-4" />Archive</Button>
        )}
      </div>
      <AlertDialog open={!!confirm} onOpenChange={o => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === 'archive' ? `Archive ${b.name}?` : 'Deactivate this login?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === 'archive' ? 'The client login stops working immediately. All reporting history is kept and the client can be reactivated later.' : 'The client is signed out everywhere immediately and cannot sign in until reactivated.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => (confirm === 'archive' ? status.mutate('Archived') : active.mutate(false))}>Confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function BusinessDialog({ biz, onClose }: { biz: Biz | null; onClose: () => void }) {
  const invalidate = useInvalidate();
  const [f, setF] = useState({ name: biz?.name ?? '', currency: biz?.currency ?? 'PHP', timezone: biz?.timezone ?? 'Asia/Manila', attributionNote: biz?.attributionNote ?? '', internalNotes: biz?.internalNotes ?? '' });
  const save = useMutation({
    mutationFn: () => adminSaveBusiness({ data: { id: biz?.id, ...f, currency: f.currency.toUpperCase() } }),
    onSuccess: async () => { toast.success('Saved'); await invalidate(); onClose(); },
    onError: e => toast.error(e.message),
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF(p => ({ ...p, [k]: e.target.value }));
  const currencyOk = /^[A-Za-z]{3}$/.test(f.currency);
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto">
        <form onSubmit={e => { e.preventDefault(); if (f.name.trim() && currencyOk) save.mutate(); }} className="space-y-3">
          <DialogHeader><DialogTitle>{biz ? 'Edit client business' : 'Add client business'}</DialogTitle></DialogHeader>
          <div className="space-y-1.5"><Label htmlFor="bn">Business name</Label><Input id="bn" value={f.name} onChange={set('name')} dir="auto" required /></div>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="bc">Reporting currency (ISO code)</Label>
              <Select value={f.currency} onValueChange={currency => setF(p => ({ ...p, currency }))}>
                <SelectTrigger id="bc" className="w-full min-w-0" aria-label="Reporting currency"><SelectValue /></SelectTrigger>
                <SelectContent className="max-h-64">{reportingCurrencies(f.currency).map(code => <SelectItem key={code} value={code}>{currencyLabel(code)}</SelectItem>)}</SelectContent>
              </Select>
              {!currencyOk && <p className="text-xs text-destructive">Use a 3-letter code such as PHP or USD.</p>}
              {biz && biz.publishedRevision > 0 && <p className="text-[11px] text-muted-foreground">Changing the currency relabels amounts — it does not convert them.</p>}
            </div>
            <div className="min-w-0 space-y-1.5"><Label htmlFor="bt">Reporting timezone</Label>
              <Select value={f.timezone} onValueChange={timezone => setF(p => ({ ...p, timezone }))}>
                <SelectTrigger id="bt" className="w-full min-w-0" aria-label="Reporting timezone"><SelectValue /></SelectTrigger>
                <SelectContent className="max-h-64">{reportingTimezones(f.timezone).map(zone => <SelectItem key={zone} value={zone}>{zone.replace(/_/g, ' ')}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="ba">Attribution note (shown to the client)</Label><Textarea id="ba" value={f.attributionNote} onChange={set('attributionNote')} rows={2} dir="auto" placeholder="e.g. 7-day click, 1-day view attribution as reported by Meta Ads Manager" /></div>
          <div className="space-y-1.5"><Label htmlFor="bi">Internal notes (admin only)</Label><Textarea id="bi" value={f.internalNotes} onChange={set('internalNotes')} rows={2} dir="auto" /></div>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={save.isPending}>{save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AccountDialog({ biz, mode, onClose }: { biz: Biz; mode: 'create' | 'reset'; onClose: () => void }) {
  const invalidate = useInvalidate();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState(biz.name);
  const [password, setPassword] = useState('');
  const save = useMutation({
    mutationFn: async (): Promise<void> => {
      await (mode === 'create'
        ? adminCreateClientAccount({ data: { businessId: biz.id, username, displayName, password } })
        : adminResetPassword({ data: { accountId: biz.account!.id, password } }));
    },
    onSuccess: async () => {
      toast.success(mode === 'create' ? 'Login created. Share the credentials with the client securely.' : 'Password reset. Existing sessions were signed out.');
      setPassword('');
      await invalidate();
      onClose();
    },
    onError: e => toast.error(e.message),
  });
  const pwOk = password.length >= 10;
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-md">
        <form onSubmit={e => { e.preventDefault(); if (pwOk) save.mutate(); }} className="space-y-3">
          <DialogHeader>
            <DialogTitle>{mode === 'create' ? 'Create client login' : 'Reset password'}</DialogTitle>
            <DialogDescription dir="auto">{biz.name}{mode === 'reset' && ` — ${biz.account?.username}`}</DialogDescription>
          </DialogHeader>
          {mode === 'create' && (
            <>
              <div className="space-y-1.5"><Label htmlFor="un">Username</Label><Input id="un" value={username} onChange={e => setUsername(e.target.value)} autoComplete="off" dir="ltr" placeholder="e.g. acme.store" /><p className="text-[11px] text-muted-foreground">3–40 characters: letters, numbers, dot, dash, underscore.</p></div>
              <div className="space-y-1.5"><Label htmlFor="dn">Display name</Label><Input id="dn" value={displayName} onChange={e => setDisplayName(e.target.value)} dir="auto" /></div>
            </>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="pw">{mode === 'create' ? 'Password' : 'New password'}</Label>
            <NewPasswordField id="pw" value={password} onChange={setPassword} />
            <p className={`text-[11px] ${password && !pwOk ? 'text-destructive' : 'text-muted-foreground'}`}>At least 10 characters. Passwords are stored only as salted hashes and can never be viewed again — copy it now if you generated one.</p>
          </div>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={save.isPending || !pwOk}>{save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}{mode === 'create' ? 'Create login' : 'Reset password'}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
