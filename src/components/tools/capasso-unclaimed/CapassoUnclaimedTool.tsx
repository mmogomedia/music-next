'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { BookmarkIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { ToolShell } from '@/components/tools/ToolShell';
import {
  MAX_SAVED_TERMS,
  MAX_SEARCH_TERMS,
  type CapassoReleaseInfo,
  type CapassoSearchResponse,
  type CapassoWatchlistInfo,
} from '@/lib/capasso/types';
import { CapassoResultCard } from './CapassoResultCard';
import { CapassoClaimPanel } from './CapassoClaimPanel';

const splitLines = (text: string) =>
  text
    .split(/\n/)
    .map(t => t.trim())
    .filter(Boolean);

export default function CapassoUnclaimedTool() {
  const { status } = useSession();
  const signedIn = status === 'authenticated';

  const [release, setRelease] = useState<CapassoReleaseInfo | null>(null);
  const [releaseLoaded, setReleaseLoaded] = useState(false);
  const [input, setInput] = useState('');
  const [result, setResult] = useState<CapassoSearchResponse | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [watchlist, setWatchlist] = useState<CapassoWatchlistInfo | null>(null);
  const [saveNote, setSaveNote] = useState<string | null>(null);
  const [showPossible, setShowPossible] = useState(false);

  useEffect(() => {
    fetch('/api/capasso/search')
      .then(r => (r.ok ? r.json() : { release: null }))
      .then(data => setRelease(data.release))
      .catch(() => setRelease(null))
      .finally(() => setReleaseLoaded(true));
  }, []);

  useEffect(() => {
    if (!signedIn) {
      setWatchlist(null);
      return;
    }
    fetch('/api/capasso/watchlist')
      .then(r => (r.ok ? r.json() : null))
      .then((data: CapassoWatchlistInfo | null) => {
        setWatchlist(data);
        if (data?.terms.length) {
          setInput(prev => (prev.trim() ? prev : data.terms.join('\n')));
        }
      })
      .catch(() => setWatchlist(null));
  }, [signedIn]);

  const terms = useMemo(() => splitLines(input), [input]);
  const savedTerms = watchlist?.terms ?? [];
  const searchingSaved =
    savedTerms.length > 0 &&
    terms.length === savedTerms.length &&
    terms.every((t, i) => t === savedTerms[i]);

  const search = useCallback(async () => {
    if (terms.length === 0) return;
    setSearching(true);
    setError(null);
    try {
      const res = await fetch('/api/capasso/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          terms,
          markChecked: signedIn && searchingSaved,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'The search failed');
      setResult(data);
      setShowPossible(false);
      if (data.release) setRelease(data.release);
      if (signedIn && searchingSaved && data.release && watchlist) {
        setWatchlist({ ...watchlist, newReleaseSinceLastCheck: false });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The search failed');
    } finally {
      setSearching(false);
    }
  }, [terms, signedIn, searchingSaved, watchlist]);

  const save = async () => {
    setSaveNote(null);
    const res = await fetch('/api/capasso/watchlist', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ terms }),
    });
    if (!res.ok) {
      setSaveNote('Could not save. Try again.');
      return;
    }
    const data: CapassoWatchlistInfo = await res.json();
    setWatchlist(data);
    setInput(data.terms.join('\n'));
    setSaveNote(
      `Saved ${data.terms.length} name${data.terms.length === 1 ? '' : 's'}. Search again whenever a new list is out.`
    );
  };

  const strong = result?.results.filter(r => r.strong) ?? [];
  const possible = result?.results.filter(r => !r.strong) ?? [];

  return (
    <ToolShell
      title='CAPASSO Unclaimed Royalties Checker'
      subtitle='Is CAPASSO holding money for your songs?'
      gradient='from-amber-500 to-orange-600'
      sidebar={releaseLoaded ? <CapassoClaimPanel release={release} /> : null}
    >
      <div className='max-w-3xl px-4 md:px-8 lg:px-12 py-8 space-y-6'>
        <div className='space-y-2'>
          <p className='text-sm text-gray-600 dark:text-gray-300'>
            CAPASSO collects mechanical royalties for songs it cannot match to a
            member and publishes lists of them before each distribution. Search
            the latest lists for your stage name, legal name, your co-writers,
            your song titles or ISRCs.
          </p>
          {watchlist?.newReleaseSinceLastCheck && (
            <p className='rounded-lg bg-purple-50 dark:bg-purple-900/30 px-3 py-2 text-sm text-purple-800 dark:text-purple-200'>
              A new CAPASSO list is out since you last checked your saved names.
              Search them again below.
            </p>
          )}
        </div>

        <div className='space-y-2'>
          <label
            htmlFor='capasso-terms'
            className='block text-sm font-medium text-gray-800 dark:text-gray-200'
          >
            One per line, up to {MAX_SEARCH_TERMS}
          </label>
          <textarea
            id='capasso-terms'
            rows={5}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) search();
            }}
            placeholder={'Caeser\nSiza Mbokani\nSi Healer Lana\nZAC032501902'}
            className='w-full rounded-xl border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-gray-900 dark:text-white'
          />
          <div className='flex flex-wrap items-center gap-3'>
            <button
              type='button'
              onClick={search}
              disabled={searching || terms.length === 0 || !release}
              className='inline-flex items-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-sm font-medium text-white hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed'
            >
              <MagnifyingGlassIcon className='w-4 h-4' />
              {searching ? 'Searching…' : 'Search the lists'}
            </button>
            {signedIn ? (
              <button
                type='button'
                onClick={save}
                disabled={terms.length === 0 || searchingSaved}
                className='inline-flex items-center gap-2 rounded-lg border border-gray-200 dark:border-slate-600 px-3 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700 disabled:opacity-50'
              >
                <BookmarkIcon className='w-4 h-4' />
                {searchingSaved
                  ? 'Saved'
                  : `Save these (up to ${MAX_SAVED_TERMS})`}
              </button>
            ) : (
              <Link
                href={`/login?callbackUrl=${encodeURIComponent('/tools/capasso-unclaimed')}`}
                className='text-sm text-purple-600 dark:text-purple-400 hover:underline'
              >
                Sign in to save your names and re-check each new list
              </Link>
            )}
          </div>
          {saveNote && (
            <p className='text-xs text-gray-500 dark:text-slate-400'>
              {saveNote}
            </p>
          )}
          {error && <p className='text-sm text-red-600'>{error}</p>}
        </div>

        {/* On small screens the sidebar is hidden, so the cut-off and steps sit here. */}
        <div className='md:hidden rounded-xl border border-gray-200 dark:border-slate-700 p-4'>
          {releaseLoaded && <CapassoClaimPanel release={release} />}
        </div>

        {result && (
          <section className='space-y-4'>
            {result.rejected.length > 0 && (
              <ul className='text-xs text-amber-700 dark:text-amber-400 space-y-0.5'>
                {result.rejected.map(r => (
                  <li key={r.term}>
                    “{r.term}” not searched: {r.reason}
                  </li>
                ))}
              </ul>
            )}
            <div className='flex flex-wrap gap-2'>
              {result.perTerm.map(t => (
                <span
                  key={t.term}
                  className='rounded-full bg-gray-100 dark:bg-slate-800 px-2.5 py-1 text-xs text-gray-700 dark:text-gray-300'
                >
                  {t.term}: {t.count}
                  {t.truncated ? ' (best 50 shown)' : ''}
                </span>
              ))}
            </div>

            {result.results.length === 0 ? (
              <p className='text-sm text-gray-600 dark:text-gray-300'>
                Nothing matched in this list. Try other spellings, your legal
                name, co-writers or song titles, and check again when the next
                list is published.
              </p>
            ) : (
              <>
                <h2 className='text-base font-semibold text-gray-900 dark:text-white'>
                  {strong.length
                    ? `${strong.length} likely match${strong.length === 1 ? '' : 'es'}`
                    : 'No close matches'}
                </h2>
                <div className='space-y-3'>
                  {strong.map(row => (
                    <CapassoResultCard key={row.id} row={row} />
                  ))}
                </div>
                {possible.length > 0 && (
                  <div className='space-y-3'>
                    <button
                      type='button'
                      onClick={() => setShowPossible(v => !v)}
                      className='text-sm font-medium text-purple-600 dark:text-purple-400 hover:underline'
                    >
                      {showPossible ? 'Hide' : 'Show'} {possible.length}{' '}
                      possible match{possible.length === 1 ? '' : 'es'} (part of
                      a name or inside a longer word; check each one)
                    </button>
                    {showPossible &&
                      possible.map(row => (
                        <CapassoResultCard key={row.id} row={row} />
                      ))}
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </div>
    </ToolShell>
  );
}
