import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Building2, CalendarDays, FileCheck2, History, LayoutDashboard, Megaphone, MessagesSquare, Settings } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { sessionQuery } from '../lib/session-query';
import { adminOverview } from '../lib/admin-misc.functions';
import { useI18n } from '../i18n';

export const Route = createFileRoute('/admin')({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.fetchQuery(sessionQuery);
    if (!me) throw redirect({ to: '/' });
    if (me.role !== 'Admin') throw redirect({ to: '/portal' });
    return { me };
  },
  component: AdminLayout,
});

export const overviewQuery = { queryKey: ['admin', 'overview'], queryFn: () => adminOverview() };

function AdminLayout() {
  const { me } = Route.useRouteContext();
  const { t } = useI18n();
  const ov = useQuery({ ...overviewQuery, refetchInterval: 60_000 });
  return (
    <AppShell
      heading="Admin Console"
      userLabel={`${me.displayName} (${me.username})`}
      nav={[
        { to: '/admin', label: t('navAdminOverview'), icon: LayoutDashboard, exact: true },
        { to: '/admin/clients', label: t('navClients'), icon: Building2 },
        { to: '/admin/campaigns', label: t('navCampaigns'), icon: Megaphone },
        { to: '/admin/daily', label: t('navDaily'), icon: CalendarDays },
        { to: '/admin/publishing', label: t('navPublishing'), icon: FileCheck2, badge: ov.data?.pendingDrafts },
        { to: '/admin/messages', label: t('navMessages'), icon: MessagesSquare, badge: ov.data?.unreadConversations },
        { to: '/admin/help', label: t('navHelpContent'), icon: BookOpen },
        { to: '/admin/settings', label: t('navSettings'), icon: Settings },
        { to: '/admin/history', label: t('navHistory'), icon: History },
      ]}
    >
      <Outlet />
    </AppShell>
  );
}
