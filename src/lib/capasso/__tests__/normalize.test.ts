/**
 * @jest-environment node
 */
import {
  looksLikeIsrc,
  normalizeText,
  osaDistance,
  splitPeople,
  words,
} from '../normalize';

describe('normalizeText', () => {
  it('lowercases, strips accents and collapses separators', () => {
    expect(normalizeText('  VILLANUEVA\t  RODRIGO CESARÍN ')).toBe(
      'villanueva rodrigo cesarin'
    );
  });

  it('keeps a word whole across an apostrophe or underscore', () => {
    expect(words("NGEKE NING'MELE")).toEqual(['ngeke', 'ningmele']);
    expect(words('HILL_S BLUE')).toEqual(['hills', 'blue']);
  });
});

describe('splitPeople', () => {
  it('splits pipes, slashes and FT', () => {
    expect(
      splitPeople('KENEILWE JACK NJUZI|THOKOZANI CHILAGA / SIBAHLE CELE')
    ).toEqual(['KENEILWE JACK NJUZI', 'THOKOZANI CHILAGA', 'SIBAHLE CELE']);
    expect(splitPeople('LORD SCRIPT FT MNQOBI YAZO')).toEqual([
      'LORD SCRIPT',
      'MNQOBI YAZO',
    ]);
  });

  it('splits commas, ampersands, brackets and line breaks between performers', () => {
    expect(
      splitPeople(
        'MDUDUZI NCUBE (FT  BIG ZULU ,  FANATIC SA ,  CAESER  AND  AYANDA ART)'
      )
    ).toEqual([
      'MDUDUZI NCUBE',
      'BIG ZULU',
      'FANATIC SA',
      'CAESER',
      'AYANDA ART',
    ]);
    expect(splitPeople('LIL BABY,\n PLAYBOI CARTI & SKOOLY')).toEqual([
      'LIL BABY',
      'PLAYBOI CARTI',
      'SKOOLY',
    ]);
  });

  it('keeps "SURNAME, FIRST NAMES" together when slashes separate people', () => {
    expect(splitPeople('ALVAREZ, HECTOR / DAVIES, WILLIAM')).toEqual([
      'ALVAREZ, HECTOR',
      'DAVIES, WILLIAM',
    ]);
  });

  it('keeps a tab-separated surname with its first names', () => {
    expect(splitPeople(' MYVETT\t  KOVASCIAR MICHAEL')).toEqual([
      'MYVETT KOVASCIAR MICHAEL',
    ]);
  });
});

describe('osaDistance', () => {
  it('counts a swap of two letters as one edit', () => {
    expect(osaDistance('caeser', 'ceaser', 1)).toBe(1);
    expect(osaDistance('keneilwe', 'keinelwe', 2)).toBe(2);
  });

  it('stops early once over the limit', () => {
    expect(osaDistance('njuzi', 'mbokani', 1)).toBe(2);
  });
});

describe('looksLikeIsrc', () => {
  it('accepts the 12-character code with or without hyphens', () => {
    expect(looksLikeIsrc('ZA-56E-24-19888')).toBe(true);
    expect(looksLikeIsrc('QMLD62542946')).toBe(true);
    expect(looksLikeIsrc('Caeser')).toBe(false);
  });
});
