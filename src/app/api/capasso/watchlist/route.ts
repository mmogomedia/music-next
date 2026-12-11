import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import {
  cleanTerms,
  readWatchlist,
  saveWatchlist,
} from '@/lib/capasso/watchlist';

/** The signed-in artist's saved names, titles and ISRCs. */
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: 'Sign in to save your names.' },
      { status: 401 }
    );
  }
  return NextResponse.json(await readWatchlist(session.user.id));
}

export async function PUT(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: 'Sign in to save your names.' },
      { status: 401 }
    );
  }
  const body = await request.json().catch(() => null);
  const terms = cleanTerms(body?.terms);
  return NextResponse.json(await saveWatchlist(session.user.id, terms));
}
