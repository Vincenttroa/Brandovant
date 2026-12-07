import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Calculator, GitCompareArrows, HelpCircle, LayoutDashboard, MessagesSquare } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { sessionQuery } from '../lib/session-query';
import { LoadFailure } from '../components/LoadState';
import { DashboardSkeleton } from '../components/report/ReportMotion';
import { clientUnreadCount } from '../lib/client.functions';
import { useI18n } from '../i18n';
import { metaQuery } from '../components/report/widgets';

export const Route = createFileRoute('/portal')({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.fetchQuery(sessionQuery);
    if (!me) throw redirect({ to: '/' });
    if (me.role !== 'Client') throw redirect({ to: '/admin' });
    return { me };
  },
  component: PortalLayout,
});

function PortalLayout() {
  const { me } = Route.useRouteContext();
  const { t } = useI18n();
  const meta = useQuery(metaQuery);
  const unread = useQuery({ queryKey: ['conversations', 'unread'], queryFn: () => clientUnreadCount(), refetchInterval: 60_000 });
  return (
    <AppShell
      heading={t('appName')}
      userLabel={me.businessName || me.displayName}
      nav={[
        { to: '/portal', label: t('navOverview'), icon: LayoutDashboard, exact: true },
        { to: '/portal/performance', label: t('navPerformance'), icon: BarChart3 },
        { to: '/portal/compare', label: t('navCompare'), icon: GitCompareArrows },
        { to: '/portal/simulators', label: t('navSimulators'), icon: Calculator },
        { to: '/portal/messages', label: t('navMessages'), icon: MessagesSquare, badge: unread.data ?? 0 },
        { to: '/portal/help', label: t('navHelp'), icon: HelpCircle },
      ]}
    >
      {meta.isPending ? (
        <DashboardSkeleton />
      ) : meta.isError ? (
        <LoadFailure title={t('errorTitle')} retryLabel={t('retry')} onRetry={() => { void meta.refetch(); }} />
      ) : (
        <Outlet />
      )}
    </AppShell>
  );
}
