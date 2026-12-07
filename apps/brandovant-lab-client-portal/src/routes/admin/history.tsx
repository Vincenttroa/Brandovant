import { createFileRoute } from '@tanstack/react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useDebounce } from 'use-debounce';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Badge } from '@project/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@project/components/ui/table';
import { PageHeader } from '../../components/AppShell';
import { adminChangeHistory } from '../../lib/admin-misc.functions';
import { fmtDateTime } from '../../lib/format';
import { useI18n } from '../../i18n';

export const Route = createFileRoute('/admin/history')({ component: History });

function History() {
  const { locale } = useI18n();
  const [search, setSearch] = useState('');
  const [debounced] = useDebounce(search, 300);
  const [offset, setOffset] = useState(0);
  const q = useQuery({ queryKey: ['history', debounced, offset], queryFn: () => adminChangeHistory({ data: { search: debounced, offset } }), placeholderData: keepPreviousData });
  return (
    <div className="space-y-4">
      <PageHeader title="Change History" description="Every admin change: who, when, which records and which publication revision. Passwords and simulator inputs are never logged." />
      <div className="relative w-full sm:w-80">
        <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={search} onChange={e => { setSearch(e.target.value); setOffset(0); }} placeholder="Search summaries" className="ps-9" aria-label="Search" />
      </div>
      <div className="panel overflow-x-auto p-2">
        <Table>
          <TableHeader><TableRow><TableHead>When</TableHead><TableHead>Admin</TableHead><TableHead>Action</TableHead><TableHead>Summary</TableHead><TableHead>Client</TableHead><TableHead>Revision</TableHead><TableHead>Affected records</TableHead></TableRow></TableHeader>
          <TableBody>
            {(q.data?.items ?? []).map(r => (
              <TableRow key={r.id}>
                <TableCell className="whitespace-nowrap text-xs">{fmtDateTime(r.at, locale, 'Asia/Manila')}</TableCell>
                <TableCell className="font-mono text-xs">{r.admin}</TableCell>
                <TableCell><Badge variant="outline">{r.action}</Badge><div className="text-[11px] text-muted-foreground">{r.entity}</div></TableCell>
                <TableCell className="text-sm">{r.summary}</TableCell>
                <TableCell className="text-xs" dir="auto">{r.businessName}</TableCell>
                <TableCell className="num">{r.revision ?? '—'}</TableCell>
                <TableCell className="max-w-xs truncate font-mono text-[11px]" title={r.affectedRecords}>{r.affectedRecords}</TableCell>
              </TableRow>
            ))}
            {q.data && !q.data.items.length && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">No changes found.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" disabled={offset === 0} onClick={() => setOffset(o => Math.max(0, o - 50))}><ChevronLeft className="h-4 w-4" />Newer</Button>
        <Button variant="outline" size="sm" disabled={!q.data?.hasMore} onClick={() => setOffset(o => o + 50)}>Older<ChevronRight className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}
