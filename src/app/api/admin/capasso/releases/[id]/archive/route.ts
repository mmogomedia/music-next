import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/capasso/admin-auth';
import { ReleaseStateError, archiveRelease } from '@/lib/capasso/admin-service';

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  const { id } = await params;
  try {
    await archiveRelease(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof ReleaseStateError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    throw error;
  }
}
