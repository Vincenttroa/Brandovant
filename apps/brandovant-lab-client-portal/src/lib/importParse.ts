import type { BaseField } from './metrics';

export type RawCell = { text: string; num?: number; date?: string; unsafe?: string };
export type Sheet = { headers: string[]; rows: RawCell[][] };

/** Parses CSV text into string cells. Nothing is evaluated: a cell starting with "=" stays text and is flagged. */
export async function parseCsv(file: File): Promise<Sheet> {
  const Papa = (await import('papaparse')).default;
  const text = await file.text();
  const res = Papa.parse<string[]>(text, { skipEmptyLines: 'greedy' });
  const [head = [], ...body] = res.data;
  return {
    headers: head.map(h => String(h).trim()),
    rows: body.map(r => r.map(c => {
      const text = String(c ?? '').trim();
      return /^[=+@]/.test(text) || /^-[A-Za-z(]/.test(text) ? { text, unsafe: 'Looks like a formula — not evaluated' } : { text };
    })),
  };
}

/** Reads the first worksheet of an .xlsx file as plain values. Formulas, errors and macros are never executed. */
export async function parseXlsx(file: File): Promise<Sheet> {
  const ExcelJS = (await import('exceljs')).default;
  const bytes = await file.arrayBuffer();
  let wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(bytes);
  } catch {
    try {
      const { normalizeXlsxNamespaces } = await import('./xlsxNamespaces');
      const normalized = await normalizeXlsxNamespaces(bytes);
      if (!normalized) throw new Error('No compatible workbook content found.');
      wb = new ExcelJS.Workbook();
      await wb.xlsx.load(normalized);
    } catch {
      throw new Error('This Excel file could not be read. Open it in Excel or Google Sheets and save a new .xlsx copy, or upload a CSV file.');
    }
  }
  const ws = wb.worksheets[0];
  if (!ws) throw new Error('The workbook has no worksheets.');
  const grid: RawCell[][] = [];
  ws.eachRow({ includeEmpty: false }, row => {
    const cells: RawCell[] = [];
    for (let c = 1; c <= ws.columnCount; c++) cells.push(readCell(row.getCell(c).value));
    grid.push(cells);
  });
  const [head = [], ...rows] = grid;
  return { headers: head.map(h => h.text), rows: rows.filter(r => r.some(c => c.text)) };
}

function readCell(v: unknown): RawCell {
  if (v == null) return { text: '' };
  if (typeof v === 'number') {
    const text = Number.isSafeInteger(v) || !Number.isInteger(v) ? String(v) : v.toLocaleString('en-US', { useGrouping: false });
    return { text, num: v, unsafe: Math.abs(v) > 999_999_999_999_999 ? 'Long number stored as a number in Excel — digits may be lost. Format the column as Text.' : undefined };
  }
  if (typeof v === 'string') return { text: v.trim() };
  if (typeof v === 'boolean') return { text: String(v) };
  if (v instanceof Date) {
    const iso = `${v.getUTCFullYear()}-${String(v.getUTCMonth() + 1).padStart(2, '0')}-${String(v.getUTCDate()).padStart(2, '0')}`;
    return { text: iso, date: iso };
  }
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if ('formula' in o || 'sharedFormula' in o) return { text: '', unsafe: 'Formula cell — formulas are not evaluated. Paste values instead.' };
    if ('error' in o) return { text: '', unsafe: `Excel error ${String(o.error)}` };
    if ('richText' in o && Array.isArray(o.richText)) return { text: (o.richText as { text: string }[]).map(r => r.text).join('').trim() };
    if ('text' in o) return { text: String(o.text).trim() };
  }
  return { text: '', unsafe: 'Unsupported cell type' };
}

export type DateFmt = 'auto' | 'ymd' | 'dmy' | 'mdy';

export function parseDate(cell: RawCell, fmt: DateFmt): string | null {
  if (cell.date) return cell.date;
  const s = cell.text.trim();
  let y: number, m: number, d: number;
  let mm = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (mm && (fmt === 'auto' || fmt === 'ymd')) [y, m, d] = [+mm[1], +mm[2], +mm[3]];
  else {
    mm = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    if (!mm || fmt === 'ymd') return null;
    if (fmt === 'auto') return null; // ambiguous — admin must choose DD/MM or MM/DD
    [d, m, y] = fmt === 'dmy' ? [+mm[1], +mm[2], +mm[3]] : [+mm[2], +mm[1], +mm[3]];
  }
  const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const dt = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(dt.getTime()) || dt.getUTCDate() !== d ? null : iso;
}

export function parseNumberCell(cell: RawCell): { value: number | null; error?: string } {
  if (cell.unsafe) return { value: null, error: cell.unsafe };
  if (cell.num != null) return { value: cell.num };
  const s = cell.text.replace(/[,\s₱$€£]/g, '');
  if (!s) return { value: null };
  const n = Number(s);
  return Number.isFinite(n) ? { value: n } : { value: null, error: `"${cell.text}" is not a number` };
}

const GUESS: Record<string, RegExp> = {
  date: /^(date|day|reporting.?date|reporting.?starts?)$/i,
  metaCampaignId: /campaign.?id/i,
  spend: /^(spend|amount.?spent)/i,
  impressions: /^impressions$/i,
  dailyReach: /^(daily.?)?reach$/i,
  linkClicks: /^link.?clicks$/i,
  landingPageViews: /landing.?page.?views/i,
  purchases: /^purchases$/i,
  purchaseValue: /purchase.*value/i,
  leads: /^leads$/i,
  messagingConversations: /messaging.?conversations/i,
  postEngagements: /post.?engagement/i,
  videoViews3s: /(3.?second|3s).*(video|play)|video.?views.?3s/i,
  thruPlays: /thru.?plays?/i,
};

export function guessMapping(headers: string[], fields: string[]): Record<string, number | -1> {
  const out: Record<string, number | -1> = {};
  for (const f of fields) out[f] = headers.findIndex(h => GUESS[f]?.test(h.trim()) || h.trim().toLowerCase() === f.toLowerCase());
  return out;
}

export const TEMPLATE_HEADERS = (fields: readonly BaseField[]) => ['date', 'metaCampaignId', ...fields];
