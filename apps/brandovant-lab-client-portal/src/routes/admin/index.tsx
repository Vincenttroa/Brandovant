import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Building2, FileClock, MessageSquareDot, MessagesSquare } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@project/components/ui/table';
import { PageHeader } from '../../components/AppShell';
import { LoadFailure } from '../../components/LoadState';
import { AnimatedNumber, FittedValue, KpiGrid } from '../../components/report/ReportMotion';
import { overviewQuery } from '../admin';
import { useI18n } from '../../i18n';
import { fmtDateTime } from '../../lib/format';

export const Route = createFileRoute('/admin/')({ component: AdminOverview });

function AdminOverview() {
  const { t, locale } = useI18n();
  const q = useQuery(overviewQuery);
  const d = q.data;
  if (q.isError) return <LoadFailure title={t('errorTitle')} retryLabel={t('retry')} onRetry={() => { void q.refetch(); }} />;
  const stats = [
    { label: 'Active clients', value: d?.activeBusinesses, icon: Building2, to: '/admin/clients' },
    { label: 'Drafts awaiting publication', value: d?.pendingDrafts, icon: FileClock, to: '/admin/publishing' },
    { label: 'Open conversations', value: d?.openConversations, icon: MessagesSquare, to: '/admin/messages' },
    { label: 'Unread conversations', value: d?.unreadConversations, icon: MessageSquareDot, to: '/admin/messages' },
  ];
  return (
    <div className="min-w-0 space-y-4">
      <PageHeader title={t('navAdminOverview')} description="Brandovant Lab Client Portal — internal console" />
      <KpiGrid label={t('navAdminOverview')}>
        {stats.map(s => (
          <Link key={s.label} to={s.to} className="panel kpi-card min-w-0 gap-2 transition-shadow hover:shadow-md">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-foreground text-background"><s.icon className="h-5 w-5" /></span>
            <div className="min-w-0 w-full">
              <FittedValue text={s.value == null ? '—' : new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(s.value)} className="kpi-value font-bold">{q.isLoading ? <span className="dashboard-skeleton block h-7 w-10 rounded" /> : <AnimatedNumber value={s.value ?? null} format={v => v == null ? '—' : new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(v)} />}</FittedValue>
              <p className="mt-1 break-words text-xs text-muted-foreground">{s.label}</p>
            </div>
          </Link>
        ))}
      </KpiGrid>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className="panel p-4">
          <h2 className="mb-3 font-semibold">Clients</h2>
          <div className="report-table">
            <Table>
              <TableHeader><TableRow><TableHead>Client</TableHead><TableHead>Revision</TableHead><TableHead>Last published</TableHead><TableHead>Pending drafts</TableHead></TableRow></TableHeader>
              <TableBody>
                {(d?.businesses ?? []).map(b => (
                  <TableRow key={b.id}>
                    <TableCell dir="auto" className="font-medium">{b.name}</TableCell>
                    <TableCell className="num">{b.revision}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs">{fmtDateTime(b.lastPublishedAt, locale, 'Asia/Manila')}</TableCell>
                    <TableCell>{b.drafts > 0 ? <Link className="font-semibold text-brand underline-offset-4 hover:underline" to="/admin/publishing" search={{ b: b.id }}>{b.drafts}</Link> : 0}</TableCell>
                  </TableRow>
                ))}
                {d && !d.businesses.length && <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">No clients yet. <Link to="/admin/clients" className="underline">Add one</Link>.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </div>
        </section>
        <section className="panel p-4">
          <h2 className="mb-3 font-semibold">Recent changes</h2>
          <ul className="space-y-2 text-sm">
            {(d?.recent ?? []).map(r => (
              <li key={r.id} className="break-words border-b pb-2 last:border-0">
                <p>{r.summary}</p>
                <p className="text-xs text-muted-foreground">{r.admin} · {fmtDateTime(r.at, locale, 'Asia/Manila')}</p>
              </li>
            ))}
          </ul>
          <Link to="/admin/history" className="mt-3 inline-block text-sm text-brand underline-offset-4 hover:underline">Full change history</Link>
        </section>
      </div>
    </div>
  );
}
