import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { checkRateLimit, getClientIP } from '@/lib/rate-limit';
import {
  getLiveRelease,
  releaseInfo,
  searchLiveRelease,
} from '@/lib/capasso/service';
import { markChecked } from '@/lib/capasso/watchlist';

// The first search on a fresh instance loads the live list (~80k rows) into memory.
export const maxDuration = 60;

/** Which release a search reads, and its cut-off date. */
export async function GET() {
  const release = await getLiveRelease();
  return NextResponse.json({ release: release ? releaseInfo(release) : null });
}

/**
 * Search the live CAPASSO release for an artist's works. Public, but it only
 * ever returns rows that matched a term (capped per term), never a list.
 */
export async function POST(request: NextRequest) {
  const limit = checkRateLimit(`capasso-search:${getClientIP(request)}`, {
    maxRequests: 30,
    windowMs: 60_000,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many searches. Try again in a minute.' },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const terms: unknown = body?.terms;
  if (!Array.isArray(terms) || !terms.every(t => typeof t === 'string')) {
    return NextResponse.json(
      { error: 'Send the names, titles or ISRCs to search as `terms`.' },
      { status: 400 }
    );
  }

  try {
    const result = await searchLiveRelease(terms as string[]);
    if (body?.markChecked === true && result.release) {
      const session = await getServerSession(authOptions);
      if (session?.user?.id)
        await markChecked(session.user.id, result.release.id);
    }
    return NextResponse.json(result);
  } catch (error) {
    console.error('[capasso] search failed', error);
    return NextResponse.json(
      { error: 'The search failed. Try again.' },
      { status: 500 }
    );
  }
}
