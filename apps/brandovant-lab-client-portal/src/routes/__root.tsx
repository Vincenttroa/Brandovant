import { createRootRouteWithContext, HeadContent, Outlet, Scripts, useRouterState } from '@tanstack/react-router';
import { useEffect, useState, type ReactNode } from 'react';
import type { ZiteRouterContext } from 'zitejs/start';
import { Toaster } from '@project/components/ui/sonner';
import appCss from '../index.css?url';
import { dirOf, isLang, parseCookies, PrefsProvider, type Lang, type Theme } from '../i18n';
import { getPrefs } from '../lib/prefs.functions';

export const Route = createRootRouteWithContext<ZiteRouterContext>()({
  beforeLoad: async () => {
    const raw = typeof document !== 'undefined' ? parseCookies(document.cookie) : await getPrefs().then(p => ({ bvl_lang: p.lang, bvl_theme: p.theme }));
    const lang: Lang = isLang(raw.bvl_lang) ? raw.bvl_lang : 'en';
    const theme: Theme = raw.bvl_theme === 'dark' ? 'dark' : 'light';
    return { prefs: { lang, theme } };
  },
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Brandovant Lab Client Portal' },
      { name: 'robots', content: 'noindex' },
    ],
    links: [
      { rel: 'stylesheet', href: '/fonts/fonts.css' },
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: '/brand/mark-light.png' },
    ],
  }),
  component: Outlet,
  shellComponent: RootDocument,
});

function RootDocument({ children }: { children: ReactNode }) {
  const prefs = Route.useRouteContext().prefs ?? { lang: 'en' as const, theme: 'light' as const };
  return (
    <html lang={prefs.lang} dir={dirOf(prefs.lang)} className={prefs.theme === 'dark' ? 'dark' : ''} suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <PrefsProvider initialLang={prefs.lang} initialTheme={prefs.theme}>
          <NavigationProgress />
          {children}
          <Toaster />
        </PrefsProvider>
        <Scripts />
      </body>
    </html>
  );
}

const PHASE_CLASSES = {
  idle: 'scale-x-0 opacity-0 [transition:none]',
  running: 'scale-x-90 opacity-100 [transition:transform_8s_cubic-bezier(0.1,0.7,0.3,1),opacity_150ms]',
  done: 'scale-x-100 opacity-0 [transition:transform_200ms_ease-out,opacity_300ms_ease-out_200ms]',
} as const;

function NavigationProgress() {
  const navigating = useRouterState({ select: state => state.status === 'pending' });
  const [phase, setPhase] = useState<keyof typeof PHASE_CLASSES>('idle');
  useEffect(() => {
    if (navigating) {
      setPhase(current => (current === 'done' ? 'idle' : current));
      const show = setTimeout(() => setPhase('running'), 150);
      return () => clearTimeout(show);
    }
    setPhase(current => (current === 'running' ? 'done' : 'idle'));
    const hide = setTimeout(() => setPhase('idle'), 500);
    return () => clearTimeout(hide);
  }, [navigating]);
  return (
    <div
      aria-hidden
      className={`pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 origin-left bg-brand motion-reduce:[transition:none] ${PHASE_CLASSES[phase]}`}
    />
  );
}
