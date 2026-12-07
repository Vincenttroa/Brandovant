import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { LifeBuoy, Loader2, LogIn, ShieldCheck, HelpCircle } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { login } from '../lib/auth.functions';
import { sessionQuery } from '../lib/session-query';
import { isEmbedded, saveSessionToken } from '../lib/session';
import { useI18n } from '../i18n';
import { Logo, AccentStripes } from '../components/Logo';
import { LanguageSelect, ThemeToggle } from '../components/PrefControls';
import { PasswordInput } from '../components/PasswordInput';
import { PublicFooter } from '../components/PublicShell';

export const Route = createFileRoute('/')({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.fetchQuery(sessionQuery);
    if (me) throw redirect({ to: me.role === 'Admin' ? '/admin' : '/portal' });
  },
  component: LoginPage,
});

function LoginPage() {
  const { t } = useI18n();
  const [supportOpen, setSupportOpen] = useState(false);
  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-background">
      <BrandBackdrop />
      <header className="sticky top-0 z-40 mx-auto flex w-full items-center justify-end gap-2 border-b bg-background/95 px-4 py-3 backdrop-blur">
        <LanguageSelect compact />
        <ThemeToggle />
      </header>
      <main id="main" className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-4 pb-12 lg:grid-cols-[1.1fr_1fr]">
        <section className="space-y-6">
          <Logo className="h-14 sm:h-16" />
          <div className="flex items-center gap-3">
            <AccentStripes className="h-4" />
            <p className="text-xs font-semibold tracking-[0.35em] text-muted-foreground">{t('tagline')}</p>
          </div>
          <div className="space-y-3">
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{t('appName')}</h1>
            <p className="max-w-xl text-base leading-relaxed text-muted-foreground">{t('loginIntro')}</p>
          </div>
          <div className="panel hidden max-w-xl gap-3 p-4 text-sm lg:flex">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden />
            <div>
              <p className="font-semibold">{t('securityTitle')}</p>
              <p className="text-muted-foreground">{t('securityBody')}</p>
            </div>
          </div>
        </section>
        <section className="panel relative overflow-hidden p-6 sm:p-8">
          <div aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-foreground via-muted-foreground/40 to-brand" />
          <h2 className="text-2xl font-bold">{t('welcome')}</h2>
          <p className="mb-6 mt-1 text-sm text-muted-foreground">{t('noSignup')}</p>
          <LoginForm />
          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            <Button variant="outline" asChild>
              <Link to="/help"><HelpCircle className="h-4 w-4" /> {t('helpCenter')}</Link>
            </Button>
            <Button variant="outline" onClick={() => setSupportOpen(true)}>
              <LifeBuoy className="h-4 w-4" /> {t('contactSupport')}
            </Button>
          </div>
          <p className="mt-4 text-center text-sm">
            <Link to="/login-help" className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">{t('forgotPassword')}</Link>
          </p>
          <div className="mt-6 flex gap-3 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground lg:hidden">
            <ShieldCheck className="h-4 w-4 shrink-0 text-success" aria-hidden />
            <p>{t('securityBody')}</p>
          </div>
        </section>
      </main>
      <div className="relative z-10"><PublicFooter /></div>
      <SupportDialog open={supportOpen} onOpenChange={setSupportOpen} />
    </div>
  );
}

function LoginForm() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const queries = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<{ username: string; password: string }>();
  const onSubmit = handleSubmit(async values => {
    setError(null);
    try {
      saveSessionToken(null);
      const res = await login({ data: { ...values, headerSession: isEmbedded() } });
      queries.clear();
      saveSessionToken(res.sessionToken ?? null);
      const me = await queries.fetchQuery(sessionQuery);
      if (!me) {
        saveSessionToken(null);
        throw new Error('The sign-in session could not be restored.');
      }
      await navigate({ to: me.role === 'Admin' ? '/admin' : '/portal', replace: true });
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      setError(/session/i.test(msg) ? 'Your browser could not keep you signed in. Open this portal in a separate tab and try again.' : /many|wait/i.test(msg) ? t('loginLocked') : /incorrect|active/i.test(msg) ? t('loginInvalid') : t('loginError'));
    }
  });
  const errs = formState.errors;
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="username">{t('username')}</Label>
        <Input
          id="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          dir="ltr"
          aria-invalid={!!errs.username}
          aria-describedby={errs.username ? 'username-err' : undefined}
          {...register('username', { required: true })}
        />
        {errs.username && <p id="username-err" className="text-sm text-destructive">{t('usernameRequired')}</p>}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="password">{t('password')}</Label>
        <PasswordInput
          id="password"
          autoComplete="current-password"
          aria-invalid={!!errs.password}
          aria-describedby={errs.password ? 'password-err' : undefined}
          {...register('password', { required: true })}
        />
        {errs.password && <p id="password-err" className="text-sm text-destructive">{t('passwordRequired')}</p>}
      </div>
      {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      <Button type="submit" className="h-11 w-full text-base" disabled={formState.isSubmitting}>
        {formState.isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4 rtl:rotate-180" />}
        {formState.isSubmitting ? t('signingIn') : t('signIn')}
      </Button>
    </form>
  );
}

function SupportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useI18n();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('contactSupportTitle')}</DialogTitle>
          <DialogDescription>{t('contactSupportBody')}</DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">{t('help_login_b')}</p>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" asChild><Link to="/help">{t('helpCenter')}</Link></Button>
          <Button asChild><Link to="/login-help">{t('loginHelp')}</Link></Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function BrandBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 bg-diagonal">
      <div className="animate-drift absolute -end-24 top-24 h-[2px] w-[620px] bg-brand/70 shadow-[0_0_24px_hsl(var(--brand)/0.5)]" />
      <div className="animate-drift absolute -end-10 top-48 h-px w-[520px] bg-foreground/20 [animation-delay:-4s]" />
      <div className="animate-drift absolute -start-32 bottom-24 h-px w-[540px] bg-foreground/15 [animation-delay:-8s]" />
      <div className="absolute -bottom-40 -end-40 h-96 w-96 rounded-full bg-brand/10 blur-3xl" />
    </div>
  );
}
