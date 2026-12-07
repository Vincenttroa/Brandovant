import { Children, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { animate, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '../../i18n';

export function AnimatedNumber({ value, format }: { value: number | null; format: (value: number | null) => string }) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const current = useRef(value);
  useEffect(() => {
    if (value == null || current.current == null || reduced) {
      current.current = value;
      setDisplay(value);
      return;
    }
    const animation = animate(current.current, value, {
      duration: 0.5, ease: 'easeOut',
      onUpdate: next => { current.current = next; setDisplay(next); },
    });
    return () => animation.stop();
  }, [value, reduced]);
  return <bdi className="num" aria-label={format(value)}>{format(value == null ? null : display)}</bdi>;
}

/** Fit the complete formatted value, including the currency, without rounding or wrapping it. */
export function FittedValue({ text, children, className = '' }: { text: string; children?: ReactNode; className?: string }) {
  const root = useRef<HTMLSpanElement>(null);
  const measure = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState<number>();
  const lastText = useRef(text);
  const [previousText, setPreviousText] = useState(text);
  useLayoutEffect(() => {
    const prior = lastText.current;
    setPreviousText(current => current.length >= prior.length ? current : prior);
    lastText.current = text;
    const timer = setTimeout(() => setPreviousText(text), 650);
    return () => clearTimeout(timer);
  }, [text]);
  useLayoutEffect(() => {
    const fit = () => {
      if (!root.current || !measure.current) return;
      const base = parseFloat(getComputedStyle(root.current).fontSize);
      const available = root.current.clientWidth - 1;
      if (available <= 0) return;
      measure.current.style.fontSize = base + 'px';
      let fitted = base;
      if (measure.current.getBoundingClientRect().width > available) {
        let low = 0, high = base;
        // Measure actual font glyphs; hinting can make proportional scaling inaccurate.
        for (let i = 0; i < 8; i++) {
          const candidate = (low + high) / 2;
          measure.current.style.fontSize = candidate + 'px';
          if (measure.current.getBoundingClientRect().width <= available) low = candidate;
          else high = candidate;
        }
        fitted = low;
      }
      measure.current.style.fontSize = '';
      setSize(fitted);
    };
    fit();
    const observer = new ResizeObserver(fit);
    if (root.current) observer.observe(root.current);
    if (measure.current) observer.observe(measure.current);
    let disposed = false;
    void document.fonts?.ready.then(() => { if (!disposed) fit(); });
    return () => { disposed = true; observer.disconnect(); };
  }, [text, previousText]);
  return <span ref={root} className={'fitted-value num ' + className} title={text}>
    <span ref={measure} className="fitted-value__measure" aria-hidden><span className="block">{text}</span><span className="block">{previousText}</span></span>
    <span className="fitted-value__text" style={{ fontSize: size }}>{children ?? text}</span>
  </span>;
}

export function KpiGrid({ children, label }: { children: ReactNode; label: string }) {
  return <div className="kpi-region"><div className="kpi-grid" role="group" aria-label={label}>{children}</div></div>;
}

/** Native scrolling stays local to this rail; one unshrinkable slide fills a phone viewport. */
export function ChartCarousel({ children, label }: { children: ReactNode; label: string }) {
  const items = Children.toArray(children);
  const rail = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const reduced = useReducedMotion();
  const { t, dir } = useI18n();
  const update = () => {
    const root = rail.current;
    if (!root) return;
    const edge = root.getBoundingClientRect();
    let nearest = 0;
    let distance = Infinity;
    Array.from(root.children).forEach((child, index) => {
      const rect = child.getBoundingClientRect();
      const gap = Math.abs(dir === 'rtl' ? edge.right - rect.right : edge.left - rect.left);
      if (gap < distance) { distance = gap; nearest = index; }
    });
    setActive(nearest);
  };
  useEffect(() => {
    const root = rail.current;
    if (!root) return;
    const observer = new ResizeObserver(update);
    observer.observe(root);
    update();
    return () => observer.disconnect();
  }, [items.length, dir]);
  const go = (index: number) => {
    const root = rail.current;
    const child = root?.children[Math.max(0, Math.min(index, items.length - 1))] as HTMLElement | undefined;
    if (!root || !child) return;
    const a = root.getBoundingClientRect();
    const b = child.getBoundingClientRect();
    root.scrollBy({ left: dir === 'rtl' ? b.right - a.right : b.left - a.left, behavior: reduced ? 'auto' : 'smooth' });
  };
  const firstDot = Math.max(0, Math.min(active - 3, items.length - 7));
  const dots = Array.from({ length: Math.min(7, items.length) }, (_, i) => firstDot + i);
  return <div className="chart-carousel" style={{ '--chart-count': Math.min(3, items.length), '--chart-tablet-count': Math.min(2, items.length) } as CSSProperties} role="region" aria-roledescription="carousel" aria-label={label}>
    <div ref={rail} onScroll={update} className="chart-carousel__track" tabIndex={items.length > 1 ? 0 : undefined} onKeyDown={event => {
      if (event.target !== event.currentTarget) return;
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        go(active + ((event.key === 'ArrowRight') === (dir !== 'rtl') ? 1 : -1));
      }
    }}>
      {items.map((child, index) => <div key={(child as { key?: string }).key ?? index} className="chart-carousel__slide">{child}</div>)}
    </div>
    {items.length > 1 && <div className="chart-carousel__navigation">
      <button type="button" className="chart-icon-button" disabled={active === 0} aria-label={t('previousChart')} onClick={() => go(active - 1)}><ChevronLeft className="h-4 w-4 rtl:rotate-180" /></button>
      <div className="flex flex-wrap items-center justify-center gap-1" role="group" aria-label={label}>
        {dots.map(index => <button key={index} type="button" className="flex h-8 w-8 items-center justify-center" aria-label={label + ' ' + (index + 1) + ' / ' + items.length} aria-current={active === index ? 'true' : undefined} onClick={() => go(index)}><span className={'carousel-dot ' + (active === index ? 'is-active' : '')} /></button>)}
      </div>
      <button type="button" className="chart-icon-button" disabled={active === items.length - 1} aria-label={t('nextChart')} onClick={() => go(active + 1)}><ChevronRight className="h-4 w-4 rtl:rotate-180" /></button>
    </div>}
  </div>;
}

export function DashboardSkeleton() {
  return <div role="status" aria-label="Loading report" className="min-w-0 space-y-4">
    <div className="dashboard-skeleton h-8 w-48 max-w-full rounded-md" />
    <div className="dashboard-skeleton h-11 w-full rounded-lg" />
    <KpiGrid label="Loading metrics">{[0, 1, 2, 3].map(i => <div key={i} className="dashboard-skeleton h-36 min-w-0 rounded-xl" />)}</KpiGrid>
    <div className="grid min-w-0 gap-3 md:grid-cols-2">{[0, 1].map(i => <div key={i} className="dashboard-skeleton h-80 min-w-0 rounded-xl" />)}</div>
  </div>;
}
