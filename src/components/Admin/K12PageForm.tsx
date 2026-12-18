'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

interface K12PageFormProps {
  initialHtml: string;
}

export default function K12PageForm({ initialHtml }: K12PageFormProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [html, setHtml] = useState(initialHtml);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const response = await fetch('/api/admin/site-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ k12LandingHtml: html || null }),
      });
      if (response.ok) {
        router.refresh();
        alert('K-12 page saved');
      } else if (response.status === 413) {
        alert(
          'The HTML is too large for the server (HTTP 413). Increase client_max_body_size in nginx.'
        );
      } else {
        const data = await response.json().catch(() => ({}));
        alert(data.details || data.error || 'Error saving');
      }
    } catch (error) {
      console.error('Save error:', error);
      alert('Error saving');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="bg-white rounded-2xl shadow-lg border border-gray-200 p-6 space-y-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Full page HTML / CSS (optional)</h2>
          <p className="text-sm text-gray-500 mt-1">
            If filled, this code replaces the public K-12 page{' '}
            <a href="/k12" target="_blank" rel="noopener noreferrer" className="text-indigo-600 hover:underline">
              /k12
            </a>
            . Leave empty to keep the default grade cards.
          </p>
        </div>
        <textarea
          value={html}
          onChange={(e) => setHtml(e.target.value)}
          rows={22}
          className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent font-mono text-sm"
          placeholder={'<section>\n  <h1>K-12 Math</h1>\n</section>\n<style>\nsection { padding: 48px; }\n</style>'}
          spellCheck={false}
        />
      </div>

      <div className="flex items-center justify-end gap-4">
        <button
          type="button"
          onClick={() => router.back()}
          className="px-6 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 font-medium"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-lg hover:from-indigo-700 hover:to-purple-700 transition-all font-medium shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? 'Saving...' : 'Save K-12 page'}
        </button>
      </div>
    </form>
  );
}
