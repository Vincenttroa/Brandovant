import { createFileRoute } from '@tanstack/react-router';
import { PublicShell } from '../components/PublicShell';
import { HelpArticles } from '../components/HelpArticles';
import { useI18n } from '../i18n';

export const Route = createFileRoute('/help')({ ssr: 'data-only', component: HelpPage });

function HelpPage() {
  const { t } = useI18n();
  return (
    <PublicShell title={t('helpCenter')}>
      <HelpArticles />
    </PublicShell>
  );
}
