import { createFileRoute } from '@tanstack/react-router';
import { PageHeader } from '../../components/AppShell';
import { HelpArticles } from '../../components/HelpArticles';
import { useI18n } from '../../i18n';

export const Route = createFileRoute('/portal/help')({ component: () => <Help /> });

function Help() {
  const { t } = useI18n();
  return (
    <div className="max-w-3xl">
      <PageHeader title={t('helpCenter')} />
      <HelpArticles />
    </div>
  );
}
