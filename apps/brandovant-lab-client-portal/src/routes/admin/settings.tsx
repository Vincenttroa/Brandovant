import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Loader2, Power, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Textarea } from '@project/components/ui/textarea';
import { Badge } from '@project/components/ui/badge';
import { PageHeader } from '../../components/AppShell';
import { NewPasswordField } from '../../components/admin/NewPasswordField';
import { PasswordInput } from '../../components/PasswordInput';
import { adminSaveSettings, getPublicSettings, SETTING_KEYS, type SettingKey } from '../../lib/admin-misc.functions';
import { adminCreateAdminAccount, adminListAdmins, adminSetAccountActive } from '../../lib/admin-accounts.functions';
import { changeOwnPassword } from '../../lib/auth.functions';
import { reloadSignIn } from '../../lib/session';
import { LoadFailure } from '../../components/LoadState';

export const Route = createFileRoute('/admin/settings')({ component: Settings });

const LABELS: Record<SettingKey, [string, string]> = {
  supportContactName: ['Support contact name', 'Shown on login help. e.g. "Your Brandovant Lab account manager"'],
  supportContactDetails: ['Support contact details', 'How clients reach the person who issued their credentials (phone, office hours…).'],
  organizationDetails: ['Organization details', 'Legal name, address or registration details — only what you want published. Nothing is invented if left blank.'],
  policyContact: ['Privacy / policy contact', 'Who to contact about privacy questions or data requests.'],
  termsAdditional: ['Additional terms', 'Appended to the built-in Terms and Conditions.'],
  privacyAdditional: ['Additional privacy information', 'Appended to the built-in Privacy Policy (e.g. retention periods you commit to).'],
  loginHelpAdditional: ['Additional login help', 'Extra instructions on the login help page.'],
  welcomeMessage: ['Login page welcome message (optional)', 'Replaces the default translated welcome text — written in one language only.'],
};

function Settings() {
  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Organization details, policy content and admin logins." />
      <OrgSettings />
      <div className="grid gap-6 xl:grid-cols-2">
        <Admins />
        <OwnPassword />
      </div>
    </div>
  );
}

function OrgSettings() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['settings'], queryFn: () => getPublicSettings() });
  const [f, setF] = useState<Record<SettingKey, string> | null>(null);
  useEffect(() => { if (q.data && !f) setF(q.data); }, [q.data, f]);
  const save = useMutation({
    mutationFn: () => adminSaveSettings({ data: f! }),
    onSuccess: () => { toast.success('Settings saved'); return qc.invalidateQueries({ queryKey: ['settings'] }); },
    onError: e => toast.error(e.message),
  });
  if (q.isError) return <LoadFailure onRetry={() => { void q.refetch(); }} />;
  if (!f) return <p className="text-sm text-muted-foreground">Loading…</p>;
  return (
    <form className="panel space-y-4 p-4" onSubmit={e => { e.preventDefault(); save.mutate(); }}>
      <h2 className="font-semibold">Organization and policy details</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {SETTING_KEYS.map(k => (
          <div key={k} className="space-y-1.5">
            <Label htmlFor={k}>{LABELS[k][0]}</Label>
            <Textarea id={k} rows={3} value={f[k]} onChange={e => setF(p => ({ ...p!, [k]: e.target.value }))} dir="auto" maxLength={6000} />
            <p className="text-[11px] text-muted-foreground">{LABELS[k][1]}</p>
          </div>
        ))}
      </div>
      <Button type="submit" disabled={save.isPending}>{save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Save settings</Button>
    </form>
  );
}

function Admins() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admins'], queryFn: () => adminListAdmins() });
  const [f, setF] = useState({ username: '', displayName: '', password: '' });
  const create = useMutation({
    mutationFn: () => adminCreateAdminAccount({ data: f }),
    onSuccess: () => { toast.success('Admin login created'); setF({ username: '', displayName: '', password: '' }); return qc.invalidateQueries({ queryKey: ['admins'] }); },
    onError: e => toast.error(e.message),
  });
  const toggle = useMutation({
    mutationFn: (v: { accountId: string; active: boolean }) => adminSetAccountActive({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admins'] }),
    onError: e => toast.error(e.message),
  });
  return (
    <section className="panel space-y-4 p-4">
      <h2 className="font-semibold">Admin logins</h2>
      <ul className="divide-y text-sm">
        {(q.data ?? []).map(a => (
          <li key={a.id} className="flex items-center justify-between gap-2 py-2">
            <div><p className="font-mono" dir="ltr">{a.username}</p><p className="text-xs text-muted-foreground">{a.displayName}</p></div>
            <div className="flex items-center gap-2">
              {a.isMe && <Badge variant="outline">You</Badge>}
              <Badge variant={a.active ? 'default' : 'outline'}>{a.active ? 'Active' : 'Deactivated'}</Badge>
              {!a.isMe && <Button size="icon" variant="ghost" aria-label={a.active ? 'Deactivate' : 'Activate'} onClick={() => toggle.mutate({ accountId: a.id, active: !a.active })}><Power className="h-4 w-4" /></Button>}
            </div>
          </li>
        ))}
      </ul>
      <form className="space-y-2 border-t pt-3" onSubmit={e => { e.preventDefault(); if (f.password.length >= 10) create.mutate(); }}>
        <p className="text-sm font-medium">Add an admin</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="space-y-1"><Label htmlFor="au">Username</Label><Input id="au" value={f.username} onChange={e => setF(p => ({ ...p, username: e.target.value }))} autoComplete="off" dir="ltr" /></div>
          <div className="space-y-1"><Label htmlFor="ad">Display name</Label><Input id="ad" value={f.displayName} onChange={e => setF(p => ({ ...p, displayName: e.target.value }))} /></div>
        </div>
        <Label htmlFor="ap">Password (min. 10 characters)</Label>
        <NewPasswordField id="ap" value={f.password} onChange={password => setF(p => ({ ...p, password }))} />
        <Button type="submit" disabled={create.isPending || f.password.length < 10}>{create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}Create admin</Button>
      </form>
    </section>
  );
}

function OwnPassword() {
  const queries = useQueryClient();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const m = useMutation({
    mutationFn: () => changeOwnPassword({ data: { current, next } }),
    onSuccess: () => { queries.clear(); reloadSignIn(); },
    onError: e => toast.error(e.message),
  });
  return (
    <form className="panel space-y-3 p-4" onSubmit={e => { e.preventDefault(); if (next.length >= 10) m.mutate(); }}>
      <h2 className="font-semibold">Change your password</h2>
      <div className="space-y-1"><Label htmlFor="cp">Current password</Label><PasswordInput id="cp" value={current} onChange={e => setCurrent(e.target.value)} autoComplete="current-password" /></div>
      <div className="space-y-1"><Label htmlFor="np">New password</Label><NewPasswordField id="np" value={next} onChange={setNext} /></div>
      <p className="text-[11px] text-muted-foreground">Changing your password signs out all of your sessions.</p>
      <Button type="submit" disabled={m.isPending || next.length < 10 || !current}>{m.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Change password</Button>
    </form>
  );
}
