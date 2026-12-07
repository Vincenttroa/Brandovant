import { createFileRoute, Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, CheckCircle2, Download, FileUp, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@project/components/ui/button';
import { Label } from '@project/components/ui/label';
import { Badge } from '@project/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@project/components/ui/table';
import { PageHeader } from '../../components/AppShell';
import { BusinessSelect, campaignsQuery, CampaignPicker, EmptyHint } from '../../components/admin/shared';
import { adminLookupDaily, adminSaveDailyDrafts } from '../../lib/admin-data.functions';
import { BASE_FIELDS, METRICS, type DailyValues } from '../../lib/metrics';
import { guessMapping, parseCsv, parseDate, parseNumberCell, parseXlsx, TEMPLATE_HEADERS, type DateFmt, type Sheet } from '../../lib/importParse';
import { useI18n, type DictKey } from '../../i18n';

export const Route = createFileRoute('/admin/import')({ component: ImportPage });

type Status = 'new' | 'revision' | 'draftUpdate' | 'unchanged' | 'error';
type PreviewRow = { line: number; campaignId: string; campaignName: string; date: string; values: DailyValues; errors: string[]; status: Status; changed: string[] };

async function downloadTemplate(kind: 'csv' | 'xlsx') {
  const headers = TEMPLATE_HEADERS(BASE_FIELDS);
  if (kind === 'csv') {
    const blob = new Blob([headers.join(',') + '\n2026-01-31,120000000000000001,1500.50,32000,21000,410,350,12,18000,,,,,\n'], { type: 'text/csv' });
    return save(blob, 'daily-results-template.csv');
  }
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Daily results');
  ws.addRow(headers).font = { bold: true };
  ws.getColumn(1).numFmt = '@';
  ws.getColumn(2).numFmt = '@'; // Meta campaign IDs must stay text to keep every digit
  ws.addRow(['2026-01-31', '120000000000000001', 1500.5, 32000, 21000, 410, 350, 12, 18000]);
  ws.columns.forEach(c => (c.width = 18));
  save(new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'daily-results-template.xlsx');
}
function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function ImportPage() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [businessId, setBusinessId] = useState('');
  const [assign, setAssign] = useState<'single' | 'byId'>('single');
  const [campaignId, setCampaignId] = useState('');
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [fileName, setFileName] = useState('');
  const [mapping, setMapping] = useState<Record<string, number>>({});
  const [dateFmt, setDateFmt] = useState<DateFmt>('auto');
  const [preview, setPreview] = useState<PreviewRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const camps = useQuery({ ...campaignsQuery(businessId), enabled: !!businessId });
  const fields = ['date', ...(assign === 'byId' ? ['metaCampaignId'] : []), ...BASE_FIELDS];

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setPreview(null);
    setSheet(null);
    setFileName('');
    setMapping({});
    const ext = f.name.split('.').pop()?.toLowerCase();
    if (ext !== 'csv' && ext !== 'xlsx') return toast.error('Use a .csv or .xlsx file. Macro-enabled (.xlsm) and legacy .xls files are not accepted.');
    if (f.size > 5 * 1024 * 1024) return toast.error('File is larger than 5 MB.');
    setBusy(true);
    try {
      const s = ext === 'csv' ? await parseCsv(f) : await parseXlsx(f);
      if (!s.rows.length) throw new Error('No data rows found.');
      if (s.rows.length > 3000) throw new Error('Up to 3,000 rows per import.');
      setSheet(s);
      setFileName(f.name);
      setMapping(guessMapping(s.headers, ['date', 'metaCampaignId', ...BASE_FIELDS]) as Record<string, number>);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not read the file.');
    } finally {
      setBusy(false);
    }
  };

  const buildPreview = async () => {
    if (!sheet) return;
    setBusy(true);
    try {
      const byMetaId = new Map((camps.data ?? []).filter(c => c.metaCampaignId).map(c => [c.metaCampaignId, c]));
      const single = camps.data?.find(c => c.id === campaignId);
      const seen = new Set<string>();
      const rows: PreviewRow[] = sheet.rows.map((r, i) => {
        const errors: string[] = [];
        const cell = (f: string) => (mapping[f] >= 0 ? r[mapping[f]] ?? { text: '' } : { text: '' });
        const date = parseDate(cell('date'), dateFmt);
        if (!date) errors.push(dateFmt === 'auto' && /^\d{1,2}[-/.]\d{1,2}[-/.]\d{4}$/.test(cell('date').text) ? 'Ambiguous date — choose DD/MM/YYYY or MM/DD/YYYY' : `Invalid date "${cell('date').text}"`);
        let camp = single;
        if (assign === 'byId') {
          const idCell = cell('metaCampaignId');
          if (idCell.unsafe) errors.push(idCell.unsafe);
          camp = byMetaId.get(idCell.text.replace(/\s/g, ''));
          if (!camp) errors.push(`No campaign of this client has Meta campaign ID "${idCell.text}"`);
        }
        const values: DailyValues = {};
        for (const f of BASE_FIELDS) {
          if (mapping[f] < 0 || mapping[f] == null) { values[f] = null; continue; }
          const p = parseNumberCell(cell(f));
          if (p.error) errors.push(`${f}: ${p.error}`);
          else if (p.value != null && p.value < 0) errors.push(`${f}: negative value`);
          else if (p.value != null && METRICS[f].kind === 'count' && !Number.isInteger(p.value)) errors.push(`${f}: must be a whole number`);
          values[f] = p.error ? null : p.value;
        }
        if (!BASE_FIELDS.some(f => values[f] != null)) errors.push('No metric values in this row');
        const key = `${camp?.id}|${date}`;
        if (camp && date) {
          if (seen.has(key)) errors.push('Duplicate campaign + date in this file');
          seen.add(key);
        }
        return { line: i + 2, campaignId: camp?.id ?? '', campaignName: camp?.name ?? '—', date: date ?? '', values, errors, status: errors.length ? 'error' : 'new', changed: [] };
      });
      const valid = rows.filter(r => !r.errors.length);
      const existing = valid.length ? await adminLookupDaily({ data: { businessId, keys: valid.map(r => ({ campaignId: r.campaignId, date: r.date })) } }) : { published: [], drafts: [] };
      const pub = new Map(existing.published.map(p => [`${p.campaignId}|${p.date}`, p]));
      const dr = new Map(existing.drafts.map(p => [`${p.campaignId}|${p.date}`, p]));
      for (const r of valid) {
        const k = `${r.campaignId}|${r.date}`;
        const p = pub.get(k);
        const ref = dr.get(k) ?? p;
        r.changed = ref ? BASE_FIELDS.filter(f => (ref.values[f] ?? null) !== (r.values[f] ?? null)) : [];
        r.status = dr.has(k) ? (r.changed.length ? 'draftUpdate' : 'unchanged') : p ? (r.changed.length ? 'revision' : 'unchanged') : 'new';
      }
      setPreview(rows);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Preview failed');
    } finally {
      setBusy(false);
    }
  };

  const commit = useMutation({
    mutationFn: async () => {
      const rows = (preview ?? []).filter(r => r.status === 'new' || r.status === 'revision' || r.status === 'draftUpdate');
      for (let i = 0; i < rows.length; i += 500) {
        await adminSaveDailyDrafts({ data: { businessId, source: `import:${fileName}`.slice(0, 60), rows: rows.slice(i, i + 500).map(r => ({ campaignId: r.campaignId, date: r.date, values: r.values })) } });
      }
      return rows.length;
    },
    onSuccess: async n => {
      toast.success(`${n} row(s) saved as drafts. Review and publish them in Drafts and Publishing.`);
      setPreview(null);
      setSheet(null);
      await qc.invalidateQueries({ queryKey: ['daily'] });
      await qc.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: e => toast.error(e.message),
  });

  const counts = useMemo(() => {
    const c: Record<Status, number> = { new: 0, revision: 0, draftUpdate: 0, unchanged: 0, error: 0 };
    for (const r of preview ?? []) c[r.status]++;
    return c;
  }, [preview]);
  const ready = businessId && (assign === 'byId' || campaignId);

  return (
    <div className="space-y-4">
      <Link to="/admin/daily" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />Daily Performance</Link>
      <PageHeader title="Import daily results" description="CSV or Excel (.xlsx). Imports only create drafts — nothing is published automatically and published data is never overwritten." actions={
        <div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => downloadTemplate('csv')}><Download className="h-4 w-4" />CSV template</Button><Button variant="outline" size="sm" onClick={() => downloadTemplate('xlsx')}><Download className="h-4 w-4" />Excel template</Button></div>
      } />
      <section className="panel space-y-3 p-4">
        <p className="text-sm font-semibold">1. Client and campaign assignment</p>
        <div className="flex flex-wrap items-center gap-2">
          <BusinessSelect value={businessId} onChange={v => { setBusinessId(v); setCampaignId(''); setPreview(null); }} />
          <Tabs value={assign} onValueChange={v => { setAssign(v as typeof assign); setPreview(null); }}>
            <TabsList><TabsTrigger value="single">One campaign for all rows</TabsTrigger><TabsTrigger value="byId">Match by Meta campaign ID column</TabsTrigger></TabsList>
          </Tabs>
          {assign === 'single' && <CampaignPicker businessId={businessId} value={campaignId} onChange={v => { setCampaignId(v); setPreview(null); }} />}
        </div>
      </section>
      {ready && (
        <section className="panel space-y-3 p-4">
          <p className="text-sm font-semibold">2. File</p>
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed p-4 hover:bg-accent">
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <FileUp className="h-5 w-5" />}
            <span className="text-sm">{fileName || 'Choose a .csv or .xlsx file'}</span>
            <input type="file" accept=".csv,.xlsx" className="sr-only" disabled={busy || commit.isPending} onChange={e => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
        </section>
      )}
      {ready && sheet && (
        <section className="panel space-y-3 p-4">
          <p className="text-sm font-semibold">3. Column mapping and date format</p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {fields.map(f => (
              <div key={f} className="space-y-1">
                <Label className="text-xs">{f === 'date' ? 'Reporting date' : f === 'metaCampaignId' ? 'Meta campaign ID' : t(`m_${f}` as DictKey)}</Label>
                <Select value={String(mapping[f] ?? -1)} onValueChange={v => { setMapping(m => ({ ...m, [f]: Number(v) })); setPreview(null); }}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="-1">— Not in file —</SelectItem>
                    {sheet.headers.map((h, i) => <SelectItem key={i} value={String(i)}>{h || `Column ${i + 1}`}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            ))}
            <div className="space-y-1">
              <Label className="text-xs">Date format</Label>
              <Select value={dateFmt} onValueChange={v => { setDateFmt(v as DateFmt); setPreview(null); }}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto (YYYY-MM-DD / Excel dates)</SelectItem>
                  <SelectItem value="ymd">YYYY-MM-DD</SelectItem>
                  <SelectItem value="dmy">DD/MM/YYYY</SelectItem>
                  <SelectItem value="mdy">MM/DD/YYYY</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <Button onClick={buildPreview} disabled={busy || mapping.date == null || mapping.date < 0}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Preview import</Button>
        </section>
      )}
      {!ready && <EmptyHint>Choose the client business and how rows are assigned to campaigns.</EmptyHint>}
      {preview && (
        <section className="panel space-y-3 p-4">
          <p className="text-sm font-semibold">4. Review</p>
          <div className="flex flex-wrap gap-2 text-xs">
            <Badge>{counts.new} new drafts</Badge>
            <Badge variant="secondary">{counts.revision} draft revisions of published data</Badge>
            <Badge variant="secondary">{counts.draftUpdate} updates to existing drafts</Badge>
            <Badge variant="outline">{counts.unchanged} unchanged (skipped)</Badge>
            <Badge variant="destructive">{counts.error} with errors (skipped)</Badge>
          </div>
          <div className="max-h-[480px] overflow-auto">
            <Table>
              <TableHeader className="sticky top-0 bg-card"><TableRow><TableHead>Row</TableHead><TableHead>Campaign</TableHead><TableHead>Date</TableHead><TableHead>Result</TableHead><TableHead>Details</TableHead></TableRow></TableHeader>
              <TableBody>
                {preview.map(r => (
                  <TableRow key={r.line}>
                    <TableCell className="num">{r.line}</TableCell>
                    <TableCell dir="auto">{r.campaignName}</TableCell>
                    <TableCell className="num">{r.date || '—'}</TableCell>
                    <TableCell>
                      {r.status === 'error' ? <span className="flex items-center gap-1 text-destructive"><AlertTriangle className="h-3.5 w-3.5" />Error</span> : <span className="flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5 text-success" />{{ new: 'New draft', revision: 'Revision → draft', draftUpdate: 'Update draft', unchanged: 'Unchanged' }[r.status]}</span>}
                    </TableCell>
                    <TableCell className="text-xs">{r.errors.length ? r.errors.join('; ') : r.changed.length && r.status !== 'new' ? `Changes: ${r.changed.join(', ')}` : ''}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Button onClick={() => commit.mutate()} disabled={commit.isPending || !(counts.new + counts.revision + counts.draftUpdate)}>
            {commit.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Save {counts.new + counts.revision + counts.draftUpdate} row(s) as drafts
          </Button>
        </section>
      )}
    </div>
  );
}
