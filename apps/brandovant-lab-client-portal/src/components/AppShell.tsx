import { Link, useRouterState } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { LogOut, Menu, type LucideIcon } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@project/components/ui/sheet';
import { cn } from '@project/components/lib/utils';
import { Logo } from './Logo';
import { LanguageSelect, ThemeToggle } from './PrefControls';
import { useI18n } from '../i18n';
import { logout } from '../lib/auth.functions';
import { reloadSignIn } from '../lib/session';

export type NavItem = { to: string; label: string; icon: LucideIcon; badge?: number; exact?: boolean };

/** Signs out, drops every cached query, and reloads so no private or simulator state survives in memory. */
export function useSignOut() {
  const qc = useQueryClient();
  return async () => {
    try {
      await logout();
    } finally {
      qc.clear();
      reloadSignIn();
    }
  };
}

export function AppShell({ nav, heading, userLabel, children }: { nav: NavItem[]; heading: string; userLabel: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { t, dir } = useI18n();
  return (
    <div className="min-h-screen min-w-0 w-full bg-background">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-2 focus:top-2 focus:z-50 focus:rounded focus:bg-card focus:p-2">
        {t('skipToContent')}
      </a>
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-64 border-e bg-sidebar lg:flex lg:flex-col">
        <SidebarBody nav={nav} heading={heading} userLabel={userLabel} onNavigate={() => {}} />
      </aside>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side={dir === 'rtl' ? 'right' : 'left'} className="w-72 p-0">
          <SheetTitle className="sr-only">{t('menu')}</SheetTitle>
          <SidebarBody nav={nav} heading={heading} userLabel={userLabel} onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
      <div className="min-w-0 w-full pt-14 lg:ps-64">
        <header className="fixed end-0 start-0 top-0 z-40 flex h-14 min-w-0 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur lg:start-64 sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label={t('menu')}>
            <Menu className="h-5 w-5" />
          </Button>
          <Logo variant="mark" className="h-7 lg:hidden" />
          <div className="ms-auto flex items-center gap-2">
            <LanguageSelect compact />
            <ThemeToggle />
          </div>
        </header>
        <main id="main" className="mx-auto w-full min-w-0 max-w-7xl px-3 py-4 sm:px-6 sm:py-5">{children}</main>
      </div>
    </div>
  );
}

function SidebarBody({ nav, heading, userLabel, onNavigate }: { nav: NavItem[]; heading: string; userLabel: string; onNavigate: () => void }) {
  const { t } = useI18n();
  const path = useRouterState({ select: s => s.location.pathname });
  const signOut = useSignOut();
  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-5 py-5">
        <Logo className="h-9" />
        <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.25em] text-muted-foreground">{heading}</p>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto p-3" aria-label={heading}>
        {nav.map(item => {
          const active = item.exact ? path === item.to : path === item.to || path.startsWith(item.to + '/');
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                active ? 'bg-sidebar-accent text-foreground' : 'text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground',
              )}
            >
              {active && <span aria-hidden className="absolute inset-y-1.5 start-0 w-0.5 rounded bg-brand" />}
              <item.icon className="h-4 w-4 shrink-0" />
              <span className="flex-1 truncate">{item.label}</span>
              {!!item.badge && <span className="rounded-full bg-brand px-1.5 text-[11px] font-semibold text-brand-foreground">{item.badge}</span>}
            </Link>
          );
        })}
      </nav>
      <div className="border-t p-3">
        <p className="truncate px-3 pb-2 text-xs text-muted-foreground" dir="auto">{userLabel}</p>
        <Button variant="ghost" className="w-full justify-start gap-3" onClick={signOut}>
          <LogOut className="h-4 w-4 rtl:rotate-180" /> {t('signOut')}
        </Button>
      </div>
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex min-w-0 flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="break-words text-xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {description && <div className="mt-1 break-words text-xs text-muted-foreground sm:text-sm">{description}</div>}
      </div>
      {actions}
    </div>
  );
}
