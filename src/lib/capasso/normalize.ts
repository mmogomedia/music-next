/**
 * Text normalisation for the CAPASSO unclaimed-works checker.
 *
 * CAPASSO's lists are typed by hand across many sources, so the same name
 * arrives as "KENEILWE JACK NJUZI", "Jack Keinelwe Njuzi" or "JACK NJUZI",
 * with tabs, double spaces, accents and every separator imaginable. Matching
 * compares normalised WORDS, never raw strings, so "Yini" does not count as
 * a whole-word hit inside "Nomayini".
 */

/** Lowercase, strip accents, join apostrophes/underscores, collapse the rest to single spaces. */
export function normalizeText(input: string | null | undefined): string {
  if (!input) return '';
  return (
    input
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      // "NING'MELE", "HILL_S" — the mark sits inside a word, so the word stays whole
      .replace(/['’‘`_]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
  );
}

export function words(input: string | null | undefined): string[] {
  const n = normalizeText(input);
  return n ? n.split(' ') : [];
}

/** "ZA-C03-25-01902" → "ZAC032501902" */
export function normalizeIsrc(input: string | null | undefined): string {
  if (!input) return '';
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

const ISRC_RE = /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/;

export function looksLikeIsrc(input: string): boolean {
  return ISRC_RE.test(normalizeIsrc(input));
}

/**
 * Split a performer / writers / title field into the people (or parts) in it.
 * Separators seen in the lists: `|`, ` / `, `/`, `,`, `&`, `;`, line breaks,
 * brackets, and the words FT / FEAT / FEATURING / AND / X between names.
 */
export function splitPeople(input: string | null | undefined): string[] {
  if (!input) return [];
  const marked = input
    .replace(/[()[\]{}]/g, '|')
    .replace(/\s+(?:ft|feat|featuring|and|x|with|vs)\.?\s+/gi, '|');
  // "ALVAREZ, HECTOR / DAVIES, WILLIAM": when slashes or pipes separate the
  // people, a comma sits INSIDE a name (surname, first names), so only split on
  // commas when nothing stronger is there. Tabs never separate people either:
  // " MYVETT\t  KOVASCIAR MICHAEL" is one writer.
  const strong = /[|/;]/.test(input);
  const separators = strong ? /[|/;\n\r&]+|\s+-\s+/ : /[|/;\n\r,&]+|\s+-\s+/;
  return marked
    .split(separators)
    .map(part =>
      part
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/^(?:ft|feat|featuring)\.?\s+/i, '')
    )
    .filter(part => normalizeText(part).length > 0);
}

/**
 * Optimal-string-alignment distance (Levenshtein plus adjacent transposition,
 * so "Caeser" → "Ceaser" is 1). Returns `max + 1` as soon as the distance is
 * known to exceed `max`, which keeps scanning a 60k-word vocabulary cheap.
 */
export function osaDistance(a: string, b: string, max: number): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const n = a.length;
  const m = b.length;
  let prevPrev = new Array<number>(m + 1).fill(0);
  let prev = Array.from({ length: m + 1 }, (_, j) => j);
  let cur = new Array<number>(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, prevPrev[j - 2] + 1);
      }
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    const recycled = prevPrev;
    prevPrev = prev;
    prev = cur;
    cur = recycled;
  }
  return prev[m];
}

/** How many edits a query word may be from a list word and still count as the same name. */
export function allowedEdits(wordLength: number): number {
  if (wordLength <= 4) return 0;
  if (wordLength <= 7) return 1;
  return 2;
}
