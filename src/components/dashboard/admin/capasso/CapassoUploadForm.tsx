'use client';

import { useState } from 'react';
import type {
  CapassoListKind,
  CapassoWorkInput,
  ParseResult,
} from '@/lib/capasso/parse';
import { CAPASSO_LIST_NAMES } from '@/lib/capasso/types';

const CHUNK = 2000;

interface FileSlot {
  kind: CapassoListKind;
  file: File | null;
  parsed: ParseResult | null;
  error: string | null;
}

type Stage =
  | { step: 'idle' }
  | { step: 'reading' }
  | { step: 'uploading'; sent: number; total: number }
  | { step: 'done'; total: number }
  | { step: 'failed'; message: string; releaseId: string | null };

async function readFile(file: File): Promise<ParseResult> {
  // exceljs is ~1 MB, so it loads only when an admin reads a file.
  const [{ readWorkbook }, { parseWorkbook }] = await Promise.all([
    import('@/lib/capasso/xlsx'),
    import('@/lib/capasso/parse'),
  ]);
  return parseWorkbook(await readWorkbook(await file.arrayBuffer()));
}

async function postJson(url: string, body?: unknown) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export default function CapassoUploadForm({ onDone }: { onDone: () => void }) {
  const [label, setLabel] = useState('');
  const [distributionLabel, setDistributionLabel] = useState('');
  const [cutoffDate, setCutoffDate] = useState('');
  const [slots, setSlots] = useState<FileSlot[]>([
    { kind: 'ONI_TOP80K', file: null, parsed: null, error: null },
    { kind: 'BROADCAST_NO_INFO', file: null, parsed: null, error: null },
  ]);
  const [stage, setStage] = useState<Stage>({ step: 'idle' });

  const setSlot = (kind: CapassoListKind, patch: Partial<FileSlot>) =>
    setSlots(prev => prev.map(s => (s.kind === kind ? { ...s, ...patch } : s)));

  const onPick = async (kind: CapassoListKind, file: File | null) => {
    setSlot(kind, { file, parsed: null, error: null });
    if (!file) return;
    setStage({ step: 'reading' });
    try {
      const parsed = await readFile(file);
      const wrong = parsed.works.filter(w => w.list !== kind).length;
      const right = parsed.works.length - wrong;
      let error: string | null = null;
      if (right === 0) {
        error = `No ${CAPASSO_LIST_NAMES[kind]} rows found in this file. Check you picked the right one.`;
      }
      setSlot(kind, { parsed, error });
    } catch (err) {
      setSlot(kind, {
        error: `Could not read this file: ${err instanceof Error ? err.message : 'unknown error'}`,
      });
    } finally {
      setStage({ step: 'idle' });
    }
  };

  const works: CapassoWorkInput[] = slots.flatMap(
    s => s.parsed?.works.filter(w => w.list === s.kind) ?? []
  );
  const ready =
    label.trim() !== '' &&
    cutoffDate !== '' &&
    works.length > 0 &&
    slots.every(s => !s.error) &&
    stage.step !== 'uploading' &&
    stage.step !== 'reading' &&
    // Published: a second click would publish the same rows again.
    stage.step !== 'done';

  const upload = async () => {
    let releaseId: string | null = null;
    try {
      setStage({ step: 'uploading', sent: 0, total: works.length });
      const created = await postJson('/api/admin/capasso/releases', {
        label,
        distributionLabel,
        cutoffDate,
      });
      releaseId = created.release.id as string;
      for (let i = 0; i < works.length; i += CHUNK) {
        await postJson(`/api/admin/capasso/releases/${releaseId}/works`, {
          works: works.slice(i, i + CHUNK),
        });
        setStage({
          step: 'uploading',
          sent: Math.min(i + CHUNK, works.length),
          total: works.length,
        });
      }
      await postJson(`/api/admin/capasso/releases/${releaseId}/publish`);
      setStage({ step: 'done', total: works.length });
      onDone();
    } catch (err) {
      setStage({
        step: 'failed',
        message: err instanceof Error ? err.message : 'Upload failed',
        releaseId,
      });
      onDone();
    }
  };

  const inputClass =
    'mt-1 w-full rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-gray-900 dark:text-white';

  return (
    <section className='rounded-2xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-6 space-y-5'>
      <div>
        <h2 className='text-lg font-semibold text-gray-900 dark:text-white'>
          Add a new release
        </h2>
        <p className='text-sm text-gray-500 dark:text-gray-400'>
          The files are read in this browser; only their rows are sent. The
          files themselves are not kept.
        </p>
      </div>

      <div className='grid gap-4 sm:grid-cols-3'>
        <label className='text-sm text-gray-700 dark:text-gray-300'>
          Release
          <input
            className={inputClass}
            placeholder='December 2026'
            value={label}
            onChange={e => setLabel(e.target.value)}
          />
        </label>
        <label className='text-sm text-gray-700 dark:text-gray-300'>
          For the distribution
          <input
            className={inputClass}
            placeholder='March 2027 distribution'
            value={distributionLabel}
            onChange={e => setDistributionLabel(e.target.value)}
          />
        </label>
        <label className='text-sm text-gray-700 dark:text-gray-300'>
          Notification cut-off
          <input
            type='date'
            className={inputClass}
            value={cutoffDate}
            onChange={e => setCutoffDate(e.target.value)}
          />
        </label>
      </div>

      <div className='grid gap-4 sm:grid-cols-2'>
        {slots.map(slot => (
          <div
            key={slot.kind}
            className='rounded-xl border border-dashed border-gray-300 dark:border-slate-600 p-4'
          >
            <label className='block text-sm font-medium text-gray-800 dark:text-gray-200'>
              {CAPASSO_LIST_NAMES[slot.kind]} list (.xlsx)
              <input
                type='file'
                accept='.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                className='mt-2 block w-full text-sm text-gray-600 dark:text-gray-300'
                onChange={e => onPick(slot.kind, e.target.files?.[0] ?? null)}
                disabled={stage.step === 'uploading'}
              />
            </label>
            {slot.parsed && (
              <ul className='mt-3 space-y-1 text-xs text-gray-600 dark:text-gray-400'>
                {slot.parsed.sheets.map(sheet => (
                  <li key={sheet.name}>
                    <span className='font-medium'>{sheet.name}</span>:{' '}
                    {sheet.list
                      ? `${sheet.rows.length.toLocaleString()} rows (${CAPASSO_LIST_NAMES[sheet.list]})`
                      : 'not recognised, left out'}
                  </li>
                ))}
                {slot.parsed.warnings.map(w => (
                  <li key={w} className='text-amber-700 dark:text-amber-400'>
                    {w}
                  </li>
                ))}
              </ul>
            )}
            {slot.error && (
              <p className='mt-2 text-xs text-red-600'>{slot.error}</p>
            )}
          </div>
        ))}
      </div>

      <div className='flex flex-wrap items-center gap-4'>
        <button
          type='button'
          onClick={upload}
          disabled={!ready}
          className='rounded-lg bg-purple-600 px-4 py-2 text-sm font-medium text-white hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed'
        >
          Upload {works.length ? works.length.toLocaleString() : ''} rows and
          publish
        </button>
        {stage.step === 'reading' && (
          <span className='text-sm text-gray-500'>Reading the file…</span>
        )}
        {stage.step === 'uploading' && (
          <span className='text-sm text-gray-600 dark:text-gray-300'>
            Sent {stage.sent.toLocaleString()} of {stage.total.toLocaleString()}
            …
          </span>
        )}
        {stage.step === 'done' && (
          <span className='text-sm text-green-700 dark:text-green-400'>
            Published {stage.total.toLocaleString()} rows. Artists now search
            this release.
          </span>
        )}
        {stage.step === 'failed' && (
          <span className='text-sm text-red-600'>
            {stage.message}.{' '}
            {stage.releaseId
              ? 'The release was kept as a draft: delete it below and upload again.'
              : ''}
          </span>
        )}
      </div>
    </section>
  );
}
