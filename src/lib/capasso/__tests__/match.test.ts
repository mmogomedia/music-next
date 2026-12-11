/**
 * @jest-environment node
 *
 * The rows below are copied from CAPASSO's ONI TOP 80K list of 29 Aug 2026
 * and its Q2 2026 No Info Broadcast lists, so the matcher is held to the
 * spellings members actually meet.
 */
import {
  MATCH_SCORES,
  STRONG_MATCH_SCORE,
  buildIndex,
  parseTerm,
  sameConsonants,
  searchIndex,
  type MatchableWork,
} from '../match';

type Row = MatchableWork & { rank: number | null };

const ROWS: Row[] = [
  {
    id: 'ibhunguza',
    rank: 690,
    title: 'IBHUNGUZA',
    performer: 'NATHI',
    writers: 'KENEILWE JACK NJUZI / LAZOLA MOYI / NKOSINATHI MANKAYI',
    isrc: 'ZAC032501902',
  },
  {
    id: 'ngisuke',
    rank: 18482,
    title: 'NGISUKE KUWE (FEAT  MAGLAKZ)',
    performer: 'SBAHLE',
    writers: 'KENEILWE JACK NJUZI|THOKOZANI CHILAGA|SIBAHLE FORTUNATE CELE',
    isrc: 'ZA56E2419888',
  },
  {
    id: 'monna',
    rank: 35753,
    title: 'MONNA',
    performer: 'LEO B , ALIE KEYS',
    writers:
      'BOITUMELO MAFISA|JACK KEINELWE NJUZI|ALMOTIE PROCLAIM MTHOMBENI|BHEKANI BHENGU',
    isrc: 'ZAC012500675',
  },
  {
    id: 'sawubona',
    rank: 60654,
    title: 'SAWUBONA LANGA LAMI (FEAT  MAGLAKZ)',
    performer: 'NVCELY SINGS ,  NOMFUNDO MOH',
    writers: 'JACK NJUZI / NJABULO LUKHELE / NOMFUNDO NGCOBO',
    isrc: 'ZA56E2532935',
  },
  {
    id: 'si-healer-lana',
    rank: 27683,
    title: 'SI HEALER LANA',
    performer: 'MLT ZA , CAESER',
    writers: 'SIZA AUTHORITY GOLUCK MBOKANI|MAHLATSE THABETHE',
    isrc: null,
  },
  {
    id: 'sebenza',
    rank: null,
    title: 'SEBENZA MNTASE',
    performer: 'CEASER & DR MORUTI',
    writers: null,
  },
  {
    id: 'straight-no-chaser',
    rank: 999,
    title: 'STRAIGHT NO CHASER',
    performer: null,
    writers: 'MONK, THELONIOUS',
  },
  {
    id: 'yini',
    rank: 500,
    title: 'YINI',
    performer: 'DJ LOOPAC FT LACABRA',
    writers: null,
  },
  {
    id: 'nomayini',
    rank: 400,
    title: 'NOMAYINI',
    performer: 'SOMEONE ELSE',
    writers: null,
  },
  {
    id: 'myvett',
    rank: 6172,
    title: 'GET OUT CAESAR',
    performer: null,
    writers: ' MYVETT\t  KOVASCIAR MICHAEL',
  },
];

const index = buildIndex(ROWS);

function find(...raw: string[]) {
  const terms = raw.map(t => parseTerm(t)!);
  return searchIndex(index, terms).hits;
}

const ids = (hits: ReturnType<typeof find>) => hits.map(h => h.work.id);

describe('parseTerm', () => {
  it('recognises an ISRC with or without hyphens', () => {
    expect(parseTerm('ZA-C03-25-01902')).toMatchObject({
      kind: 'isrc',
      norm: 'ZAC032501902',
    });
    expect(parseTerm('zac032501902')?.kind).toBe('isrc');
  });

  it('refuses terms too short to search safely', () => {
    expect(parseTerm('ab')).toBeNull();
    expect(parseTerm('   ')).toBeNull();
    expect(parseTerm('ft.')).toBeNull();
  });

  it('normalises case, spacing and punctuation', () => {
    expect(parseTerm('  Siza   AUTHORITY  ')).toMatchObject({
      kind: 'text',
      norm: 'siza authority',
      tokens: ['siza', 'authority'],
    });
  });
});

describe('searchIndex', () => {
  it('finds all three spellings of the same writer, exact spellings first', () => {
    const hits = find('Keneilwe Jack Njuzi');
    expect(ids(hits)).toEqual(['ibhunguza', 'ngisuke', 'monna', 'sawubona']);
    expect(hits.map(h => h.best.type)).toEqual([
      'exact',
      'exact',
      'similar',
      'some_words',
    ]);
    // The match names the writer, not the whole writers field.
    expect(hits[2].best.matched).toBe('JACK KEINELWE NJUZI');
  });

  it('never builds a name out of two different writers', () => {
    // BOITUMELO MAFISA and JACK KEINELWE NJUZI write MONNA together.
    expect(find('Boitumelo Njuzi')).toEqual([]);
  });

  it('needs more than one word of a two-word name', () => {
    expect(ids(find('Jack Moyi'))).toEqual([]);
  });

  it('puts an exact ISRC first, whatever else matched', () => {
    const hits = find('Nathi', 'ZA-C03-25-01902');
    expect(hits[0].work.id).toBe('ibhunguza');
    expect(hits[0].best.type).toBe('isrc');
    expect(hits[0].best.score).toBe(MATCH_SCORES.isrc);
    expect(hits[0].matches).toHaveLength(2);
  });

  it('treats Caeser and Ceaser as the same name, but not Chaser', () => {
    const hits = find('Ceaser');
    expect(ids(hits)).toEqual(
      expect.arrayContaining(['sebenza', 'si-healer-lana'])
    );
    expect(hits.find(h => h.work.id === 'sebenza')?.best.type).toBe('exact');
    expect(hits.find(h => h.work.id === 'si-healer-lana')?.best.type).toBe(
      'similar'
    );
    expect(ids(hits)).not.toContain('straight-no-chaser');
  });

  it('ranks a whole word above the same letters inside a longer word', () => {
    const hits = find('Yini');
    expect(ids(hits)).toEqual(['yini', 'nomayini']);
    expect(hits[0].best.type).toBe('exact');
    expect(hits[0].best.score).toBeGreaterThanOrEqual(STRONG_MATCH_SCORE);
    expect(hits[1].best.type).toBe('partial');
    expect(hits[1].best.score).toBeLessThan(STRONG_MATCH_SCORE);
  });

  it('finds a legal name and a song title', () => {
    expect(ids(find('Siza Authority Goluck Mbokani'))).toEqual([
      'si-healer-lana',
    ]);
    expect(find('si healer lana')[0].best).toMatchObject({
      type: 'exact',
      field: 'title',
    });
  });

  it('finds a title word in any order and a name across tab-separated parts', () => {
    expect(find('Lana Healer')[0].best.type).toBe('all_words');
    expect(find('Kovasciar Myvett')[0].work.id).toBe('myvett');
  });

  it('matches the start of a word as typed', () => {
    const hits = find('Njuz');
    expect(hits.length).toBe(4);
    expect(hits.every(h => h.best.type === 'prefix')).toBe(true);
  });

  it('lists a work found by two terms once, with both terms', () => {
    const hits = find('Caeser', 'Siza Mbokani');
    const row = hits.filter(h => h.work.id === 'si-healer-lana');
    expect(row).toHaveLength(1);
    expect(row[0].matches.map(m => m.term)).toEqual(['Caeser', 'Siza Mbokani']);
  });

  it('caps the hits each term may return', () => {
    const many = buildIndex(
      Array.from({ length: 120 }, (_, i) => ({
        id: String(i),
        title: `LOVE SONG ${i}`,
      }))
    );
    const { hits, perTerm } = searchIndex(many, [parseTerm('love')!], {
      perTermLimit: 50,
    });
    expect(hits).toHaveLength(50);
    expect(perTerm[0]).toEqual({ term: 'love', count: 120, truncated: true });
  });
});

describe('sameConsonants', () => {
  it('lets vowels and swaps differ, not consonants', () => {
    expect(sameConsonants('caeser', 'ceaser')).toBe(true);
    expect(sameConsonants('caeser', 'caesar')).toBe(true);
    expect(sameConsonants('keneilwe', 'keinelwe')).toBe(true);
    expect(sameConsonants('ceaser', 'chaser')).toBe(false);
  });
});
