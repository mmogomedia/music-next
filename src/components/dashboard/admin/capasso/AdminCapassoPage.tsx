'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import AdminNavigation from '../AdminNavigation';
import UnifiedLayout from '@/components/layout/UnifiedLayout';
import { useAdminDashboardStats } from '@/hooks/useAdminDashboardStats';
import CapassoUploadForm from './CapassoUploadForm';
import CapassoReleaseList, { type AdminRelease } from './CapassoReleaseList';

export default function AdminCapassoPage() {
  const { stats } = useAdminDashboardStats();
  const systemHealth = stats?.systemMetrics?.platformHealth || 'healthy';
  const systemHealthReasons = stats?.systemMetrics?.platformHealthReasons;

  const [releases, setReleases] = useState<AdminRelease[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/capasso/releases');
      if (!res.ok) throw new Error('Could not load releases');
      const data = await res.json();
      setReleases(data.releases);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Could not load releases'
      );
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const header = (
    <header className='bg-white dark:bg-slate-800 border-b border-gray-200 dark:border-slate-700'>
      <div className='py-4 px-4 sm:px-6'>
        <h1 className='text-2xl font-bold text-gray-900 dark:text-white'>
          CAPASSO unclaimed lists
        </h1>
        <p className='mt-1 text-sm text-gray-500 dark:text-gray-400'>
          Upload each release CAPASSO sends (the ONI TOP 80K list and the No
          Info Broadcast list). Artists search the newest published release at{' '}
          <Link
            href='/tools/capasso-unclaimed'
            className='text-purple-600 dark:text-purple-400 hover:underline'
          >
            /tools/capasso-unclaimed
          </Link>
          , and see only the rows that match their search.
        </p>
      </div>
    </header>
  );

  return (
    <UnifiedLayout
      sidebar={
        <AdminNavigation
          systemHealth={systemHealth}
          systemHealthReasons={systemHealthReasons}
        />
      }
      header={header}
    >
      <div className='w-full py-8 px-4 sm:px-6 space-y-8 max-w-5xl'>
        <CapassoUploadForm onDone={load} />
        {loadError ? (
          <p className='text-sm text-red-600'>{loadError}</p>
        ) : (
          <CapassoReleaseList releases={releases} onChange={load} />
        )}
      </div>
    </UnifiedLayout>
  );
}
