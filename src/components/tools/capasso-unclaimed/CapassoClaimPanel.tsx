'use client';

import {
  CAPASSO_CLAIM_STEPS,
  CAPASSO_NOTIFY_EMAIL,
  CAPASSO_PORTAL_URL,
  type CapassoReleaseInfo,
} from '@/lib/capasso/types';
import { daysUntil, longDay } from './format';

/** Which list is searched, its cut-off, and what to do about a match. */
export function CapassoClaimPanel({
  release,
}: {
  release: CapassoReleaseInfo | null;
}) {
  if (!release) {
    return (
      <p className='text-sm text-gray-500 dark:text-slate-400'>
        No CAPASSO list has been published here yet. Check back soon.
      </p>
    );
  }
  const left = daysUntil(release.cutoffDate);
  return (
    <div className='space-y-4 text-sm'>
      <div>
        <p className='text-xs uppercase tracking-wide text-gray-400 dark:text-slate-500'>
          Searching
        </p>
        <p className='font-semibold text-gray-900 dark:text-white'>
          {release.label} list
        </p>
        {release.distributionLabel && (
          <p className='text-gray-600 dark:text-gray-300'>
            {release.distributionLabel}
          </p>
        )}
        <p className='mt-1 text-xs text-gray-500 dark:text-slate-400'>
          {release.oniCount.toLocaleString()} ONI TOP 80K works ·{' '}
          {release.broadcastCount.toLocaleString()} No Info Broadcast lines
        </p>
      </div>

      <div
        className={`rounded-lg p-3 ${
          left < 0
            ? 'bg-gray-100 dark:bg-slate-800'
            : 'bg-amber-50 dark:bg-amber-900/20'
        }`}
      >
        <p className='text-xs uppercase tracking-wide text-amber-700 dark:text-amber-400'>
          Notify CAPASSO by
        </p>
        <p className='font-semibold text-gray-900 dark:text-white'>
          {longDay(release.cutoffDate)}
        </p>
        <p className='text-xs text-gray-600 dark:text-gray-300'>
          {left > 1
            ? `${left} days left`
            : left === 1
              ? 'Tomorrow'
              : left === 0
                ? 'Today is the last day'
                : 'This cut-off has passed; a newer list may follow.'}
        </p>
      </div>

      <div>
        <p className='font-semibold text-gray-900 dark:text-white'>
          Found your song?
        </p>
        <ol className='mt-2 list-decimal pl-5 space-y-2 text-gray-700 dark:text-gray-300'>
          {CAPASSO_CLAIM_STEPS.map(step => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <div className='mt-3 flex flex-wrap gap-2'>
          <a
            href={CAPASSO_PORTAL_URL}
            target='_blank'
            rel='noopener noreferrer'
            className='rounded-lg border border-gray-200 dark:border-slate-600 px-3 py-1.5 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700'
          >
            CAPASSO website
          </a>
          <a
            href={`mailto:${CAPASSO_NOTIFY_EMAIL}?subject=${encodeURIComponent(
              `Unmatched works claim — ${release.label} list`
            )}`}
            className='rounded-lg bg-purple-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-purple-700'
          >
            Email {CAPASSO_NOTIFY_EMAIL}
          </a>
        </div>
      </div>

      <p className='text-xs text-gray-400 dark:text-slate-500'>
        Flemoji is not CAPASSO. This checker reads the lists CAPASSO sends its
        members and shows only the lines that match what you search. Only
        CAPASSO can confirm a claim.
      </p>
    </div>
  );
}
