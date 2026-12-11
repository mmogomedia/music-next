import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/capasso/admin-auth';
import {
  ReleaseStateError,
  addWorks,
  clearDraftWorks,
  worksChunkSchema,
} from '@/lib/capasso/admin-service';

/** Append one chunk of parsed rows to a draft release. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  const { id } = await params;
  const parsed = worksChunkSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: `Row ${issue?.path.join('.') ?? ''}: ${issue?.message ?? 'invalid'}`,
      },
      { status: 400 }
    );
  }
  try {
    const added = await addWorks(id, parsed.data.works);
    return NextResponse.json({ added });
  } catch (error) {
    if (error instanceof ReleaseStateError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    throw error;
  }
}

/** Empty a draft so its upload can start again. */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  const { id } = await params;
  try {
    return NextResponse.json({ removed: await clearDraftWorks(id) });
  } catch (error) {
    if (error instanceof ReleaseStateError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    throw error;
  }
}
