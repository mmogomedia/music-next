import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/capasso/admin-auth';
import { deleteRelease } from '@/lib/capasso/admin-service';

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  const { id } = await params;
  try {
    await deleteRelease(id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Release not found' }, { status: 404 });
  }
}
