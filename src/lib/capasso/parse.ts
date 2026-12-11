/**
 * Turn the cells of a CAPASSO spreadsheet into list rows.
 *
 * Pure: it takes sheets of cells (see `xlsx.ts` for the exceljs adapter) so it
 * runs the same in the admin's browser, in a script and in a test.
 *
 * Two lists, recognised by their headers rather than their file names:
 *  - ONI TOP 80K: Ranking, ONI_CODE, Title, Subtitle, Performer, Writers, ISRC,
 *    First_Informed_Date (dd/mm/yyyy text).
 *  - No Info Broadcast: one sheet per channel and quarter ("KYKNET Q22026"),
 *    BROADCAST DATE, TAPE NUMBER, TITLE, ARTIST/COMPOSERS, PUBLISHERS,
 *    DURATION, TOTAL DURATION, WORK CODE — headers carry trailing spaces.
 */

export type CellValue = string | number | boolean | Date | null | undefined;

export interface Cell {
  value: CellValue;
  /** Excel number format, e.g. "h:mm AM/PM" or "d-mmm"; tells a time from a date */
  numFmt?: string;
}

export interface SheetData {
  name: string;
  rows: Cell[][];
}

export type CapassoListKind = 'ONI_TOP80K' | 'BROADCAST_NO_INFO';

/** One list line, shaped like the `capasso_works` row (dates as YYYY-MM-DD). */
export interface CapassoWorkInput {
  list: CapassoListKind;
  rank: number | null;
  oniCode: string | null;
  title: string;
  titleFromDate: boolean;
  subtitle: string | null;
  performer: string | null;
  writers: string | null;
  isrc: string | null;
  firstInformedDate: string | null;
  broadcastDate: string | null;
  tapeNumber: string | null;
  channel: string | null;
  period: string | null;
  publishers: string | null;
  durationSeconds: number | null;
  sheetName: string | null;
}

export interface ParsedSheet {
  name: string;
  list: CapassoListKind | null;
  rows: CapassoWorkInput[];
  skipped: number;
}

export interface ParseResult {
  sheets: ParsedSheet[];
  works: CapassoWorkInput[];
  warnings: string[];
}

const ONI_HEADERS = {
  rank: ['RANKING', 'RANK'],
  oniCode: ['ONICODE', 'ONI'],
  title: ['TITLE'],
  subtitle: ['SUBTITLE'],
  performer: ['PERFORMER', 'PERFORMERS', 'ARTIST'],
  writers: ['WRITERS', 'WRITER', 'COMPOSERS'],
  isrc: ['ISRC'],
  firstInformedDate: ['FIRSTINFORMEDDATE'],
} as const;

const BROADCAST_HEADERS = {
  broadcastDate: ['BROADCASTDATE', 'DATE'],
  tapeNumber: ['TAPENUMBER', 'TAPENO'],
  title: ['TITLE'],
  performer: ['ARTISTCOMPOSERS', 'ARTIST', 'ARTISTS'],
  publishers: ['PUBLISHERS', 'PUBLISHER'],
  totalDuration: ['TOTALDURATION'],
  workCode: ['WORKCODE'],
} as const;

function headerKey(value: CellValue): string {
  return typeof value === 'string'
    ? value.toUpperCase().replace(/[^A-Z0-9]/g, '')
    : '';
}

function findColumns<T extends Record<string, readonly string[]>>(
  header: Cell[],
  spec: T
): Partial<Record<keyof T, number>> {
  const keys = header.map(c => headerKey(c?.value));
  const out: Partial<Record<keyof T, number>> = {};
  for (const field of Object.keys(spec) as (keyof T)[]) {
    const idx = keys.findIndex(k => spec[field].includes(k));
    if (idx >= 0) out[field] = idx;
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, '0');

function isoDate(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Excel's day 0 (1899-12-30) is where a bare time lands. */
function isTimeOnly(d: Date): boolean {
  return d.getUTCFullYear() < 1901;
}

/**
 * Rebuild a title Excel turned into a date or time. "2 A.M." became 02:00
 * (format h:mm AM/PM) and "25/8" became 25 August (format d-mmm). The original
 * spelling is gone, so this produces the most likely text and flags it.
 */
export function titleFromExcelDate(d: Date, numFmt = ''): string {
  const fmt = numFmt.toLowerCase();
  if (isTimeOnly(d) || (/h/.test(fmt) && !/[dy]/.test(fmt))) {
    const h = d.getUTCHours();
    const m = d.getUTCMinutes();
    if (/am\/pm|a\/p/.test(fmt)) {
      const h12 = h % 12 === 0 ? 12 : h % 12;
      const suffix = h < 12 ? 'AM' : 'PM';
      return m === 0 ? `${h12} ${suffix}` : `${h12}:${pad(m)} ${suffix}`;
    }
    return `${pad(h)}:${pad(m)}`;
  }
  if (fmt && !/y/.test(fmt)) {
    return `${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
  }
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

function text(cell: Cell | undefined): string | null {
  const v = cell?.value;
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return isoDate(v);
  const s = String(v).replace(/\s+/g, ' ').trim();
  return s.length ? s : null;
}

function titleOf(cell: Cell | undefined): { title: string; fromDate: boolean } {
  const v = cell?.value;
  if (v instanceof Date) {
    return { title: titleFromExcelDate(v, cell?.numFmt), fromDate: true };
  }
  return { title: text(cell) ?? '', fromDate: false };
}

function intOf(cell: Cell | undefined): number | null {
  const v = cell?.value;
  if (typeof v === 'number' && Number.isFinite(v)) return Math.round(v);
  if (typeof v === 'string' && /^\s*\d+\s*$/.test(v)) return parseInt(v, 10);
  return null;
}

/** "14/06/2026" (day first, as CAPASSO writes it) or a real date cell. */
export function dateOf(cell: Cell | undefined): string | null {
  const v = cell?.value;
  if (v instanceof Date) return isTimeOnly(v) ? null : isoDate(v);
  if (typeof v !== 'string') return null;
  const m = v.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) {
    const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${pad(month)}-${pad(day)}`;
    }
  }
  const iso = v.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : null;
}

/**
 * "KYKNET Q22026" → channel KYKNET, period Q2 2026.
 * "CHO Q22026 NO INFO" → channel CHO, period Q2 2026.
 */
export function channelOfSheet(name: string): {
  channel: string;
  period: string | null;
  quarter: { q: number; year: number } | null;
} {
  const m = name.match(/^(.*?)\s*Q\s?([1-4])\s?(\d{4})(.*)$/i);
  if (!m) return { channel: name.trim(), period: null, quarter: null };
  const channel = `${m[1]} ${m[4]}`
    .replace(/\bno\s*info\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  const q = Number(m[2]);
  const year = Number(m[3]);
  return {
    channel: channel || name.trim(),
    period: `Q${q} ${year}`,
    quarter: { q, year },
  };
}

/**
 * Some broadcast dates were typed day-first and read month-first by Excel:
 * on the Q2 2026 KYKNET sheet "11/04/2026" became 4 November. When a date
 * falls outside the sheet's quarter and swapping day and month puts it inside,
 * the swap is what was meant.
 */
export function fitDateToQuarter(
  iso: string | null,
  quarter: { q: number; year: number } | null
): string | null {
  if (!iso || !quarter) return iso;
  const [y, mo, d] = iso.split('-').map(Number);
  const inQuarter = (year: number, month: number) =>
    year === quarter.year && Math.ceil(month / 3) === quarter.q;
  if (inQuarter(y, mo)) return iso;
  if (d <= 12 && inQuarter(y, d)) return `${y}-${pad(d)}-${pad(mo)}`;
  return iso;
}

function isBlankRow(row: Cell[]): boolean {
  return row.every(c => text(c) === null);
}

function parseOniSheet(sheet: SheetData, headerRow: number): ParsedSheet {
  const cols = findColumns(sheet.rows[headerRow], ONI_HEADERS);
  const rows: CapassoWorkInput[] = [];
  let skipped = 0;
  for (const row of sheet.rows.slice(headerRow + 1)) {
    if (!row || isBlankRow(row)) continue;
    const at = (k: keyof typeof ONI_HEADERS) =>
      cols[k] === undefined ? undefined : row[cols[k]!];
    const { title, fromDate } = titleOf(at('title'));
    if (!title) {
      skipped++;
      continue;
    }
    rows.push({
      list: 'ONI_TOP80K',
      rank: intOf(at('rank')),
      oniCode: text(at('oniCode')),
      title,
      titleFromDate: fromDate,
      subtitle: text(at('subtitle')),
      performer: text(at('performer')),
      writers: text(at('writers')),
      isrc: text(at('isrc')),
      firstInformedDate: dateOf(at('firstInformedDate')),
      broadcastDate: null,
      tapeNumber: null,
      channel: null,
      period: null,
      publishers: null,
      durationSeconds: null,
      sheetName: sheet.name,
    });
  }
  return { name: sheet.name, list: 'ONI_TOP80K', rows, skipped };
}

function parseBroadcastSheet(sheet: SheetData, headerRow: number): ParsedSheet {
  const cols = findColumns(sheet.rows[headerRow], BROADCAST_HEADERS);
  const { channel, period, quarter } = channelOfSheet(sheet.name);
  const rows: CapassoWorkInput[] = [];
  let skipped = 0;
  for (const row of sheet.rows.slice(headerRow + 1)) {
    if (!row || isBlankRow(row)) continue;
    const at = (k: keyof typeof BROADCAST_HEADERS) =>
      cols[k] === undefined ? undefined : row[cols[k]!];
    const { title, fromDate } = titleOf(at('title'));
    if (!title) {
      skipped++;
      continue;
    }
    const workCode = text(at('workCode'));
    rows.push({
      list: 'BROADCAST_NO_INFO',
      rank: null,
      oniCode: workCode && !/^no\s*info$/i.test(workCode) ? workCode : null,
      title,
      titleFromDate: fromDate,
      subtitle: null,
      performer: text(at('performer')),
      writers: null,
      isrc: null,
      firstInformedDate: null,
      broadcastDate: fitDateToQuarter(dateOf(at('broadcastDate')), quarter),
      tapeNumber: text(at('tapeNumber')),
      channel,
      period,
      publishers: text(at('publishers')),
      durationSeconds: intOf(at('totalDuration')),
      sheetName: sheet.name,
    });
  }
  return { name: sheet.name, list: 'BROADCAST_NO_INFO', rows, skipped };
}

/** Which list a sheet holds, and the row its headers sit on. */
export function detectSheet(
  sheet: SheetData
): { list: CapassoListKind; headerRow: number } | null {
  const scan = Math.min(sheet.rows.length, 15);
  for (let i = 0; i < scan; i++) {
    const keys = (sheet.rows[i] ?? []).map(c => headerKey(c?.value));
    if (!keys.includes('TITLE')) continue;
    if (keys.includes('ONICODE')) return { list: 'ONI_TOP80K', headerRow: i };
    if (keys.includes('TAPENUMBER') || keys.includes('BROADCASTDATE')) {
      return { list: 'BROADCAST_NO_INFO', headerRow: i };
    }
  }
  return null;
}

export function parseWorkbook(sheets: SheetData[]): ParseResult {
  const parsed: ParsedSheet[] = [];
  const warnings: string[] = [];
  for (const sheet of sheets) {
    const found = detectSheet(sheet);
    if (!found) {
      if (sheet.rows.some(r => r && !isBlankRow(r))) {
        warnings.push(
          `Sheet "${sheet.name}" has no ONI TOP 80K or No Info Broadcast headers, so it was left out.`
        );
      }
      parsed.push({ name: sheet.name, list: null, rows: [], skipped: 0 });
      continue;
    }
    const result =
      found.list === 'ONI_TOP80K'
        ? parseOniSheet(sheet, found.headerRow)
        : parseBroadcastSheet(sheet, found.headerRow);
    if (result.skipped > 0) {
      warnings.push(
        `Sheet "${sheet.name}": ${result.skipped} row(s) with no title were left out.`
      );
    }
    const fromDate = result.rows.filter(r => r.titleFromDate).length;
    if (fromDate > 0) {
      warnings.push(
        `Sheet "${sheet.name}": ${fromDate} title(s) had been turned into dates or times by Excel and were rebuilt (e.g. "2 AM", "25/8").`
      );
    }
    parsed.push(result);
  }
  return { sheets: parsed, works: parsed.flatMap(s => s.rows), warnings };
}
