import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@project/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { useI18n } from '../../i18n';
import { daysBetween, isDate, rangeFor, todayIn, type PeriodKind, type Range } from '../../lib/dates';
import { periodPresets, shiftPeriod, type Period } from '../../lib/period-presets';
import { fmtDate } from '../../lib/format';

export { shiftPeriod };
export type { Period };
export const toDate = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const fromDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function usePeriod(timezone: string, latest: string | null, initialKind: PeriodKind = 'week') {
  const [period, setPeriod] = useState<Period>(() => latest && initialKind === 'week'
    ? periodPresets(todayIn(timezone), latest)[0].period
    : { kind: initialKind, range: rangeFor(initialKind, latest ?? todayIn(timezone)) });
  return [period, setPeriod] as const;
}

export function RangeLabel({ range }: { range: Range }) {
  const { locale, t } = useI18n();
  return <span className="num"><bdi>{fmtDate(range.start, locale)}</bdi>{range.end !== range.start && <> – <bdi>{fmtDate(range.end, locale)}</bdi></>} · {t('nDays', { n: daysBetween(range.start, range.end) })}</span>;
}

export function PeriodPicker({ value, onChange, timezone, latest, label, navigation = true, accent = false }: {
  value: Period; onChange: (p: Period) => void; timezone: string; latest: string | null; label?: string; navigation?: boolean; accent?: boolean;
}) {
  const { t, locale } = useI18n();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const [draft, setDraft] = useState(value.range);
  const presets = periodPresets(todayIn(timezone), latest);
  const selected = presets.find(p => p.period.range.start === value.range.start && p.period.range.end === value.range.end)?.id ?? 'custom';
  const valid = isDate(draft.start) && isDate(draft.end) && draft.start <= draft.end;
  const year = value.range.start.slice(0, 4) !== value.range.end.slice(0, 4) || value.range.start.slice(0, 4) !== todayIn(timezone).slice(0, 4);
  const compact = (date: string) => fmtDate(date, locale, { month: 'short', day: 'numeric', ...(year ? { year: 'numeric' as const } : {}) });
  const rangeText = compact(value.range.start) + (value.range.end !== value.range.start ? ' – ' + compact(value.range.end) : '');
  return (
    <div className="flex w-full min-w-0 items-stretch gap-1.5">
      {navigation && <Button type="button" size="icon" variant="outline" className="h-11 w-9 shrink-0" onClick={() => onChange(shiftPeriod(value, -1))} aria-label={t('back')}><ChevronLeft className="h-4 w-4 rtl:rotate-180" /></Button>}
      <Popover open={open} onOpenChange={next => { if (next) { setDraft(value.range); setCustom(selected === 'custom'); } setOpen(next); }}>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" className={`h-auto min-h-11 min-w-0 flex-1 justify-between gap-2 px-3 py-2 text-start ${accent ? 'border-brand/40' : ''}`} title={fmtDate(value.range.start, locale) + ' – ' + fmtDate(value.range.end, locale)}>
            {!label && <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />}
            <span className="min-w-0 flex-1">
              {label && <span className="mb-0.5 flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground"><span className={`h-1.5 w-1.5 shrink-0 rounded-full ${accent ? 'bg-brand' : 'bg-muted-foreground'}`} />{label}</span>}
              <span className="block truncate text-xs font-semibold num sm:text-sm">{rangeText}</span>
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="max-h-[75dvh] w-[min(340px,calc(100vw-1.5rem))] space-y-3 overflow-y-auto p-4">
          <p className="text-sm font-semibold">{label || t('quickPresets')}</p>
          <Select value={custom ? 'custom' : selected} onValueChange={key => {
            if (key === 'custom') { setCustom(true); return; }
            const preset = presets.find(p => p.id === key);
            if (preset) { onChange(preset.period); setCustom(false); setOpen(false); }
          }}>
            <SelectTrigger className="w-full" aria-label={t('quickPresets')}><SelectValue /></SelectTrigger>
            <SelectContent>{presets.map(p => <SelectItem key={p.id} value={p.id}>{t(p.label)}</SelectItem>)}<SelectItem value="custom">{t('periodCustom')}</SelectItem></SelectContent>
          </Select>
          {custom && <div className="space-y-3">
            <div className="grid min-w-0 grid-cols-2 gap-2">
              <div className="min-w-0 space-y-1"><Label htmlFor={id + '-start'}>{t('from')}</Label><Input id={id + '-start'} type="date" className="min-w-0 w-full text-xs" value={draft.start} onChange={e => setDraft(p => ({ ...p, start: e.target.value }))} /></div>
              <div className="min-w-0 space-y-1"><Label htmlFor={id + '-end'}>{t('to')}</Label><Input id={id + '-end'} type="date" className="min-w-0 w-full text-xs" value={draft.end} onChange={e => setDraft(p => ({ ...p, end: e.target.value }))} /></div>
            </div>
            <Button className="w-full" disabled={!valid} onClick={() => { onChange({ kind: 'custom', range: draft }); setOpen(false); }}>{t('applyPeriod')}</Button>
          </div>}
          <p className="text-[11px] text-muted-foreground">{t('reportingTz', { tz: timezone })}</p>
        </PopoverContent>
      </Popover>
      {navigation && <Button type="button" size="icon" variant="outline" className="h-11 w-9 shrink-0" onClick={() => onChange(shiftPeriod(value, 1))} aria-label={t('nextPeriod')}><ChevronRight className="h-4 w-4 rtl:rotate-180" /></Button>}
    </div>
  );
}
