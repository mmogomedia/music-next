/**
 * Find an artist's works in a CAPASSO list.
 *
 * A search term is a name (stage, legal, co-writer), a song title or an ISRC.
 * Names and titles are compared WORD by word after normalisation, and every
 * hit is labelled with how strong it is, strongest first:
 *
 *   isrc       100  the ISRC is the same (hyphens and case ignored)
 *   exact       95  the whole person or title is the term
 *   phrase      90  the term's words appear together, in order
 *   all_words   80  every word of the term is there, any order
 *   similar     65  every word is there or spelt one or two letters apart
 *                   ("Keinelwe" for "Keneilwe", "Ceaser" for "Caeser")
 *   some_words  50  most of a 3+ word name is there ("Jack Njuzi" for
 *                   "Keneilwe Jack Njuzi")
 *   prefix      40  a word starts with what was typed ("Njuz" → "Njuzi")
 *   partial     20  the term sits INSIDE a longer word ("Yini" in
 *                   "Nomayini") — shown last, flagged to check
 *
 * People are compared one at a time: in "BOITUMELO MAFISA|JACK KEINELWE NJUZI"
 * the two writers are separate, so "Boitumelo Njuzi" is not a match.
 */
import {
  allowedEdits,
  looksLikeIsrc,
  normalizeIsrc,
  normalizeText,
  osaDistance,
  splitPeople,
  words,
} from './normalize';

export type MatchType =
  | 'isrc'
  | 'exact'
  | 'phrase'
  | 'all_words'
  | 'similar'
  | 'some_words'
  | 'prefix'
  | 'partial';

export type MatchField =
  | 'isrc'
  | 'title'
  | 'subtitle'
  | 'performer'
  | 'writers';

export const MATCH_SCORES: Record<MatchType, number> = {
  isrc: 100,
  exact: 95,
  phrase: 90,
  all_words: 80,
  similar: 65,
  some_words: 50,
  prefix: 40,
  partial: 20,
};

/** At or above this a match is shown as likely; below it as "possible, check". */
export const STRONG_MATCH_SCORE = MATCH_SCORES.similar;

export const MIN_TERM_LENGTH = 3;

export interface SearchTerm {
  raw: string;
  kind: 'isrc' | 'text';
  /** normalised text, or the normalised ISRC */
  norm: string;
  tokens: string[];
}

export interface MatchableWork {
  id: string;
  title: string;
  subtitle?: string | null;
  performer?: string | null;
  writers?: string | null;
  isrc?: string | null;
}

export interface WorkMatch {
  term: string;
  type: MatchType;
  score: number;
  field: MatchField;
  /** the person or field text that matched, as written in the list */
  matched: string;
}

export interface SearchHit<W extends MatchableWork = MatchableWork> {
  work: W;
  best: WorkMatch;
  matches: WorkMatch[];
}

const FILLER = new Set(['ft', 'feat', 'featuring']);

/** Turn what the artist typed into terms; returns null for a term too short to search safely. */
export function parseTerm(raw: string): SearchTerm | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (looksLikeIsrc(trimmed)) {
    return {
      raw: trimmed,
      kind: 'isrc',
      norm: normalizeIsrc(trimmed),
      tokens: [],
    };
  }
  const tokens = words(trimmed).filter(t => !FILLER.has(t));
  const norm = tokens.join(' ');
  if (norm.replace(/ /g, '').length < MIN_TERM_LENGTH) return null;
  return { raw: trimmed, kind: 'text', norm, tokens };
}

interface Unit {
  field: Exclude<MatchField, 'isrc'>;
  text: string;
  norm: string;
  words: string[];
  /**
   * The whole performer or writers field, holding several people. Only an
   * exact or in-order match counts on it, so words from two different people
   * never add up to one name.
   */
  wholeOfMany: boolean;
}

interface PreparedWork<W extends MatchableWork> {
  work: W;
  isrc: string;
  units: Unit[];
}

export interface MatchIndex<W extends MatchableWork = MatchableWork> {
  works: PreparedWork<W>[];
  /** word → indices of works containing it */
  vocab: Map<string, number[]>;
  /** normalised ISRC → indices of works */
  isrcs: Map<string, number[]>;
}

function unitsFor(
  field: Unit['field'],
  value: string | null | undefined
): Unit[] {
  if (!value) return [];
  const parts = splitPeople(value);
  const isPeople = field === 'performer' || field === 'writers';
  const whole = {
    text: value.replace(/\s+/g, ' ').trim(),
    wholeOfMany: isPeople && parts.length > 1,
  };
  const seen = new Set<string>();
  const units: Unit[] = [];
  for (const part of [
    whole,
    ...parts.map(text => ({ text, wholeOfMany: false })),
  ]) {
    const w = words(part.text);
    const norm = w.join(' ');
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    units.push({
      field,
      text: part.text,
      norm,
      words: w,
      wholeOfMany: part.wholeOfMany,
    });
  }
  return units;
}

function push(map: Map<string, number[]>, key: string, idx: number) {
  const list = map.get(key);
  if (!list) map.set(key, [idx]);
  else if (list[list.length - 1] !== idx) list.push(idx);
}

export function buildIndex<W extends MatchableWork>(works: W[]): MatchIndex<W> {
  const prepared: PreparedWork<W>[] = [];
  const vocab = new Map<string, number[]>();
  const isrcs = new Map<string, number[]>();
  works.forEach((work, idx) => {
    const units = [
      ...unitsFor('performer', work.performer),
      ...unitsFor('writers', work.writers),
      ...unitsFor('title', work.title),
      ...unitsFor('subtitle', work.subtitle),
    ];
    const isrc = normalizeIsrc(work.isrc);
    prepared.push({ work, isrc, units });
    if (isrc) push(isrcs, isrc, idx);
    const unique = new Set(units.flatMap(u => u.words));
    for (const w of unique) push(vocab, w, idx);
  });
  return { works: prepared, vocab, isrcs };
}

type WordKind = 'word' | 'similar' | 'prefix' | 'partial';

/** For one query word: every list word it can match, and how. */
function wordKindsFor(
  token: string,
  vocab: Map<string, number[]>
): Map<string, WordKind> {
  const kinds = new Map<string, WordKind>();
  const maxEdits = allowedEdits(token.length);
  for (const word of vocab.keys()) {
    if (word === token) {
      kinds.set(word, 'word');
      continue;
    }
    if (
      maxEdits > 0 &&
      word[0] === token[0] &&
      Math.abs(word.length - token.length) <= maxEdits &&
      osaDistance(token, word, maxEdits) <= maxEdits &&
      sameConsonants(token, word)
    ) {
      kinds.set(word, 'similar');
      continue;
    }
    if (token.length >= MIN_TERM_LENGTH && word.length > token.length) {
      if (word.startsWith(token)) kinds.set(word, 'prefix');
      else if (word.includes(token)) kinds.set(word, 'partial');
    }
  }
  return kinds;
}

const consonants = (w: string) => w.replace(/[aeiouy]/g, '');

/**
 * Names in these lists are misspelt in their vowels or by two letters swapped
 * ("Caeser", "Ceaser", "Caesar"; "Keneilwe", "Keinelwe"), not by changing a
 * consonant. Requiring the consonants to agree keeps "Ceaser" from matching
 * "Chaser" or "Ceases", which are one edit away but other words. Words of 8+
 * letters may also have one consonant slip.
 */
export function sameConsonants(a: string, b: string): boolean {
  const ca = consonants(a);
  const cb = consonants(b);
  if (ca === cb) return true;
  return a.length >= 8 && osaDistance(ca, cb, 1) <= 1;
}

const KIND_RANK: Record<WordKind, number> = {
  word: 4,
  similar: 3,
  prefix: 2,
  partial: 1,
};

function classifyUnit(
  term: SearchTerm,
  unit: Unit,
  tokenKinds: Map<string, WordKind>[]
): MatchType | null {
  if (unit.norm === term.norm) return 'exact';
  if (` ${unit.norm} `.includes(` ${term.norm} `)) return 'phrase';
  if (unit.wholeOfMany) return null;

  const best: (WordKind | null)[] = term.tokens.map((_, i) => {
    let found: WordKind | null = null;
    for (const w of unit.words) {
      const k = tokenKinds[i].get(w);
      if (k && (!found || KIND_RANK[k] > KIND_RANK[found])) found = k;
      if (found === 'word') break;
    }
    return found;
  });

  const n = best.length;
  const count = (ok: (_kind: WordKind | null) => boolean) =>
    best.filter(ok).length;
  const whole = count(k => k === 'word');
  const close = count(k => k === 'word' || k === 'similar');
  const started = count(k => k === 'word' || k === 'similar' || k === 'prefix');
  const any = count(k => k !== null);

  if (whole === n) return 'all_words';
  if (close === n) return 'similar';
  if (n >= 3 && close >= 2 && close * 2 >= n) {
    // The words that did match must say something: not two initials.
    const strong = term.tokens.filter(
      (t, i) => (best[i] === 'word' || best[i] === 'similar') && t.length >= 4
    );
    if (strong.length >= 1) return 'some_words';
  }
  if (started === n) return 'prefix';
  if (any === n) return 'partial';
  return null;
}

/** All works matching one term, best match per work. */
export function matchTerm<W extends MatchableWork>(
  index: MatchIndex<W>,
  term: SearchTerm
): SearchHit<W>[] {
  if (term.kind === 'isrc') {
    return (index.isrcs.get(term.norm) ?? []).map(idx => {
      const work = index.works[idx].work;
      const best: WorkMatch = {
        term: term.raw,
        type: 'isrc',
        score: MATCH_SCORES.isrc,
        field: 'isrc',
        matched: work.isrc ?? term.norm,
      };
      return { work, best, matches: [best] };
    });
  }

  const tokenKinds = term.tokens.map(t => wordKindsFor(t, index.vocab));
  const candidates = new Set<number>();
  for (const kinds of tokenKinds) {
    for (const word of kinds.keys()) {
      for (const idx of index.vocab.get(word) ?? []) candidates.add(idx);
    }
  }

  const hits: SearchHit<W>[] = [];
  for (const idx of candidates) {
    const prepared = index.works[idx];
    let best: WorkMatch | null = null;
    for (const unit of prepared.units) {
      const type = classifyUnit(term, unit, tokenKinds);
      if (!type) continue;
      const score = MATCH_SCORES[type];
      if (!best || score > best.score) {
        best = {
          term: term.raw,
          type,
          score,
          field: unit.field,
          matched: unit.text,
        };
      }
    }
    if (best) hits.push({ work: prepared.work, best, matches: [best] });
  }
  return hits;
}

export interface SearchOptions {
  /** most hits returned per term (strongest kept) */
  perTermLimit?: number;
}

/**
 * Search several terms at once. A work found by more than one term appears
 * once, under its strongest match, with every term that found it listed.
 */
export function searchIndex<W extends MatchableWork>(
  index: MatchIndex<W>,
  terms: SearchTerm[],
  options: SearchOptions = {}
): {
  hits: SearchHit<W>[];
  perTerm: { term: string; count: number; truncated: boolean }[];
} {
  const limit = options.perTermLimit ?? 50;
  const byWork = new Map<string, SearchHit<W>>();
  const perTerm: { term: string; count: number; truncated: boolean }[] = [];

  for (const term of terms) {
    const found = matchTerm(index, term).sort(compareHits);
    perTerm.push({
      term: term.raw,
      count: found.length,
      truncated: found.length > limit,
    });
    for (const hit of found.slice(0, limit)) {
      const existing = byWork.get(hit.work.id);
      if (!existing) {
        byWork.set(hit.work.id, { ...hit, matches: [hit.best] });
        continue;
      }
      existing.matches.push(hit.best);
      if (hit.best.score > existing.best.score) existing.best = hit.best;
    }
  }

  return { hits: [...byWork.values()].sort(compareHits), perTerm };
}

/** Strongest first; among equals, the more matching terms, then the list's own ranking. */
export function compareHits(a: SearchHit, b: SearchHit): number {
  if (b.best.score !== a.best.score) return b.best.score - a.best.score;
  if (b.matches.length !== a.matches.length)
    return b.matches.length - a.matches.length;
  const rank = (h: SearchHit) =>
    (h.work as MatchableWork & { rank?: number | null }).rank;
  const ra = rank(a) ?? Number.MAX_SAFE_INTEGER;
  const rb = rank(b) ?? Number.MAX_SAFE_INTEGER;
  if (ra !== rb) return ra - rb;
  return normalizeText(a.work.title).localeCompare(normalizeText(b.work.title));
}

export const MATCH_LABELS: Record<MatchType, string> = {
  isrc: 'Same ISRC',
  exact: 'Exact match',
  phrase: 'Exact words',
  all_words: 'All words match',
  similar: 'Similar spelling',
  some_words: 'Part of the name',
  prefix: 'Start of a word',
  partial: 'Inside a longer word — check carefully',
};
