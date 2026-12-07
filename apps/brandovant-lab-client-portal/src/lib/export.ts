// Browser-only PDF and .xlsx generation. Nothing here makes a network request except loading
// the app's own bundled font file. No document content is ever uploaded.

export type Cell = string | number | null;
export type Block =
  | { type: 'heading'; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'kv'; title?: string; rows: Array<[string, string]> }
  | { type: 'table'; title: string; head: string[]; rows: Cell[][]; numFmt?: Array<string | null>; display?: string[][] }
  | { type: 'chart'; title: string; kind: 'bar' | 'line'; labels: string[]; series: Array<{ name: string; values: Array<number | null> }> };

export type ExportDoc = {
  fileName: string;
  title: string;
  subtitle: string;
  meta: Array<[string, string]>;
  blocks: Block[];
  dir: 'ltr' | 'rtl';
  lang: string;
  pageLabel: string;
};

const COMPLEX_SCRIPT = /[\u0590-\u08FF\u0E00-\u0E7F\u1100-\u11FF\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF]/;

function docText(doc: ExportDoc) {
  const parts: string[] = [doc.title, doc.subtitle, ...doc.meta.flat()];
  for (const b of doc.blocks) {
    if (b.type === 'heading' || b.type === 'paragraph') parts.push(b.text);
    if (b.type === 'kv') parts.push(b.title ?? '', ...b.rows.flat());
    if (b.type === 'table') parts.push(b.title, ...b.head, ...b.rows.flat().map(c => String(c ?? '')), ...(b.display?.flat() ?? []));
    if (b.type === 'chart') parts.push(b.title, ...b.labels, ...b.series.map(s => s.name));
  }
  return parts.join(' ');
}

function triggerDownload(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const safeSheetName = (s: string, used: Set<string>) => {
  let base = s.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 28) || 'Sheet';
  let name = base;
  let i = 2;
  while (used.has(name.toLowerCase())) name = `${base.slice(0, 25)} ${i++}`;
  used.add(name.toLowerCase());
  return name;
};

/** Genuine .xlsx with real numeric cells. Text is always written as string cells, so it can never run as a formula. */
export async function downloadXlsx(doc: ExportDoc) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Brandovant Lab Client Portal';
  wb.created = new Date();
  const used = new Set<string>();
  const rtl = doc.dir === 'rtl';
  const font = { name: 'Arial', size: 10 };

  const summary = wb.addWorksheet(safeSheetName('Summary', used), { views: [{ rightToLeft: rtl }] });
  summary.columns = [{ width: 38 }, { width: 60 }];
  summary.addRow([doc.title]).font = { ...font, bold: true, size: 14 };
  summary.addRow([doc.subtitle]).font = { ...font, italic: true };
  summary.addRow([]);
  for (const [k, v] of doc.meta) summary.addRow([k, v]).getCell(1).font = { ...font, bold: true };
  for (const b of doc.blocks) {
    if (b.type === 'heading') {
      summary.addRow([]);
      summary.addRow([b.text]).font = { ...font, bold: true, size: 12 };
    } else if (b.type === 'paragraph') {
      const r = summary.addRow([b.text]);
      summary.mergeCells(r.number, 1, r.number, 2);
      r.getCell(1).alignment = { wrapText: true, vertical: 'top' };
    } else if (b.type === 'kv') {
      if (b.title) summary.addRow([b.title]).font = { ...font, bold: true };
      for (const [k, v] of b.rows) summary.addRow([k, v]);
    }
  }

  for (const b of doc.blocks) {
    if (b.type !== 'table' && b.type !== 'chart') continue;
    const ws = wb.addWorksheet(safeSheetName(b.title, used), { views: [{ rightToLeft: rtl, state: 'frozen', ySplit: 1 }] });
    const head = b.type === 'table' ? b.head : ['', ...b.series.map(s => s.name)];
    const rows: Cell[][] = b.type === 'table' ? b.rows : b.labels.map((l, i) => [l, ...b.series.map(s => s.values[i])]);
    const hr = ws.addRow(head);
    hr.font = { ...font, bold: true, color: { argb: 'FFFFFFFF' } };
    hr.eachCell(c => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF000000' } }));
    for (const r of rows) {
      const row = ws.addRow(r.map(c => (c == null ? null : c)));
      row.eachCell((cell, col) => {
        const fmt = b.type === 'table' ? b.numFmt?.[col - 1] : '#,##0.00';
        if (typeof cell.value === 'number' && fmt) cell.numFmt = fmt;
      });
    }
    ws.columns.forEach((col, i) => {
      const max = Math.max(head[i]?.length ?? 8, ...rows.map(r => String(r[i] ?? '').length));
      col.width = Math.min(48, Math.max(10, max + 2));
    });
  }

  const buf = await wb.xlsx.writeBuffer();
  if (!buf || (buf as ArrayBuffer).byteLength < 100) throw new Error('Empty workbook');
  triggerDownload(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${doc.fileName}.xlsx`);
}

/** PDF: selectable text for Latin/Cyrillic scripts; browser-rendered pages for Arabic and Chinese, which need text shaping. */
export async function downloadPdf(doc: ExportDoc) {
  if (doc.dir === 'rtl' || COMPLEX_SCRIPT.test(docText(doc))) return renderedPdf(doc);
  return textPdf(doc);
}

// ---------- text-mode PDF ----------

async function fontBase64(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Font failed to load');
  const bytes = new Uint8Array(await res.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const BLACK: [number, number, number] = [0, 0, 0];
const RED: [number, number, number] = [226, 6, 19];
const GRAY: [number, number, number] = [110, 110, 110];
const SERIES_COLORS: Array<[number, number, number]> = [RED, [30, 30, 30], [150, 150, 150], [40, 110, 160], [210, 140, 20]];

async function textPdf(doc: ExportDoc) {
  const { jsPDF } = await import('jspdf');
  const autoTable = (await import('jspdf-autotable')).default;
  const [regular, bold] = await Promise.all([fontBase64('/fonts/Montserrat-Regular.ttf'), fontBase64('/fonts/Montserrat-Bold.ttf')]);
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  pdf.addFileToVFS('Montserrat-Regular.ttf', regular);
  pdf.addFont('Montserrat-Regular.ttf', 'Montserrat', 'normal');
  pdf.addFileToVFS('Montserrat-Bold.ttf', bold);
  pdf.addFont('Montserrat-Bold.ttf', 'Montserrat', 'bold');
  pdf.setFont('Montserrat', 'normal');
  const W = pdf.internal.pageSize.getWidth();
  const H = pdf.internal.pageSize.getHeight();
  const M = 40;
  let y = M;

  const ensure = (h: number) => {
    if (y + h > H - 50) {
      pdf.addPage();
      y = M;
    }
  };
  const text = (s: string, size: number, style: 'normal' | 'bold' = 'normal', color = BLACK) => {
    pdf.setFont('Montserrat', style);
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
    const lines = pdf.splitTextToSize(s, W - 2 * M) as string[];
    for (const line of lines) {
      ensure(size * 1.4);
      pdf.text(line, M, y + size);
      y += size * 1.4;
    }
  };

  // Header with logo
  try {
    const logo = await loadImage('/brand/logo-light.png');
    const h = 34;
    pdf.addImage(logo, 'PNG', M, y, (logo.width / logo.height) * h, h);
  } catch {
    /* logo is decorative */
  }
  pdf.setFillColor(...RED);
  pdf.rect(W - M - 60, y + 10, 60, 3, 'F');
  y += 50;
  text(doc.title, 18, 'bold');
  text(doc.subtitle, 9, 'normal', GRAY);
  y += 4;
  autoTable(pdf, {
    startY: y,
    margin: { left: M, right: M },
    body: doc.meta,
    theme: 'plain',
    styles: { font: 'Montserrat', fontSize: 8.5, cellPadding: 2 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 150 } },
  });
  y = (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14;

  for (const b of doc.blocks) {
    if (b.type === 'heading') {
      ensure(40);
      y += 6;
      pdf.setFillColor(...RED);
      pdf.rect(M, y + 2, 3, 13, 'F');
      pdf.setFont('Montserrat', 'bold');
      pdf.setFontSize(12);
      pdf.setTextColor(...BLACK);
      pdf.text(b.text, M + 9, y + 13);
      y += 22;
    } else if (b.type === 'paragraph') {
      text(b.text, 9);
      y += 4;
    } else if (b.type === 'kv' || b.type === 'table') {
      const head = b.type === 'kv' ? undefined : [b.head];
      const body = b.type === 'kv' ? b.rows : (b.display ?? b.rows.map(r => r.map(c => (c == null ? '—' : String(c)))));
      if (b.type === 'kv' && b.title) text(b.title, 10, 'bold');
      if (b.type === 'table') text(b.title, 10, 'bold');
      autoTable(pdf, {
        startY: y,
        margin: { left: M, right: M, bottom: 50 },
        head,
        body,
        showHead: 'everyPage',
        theme: b.type === 'kv' ? 'plain' : 'striped',
        styles: { font: 'Montserrat', fontSize: 8, cellPadding: 3, overflow: 'linebreak' },
        headStyles: { fillColor: BLACK, textColor: [255, 255, 255], fontStyle: 'bold' },
        columnStyles: b.type === 'kv' ? { 0: { fontStyle: 'bold', cellWidth: 190 } } : {},
      });
      y = (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14;
    } else if (b.type === 'chart') {
      ensure(200);
      text(b.title, 10, 'bold');
      drawChart(pdf, b, M, y, W - 2 * M, 160);
      y += 190;
    }
  }

  const pages = pdf.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    pdf.setPage(i);
    pdf.setFont('Montserrat', 'normal');
    pdf.setFontSize(7.5);
    pdf.setTextColor(...GRAY);
    pdf.text('Brandovant Lab Client Portal', M, H - 24);
    pdf.text(`${doc.pageLabel} ${i} / ${pages}`, W - M, H - 24, { align: 'right' });
  }
  triggerDownload(pdf.output('blob'), `${doc.fileName}.pdf`);
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

type PdfLike = {
  setDrawColor: (...c: number[]) => unknown;
  setFillColor: (...c: number[]) => unknown;
  setLineWidth: (w: number) => unknown;
  line: (a: number, b: number, c: number, d: number) => unknown;
  rect: (a: number, b: number, c: number, d: number, s?: string) => unknown;
  setFontSize: (n: number) => unknown;
  setTextColor: (...c: number[]) => unknown;
  text: (t: string, x: number, y: number, o?: Record<string, unknown>) => unknown;
};

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  return Math.ceil(v / p) * p;
}
const shortNum = (v: number) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : Math.abs(v) >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : v.toFixed(v % 1 ? 1 : 0));

function drawChart(pdf: PdfLike, b: Extract<Block, { type: 'chart' }>, x: number, y: number, w: number, h: number) {
  const vals = b.series.flatMap(s => s.values.filter((v): v is number => v != null));
  const max = niceMax(Math.max(0, ...vals));
  const left = x + 40;
  const plotW = w - 44;
  const plotH = h - 30;
  pdf.setDrawColor(220, 220, 220);
  pdf.setLineWidth(0.5);
  pdf.setFontSize(7);
  pdf.setTextColor(...GRAY);
  for (let i = 0; i <= 4; i++) {
    const gy = y + plotH - (plotH * i) / 4;
    pdf.line(left, gy, left + plotW, gy);
    pdf.text(shortNum((max * i) / 4), left - 4, gy + 2, { align: 'right' });
  }
  const n = b.labels.length || 1;
  const step = plotW / n;
  const labelEvery = Math.ceil(n / 10);
  b.labels.forEach((l, i) => {
    if (i % labelEvery === 0) pdf.text(l.slice(0, 12), left + step * i + step / 2, y + plotH + 10, { align: 'center' });
  });
  b.series.forEach((s, si) => {
    const c = SERIES_COLORS[si % SERIES_COLORS.length];
    pdf.setDrawColor(...c);
    pdf.setFillColor(...c);
    if (b.kind === 'bar') {
      const bw = (step * 0.75) / b.series.length;
      s.values.forEach((v, i) => {
        if (v == null) return;
        const bh = (Math.max(0, v) / max) * plotH;
        pdf.rect(left + step * i + step * 0.125 + bw * si, y + plotH - bh, bw, bh, 'F');
      });
    } else {
      pdf.setLineWidth(1.4);
      let prev: [number, number] | null = null;
      s.values.forEach((v, i) => {
        if (v == null) {
          prev = null; // gap for missing days
          return;
        }
        const pt: [number, number] = [left + step * i + step / 2, y + plotH - (Math.max(0, v) / max) * plotH];
        if (prev) pdf.line(prev[0], prev[1], pt[0], pt[1]);
        pdf.rect(pt[0] - 1.2, pt[1] - 1.2, 2.4, 2.4, 'F');
        prev = pt;
      });
    }
    pdf.rect(left + si * 110, y + plotH + 18, 8, 6, 'F');
    pdf.setTextColor(...BLACK);
    pdf.text(s.name.slice(0, 22), left + si * 110 + 12, y + plotH + 24);
    pdf.setTextColor(...GRAY);
  });
}

// ---------- rendered PDF (complex scripts) ----------

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function svgChart(b: Extract<Block, { type: 'chart' }>) {
  const w = 700;
  const h = 200;
  const vals = b.series.flatMap(s => s.values.filter((v): v is number => v != null));
  const max = niceMax(Math.max(0, ...vals));
  const left = 50;
  const plotW = w - 60;
  const plotH = h - 50;
  const n = b.labels.length || 1;
  const step = plotW / n;
  const colors = ['#E20613', '#1e1e1e', '#969696', '#286ea0', '#d28c14'];
  let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" direction="ltr" font-family="inherit" font-size="10">`;
  for (let i = 0; i <= 4; i++) {
    const gy = 10 + plotH - (plotH * i) / 4;
    out += `<line x1="${left}" x2="${left + plotW}" y1="${gy}" y2="${gy}" stroke="#ddd"/><text x="${left - 6}" y="${gy + 3}" text-anchor="end" fill="#666">${shortNum((max * i) / 4)}</text>`;
  }
  const every = Math.ceil(n / 10);
  b.labels.forEach((l, i) => {
    if (i % every === 0) out += `<text x="${left + step * i + step / 2}" y="${plotH + 24}" text-anchor="middle" fill="#666">${esc(l.slice(0, 14))}</text>`;
  });
  b.series.forEach((s, si) => {
    const c = colors[si % colors.length];
    if (b.kind === 'bar') {
      const bw = (step * 0.75) / b.series.length;
      s.values.forEach((v, i) => {
        if (v == null) return;
        const bh = (Math.max(0, v) / max) * plotH;
        out += `<rect x="${left + step * i + step * 0.125 + bw * si}" y="${10 + plotH - bh}" width="${bw}" height="${bh}" fill="${c}"/>`;
      });
    } else {
      let d = '';
      let pen = false;
      s.values.forEach((v, i) => {
        if (v == null) return void (pen = false);
        const px = left + step * i + step / 2;
        const py = 10 + plotH - (Math.max(0, v) / max) * plotH;
        d += `${pen ? 'L' : 'M'}${px},${py} `;
        pen = true;
      });
      out += `<path d="${d}" fill="none" stroke="${c}" stroke-width="2"/>`;
    }
    out += `<rect x="${left + si * 160}" y="${h - 14}" width="10" height="8" fill="${c}"/><text x="${left + si * 160 + 14}" y="${h - 7}">${esc(s.name)}</text>`;
  });
  return out + '</svg>';
}

function htmlFor(doc: ExportDoc) {
  const table = (head: string[] | null, rows: string[][], kv = false) =>
    `<table style="width:100%;border-collapse:collapse;font-size:11px;margin:4px 0 14px">${
      head ? `<thead><tr>${head.map(h => `<th style="background:#000;color:#fff;padding:5px;text-align:start">${esc(h)}</th>`).join('')}</tr></thead>` : ''
    }<tbody>${rows
      .map(
        (r, i) =>
          `<tr style="background:${!kv && i % 2 ? '#f4f4f4' : '#fff'}">${r
            .map((c, j) => `<td style="padding:4px 5px;border-bottom:1px solid #eee;${kv && j === 0 ? 'font-weight:700;width:38%' : ''}"><bdi>${esc(c)}</bdi></td>`)
            .join('')}</tr>`,
      )
      .join('')}</tbody></table>`;
  let body = `<div style="display:flex;justify-content:space-between;align-items:center"><img src="/brand/logo-light.png" style="height:40px"/><div style="width:60px;height:3px;background:#E20613"></div></div>
  <h1 style="font-size:22px;margin:18px 0 4px">${esc(doc.title)}</h1><p style="color:#666;font-size:11px;margin:0 0 10px">${esc(doc.subtitle)}</p>${table(null, doc.meta, true)}`;
  for (const b of doc.blocks) {
    if (b.type === 'heading') body += `<h2 style="font-size:15px;margin:16px 0 6px;border-inline-start:3px solid #E20613;padding-inline-start:8px">${esc(b.text)}</h2>`;
    else if (b.type === 'paragraph') body += `<p style="font-size:11px;line-height:1.6;margin:4px 0">${esc(b.text)}</p>`;
    else if (b.type === 'kv') body += (b.title ? `<h3 style="font-size:12px;margin:8px 0 2px">${esc(b.title)}</h3>` : '') + table(null, b.rows, true);
    else if (b.type === 'table')
      body += `<h3 style="font-size:12px;margin:8px 0 2px">${esc(b.title)}</h3>` + table(b.head, b.display ?? b.rows.map(r => r.map(c => (c == null ? '—' : String(c)))));
    else body += `<h3 style="font-size:12px;margin:8px 0 2px">${esc(b.title)}</h3><div dir="ltr">${svgChart(b)}</div>`;
  }
  return body;
}

async function renderedPdf(doc: ExportDoc) {
  const [{ jsPDF }, html2canvas] = await Promise.all([import('jspdf'), import('html2canvas').then(m => m.default)]);
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.dir = doc.dir;
  host.lang = doc.lang;
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:794px;padding:40px;background:#fff;color:#000;font-family:var(--font-sans);box-sizing:border-box`;
  host.innerHTML = htmlFor(doc);
  document.body.appendChild(host);
  try {
    await document.fonts?.ready;
    await Promise.all(Array.from(host.querySelectorAll('img')).map(img => (img.complete ? null : new Promise(r => ((img.onload = r), (img.onerror = r))))));
    // Page breaks: move any block that would straddle a page boundary to the next page.
    const pageH = 1123;
    const kids = Array.from(host.children) as HTMLElement[];
    for (const el of kids) {
      const top = el.offsetTop;
      const bottom = top + el.offsetHeight;
      const pageEnd = Math.floor(top / pageH) * pageH + pageH - 40;
      if (bottom > pageEnd && el.offsetHeight < pageH - 80 && el.tagName !== 'TABLE') el.style.marginTop = `${pageEnd - top + 40 + 40}px`;
    }
    const canvas = await html2canvas(host, { scale: 2, backgroundColor: '#ffffff', useCORS: false, logging: false });
    const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
    const W = pdf.internal.pageSize.getWidth();
    const H = pdf.internal.pageSize.getHeight();
    const pxPerPage = Math.floor((canvas.width * H) / W);
    const pages = Math.max(1, Math.ceil(canvas.height / pxPerPage));
    for (let p = 0; p < pages; p++) {
      const slice = document.createElement('canvas');
      slice.width = canvas.width;
      slice.height = Math.min(pxPerPage, canvas.height - p * pxPerPage);
      slice.getContext('2d')!.drawImage(canvas, 0, -p * pxPerPage);
      if (p > 0) pdf.addPage();
      pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, W, (slice.height * W) / canvas.width);
      pdf.setFontSize(8);
      pdf.setTextColor(120, 120, 120);
      pdf.text(`${p + 1} / ${pages}`, W - 40, H - 20, { align: 'right' });
    }
    triggerDownload(pdf.output('blob'), `${doc.fileName}.pdf`);
  } finally {
    host.remove();
  }
}
