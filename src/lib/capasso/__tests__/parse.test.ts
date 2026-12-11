/**
 * @jest-environment node
 */
import ExcelJS from 'exceljs';
import {
  channelOfSheet,
  dateOf,
  fitDateToQuarter,
  parseWorkbook,
  titleFromExcelDate,
  type Cell,
  type SheetData,
} from '../parse';
import { readWorkbook } from '../xlsx';

const c = (value: Cell['value'], numFmt?: string): Cell => ({ value, numFmt });
const excelTime = (h: number, m = 0) =>
  new Date(Date.UTC(1899, 11, 30, h, m, 0));

describe('titleFromExcelDate', () => {
  it('rebuilds a song Excel read as a time', () => {
    expect(titleFromExcelDate(excelTime(2), 'h:mm AM/PM')).toBe('2 AM');
    expect(titleFromExcelDate(excelTime(16, 30), 'h:mm AM/PM')).toBe('4:30 PM');
    expect(titleFromExcelDate(excelTime(4), 'h:mm')).toBe('04:00');
  });

  it('rebuilds a song Excel read as a day and month', () => {
    // Mary J. Blige's "25/8" became 25 August.
    expect(titleFromExcelDate(new Date(Date.UTC(2026, 7, 25)), 'd-mmm')).toBe(
      '25/8'
    );
  });
});

describe('dates', () => {
  it('reads CAPASSO day-first dates', () => {
    expect(dateOf(c('14/06/2026'))).toBe('2026-06-14');
    expect(dateOf(c('31/02/x'))).toBeNull();
    expect(dateOf(c(new Date(Date.UTC(2026, 3, 16))))).toBe('2026-04-16');
  });

  it('puts a month-first broadcast date back into its quarter', () => {
    const q2 = { q: 2, year: 2026 };
    expect(fitDateToQuarter('2026-11-04', q2)).toBe('2026-04-11');
    expect(fitDateToQuarter('2026-04-16', q2)).toBe('2026-04-16');
    expect(fitDateToQuarter('2026-09-25', q2)).toBe('2026-09-25');
  });

  it('names the channel and quarter of a broadcast sheet', () => {
    expect(channelOfSheet('KYKNET Q22026')).toMatchObject({
      channel: 'KYKNET',
      period: 'Q2 2026',
    });
    expect(channelOfSheet('CHO Q22026 NO INFO')).toMatchObject({
      channel: 'CHO',
      period: 'Q2 2026',
    });
    expect(channelOfSheet('Sheet1')).toMatchObject({
      channel: 'Sheet1',
      period: null,
    });
  });
});

describe('parseWorkbook', () => {
  const oni: SheetData = {
    name: 'Sheet1',
    rows: [
      [
        c('Ranking'),
        c('ONI_CODE'),
        c('Title'),
        c('Subtitle'),
        c('Performer'),
        c('Writers'),
        c('ISRC'),
        c('First_Informed_Date'),
      ],
      [
        c(27683),
        c('112788040'),
        c('SI HEALER LANA'),
        c(null),
        c('MLT ZA , CAESER'),
        c('SIZA AUTHORITY GOLUCK MBOKANI|MAHLATSE THABETHE'),
        c(null),
        c('11/07/2026'),
      ],
      [], // a blank row in the middle
      [c(2), c('87997641'), c(null)], // no title
    ],
  };

  const broadcast: SheetData = {
    name: 'MZANSI Q22026',
    rows: [
      [
        c('BROADCAST DATE '),
        c('TAPE NUMBER'),
        c('TITLE'),
        c('ARTIST/COMPOSERS '),
        c('PUBLISHERS '),
        c('DURATION'),
        c('TOTAL DURATION '),
        c('WORK CODE'),
      ],
      [
        c(new Date(Date.UTC(2026, 5, 22))),
        c('18XZV2A0'),
        c(excelTime(2), 'h:mm AM/PM'),
        c('TEDDY PENDERGRASS'),
        c('GALLO RECORD'),
        c(excelTime(9, 34)),
        c(249),
        c('NO INFO'),
      ],
    ],
  };

  it('reads both lists from their headers, not their file names', () => {
    const result = parseWorkbook([oni, broadcast]);
    expect(result.works).toHaveLength(2);

    expect(result.works[0]).toMatchObject({
      list: 'ONI_TOP80K',
      rank: 27683,
      oniCode: '112788040',
      title: 'SI HEALER LANA',
      performer: 'MLT ZA , CAESER',
      firstInformedDate: '2026-07-11',
      sheetName: 'Sheet1',
    });

    expect(result.works[1]).toMatchObject({
      list: 'BROADCAST_NO_INFO',
      title: '2 AM',
      titleFromDate: true,
      performer: 'TEDDY PENDERGRASS',
      publishers: 'GALLO RECORD',
      broadcastDate: '2026-06-22',
      tapeNumber: '18XZV2A0',
      channel: 'MZANSI',
      period: 'Q2 2026',
      durationSeconds: 249,
      oniCode: null,
    });
  });

  it('says what it left out', () => {
    const result = parseWorkbook([
      oni,
      broadcast,
      { name: 'Notes', rows: [[c('Prepared by CAPASSO')]] },
    ]);
    expect(result.warnings).toEqual(
      expect.arrayContaining([
        'Sheet "Sheet1": 1 row(s) with no title were left out.',
        expect.stringContaining('MZANSI Q22026": 1 title(s)'),
        expect.stringContaining('Sheet "Notes" has no ONI TOP 80K'),
      ])
    );
  });
});

describe('readWorkbook (exceljs)', () => {
  it('passes formats, formula results and dates through to the parser', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('KYKNET Q22026');
    ws.addRow([
      'BROADCAST DATE ',
      'TAPE NUMBER',
      'TITLE',
      'ARTIST/COMPOSERS ',
      'PUBLISHERS ',
      'DURATION',
      'TOTAL DURATION ',
      'WORK CODE',
    ]);
    const first = ws.addRow([
      new Date(Date.UTC(2026, 10, 4)), // month-first misread of 11 April
      '18XS3CA0',
      null,
      'Bianca le Grange, Hemelbesem, Loukmaan & Bjarne',
      'Wicus Studios',
      null,
      237,
      'NO INFO',
    ]);
    first.getCell(3).value = {
      formula: 'TRIM(" Hemelbesem")',
      result: 'Hemelbesem',
    };
    const second = ws.addRow([
      new Date(Date.UTC(2026, 5, 1)),
      '18XYZMA0',
      excelTime(4),
      'MELANIE FIONA',
      'UNIVERSAL MUSIC',
      null,
      294,
      'NO INFO',
    ]);
    second.getCell(3).numFmt = 'h:mm AM/PM';
    ws.addRow([new Date(Date.UTC(2026, 5, 2)), 'X1', 1924, 'Albert de Wet']);

    const buffer = await wb.xlsx.writeBuffer();
    const result = parseWorkbook(await readWorkbook(buffer as ArrayBuffer));

    expect(result.works.map(w => w.title)).toEqual([
      'Hemelbesem',
      '4 AM',
      '1924',
    ]);
    expect(result.works[0]).toMatchObject({
      broadcastDate: '2026-04-11',
      channel: 'KYKNET',
      durationSeconds: 237,
    });
    expect(result.works[1].titleFromDate).toBe(true);
  });
});
