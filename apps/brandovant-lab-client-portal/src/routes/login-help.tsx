import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { PublicShell } from '../components/PublicShell';
import { settingsQuery } from '../components/PolicySections';
import { useI18n } from '../i18n';

export const Route = createFileRoute('/login-help')({ ssr: 'data-only', component: Page });

function Page() {
  const { t } = useI18n();
  const settings = useQuery(settingsQuery);
  const s = settings.data;
  return (
    <PublicShell title={t('loginHelp')}>
      <div className="space-y-6">
        <div className="panel flex gap-3 p-5">
          <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden />
          <p className="leading-relaxed">{t('help_login_b')}</p>
        </div>
        <section className="space-y-1.5">
          <h2 className="text-lg font-semibold">{t('contactSupportTitle')}</h2>
          <p className="text-muted-foreground">{t('contactSupportBody')}</p>
        </section>
        {(s?.supportContactName || s?.supportContactDetails) && (
          <section className="panel space-y-1 p-5" dir="auto">
            <p className="font-semibold">{s.supportContactName}</p>
            <p className="whitespace-pre-line text-muted-foreground">{s.supportContactDetails}</p>
          </section>
        )}
        {s?.loginHelpAdditional && <p className="whitespace-pre-line text-muted-foreground" dir="auto">{s.loginHelpAdditional}</p>}
      </div>
    </PublicShell>
  );
}
