'use client';

import { useState } from 'react';
import { CheckIcon, ClipboardDocumentIcon } from '@heroicons/react/24/outline';
import type { CapassoResultRow } from '@/lib/capasso/types';
import { emailDetails, shortDay } from './format';

function Field({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className='min-w-0'>
      <dt className='text-[11px] uppercase tracking-wide text-gray-400 dark:text-slate-500'>
        {label}
      </dt>
      <dd className='text-sm text-gray-800 dark:text-gray-200 break-words'>
        {value}
      </dd>
    </div>
  );
}

export function CapassoResultCard({ row }: { row: CapassoResultRow }) {
  const [copied, setCopied] = useState(false);
  const isOni = row.list === 'ONI_TOP80K';
  const terms = [...new Set(row.matches.map(m => m.term))];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(emailDetails(row));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <article className='rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-3'>
      <div className='flex flex-wrap items-start justify-between gap-2'>
        <div className='min-w-0'>
          <div className='flex flex-wrap items-center gap-2 text-xs'>
            <span
              className={`rounded-full px-2 py-0.5 font-medium ${
                isOni
                  ? 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300'
                  : 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300'
              }`}
            >
              {row.listName}
              {isOni && row.rank !== null
                ? ` · #${row.rank.toLocaleString()}`
                : ''}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 ${
                row.strong
                  ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
              }`}
              title={`Matched "${row.best.matched}"`}
            >
              {row.best.label}
            </span>
          </div>
          <h3 className='mt-2 text-base font-semibold text-gray-900 dark:text-white break-words'>
            {row.title}
            {row.subtitle ? (
              <span className='font-normal text-gray-500'>
                {' '}
                — {row.subtitle}
              </span>
            ) : null}
          </h3>
          {row.titleFromDate && (
            <p className='text-xs text-amber-700 dark:text-amber-400'>
              Excel had turned this title into a date or time; it was rebuilt
              and may be spelt differently in CAPASSO&apos;s system.
            </p>
          )}
        </div>
        <button
          type='button'
          onClick={copy}
          className='inline-flex items-center gap-1.5 rounded-lg border border-gray-200 dark:border-slate-600 px-2.5 py-1.5 text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-700'
        >
          {copied ? (
            <CheckIcon className='w-3.5 h-3.5' />
          ) : (
            <ClipboardDocumentIcon className='w-3.5 h-3.5' />
          )}
          {copied ? 'Copied' : 'Copy for the email'}
        </button>
      </div>

      <dl className='grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2'>
        <Field label='Performer' value={row.performer} />
        <Field label='Writers' value={row.writers} />
        <Field label={isOni ? 'ONI code' : 'Work code'} value={row.oniCode} />
        <Field label='ISRC' value={row.isrc} />
        {isOni ? (
          <Field
            label='First informed'
            value={shortDay(row.firstInformedDate)}
          />
        ) : (
          <>
            <Field
              label='Channel'
              value={
                row.channel
                  ? `${row.channel}${row.period ? ` · ${row.period}` : ''}`
                  : null
              }
            />
            <Field label='Broadcast date' value={shortDay(row.broadcastDate)} />
            <Field label='Tape number' value={row.tapeNumber} />
            <Field label='Publishers' value={row.publishers} />
          </>
        )}
      </dl>

      <p className='text-xs text-gray-500 dark:text-slate-400'>
        Found by {terms.map(t => `“${t}”`).join(', ')} · matched “
        {row.best.matched}” in{' '}
        {row.best.field === 'isrc' ? 'the ISRC' : `the ${row.best.field}`}
      </p>
    </article>
  );
}
