'use client';

import { useEffect, useState } from 'react';
import type { ImportItem } from '@/lib/lesson-packs';

type Pack = { id: string; title: string; courseSlug: string; lessonCount: number };
type Result = {
  course: string;
  courseStatus: string;
  items: ImportItem[];
  imported: boolean;
  created?: number;
};

const LABELS = { create: 'Will be added', skip: 'Skipped', error: 'Problem' } as const;

export default function LessonImport() {
  const [packs, setPacks] = useState<Pack[] | null>(null);
  const [packId, setPackId] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch('/api/admin/lessons/import')
      .then(async (response) => {
        if (!response.ok) throw new Error();
        setPacks(await response.json());
      })
      .catch(() => {
        setPacks([]);
        setError('Could not load the lesson packs. Reload the page to try again.');
      });
  }, []);

  const run = async (id: string, confirm: boolean) => {
    setPackId(id);
    setLoading(true);
    setError('');
    if (!confirm) setResult(null);
    try {
      const response = await fetch('/api/admin/lessons/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packId: id, confirm }),
      });
      const data = await response.json();
      if (data.items) setResult(data);
      if (!response.ok) setError(data.error || 'Something went wrong. No lessons were added.');
    } catch {
      setError('Could not reach the server. Check the lesson list before trying again.');
    } finally {
      setLoading(false);
    }
  };

  const toCreate = result?.items.filter((item) => item.action === 'create').length ?? 0;
  const hasErrors = result?.items.some((item) => item.action === 'error') ?? false;

  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-800">
          {error}
        </p>
      )}

      <div className="bg-white rounded-2xl shadow-lg border border-gray-200 divide-y divide-gray-200">
        {packs === null && <p className="p-6 text-gray-600">Loading…</p>}
        {packs?.length === 0 && !error && <p className="p-6 text-gray-600">No lesson packs to import.</p>}
        {packs?.map((pack) => (
          <div key={pack.id} className="flex flex-wrap items-center justify-between gap-4 p-6">
            <div>
              <h2 className="text-lg font-bold text-gray-900">{pack.title}</h2>
              <p className="text-sm text-gray-600">
                {pack.lessonCount} lesson{pack.lessonCount !== 1 ? 's' : ''} for {pack.courseSlug}
              </p>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => run(pack.id, false)}
              className="px-5 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 font-medium disabled:opacity-50"
            >
              Preview
            </button>
          </div>
        ))}
      </div>

      {result && (
        <div className="bg-white rounded-2xl shadow-lg border border-gray-200 p-6 space-y-4">
          <h2 className="text-2xl font-bold text-gray-900">
            {result.imported
              ? `${result.created} lesson${result.created !== 1 ? 's' : ''} added to ${result.course}`
              : `Preview for ${result.course}`}
          </h2>
          {!result.imported && result.courseStatus === 'published' && toCreate > 0 && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
              This course is published, so new lessons will be public right away.
            </p>
          )}
          <ul className="divide-y divide-gray-100">
            {result.items.map((item) => (
              <li key={item.slug} className="flex flex-wrap justify-between gap-2 py-3">
                <span className="text-gray-900">
                  {item.title} <span className="text-gray-500">({item.module})</span>
                </span>
                <span className={item.action === 'error' ? 'text-red-700' : 'text-gray-600'}>
                  {result.imported && item.action === 'create' ? 'Added' : LABELS[item.action]}
                  {item.reason ? `: ${item.reason}` : ''}
                </span>
              </li>
            ))}
          </ul>
          {!result.imported && toCreate > 0 && !hasErrors && (
            <button
              type="button"
              disabled={loading}
              onClick={() => run(packId, true)}
              className="px-6 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-lg hover:from-indigo-700 hover:to-purple-700 font-medium shadow-lg disabled:opacity-50"
            >
              {loading ? 'Adding…' : `Add ${toCreate} lesson${toCreate !== 1 ? 's' : ''}`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
