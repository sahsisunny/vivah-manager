import { and, asc, eq, isNull } from 'drizzle-orm';
import * as XLSX from 'xlsx';
import { db } from '@/db/client';
import { event, wedding } from '@/db/schema';
import {
  ensureDir,
  getExportsDir,
  printHtmlToPdf,
  writeBase64File,
  writeTextFile,
} from '@/adapters/files';
import { formatDateShort, formatTime } from '@/utils/dates';

export type CellValue = string | number | boolean | null | undefined;

export interface ExportSheetInput {
  name: string;
  headers: string[];
  rows: CellValue[][];
}

function escapeCsvCell(val: CellValue): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates a UTF-8 BOM CSV string so Microsoft Excel opens Devanagari/Hindi text cleanly.
 */
export function toCsvWithBom(headers: string[], rows: CellValue[][]): string {
  const lines: string[] = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

export async function exportCsvFile(
  filenamePrefix: string,
  headers: string[],
  rows: CellValue[][]
): Promise<string> {
  const exportsDir = getExportsDir();
  await ensureDir(exportsDir);
  const uri = `${exportsDir}${filenamePrefix}-${Date.now()}.csv`;
  const csv = toCsvWithBom(headers, rows);
  await writeTextFile(uri, csv);
  return uri;
}

export async function exportSheetXlsx(
  weddingId: string,
  sheets: ExportSheetInput[],
  filePrefix = 'vivah-export'
): Promise<string> {
  const exportsDir = getExportsDir();
  await ensureDir(exportsDir);

  const wb = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const aoa: CellValue[][] = [sheet.headers, ...sheet.rows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const safeName = sheet.name.slice(0, 31).replace(/[\\/*?:[\]]/g, '_');
    XLSX.utils.book_append_sheet(wb, ws, safeName || 'Sheet1');
  }

  const base64 = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' }) as string;
  const uri = `${exportsDir}${filePrefix}-${weddingId}-${Date.now()}.xlsx`;
  await writeBase64File(uri, base64);
  return uri;
}

function escapeHtml(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function exportSchedulePdf(weddingId: string): Promise<string> {
  const [wed] = await db
    .select()
    .from(wedding)
    .where(and(eq(wedding.id, weddingId), isNull(wedding.deletedAt)))
    .limit(1);

  const events = await db
    .select()
    .from(event)
    .where(and(eq(event.weddingId, weddingId), isNull(event.deletedAt)))
    .orderBy(asc(event.startAt));

  const title = escapeHtml(wed?.title ?? 'Vivah Schedule');
  const couple = [wed?.brideName, wed?.groomName].filter(Boolean).map(escapeHtml).join(' & ');
  const venue = escapeHtml(wed?.mainVenue);
  const vivahDateStr = wed?.vivahDate ? formatDateShort(wed.vivahDate) : '';

  const rowsHtml = events
    .filter((e) => e.status !== 'cancelled')
    .map((e) => {
      const dateStr = formatDateShort(e.startAt);
      const timeStr = e.allDay
        ? 'All Day'
        : `${formatTime(e.startAt)} - ${formatTime(e.endAt)}`;
      const muhuratStr = e.muhuratAt ? formatTime(e.muhuratAt) : '-';
      const eventTitle = e.titleHi
        ? `${escapeHtml(e.title)} (${escapeHtml(e.titleHi)})`
        : escapeHtml(e.title);
      return `
        <tr>
          <td>${escapeHtml(dateStr)}</td>
          <td>${escapeHtml(timeStr)}</td>
          <td><strong>${eventTitle}</strong>${e.notes ? `<div class="note">${escapeHtml(e.notes)}</div>` : ''}</td>
          <td>${escapeHtml(e.venueName ?? '-')}</td>
          <td>${escapeHtml(muhuratStr)}</td>
        </tr>
      `;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 24px; color: #1f2937; }
    h1 { color: #9a1b2d; margin-bottom: 4px; }
    .meta { color: #6b7280; font-size: 14px; margin-bottom: 20px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border: 1px solid #e5e7eb; padding: 8px 10px; text-align: left; vertical-align: top; }
    th { background: #fdf2f4; color: #9a1b2d; font-weight: 600; }
    .note { font-size: 11px; color: #6b7280; margin-top: 2px; }
  </style>
</head>
<body>
  <h1>${title}</h1>
  <div class="meta">
    ${couple ? `<span>${couple}</span>` : ''}
    ${vivahDateStr ? ` &bull; <span>${escapeHtml(vivahDateStr)}</span>` : ''}
    ${venue ? ` &bull; <span>${venue}</span>` : ''}
  </div>
  <table>
    <thead>
      <tr>
        <th>Date</th>
        <th>Time</th>
        <th>Program / कार्यक्रम</th>
        <th>Venue</th>
        <th>Muhurat</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="5">No events scheduled</td></tr>'}
    </tbody>
  </table>
</body>
</html>`;

  return printHtmlToPdf(html);
}
