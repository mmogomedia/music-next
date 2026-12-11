import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/capasso/admin-auth';
import {
  createRelease,
  listReleases,
  releaseInputSchema,
} from '@/lib/capasso/admin-service';

export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  return NextResponse.json({ releases: await listReleases() });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  const parsed = releaseInputSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid release' },
      { status: 400 }
    );
  }
  const release = await createRelease(parsed.data, auth.userId);
  return NextResponse.json({ release: { id: release.id } }, { status: 201 });
}
