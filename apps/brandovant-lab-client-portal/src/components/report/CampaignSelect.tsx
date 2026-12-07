import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { useI18n, type DictKey } from '../../i18n';
import { useReport } from './widgets';

export function CampaignSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useI18n();
  const { meta } = useReport();
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-11 min-w-0 w-full sm:w-[min(280px,100%)] [&>span]:min-w-0 [&>span]:truncate" aria-label={t('campaign')}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-w-[calc(100vw-1.5rem)]">
        <SelectItem value="all">{t('allCampaigns')}</SelectItem>
        {meta.campaigns.map(c => (
          <SelectItem key={c.id} value={c.id}>
            <span className="break-words" dir="auto">{c.name}</span>
            <span className="ms-2 text-xs text-muted-foreground">{t(`out_${c.outcomeCategory}` as DictKey)}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
