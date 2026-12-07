import { cn } from '@project/components/lib/utils';

/** The supplied Brandovant Lab logo, cropped from the brand board (black on light, white on dark; red accent kept). */
export function Logo({ variant = 'full', className }: { variant?: 'full' | 'mark'; className?: string }) {
  const base = variant === 'full' ? '/brand/logo' : '/brand/mark';
  return (
    <span className={cn('inline-flex shrink-0', className)}>
      <img src={`${base}-light.png`} alt="Brandovant Lab" className="h-full w-auto object-contain dark:hidden" />
      <img src={`${base}-dark.png`} alt="Brandovant Lab" className="hidden h-full w-auto object-contain dark:block" />
    </span>
  );
}

export function AccentStripes({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn('inline-flex gap-1', className)}>
      <span className="h-full w-2 -skew-x-[30deg] bg-foreground" />
      <span className="h-full w-2 -skew-x-[30deg] bg-muted-foreground/40" />
      <span className="h-full w-2 -skew-x-[30deg] bg-brand" />
    </span>
  );
}
