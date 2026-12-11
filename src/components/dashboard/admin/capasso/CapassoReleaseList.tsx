'use client';

import { useState } from 'react';
import type { CapassoReleaseInfo } from '@/lib/capasso/types';

export interface AdminRelease extends CapassoReleaseInfo {
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  createdAt: string;
  uploadedBy: string | null;
}

const STATUS_STYLE: Record<AdminRelease['status'], string> = {
  DRAFT: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  PUBLISHED:
    'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300',
  ARCHIVED: 'bg-gray-100 text-gray-600 dark:bg-slate-700 dark:text-gray-300',
};

const formatDay = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-ZA', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

export default function CapassoReleaseList({
  releases,
  onChange,
}: {
  releases: AdminRelease[] | null;
  onChange: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!releases) {
    return <p className='text-sm text-gray-500'>Loading releases…</p>;
  }

  // The search reads the newest published release.
  const live = releases
    .filter(r => r.status === 'PUBLISHED')
    .sort((a, b) =>
      (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '')
    )[0];

  const act = async (
    release: AdminRelease,
    action: 'publish' | 'archive' | 'delete'
  ) => {
    if (
      action === 'delete' &&
      !window.confirm(
        `Delete "${release.label}" and all its rows? This cannot be undone.`
      )
    ) {
      return;
    }
    setBusy(release.id);
    setError(null);
    try {
      const base = `/api/admin/capasso/releases/${release.id}`;
      const res =
        action === 'delete'
          ? await fetch(base, { method: 'DELETE' })
          : await fetch(`${base}/${action}`, { method: 'POST' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'That did not work');
      }
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className='space-y-3'>
      <h2 className='text-lg font-semibold text-gray-900 dark:text-white'>
        Releases
      </h2>
      {error && <p className='text-sm text-red-600'>{error}</p>}
      {releases.length === 0 ? (
        <p className='text-sm text-gray-500'>No releases yet.</p>
      ) : (
        <div className='overflow-x-auto rounded-xl border border-gray-200 dark:border-slate-700'>
          <table className='min-w-full text-sm'>
            <thead className='bg-gray-50 dark:bg-slate-800 text-left text-xs uppercase text-gray-500'>
              <tr>
                <th className='px-4 py-2'>Release</th>
                <th className='px-4 py-2'>Cut-off</th>
                <th className='px-4 py-2'>Rows</th>
                <th className='px-4 py-2'>Status</th>
                <th className='px-4 py-2' />
              </tr>
            </thead>
            <tbody className='divide-y divide-gray-100 dark:divide-slate-700'>
              {releases.map(r => (
                <tr key={r.id} className='bg-white dark:bg-slate-900'>
                  <td className='px-4 py-3'>
                    <div className='font-medium text-gray-900 dark:text-white'>
                      {r.label}
                    </div>
                    <div className='text-xs text-gray-500'>
                      {[
                        r.distributionLabel,
                        r.uploadedBy ? `uploaded by ${r.uploadedBy}` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </td>
                  <td className='px-4 py-3 text-gray-700 dark:text-gray-300'>
                    {formatDay(r.cutoffDate)}
                  </td>
                  <td className='px-4 py-3 text-gray-700 dark:text-gray-300'>
                    {r.status === 'DRAFT'
                      ? 'counted on publish'
                      : `${r.oniCount.toLocaleString()} ONI · ${r.broadcastCount.toLocaleString()} broadcast`}
                  </td>
                  <td className='px-4 py-3'>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[r.status]}`}
                    >
                      {r.status === 'PUBLISHED' && r.id === live?.id
                        ? 'Live'
                        : r.status.toLowerCase()}
                    </span>
                  </td>
                  <td className='px-4 py-3 text-right space-x-3 whitespace-nowrap'>
                    {r.status === 'DRAFT' && (
                      <button
                        type='button'
                        disabled={busy === r.id}
                        onClick={() => act(r, 'publish')}
                        className='text-purple-600 hover:underline disabled:opacity-50'
                      >
                        Publish
                      </button>
                    )}
                    {r.status === 'PUBLISHED' && (
                      <button
                        type='button'
                        disabled={busy === r.id}
                        onClick={() => act(r, 'archive')}
                        className='text-gray-600 dark:text-gray-300 hover:underline disabled:opacity-50'
                      >
                        Archive
                      </button>
                    )}
                    <button
                      type='button'
                      disabled={busy === r.id}
                      onClick={() => act(r, 'delete')}
                      className='text-red-600 hover:underline disabled:opacity-50'
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
