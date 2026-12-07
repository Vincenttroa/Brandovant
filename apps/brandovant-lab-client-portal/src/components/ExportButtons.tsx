import { useState } from 'react';
import { ChevronDown, Download, FileSpreadsheet, FileText, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@project/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@project/components/ui/dropdown-menu';
import { useI18n } from '../i18n';
import { downloadPdf, downloadXlsx, type ExportDoc } from '../lib/export';

export function ExportButtons({ build, disabled }: { build: () => ExportDoc; disabled?: boolean }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState<'pdf' | 'xlsx' | null>(null);
  const run = async (kind: 'pdf' | 'xlsx') => {
    if (busy) return;
    setBusy(kind);
    try {
      const doc = build();
      await (kind === 'pdf' ? downloadPdf(doc) : downloadXlsx(doc));
      toast.success(t('exportReady'));
    } catch {
      toast.error(t('exportFailed'));
    } finally { setBusy(null); }
  };
  return <DropdownMenu>
    <DropdownMenuTrigger asChild><Button variant="outline" size="sm" className="shrink-0" disabled={disabled || !!busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}{busy ? t('preparing') : t('download')}<ChevronDown className="h-3.5 w-3.5" /></Button></DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuItem onSelect={() => { void run('pdf'); }}><FileText className="me-2 h-4 w-4" />{t('downloadPdf')}</DropdownMenuItem>
      <DropdownMenuItem onSelect={() => { void run('xlsx'); }}><FileSpreadsheet className="me-2 h-4 w-4" />{t('downloadExcel')}</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}
