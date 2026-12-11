/**
 * @jest-environment node
 */
import { POST } from '../route';
import { prisma } from '@/lib/db';
import { checkRateLimit } from '@/lib/rate-limit';
import { getServerSession } from 'next-auth';
import { clearSearchCache } from '@/lib/capasso/service';

jest.mock('next/server', () => ({
  NextResponse: {
    json: jest.fn((body, init) => ({
      json: async () => body,
      status: init?.status || 200,
    })),
  },
}));

jest.mock('@/lib/db', () => ({
  prisma: {
    capassoRelease: { findFirst: jest.fn() },
    capassoWork: { findMany: jest.fn() },
    capassoWatchlist: { updateMany: jest.fn() },
  },
}));

jest.mock('@/lib/auth', () => ({ authOptions: {} }));
jest.mock('next-auth', () => ({ getServerSession: jest.fn() }));

jest.mock('@/lib/rate-limit', () => ({
  checkRateLimit: jest.fn(() => ({ allowed: true })),
  getClientIP: jest.fn(() => '127.0.0.1'),
}));

const release = {
  id: 'rel-dec-2026',
  label: 'December 2026',
  distributionLabel: 'March 2027 distribution',
  cutoffDate: new Date('2027-01-15T00:00:00Z'),
  status: 'PUBLISHED',
  oniCount: 2,
  broadcastCount: 1,
  uploadedById: null,
  publishedAt: new Date('2026-12-11T10:00:00Z'),
  createdAt: new Date(),
  updatedAt: new Date(),
};

const work = (over: Record<string, unknown>) => ({
  list: 'ONI_TOP80K',
  rank: null,
  oniCode: null,
  titleFromDate: false,
  subtitle: null,
  performer: null,
  writers: null,
  isrc: null,
  firstInformedDate: null,
  broadcastDate: null,
  tapeNumber: null,
  channel: null,
  period: null,
  publishers: null,
  ...over,
});

const WORKS = [
  work({
    id: 'w1',
    rank: 27683,
    oniCode: '112788040',
    title: 'SI HEALER LANA',
    performer: 'MLT ZA , CAESER',
    writers: 'SIZA AUTHORITY GOLUCK MBOKANI|MAHLATSE THABETHE',
    firstInformedDate: new Date('2026-07-11T00:00:00Z'),
  }),
  work({
    id: 'w2',
    rank: 1,
    oniCode: '110315159',
    title: 'SPIRIT OF PRAISE',
    performer: 'CCASAFIRCA',
  }),
  work({
    id: 'w3',
    list: 'BROADCAST_NO_INFO',
    title: 'SEBENZA MNTASE',
    performer: 'CEASER & DR MORUTI',
    broadcastDate: new Date('2026-04-24T00:00:00Z'),
    tapeNumber: '25YDK8A0',
    channel: 'CHO',
    period: 'Q2 2026',
  }),
];

const request = (body: unknown) =>
  ({ json: async () => body, headers: new Headers() }) as never;

describe('POST /api/capasso/search', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearSearchCache();
    (prisma.capassoRelease.findFirst as jest.Mock).mockResolvedValue(release);
    (prisma.capassoWork.findMany as jest.Mock).mockResolvedValue(WORKS);
    (getServerSession as jest.Mock).mockResolvedValue(null);
  });

  it('returns only the rows that matched, with the release and its cut-off', async () => {
    const res = await POST(request({ terms: ['Caeser'] }));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.release).toMatchObject({
      label: 'December 2026',
      cutoffDate: '2027-01-15',
    });
    expect(body.results.map((r: { id: string }) => r.id)).toEqual(['w1', 'w3']);
    expect(body.results[0]).toMatchObject({
      listName: 'ONI TOP 80K',
      oniCode: '112788040',
      firstInformedDate: '2026-07-11',
      strong: true,
      best: { type: 'exact', label: 'Exact match', matched: 'CAESER' },
    });
    expect(body.results[1]).toMatchObject({
      listName: 'No Info Broadcast',
      channel: 'CHO',
      broadcastDate: '2026-04-24',
      tapeNumber: '25YDK8A0',
      best: { type: 'similar' },
    });
    // The unrelated row never leaves the server.
    expect(JSON.stringify(body)).not.toContain('SPIRIT OF PRAISE');
  });

  it('refuses terms that are too short instead of returning the list', async () => {
    const res = await POST(request({ terms: ['a', 'zz'] }));
    const body = await res.json();
    expect(body.results).toEqual([]);
    expect(body.rejected).toHaveLength(2);
    expect(prisma.capassoWork.findMany).not.toHaveBeenCalled();
  });

  it('loads a published release once and reuses it', async () => {
    await POST(request({ terms: ['Caeser'] }));
    await POST(request({ terms: ['Mbokani'] }));
    expect(prisma.capassoWork.findMany).toHaveBeenCalledTimes(1);
  });

  it('says so when no release is published', async () => {
    (prisma.capassoRelease.findFirst as jest.Mock).mockResolvedValue(null);
    const body = await (await POST(request({ terms: ['Caeser'] }))).json();
    expect(body).toMatchObject({ release: null, results: [] });
  });

  it('rejects a body without terms', async () => {
    const res = await POST(request({ q: 'Caeser' }));
    expect(res.status).toBe(400);
  });

  it('limits how fast one address can search', async () => {
    (checkRateLimit as jest.Mock).mockReturnValueOnce({ allowed: false });
    const res = await POST(request({ terms: ['Caeser'] }));
    expect(res.status).toBe(429);
  });

  it("records a signed-in artist's check of their saved names", async () => {
    (getServerSession as jest.Mock).mockResolvedValue({
      user: { id: 'user-1' },
    });
    await POST(request({ terms: ['Caeser'], markChecked: true }));
    expect(prisma.capassoWatchlist.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      data: expect.objectContaining({ lastCheckedReleaseId: 'rel-dec-2026' }),
    });
  });
});
