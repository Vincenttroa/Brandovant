import { useRouter, type ErrorComponentProps } from '@tanstack/react-router';
import { Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@project/components/ui/button';

export function LoadingPanel({ label = 'Loading your workspace…' }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="flex min-h-40 items-center justify-center gap-3 p-6 text-sm text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
      <span>{label}</span>
    </div>
  );
}

export function LoadFailure({ onRetry, title = 'This page could not be loaded.', retryLabel = 'Try again' }: { onRetry: () => void; title?: string; retryLabel?: string }) {
  return (
    <div role="alert" className="panel flex min-h-40 flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-sm">{title}</p>
      <Button variant="outline" onClick={onRetry}><RefreshCw className="h-4 w-4" />{retryLabel}</Button>
    </div>
  );
}

export function RouteLoadError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <main className="mx-auto max-w-xl px-4 py-12">
      <LoadFailure onRetry={() => { reset(); void router.invalidate(); }} />
    </main>
  );
}
