import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Logo } from './Logo';
import { LanguageSelect, ThemeToggle } from './PrefControls';
import { useI18n } from '../i18n';

/** Header + footer for public pages (help, terms, privacy, login help). */
export function PublicShell({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="min-h-screen bg-background bg-diagonal">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <Link to="/" className="flex items-center gap-2" aria-label={t('signIn')}>
            <Logo className="h-8" />
          </Link>
          <div className="flex items-center gap-2">
            <LanguageSelect compact />
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-3xl px-4 py-10">
        <Link to="/" className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" /> {t('back')}
        </Link>
        <h1 className="mb-6 text-3xl font-bold tracking-tight">{title}</h1>
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}

export function PublicFooter() {
  const { t } = useI18n();
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-muted-foreground">
        <span className="text-xs font-semibold tracking-[0.3em]">{t('tagline')}</span>
        <nav className="flex flex-wrap gap-4">
          <Link to="/help" className="hover:text-foreground">{t('helpCenter')}</Link>
          <Link to="/login-help" className="hover:text-foreground">{t('loginHelp')}</Link>
          <Link to="/terms" className="hover:text-foreground">{t('terms')}</Link>
          <Link to="/privacy" className="hover:text-foreground">{t('privacy')}</Link>
        </nav>
      </div>
    </footer>
  );
}
