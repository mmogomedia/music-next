/**
 * An artist's saved names, titles and ISRCs, so they can re-check each new
 * CAPASSO list in one click.
 */
import { prisma } from '@/lib/db';
import { getLiveRelease } from './service';
import { parseTerm } from './match';
import {
  MAX_SAVED_TERMS,
  MAX_TERM_LENGTH,
  type CapassoWatchlistInfo,
} from './types';

export async function readWatchlist(
  userId: string
): Promise<CapassoWatchlistInfo> {
  const [row, live] = await Promise.all([
    prisma.capassoWatchlist.findUnique({ where: { userId } }),
    getLiveRelease(),
  ]);
  return {
    terms: row?.terms ?? [],
    lastCheckedReleaseId: row?.lastCheckedReleaseId ?? null,
    lastCheckedAt: row?.lastCheckedAt?.toISOString() ?? null,
    newReleaseSinceLastCheck:
      !!live &&
      !!row &&
      row.terms.length > 0 &&
      row.lastCheckedReleaseId !== live.id,
  };
}

/** Keep searchable, distinct terms, in the order given. */
export function cleanTerms(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const value of raw) {
    if (typeof value !== 'string') continue;
    const trimmed = value.replace(/\s+/g, ' ').trim().slice(0, MAX_TERM_LENGTH);
    const term = parseTerm(trimmed);
    if (!term) continue;
    const key = `${term.kind}:${term.norm}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
    if (out.length >= MAX_SAVED_TERMS) break;
  }
  return out;
}

export async function saveWatchlist(userId: string, terms: string[]) {
  await prisma.capassoWatchlist.upsert({
    where: { userId },
    create: { userId, terms },
    update: { terms },
  });
  return readWatchlist(userId);
}

export async function markChecked(userId: string, releaseId: string) {
  await prisma.capassoWatchlist.updateMany({
    where: { userId },
    data: { lastCheckedReleaseId: releaseId, lastCheckedAt: new Date() },
  });
}
