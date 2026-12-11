/**
 * Server-side reads and writes for the CAPASSO unclaimed-works checker.
 *
 * The raw lists are not public (CAPASSO's permission to republish them is not
 * confirmed), so nothing here returns a list wholesale: the search returns
 * only rows that matched a term, capped per term.
 */
import type { CapassoRelease, CapassoWork } from '@prisma/client';
import { prisma } from '@/lib/db';
import {
  MATCH_LABELS,
  STRONG_MATCH_SCORE,
  buildIndex,
  parseTerm,
  searchIndex,
  type MatchIndex,
  type SearchHit,
  type SearchTerm,
  type WorkMatch,
} from './match';
import {
  CAPASSO_LIST_NAMES,
  MAX_SEARCH_TERMS,
  MAX_TERM_LENGTH,
  type CapassoMatchInfo,
  type CapassoReleaseInfo,
  type CapassoResultRow,
  type CapassoSearchResponse,
} from './types';

export const PER_TERM_LIMIT = 50;

const SEARCH_SELECT = {
  id: true,
  list: true,
  rank: true,
  oniCode: true,
  title: true,
  titleFromDate: true,
  subtitle: true,
  performer: true,
  writers: true,
  isrc: true,
  firstInformedDate: true,
  broadcastDate: true,
  tapeNumber: true,
  channel: true,
  period: true,
  publishers: true,
} as const;

type SearchableWork = Pick<CapassoWork, keyof typeof SEARCH_SELECT>;

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export function releaseInfo(r: CapassoRelease): CapassoReleaseInfo {
  return {
    id: r.id,
    label: r.label,
    distributionLabel: r.distributionLabel,
    cutoffDate: day(r.cutoffDate)!,
    publishedAt: r.publishedAt ? r.publishedAt.toISOString() : null,
    oniCount: r.oniCount,
    broadcastCount: r.broadcastCount,
  };
}

/** The newest published release: the one artists search. */
export function getLiveRelease() {
  return prisma.capassoRelease.findFirst({
    where: { status: 'PUBLISHED' },
    orderBy: { publishedAt: 'desc' },
  });
}

// A published release never changes, so its index is built once per server
// instance. Keyed by id + publishedAt so a re-publish rebuilds it.
let cached: { key: string; index: MatchIndex<SearchableWork> } | null = null;
let building: {
  key: string;
  promise: Promise<MatchIndex<SearchableWork>>;
} | null = null;

async function loadWorks(releaseId: string): Promise<SearchableWork[]> {
  const pageSize = 20_000;
  const all: SearchableWork[] = [];
  let cursor: string | undefined;
  for (;;) {
    const page = await prisma.capassoWork.findMany({
      where: { releaseId },
      select: SEARCH_SELECT,
      orderBy: { id: 'asc' },
      take: pageSize,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });
    all.push(...page);
    if (page.length < pageSize) return all;
    cursor = page[page.length - 1].id;
  }
}

export async function getIndexFor(
  release: CapassoRelease
): Promise<MatchIndex<SearchableWork>> {
  const key = `${release.id}:${release.publishedAt?.toISOString() ?? ''}`;
  if (cached?.key === key) return cached.index;
  if (building?.key === key) return building.promise;
  const promise = loadWorks(release.id).then(works => {
    const index = buildIndex(works);
    cached = { key, index };
    return index;
  });
  building = { key, promise };
  try {
    return await promise;
  } finally {
    if (building?.promise === promise) building = null;
  }
}

/** Forget the cached index (after an admin publishes, archives or deletes). */
export function clearSearchCache(): void {
  cached = null;
  building = null;
}

export function prepareTerms(raw: string[]): {
  terms: SearchTerm[];
  rejected: { term: string; reason: string }[];
} {
  const terms: SearchTerm[] = [];
  const rejected: { term: string; reason: string }[] = [];
  const seen = new Set<string>();
  for (const value of raw) {
    const trimmed = (value ?? '').trim();
    if (!trimmed) continue;
    if (trimmed.length > MAX_TERM_LENGTH) {
      rejected.push({ term: trimmed.slice(0, 40), reason: 'Too long.' });
      continue;
    }
    const term = parseTerm(trimmed);
    if (!term) {
      rejected.push({ term: trimmed, reason: 'Type at least 3 letters.' });
      continue;
    }
    const key = `${term.kind}:${term.norm}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (terms.length >= MAX_SEARCH_TERMS) {
      rejected.push({
        term: trimmed,
        reason: `Only ${MAX_SEARCH_TERMS} names, titles or ISRCs per search.`,
      });
      continue;
    }
    terms.push(term);
  }
  return { terms, rejected };
}

function matchInfo(m: WorkMatch): CapassoMatchInfo {
  return { ...m, label: MATCH_LABELS[m.type] };
}

export function toResultRow(hit: SearchHit<SearchableWork>): CapassoResultRow {
  const w = hit.work;
  return {
    id: w.id,
    list: w.list,
    listName: CAPASSO_LIST_NAMES[w.list],
    rank: w.rank,
    oniCode: w.oniCode,
    title: w.title,
    titleFromDate: w.titleFromDate,
    subtitle: w.subtitle,
    performer: w.performer,
    writers: w.writers,
    isrc: w.isrc,
    firstInformedDate: day(w.firstInformedDate),
    broadcastDate: day(w.broadcastDate),
    tapeNumber: w.tapeNumber,
    channel: w.channel,
    period: w.period,
    publishers: w.publishers,
    strong: hit.best.score >= STRONG_MATCH_SCORE,
    best: matchInfo(hit.best),
    matches: hit.matches.map(matchInfo),
  };
}

export async function searchLiveRelease(
  rawTerms: string[]
): Promise<CapassoSearchResponse> {
  const { terms, rejected } = prepareTerms(rawTerms);
  const release = await getLiveRelease();
  if (!release) return { release: null, results: [], perTerm: [], rejected };
  if (terms.length === 0) {
    return {
      release: releaseInfo(release),
      results: [],
      perTerm: [],
      rejected,
    };
  }
  const index = await getIndexFor(release);
  const { hits, perTerm } = searchIndex(index, terms, {
    perTermLimit: PER_TERM_LIMIT,
  });
  return {
    release: releaseInfo(release),
    results: hits.map(toResultRow),
    perTerm,
    rejected,
  };
}
