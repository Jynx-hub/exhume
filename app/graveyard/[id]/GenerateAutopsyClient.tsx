'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

interface Props {
  patentId: string;
}

export default function GenerateAutopsyClient({ patentId }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function handleGenerate() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/autopsy/${encodeURIComponent(patentId)}`, {
        method: 'POST',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as Record<string, unknown>;
        const msg = typeof body['error'] === 'string' ? body['error'] : `Error ${res.status}`;
        throw new Error(msg);
      }
      router.push(`/graveyard/${encodeURIComponent(patentId)}/autopsy`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate autopsy.');
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="progress-state" role="status" aria-live="polite">
        <div className="spinner" aria-hidden="true" />
        <p className="progress-state__title">Generating autopsy...</p>
        <p className="progress-state__subtitle">
          Analyzing claims, prosecution history, and statutory issues.
        </p>
      </div>
    );
  }

  return (
    <div>
      {error && (
        <div className="error-banner" role="alert" style={{ marginBottom: '0.75rem' }}>
          {error}
        </div>
      )}
      <button
        className="btn btn--primary"
        onClick={handleGenerate}
        aria-label={`Generate autopsy for patent ${patentId}`}
      >
        Generate autopsy
      </button>
    </div>
  );
}
