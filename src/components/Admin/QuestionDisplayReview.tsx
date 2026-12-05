'use client';

import { useState } from 'react';
import type { QuestionDisplayIssue } from '@/lib/question-display-issues';

export default function QuestionDisplayReview({ issues }: { issues: QuestionDisplayIssue[] }) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);

  const review = async () => {
    setLoading(true);
    setStatus('');
    try {
      const response = await fetch('/api/admin/question-display', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ issues: issues.slice(0, 25) }),
      });
      const data = (await response.json()) as { notes?: Record<string, string>; error?: string };
      if (!response.ok) {
        setStatus(data.error || 'Analyse impossible');
        return;
      }
      setNotes(data.notes || {});
      const count = Object.keys(data.notes || {}).length;
      setStatus(
        count > 0
          ? `L’IA a commenté ${count} question${count > 1 ? 's' : ''} (les 25 premières).`
          : 'L’IA n’a renvoyé aucun commentaire.'
      );
    } catch {
      setStatus('Analyse impossible');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={review}
          disabled={loading || issues.length === 0}
          className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
        >
          {loading ? 'Analyse…' : 'Faire relire par l’IA'}
        </button>
        {status && <p className="text-sm text-gray-600">{status}</p>}
      </div>

      <div className="space-y-6">
        {issues.map((issue) => {
          const note = notes[issue.questionId];
          const ok = note?.startsWith('OK');
          return (
            <article key={issue.questionId} className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">{issue.quizTitle}</h2>
                  <p className="text-sm text-gray-500">Question {issue.questionNumber}</p>
                </div>
                <div className="flex gap-2">
                  <a
                    href={`/admin/quizzes/${encodeURIComponent(issue.quizSlug)}/edit`}
                    className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-sm"
                  >
                    Modifier
                  </a>
                  <a
                    href={`/quiz/${encodeURIComponent(issue.quizSlug)}`}
                    className="px-3 py-1 rounded-lg border border-gray-300 text-sm text-gray-700"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Voir
                  </a>
                </div>
              </div>
              <p className="mt-3 text-sm text-gray-700">{issue.excerpt}</p>
              <ul className="mt-3 space-y-1">
                {issue.reasons.map((reason) => (
                  <li key={reason} className="text-sm text-amber-800 bg-amber-50 rounded-lg px-3 py-1.5">
                    {reason}
                  </li>
                ))}
              </ul>
              {note && (
                <p className={`mt-3 text-sm rounded-lg px-3 py-2 ${ok ? 'bg-green-50 text-green-800' : 'bg-indigo-50 text-indigo-900'}`}>
                  IA : {note}
                </p>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
