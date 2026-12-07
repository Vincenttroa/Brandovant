import { useQuery } from '@tanstack/react-query';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { adminListBusinesses, adminListCampaigns } from '../../lib/admin-accounts.functions';

export const businessesQuery = { queryKey: ['businesses', 'admin'], queryFn: () => adminListBusinesses() };
export const campaignsQuery = (businessId?: string) => ({ queryKey: ['campaigns', 'admin', businessId ?? 'all'], queryFn: () => adminListCampaigns({ data: { businessId } }) });

export function BusinessSelect({ value, onChange, includeArchived, allowAll, className }: { value: string; onChange: (v: string) => void; includeArchived?: boolean; allowAll?: boolean; className?: string }) {
  const q = useQuery(businessesQuery);
  const list = (q.data ?? []).filter(b => includeArchived || b.status !== 'Archived');
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger className={className ?? 'w-full sm:w-[260px]'} aria-label="Client business">
        <SelectValue placeholder="Select a client business" />
      </SelectTrigger>
      <SelectContent>
        {allowAll && <SelectItem value="all">All clients</SelectItem>}
        {list.map(b => (
          <SelectItem key={b.id} value={b.id}>
            <span dir="auto">{b.name}</span>
            {b.status === 'Archived' && <span className="ms-2 text-xs text-muted-foreground">(archived)</span>}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function CampaignPicker({ businessId, value, onChange, className }: { businessId: string; value: string; onChange: (v: string) => void; className?: string }) {
  const q = useQuery({ ...campaignsQuery(businessId), enabled: !!businessId });
  return (
    <Select value={value || undefined} onValueChange={onChange} disabled={!businessId}>
      <SelectTrigger className={className ?? 'w-full sm:w-[260px]'} aria-label="Campaign">
        <SelectValue placeholder={businessId ? 'Select a campaign' : 'Choose a client first'} />
      </SelectTrigger>
      <SelectContent>
        {(q.data ?? []).filter(c => c.status !== 'Archived').map(c => (
          <SelectItem key={c.id} value={c.id}><span dir="auto">{c.name}</span></SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export const EmptyHint = ({ children }: { children: React.ReactNode }) => <div className="panel p-10 text-center text-sm text-muted-foreground">{children}</div>;
