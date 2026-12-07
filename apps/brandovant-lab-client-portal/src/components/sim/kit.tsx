import { useBlocker } from '@tanstack/react-router';
import { useId, type ReactNode } from 'react';
import { Eraser, Lock, Save } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@project/components/ui/alert-dialog';
import { cn } from '@project/components/lib/utils';
import { useI18n, type DictKey } from '../../i18n';
import { FittedValue } from '../report/ReportMotion';
import { ExportButtons } from '../ExportButtons';
import type { ExportDoc } from '../../lib/export';
import { fmtDateTime } from '../../lib/format';

// ---------- input parsing (values live only in React state) ----------

export type Parsed = { value: number | null; error: DictKey | null };

export function parseNum(raw: string, opts: { required?: boolean; percent?: boolean; whole?: boolean } = {}): Parsed {
  const s = raw.trim().replace(/,/g, '');
  if (!s) return { value: null, error: opts.required ? 'required' : null };
  const n = Number(s);
  if (!Number.isFinite(n)) return { value: null, error: 'invalidNumber' };
  if (n < 0) return { value: null, error: 'mustBeNonNegative' };
  if (opts.percent && n > 100) return { value: null, error: 'mustBePercent' };
  if (opts.whole && !Number.isInteger(n)) return { value: null, error: 'mustBeWhole' };
  return { value: opts.percent ? n / 100 : n, error: null };
}

export function NumField({ label, unit, value, onChange, parsed, hint, optional }: { label: string; unit?: string; value: string; onChange: (v: string) => void; parsed?: Parsed; hint?: string; optional?: boolean }) {
  const { t } = useI18n();
  const id = useId();
  const err = parsed?.error;
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs font-semibold">
        {label} {optional && <span className="font-normal text-muted-foreground">({t('simOptional')})</span>}
      </Label>
      <div className="relative">
        <Input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          dir="ltr"
          value={value}
          onChange={e => onChange(e.target.value)}
          aria-invalid={!!err}
          aria-describedby={err ? `${id}-e` : hint ? `${id}-h` : undefined}
          className={cn('num', unit && 'pe-14', err && 'border-destructive')}
        />
        {unit && <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-xs text-muted-foreground">{unit}</span>}
      </div>
      {err ? <p id={`${id}-e`} className="text-xs text-destructive">{t(err)}</p> : hint ? <p id={`${id}-h`} className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function TextField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs font-semibold">{label}</Label>
      <Input id={id} value={value} onChange={e => onChange(e.target.value)} autoComplete="off" dir="auto" maxLength={120} />
    </div>
  );
}

// ---------- results ----------

export function ResultCard({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: 'good' | 'bad' | 'warn' }) {
  return (
    <div className="kpi-card min-w-0 rounded-lg border bg-background/60">
      <p className="kpi-title break-words text-xs font-medium text-muted-foreground">{label}</p>
      <FittedValue text={value} className={cn('kpi-value mt-1 font-bold', tone === 'good' && 'text-success', tone === 'bad' && 'text-destructive', tone === 'warn' && 'text-warning')} />
      {note && <p className="mt-1 text-[11px] text-muted-foreground">{note}</p>}
    </div>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'bad' | 'good'; children: ReactNode }) {
  return (
    <p className={cn('rounded-md border p-2.5 text-xs', tone === 'warn' && 'border-warning/40 bg-warning/10', tone === 'bad' && 'border-destructive/40 bg-destructive/10', tone === 'good' && 'border-success/40 bg-success/10', tone === 'info' && 'bg-muted')}>
      {children}
    </p>
  );
}

// ---------- shell ----------

export function PrivacyBanner() {
  const { t } = useI18n();
  return (
    <div role="note" className="panel relative overflow-hidden border-brand/40 p-4">
      <span aria-hidden className="absolute inset-y-0 start-0 w-1 bg-brand" />
      <p className="flex gap-2 text-sm font-medium"><Lock className="mt-0.5 h-4 w-4 shrink-0 text-brand" />{t('simPrivacy')}</p>
      <p className="mt-2 flex gap-2 ps-6 text-xs text-muted-foreground"><Save className="h-3.5 w-3.5 shrink-0" />{t('simSavedNote')}</p>
    </div>
  );
}

export function SimShell({ titleKey, dirty, onClear, buildDoc, inputs, results, formulas }: { titleKey: DictKey; dirty: boolean; onClear: () => void; buildDoc: () => ExportDoc; inputs: ReactNode; results: ReactNode; formulas: string[] }) {
  const { t } = useI18n();
  // Offer a chance to download before leaving with meaningful inputs (in-app navigation and tab close/refresh).
  const blocker = useBlocker({ shouldBlockFn: () => dirty, withResolver: true, enableBeforeUnload: () => dirty });
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t(titleKey)}</h1>
        <div className="flex flex-wrap gap-2">
          <ExportButtons build={buildDoc} disabled={!dirty} />
          <ClearButton disabled={!dirty} onClear={onClear} />
        </div>
      </div>
      <PrivacyBanner />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <section className="panel space-y-4 p-4 sm:p-5" aria-label={t('simInputs')}>
          <h2 className="font-semibold">{t('simInputs')}</h2>
          {inputs}
        </section>
        <section className="panel kpi-region space-y-4 p-4 sm:p-5" aria-label={t('simResults')} aria-live="polite">
          <h2 className="font-semibold">{t('simResults')}</h2>
          {results}
        </section>
      </div>
      <section className="panel p-4 sm:p-5">
        <h2 className="mb-2 font-semibold">{t('simFormulas')}</h2>
        <ul className="space-y-1 text-sm text-muted-foreground">{formulas.map(f => <li key={f} className="font-mono text-xs">{f}</li>)}</ul>
      </section>
      <AlertDialog open={blocker.status === 'blocked'}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('simLeaveTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('simLeaveBody')}</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex justify-center"><ExportButtons build={buildDoc} /></div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => blocker.reset?.()}>{t('simStay')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => blocker.proceed?.()}>{t('simLeave')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ClearButton({ disabled, onClear }: { disabled: boolean; onClear: () => void }) {
  const { t } = useI18n();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="sm" disabled={disabled}><Eraser className="h-4 w-4" />{t('clearAll')}</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('simClearTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{t('simClearBody')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
          <AlertDialogAction onClick={onClear}>{t('clearAll')}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ---------- export document ----------

export function useSimDoc() {
  const { t, locale, lang, dir } = useI18n();
  return (opts: {
    titleKey: DictKey;
    slug: string;
    inputs: Array<[string, string]>;
    results: Array<[string, string]>;
    formulas: string[];
    notes: string[];
    tables?: Array<{ title: string; head: string[]; rows: Array<Array<string | number | null>>; display?: string[][] }>;
    chart?: { title: string; labels: string[]; series: Array<{ name: string; values: Array<number | null> }> };
  }): ExportDoc => ({
    fileName: `brandovant-${opts.slug}-${new Date().toISOString().slice(0, 10)}`,
    title: t(opts.titleKey),
    subtitle: `${t('appName')} · ${t('simEstimate')}`,
    meta: [[t('generatedAt', { date: '' }).replace(/\s*$/, ''), fmtDateTime(new Date().toISOString(), locale, Intl.DateTimeFormat().resolvedOptions().timeZone)]],
    dir,
    lang,
    pageLabel: '',
    blocks: [
      { type: 'heading', text: t('simAssumptions') },
      { type: 'kv', rows: opts.inputs },
      { type: 'heading', text: t('simResults') },
      { type: 'kv', rows: opts.results },
      ...(opts.tables ?? []).map(tb => ({ type: 'table' as const, ...tb })),
      ...(opts.chart ? [{ type: 'chart' as const, kind: 'bar' as const, ...opts.chart }] : []),
      { type: 'heading', text: t('simFormulas') },
      ...opts.formulas.map(f => ({ type: 'paragraph' as const, text: f })),
      ...opts.notes.map(n => ({ type: 'paragraph' as const, text: n })),
      { type: 'paragraph', text: t('simPrivacy') },
    ],
  });
}
