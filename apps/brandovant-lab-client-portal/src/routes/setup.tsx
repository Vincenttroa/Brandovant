import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Loader2, ShieldAlert } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { PublicShell } from '../components/PublicShell';
import { PasswordInput } from '../components/PasswordInput';
import { getSetupStatus, setupFirstAdmin } from '../lib/auth.functions';

export const Route = createFileRoute('/setup')({ ssr: 'data-only', component: SetupPage });

/** Owner-only: creates the first admin. Requires the ZITE_SETUP_KEY secret and only works while no admin exists. */
function SetupPage() {
  const status = useQuery({ queryKey: ['setupStatus'], queryFn: () => getSetupStatus() });
  return (
    <PublicShell title="Owner setup">
      {status.isLoading ? (
        <Loader2 className="h-5 w-5 animate-spin" />
      ) : !status.data?.needsSetup ? (
        <p className="text-muted-foreground">Setup is complete. An admin account already exists, so this page is disabled.</p>
      ) : !status.data.keyConfigured ? (
        <p className="text-muted-foreground">The setup key secret (ZITE_SETUP_KEY) is not configured. Add it in the app's Secrets first.</p>
      ) : (
        <SetupForm />
      )}
    </PublicShell>
  );
}

function SetupForm() {
  const navigate = useNavigate();
  const [f, setF] = useState({ setupKey: '', username: '', displayName: '', password: '', confirm: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (f.password !== f.confirm) return setError('Passwords do not match.');
    setBusy(true);
    try {
      await setupFirstAdmin({ data: { setupKey: f.setupKey, username: f.username, displayName: f.displayName, password: f.password } });
      await navigate({ to: '/admin', replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup failed.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="panel max-w-lg space-y-4 p-6">
      <div className="flex gap-3 rounded-md bg-muted p-3 text-sm">
        <ShieldAlert className="h-5 w-5 shrink-0 text-warning" />
        <p>Enter the setup key you stored as a secret, then choose the first admin's username and password. This page stops working once an admin exists.</p>
      </div>
      <Field label="Setup key"><PasswordInput value={f.setupKey} onChange={set('setupKey')} autoComplete="off" required /></Field>
      <Field label="Admin username"><Input dir="ltr" value={f.username} onChange={set('username')} autoComplete="username" required /></Field>
      <Field label="Display name"><Input value={f.displayName} onChange={set('displayName')} required /></Field>
      <Field label="Password (at least 10 characters)"><PasswordInput value={f.password} onChange={set('password')} autoComplete="new-password" required /></Field>
      <Field label="Confirm password"><PasswordInput value={f.confirm} onChange={set('confirm')} autoComplete="new-password" required /></Field>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Create admin</Button>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>;
}
