/**
 * exceljs → `SheetData` adapter. Runs in the admin's browser (the ONI file is
 * 5.7 MB, over Vercel's 4.5 MB request limit, so it is parsed there and sent
 * as rows) and in Node for tests and scripts. Import it dynamically from client
 * code: exceljs is ~1 MB and only the upload page needs it.
 */
import ExcelJS from 'exceljs';
import type { Cell, CellValue, SheetData } from './parse';

type RawValue = ExcelJS.CellValue;

function plainValue(value: RawValue): CellValue {
  if (value === null || value === undefined) return null;
  if (
    value instanceof Date ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return value;
  }
  if (typeof value === 'object') {
    if ('result' in value) {
      // A formula cell: its cached result is what the sheet showed.
      return plainValue((value as ExcelJS.CellFormulaValue).result as RawValue);
    }
    if ('richText' in value) {
      return (value as ExcelJS.CellRichTextValue).richText
        .map(part => part.text)
        .join('');
    }
    if ('text' in value) {
      return plainValue((value as ExcelJS.CellHyperlinkValue).text as RawValue);
    }
    if ('error' in value) return null;
  }
  return String(value);
}

export async function readWorkbook(
  data: ArrayBuffer | Buffer
): Promise<SheetData[]> {
  const workbook = new ExcelJS.Workbook();
  // exceljs types the argument as its own Buffer alias; both shapes load.
  await workbook.xlsx.load(data as unknown as ExcelJS.Buffer);
  return workbook.worksheets.map(ws => {
    const rows: Cell[][] = [];
    ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      const cells: Cell[] = [];
      row.eachCell({ includeEmpty: true }, (cell, col) => {
        cells[col - 1] = {
          value: plainValue(cell.value),
          numFmt: cell.numFmt || undefined,
        };
      });
      rows[rowNumber - 1] = cells;
    });
    return { name: ws.name, rows: Array.from(rows, r => r ?? []) };
  });
}
