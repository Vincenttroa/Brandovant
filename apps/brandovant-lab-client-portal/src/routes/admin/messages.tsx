import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { z } from 'zod';
import { ArrowLeft, Search } from 'lucide-react';
import { useDebounce } from 'use-debounce';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Switch } from '@project/components/ui/switch';
import { Label } from '@project/components/ui/label';
import { Tabs, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { PageHeader } from '../../components/AppShell';
import { BusinessSelect } from '../../components/admin/shared';
import { ConversationList } from '../../components/messages/ConversationList';
import { Thread } from '../../components/messages/Thread';

export const Route = createFileRoute('/admin/messages')({
  validateSearch: z.object({ c: z.string().optional() }),
  component: AdminMessages,
});

function AdminMessages() {
  const { c } = Route.useSearch();
  const navigate = useNavigate({ from: '/admin/messages' });
  const [status, setStatus] = useState<'all' | 'Open' | 'Resolved'>('Open');
  const [biz, setBiz] = useState('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [debounced] = useDebounce(search, 300);
  const select = (id?: string) => navigate({ search: { c: id } });
  return (
    <div className="space-y-4">
      <PageHeader title="Messages" description="All client support conversations. Messages and attachments are private to Brandovant Lab and the client business." />
      <div className="panel grid min-h-[600px] overflow-hidden lg:grid-cols-[360px_1fr]">
        <div className={c ? 'hidden border-e lg:block' : 'border-e'}>
          <div className="space-y-2 border-b p-3">
            <div className="relative">
              <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search subjects and messages" className="ps-9" aria-label="Search" />
            </div>
            <BusinessSelect value={biz} onChange={setBiz} allowAll includeArchived className="w-full" />
            <Tabs value={status} onValueChange={v => setStatus(v as typeof status)}>
              <TabsList className="w-full"><TabsTrigger value="Open" className="flex-1">Open</TabsTrigger><TabsTrigger value="Resolved" className="flex-1">Resolved</TabsTrigger><TabsTrigger value="all" className="flex-1">All</TabsTrigger></TabsList>
            </Tabs>
            <div className="flex items-center gap-2"><Switch id="uo" checked={unreadOnly} onCheckedChange={setUnreadOnly} /><Label htmlFor="uo" className="text-xs">Unread only</Label></div>
          </div>
          <ConversationList showBusiness filters={{ status, businessId: biz === 'all' ? undefined : biz, search: debounced || undefined, unreadOnly }} selected={c} onSelect={select} />
        </div>
        <div className={c ? 'flex flex-col' : 'hidden lg:flex lg:flex-col'}>
          {c ? (
            <>
              <Button variant="ghost" size="sm" className="m-2 self-start lg:hidden" onClick={() => select(undefined)}><ArrowLeft className="h-4 w-4" />Back</Button>
              <Thread key={c} id={c} role="Admin" />
            </>
          ) : <p className="m-auto p-8 text-sm text-muted-foreground">Select a conversation.</p>}
        </div>
      </div>
    </div>
  );
}
