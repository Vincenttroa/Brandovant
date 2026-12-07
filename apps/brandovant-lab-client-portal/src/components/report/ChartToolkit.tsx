import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { Bar, BarChart, Brush, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useI18n } from '../../i18n';
import { chartTicks, panChartWindow, zoomChartWindow, type ChartDatum, type ChartResolution, type ChartWindow } from '../../lib/chart-data';
import { FittedValue } from './ReportMotion';

export const CHART_COLORS = ['hsl(var(--chart-1))', 'hsl(var(--chart-2))', 'hsl(var(--chart-4))', 'hsl(var(--chart-5))', 'hsl(var(--chart-3))'];

export function ChartCard({ title, actions, children, className = '' }: { title: string; actions?: ReactNode; children: (expanded: boolean) => ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotion();
  const { t, dir } = useI18n();
  return <Dialog.Root open={open} onOpenChange={setOpen}>
    <section className={'panel chart-card ' + className}>
      <header className="chart-card__header">
        <h2 className="text-sm font-semibold sm:text-base">{title}</h2>
        <div className="flex shrink-0 items-center gap-1">
          {actions}
          <Dialog.Trigger asChild><button type="button" className="chart-icon-button" aria-label={t('expandChart') + ': ' + title} title={t('expandChart')}><Maximize2 className="h-4 w-4" /></button></Dialog.Trigger>
        </div>
      </header>
      <div className="chart-card__body">{children(false)}</div>
    </section>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/70" />
      <Dialog.Content asChild>
        <motion.section className="chart-viewer" dir={dir} initial={reduced ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.2 }}>
          <header className="chart-viewer__header">
            <div className="min-w-0">
              <Dialog.Title className="break-words text-base font-semibold sm:text-xl">{title}</Dialog.Title>
              <Dialog.Description className="chart-viewer__description mt-1 text-xs text-muted-foreground">{t('chartViewHint')}</Dialog.Description>
            </div>
            <Dialog.Close asChild><button type="button" className="chart-icon-button shrink-0" aria-label={t('close')} title={t('close')}><Minimize2 className="h-5 w-5" /></button></Dialog.Close>
          </header>
          <div className="chart-viewer__body">{children(true)}</div>
        </motion.section>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

export function ResolutionControl({ value, onChange }: { value: ChartResolution; onChange: (value: ChartResolution) => void }) {
  const { t } = useI18n();
  return <div className="chart-resolution" role="group" aria-label={t('chartResolution')}>
    {(['day', 'week', 'month'] as const).map(key => <button type="button" key={key} aria-pressed={value === key} onClick={() => onChange(key)} className={value === key ? 'is-active' : ''}>{t(key === 'day' ? 'periodDay' : key === 'week' ? 'periodWeek' : 'periodMonth')}</button>)}
  </div>;
}

export type ChartSeries = { key: string; label: string; color: string; format: (value: number | null) => string };
export function SeriesPlot({ data, series, xKey = 'date', xLabel, tooltipLabel, yFormat, kind = 'line', expanded = false, syncId, cellColors, toolbar }: {
  data: ChartDatum[]; series: ChartSeries[]; xKey?: string; xLabel: (value: string) => string;
  tooltipLabel?: (point: ChartDatum) => string; yFormat: (value: number) => string;
  kind?: 'line' | 'bar'; expanded?: boolean; syncId?: string; cellColors?: string[]; toolbar?: ReactNode;
}) {
  const { t } = useI18n();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(280);
  const onResize = useCallback((next: number) => setWidth(Math.round(next)), []);
  const [hidden, setHidden] = useState<string[]>([]);
  const [window, setWindow] = useState<ChartWindow>({ start: 0, end: Math.max(0, data.length - 1) });
  const seriesId = series.map(s => s.key).join('|');
  const dataId = data.length + ':' + String(data[0]?.[xKey]) + ':' + String(data[data.length - 1]?.[xKey]);
  useEffect(() => { setHidden([]); }, [seriesId]);
  useEffect(() => { setWindow({ start: 0, end: Math.max(0, data.length - 1) }); }, [dataId]);
  const start = expanded ? Math.min(window.start, Math.max(0, data.length - 1)) : 0;
  const end = expanded ? Math.min(window.end, Math.max(0, data.length - 1)) : Math.max(0, data.length - 1);
  const visible = useMemo(() => data.slice(start, end + 1), [data, start, end]);
  const ticks = chartTicks(visible, xKey, width);
  const zoomed = start > 0 || end < data.length - 1;
  if (!data.length || !series.length) return <p className="py-10 text-center text-sm text-muted-foreground">{t('noDataPeriod')}</p>;
  const common = <>
    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
    <XAxis dataKey={xKey} ticks={ticks} tickFormatter={value => xLabel(String(value))} tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} minTickGap={16} interval="preserveStartEnd" height={32} tickMargin={8} padding={{ left: 12, right: 12 }} />
    <YAxis tickFormatter={yFormat} tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} width={width < 360 ? 56 : 64} tickCount={5} />
    <Tooltip filterNull={false} cursor={{ stroke: 'hsl(var(--muted-foreground))', strokeDasharray: '3 3', strokeWidth: 1 }} contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }} labelStyle={{ whiteSpace: 'normal' }} labelFormatter={label => {
      const point = data.find(d => String(d[xKey]) === String(label));
      return point && tooltipLabel ? tooltipLabel(point) : xLabel(String(label));
    }} formatter={(value, name) => {
      const s = series.find(item => item.key === String(name));
      return [value == null ? t('missing') : s?.format(Number(value)) ?? String(value), s?.label ?? String(name)];
    }} />
    {expanded && data.length > 3 && <Brush dataKey={xKey} height={32} travellerWidth={12} startIndex={start} endIndex={end} tickFormatter={value => xLabel(String(value))} stroke="hsl(var(--brand))" fill="hsl(var(--muted))" onChange={range => {
      const next = { start: range.startIndex ?? 0, end: range.endIndex ?? data.length - 1 };
      setWindow(current => current.start === next.start && current.end === next.end ? current : next);
    }} />}
  </>;
  return <div className="series-content min-w-0 space-y-2">
    {(toolbar || (expanded && data.length > 3)) && <div className="chart-toolbar">{toolbar}
    {expanded && data.length > 3 && <div className="chart-zoom">
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" className="chart-icon-button" aria-label={t('zoomIn')} title={t('zoomIn')} disabled={end - start < 3} onClick={() => setWindow(zoomChartWindow({ start, end }, data.length, 'in'))}><ZoomIn className="h-4 w-4" /></button>
        <button type="button" className="chart-icon-button" aria-label={t('zoomOut')} title={t('zoomOut')} disabled={!zoomed} onClick={() => setWindow(zoomChartWindow({ start, end }, data.length, 'out'))}><ZoomOut className="h-4 w-4" /></button>
        <button type="button" className="chart-icon-button" aria-label={t('panEarlier')} title={t('panEarlier')} disabled={start === 0} onClick={() => setWindow(panChartWindow({ start, end }, data.length, -1))}><ChevronLeft className="h-4 w-4" /></button>
        <button type="button" className="chart-icon-button" aria-label={t('panLater')} title={t('panLater')} disabled={end === data.length - 1} onClick={() => setWindow(panChartWindow({ start, end }, data.length, 1))}><ChevronRight className="h-4 w-4" /></button>
        <button type="button" className="chart-icon-button" aria-label={t('resetZoom')} title={t('resetZoom')} disabled={!zoomed} onClick={() => setWindow({ start: 0, end: data.length - 1 })}><RotateCcw className="h-4 w-4" /></button>
        <span className="ms-2 whitespace-nowrap text-[11px] text-muted-foreground num" aria-live="polite">{start + 1}–{end + 1} / {data.length}</span>
      </div>
      <p className="chart-zoom-hint text-[11px] text-muted-foreground">{t('chartZoomHint')}</p>
    </div>}
    </div>}
    <div className={'chart-plot select-none ' + (expanded ? 'chart-plot--expanded' : '')} dir="ltr">
      <ResponsiveContainer width="100%" height="100%" minWidth={0} onResize={onResize} debounce={30}>
        {kind === 'line' ? <LineChart data={data} accessibilityLayer syncId={expanded ? undefined : syncId} syncMethod="value" margin={{ top: 12, right: 14, left: 0, bottom: expanded ? 8 : 0 }}>
          {common}
          {series.map(s => <Line key={s.key} type="monotone" dataKey={s.key} stroke={s.color} strokeWidth={2} dot={visible.length < 45 ? { r: 2 } : false} activeDot={{ r: 5 }} connectNulls={false} hide={hidden.includes(s.key)} isAnimationActive={!reduced && !zoomed} animationDuration={500} animationEasing="ease-out" />)}
        </LineChart> : <BarChart data={data} accessibilityLayer syncId={expanded ? undefined : syncId} syncMethod="value" margin={{ top: 12, right: 14, left: 0, bottom: expanded ? 8 : 0 }}>
          {common}
          {series.map(s => <Bar key={s.key} dataKey={s.key} fill={s.color} radius={[3, 3, 0, 0]} hide={hidden.includes(s.key)} isAnimationActive={!reduced && !zoomed} animationDuration={600} animationEasing="ease-out">
            {cellColors?.map((color, i) => <Cell key={i} fill={color} />)}
          </Bar>)}
        </BarChart>}
      </ResponsiveContainer>
    </div>
    <div className="chart-legend" role="group">
      {series.map(s => <button type="button" key={s.key} aria-pressed={!hidden.includes(s.key)} onClick={() => setHidden(current => current.includes(s.key) ? current.filter(k => k !== s.key) : series.length - current.length > 1 ? [...current, s.key] : current)} className={hidden.includes(s.key) ? 'opacity-40' : ''}><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.color }} /><span>{s.label}</span></button>)}
    </div>
  </div>;
}

export function DonutPlot({ data, format, expanded = false }: { data: Array<{ name: string; value: number; color?: string }>; format: (value: number) => string; expanded?: boolean }) {
  const reduced = useReducedMotion();
  const { t } = useI18n();
  const total = data.reduce((sum, point) => sum + point.value, 0);
  if (!data.length) return <p className="py-10 text-center text-sm text-muted-foreground">{t('noDataPeriod')}</p>;
  return <div className="min-w-0 space-y-3">
    <div className={'chart-plot ' + (expanded ? 'chart-plot--expanded' : '')} dir="ltr">
      <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={30}>
        <PieChart margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="48%" outerRadius="75%" isAnimationActive={!reduced} animationDuration={600} animationEasing="ease-out">
            {data.map((d, index) => <Cell key={index} fill={d.color ?? CHART_COLORS[index % CHART_COLORS.length]} />)}
          </Pie>
          <Tooltip formatter={value => format(Number(value))} contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
    <ul className={'donut-legend ' + (expanded ? 'donut-legend--expanded' : '')} tabIndex={0}>
      {data.map((point, index) => <li key={index}>
        <span className="mt-0.5 h-2.5 w-2.5 rounded-sm" style={{ background: point.color ?? CHART_COLORS[index % CHART_COLORS.length] }} />
        <span className="min-w-0 break-words text-xs" dir="auto">{point.name}</span>
        <span className="min-w-0 text-end"><FittedValue text={format(point.value)} className="chart-legend-value" /><span className="block whitespace-nowrap text-[10px] text-muted-foreground num">{total > 0 ? (point.value / total * 100).toFixed(1) : '—'}%</span></span>
      </li>)}
    </ul>
  </div>;
}
