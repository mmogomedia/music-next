/**
 * Admin side of the CAPASSO checker: a release is created as a DRAFT, its rows
 * arrive in chunks (the browser parses the spreadsheets), and Publish makes it
 * the release artists search.
 */
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { clearSearchCache, releaseInfo } from './service';

export const WORKS_CHUNK_LIMIT = 2500;

const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .refine(s => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), 'Not a date');

const text = (max: number) => z.string().trim().max(max).nullable();

export const releaseInputSchema = z.object({
  label: z.string().trim().min(1, 'Give the release a name').max(120),
  distributionLabel: z.string().trim().max(160).default(''),
  cutoffDate: isoDay,
});

export const workInputSchema = z.object({
  list: z.enum(['ONI_TOP80K', 'BROADCAST_NO_INFO']),
  rank: z.number().int().nonnegative().nullable(),
  oniCode: text(64),
  title: z.string().trim().min(1).max(500),
  titleFromDate: z.boolean(),
  subtitle: text(500),
  performer: text(2000),
  writers: text(4000),
  isrc: text(32),
  firstInformedDate: isoDay.nullable(),
  broadcastDate: isoDay.nullable(),
  tapeNumber: text(64),
  channel: text(120),
  period: text(32),
  publishers: text(1000),
  durationSeconds: z.number().int().nonnegative().nullable(),
  sheetName: text(120),
});

export const worksChunkSchema = z.object({
  works: z.array(workInputSchema).min(1).max(WORKS_CHUNK_LIMIT),
});

const toDate = (s: string | null) => (s ? new Date(`${s}T00:00:00Z`) : null);

export async function listReleases() {
  const releases = await prisma.capassoRelease.findMany({
    orderBy: { createdAt: 'desc' },
    include: { uploadedBy: { select: { name: true, email: true } } },
  });
  return releases.map(r => ({
    ...releaseInfo(r),
    status: r.status,
    createdAt: r.createdAt.toISOString(),
    uploadedBy: r.uploadedBy?.name ?? r.uploadedBy?.email ?? null,
  }));
}

export async function createRelease(
  input: z.infer<typeof releaseInputSchema>,
  userId: string
) {
  return prisma.capassoRelease.create({
    data: {
      label: input.label,
      distributionLabel: input.distributionLabel,
      cutoffDate: toDate(input.cutoffDate)!,
      uploadedById: userId,
    },
  });
}

export class ReleaseStateError extends Error {}

export async function addWorks(
  releaseId: string,
  works: z.infer<typeof workInputSchema>[]
): Promise<number> {
  const release = await prisma.capassoRelease.findUnique({
    where: { id: releaseId },
    select: { status: true },
  });
  if (!release) throw new ReleaseStateError('Release not found');
  if (release.status !== 'DRAFT') {
    throw new ReleaseStateError('Rows can only be added to a draft release');
  }
  const { count } = await prisma.capassoWork.createMany({
    data: works.map(w => ({
      ...w,
      releaseId,
      firstInformedDate: toDate(w.firstInformedDate),
      broadcastDate: toDate(w.broadcastDate),
    })),
  });
  return count;
}

/** Remove a draft's rows, so a failed upload can start again. */
export async function clearDraftWorks(releaseId: string): Promise<number> {
  const release = await prisma.capassoRelease.findUnique({
    where: { id: releaseId },
    select: { status: true },
  });
  if (!release) throw new ReleaseStateError('Release not found');
  if (release.status !== 'DRAFT') {
    throw new ReleaseStateError('Only a draft can be emptied');
  }
  const { count } = await prisma.capassoWork.deleteMany({
    where: { releaseId },
  });
  return count;
}

export async function publishRelease(releaseId: string) {
  const counts = await prisma.capassoWork.groupBy({
    by: ['list'],
    where: { releaseId },
    _count: { _all: true },
  });
  const countOf = (list: 'ONI_TOP80K' | 'BROADCAST_NO_INFO') =>
    counts.find(c => c.list === list)?._count._all ?? 0;
  const oniCount = countOf('ONI_TOP80K');
  const broadcastCount = countOf('BROADCAST_NO_INFO');
  if (oniCount + broadcastCount === 0) {
    throw new ReleaseStateError('This release has no rows yet');
  }
  // Status-guarded: publishing twice, or publishing an archived release, does nothing.
  const { count } = await prisma.capassoRelease.updateMany({
    where: { id: releaseId, status: 'DRAFT' },
    data: {
      status: 'PUBLISHED',
      publishedAt: new Date(),
      oniCount,
      broadcastCount,
    },
  });
  if (count === 0) throw new ReleaseStateError('Only a draft can be published');
  clearSearchCache();
  return prisma.capassoRelease.findUniqueOrThrow({ where: { id: releaseId } });
}

export async function archiveRelease(releaseId: string) {
  const { count } = await prisma.capassoRelease.updateMany({
    where: { id: releaseId, status: 'PUBLISHED' },
    data: { status: 'ARCHIVED' },
  });
  if (count === 0)
    throw new ReleaseStateError('Only a published release can be archived');
  clearSearchCache();
}

export async function deleteRelease(releaseId: string) {
  await prisma.capassoRelease.delete({ where: { id: releaseId } });
  clearSearchCache();
}
