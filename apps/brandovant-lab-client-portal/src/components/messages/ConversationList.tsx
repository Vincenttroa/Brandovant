import { useQuery } from '@tanstack/react-query';
import { MessageSquare } from 'lucide-react';
import { cn } from '@project/components/lib/utils';
import { Badge } from '@project/components/ui/badge';
import { useI18n, type DictKey } from '../../i18n';
import { listConversations } from '../../lib/messages.functions';
import { fmtDateTime } from '../../lib/format';

export type ListFilters = { status: 'all' | 'Open' | 'Resolved'; businessId?: string; search?: string; unreadOnly?: boolean };

export const conversationsQuery = (f: ListFilters) => ({ queryKey: ['conversations', 'list', f], queryFn: () => listConversations({ data: f }) });

export function ConversationList({ filters, selected, onSelect, showBusiness }: { filters: ListFilters; selected?: string; onSelect: (id: string) => void; showBusiness?: boolean }) {
  const { t, locale } = useI18n();
  const q = useQuery({ ...conversationsQuery(filters), refetchInterval: 30_000 });
  if (q.isLoading) return <p className="p-4 text-sm text-muted-foreground">{t('loading')}</p>;
  if (!q.data?.length)
    return (
      <div className="flex flex-col items-center gap-2 p-8 text-center text-sm text-muted-foreground">
        <MessageSquare className="h-8 w-8" />{t('msgNone')}
      </div>
    );
  return (
    <ul className="divide-y">
      {q.data.map(c => (
        <li key={c.id}>
          <button
            onClick={() => onSelect(c.id)}
            aria-current={selected === c.id}
            className={cn('w-full p-3 text-start transition-colors hover:bg-accent', selected === c.id && 'bg-accent')}
          >
            <div className="flex items-start gap-2">
              {c.unread && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand" aria-label={t('msgUnread')} />}
              <div className="min-w-0 flex-1">
                <p className={cn('truncate text-sm', c.unread ? 'font-bold' : 'font-medium')} dir="auto">{c.subject}</p>
                {showBusiness && <p className="truncate text-xs text-muted-foreground" dir="auto">{c.businessName}</p>}
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge variant={c.status === 'Open' ? 'default' : 'outline'} className="text-[10px]">{c.status === 'Open' ? t('msgOpen') : t('msgResolved')}</Badge>
                  <Badge variant="secondary" className="text-[10px]">{t(`cat_${c.category}` as DictKey)}</Badge>
                  <span className="text-[11px] text-muted-foreground">{fmtDateTime(c.lastMessageAt, locale, Intl.DateTimeFormat().resolvedOptions().timeZone)}</span>
                </div>
              </div>
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}
