import { createFileRoute } from '@tanstack/react-router';
import { PublicShell } from '../components/PublicShell';
import { PolicySections } from '../components/PolicySections';
import { useI18n } from '../i18n';

export const Route = createFileRoute('/privacy')({ ssr: 'data-only', component: () => <Page /> });

function Page() {
  const { t } = useI18n();
  return (
    <PublicShell title={t('privacy')}>
      <PolicySections kind="privacy" />
    </PublicShell>
  );
}
