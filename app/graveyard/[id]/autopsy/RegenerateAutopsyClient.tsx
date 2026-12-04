'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

interface Props {
  patentId: string;
}

export default function RegenerateAutopsyClient({ patentId }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function handleRegenerate() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/autopsy/${encodeURIComponent(patentId)}?regenerate=true`,
        { method: 'POST' },
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as Record<string, unknown>;
        const msg = typeof body['error'] === 'string' ? body['error'] : `Error ${res.status}`;
        throw new Error(msg);
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to regenerate autopsy.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      {error && (
        <div className="error-banner" role="alert" style={{ marginBottom: '0.75rem' }}>
          {error}
        </div>
      )}
      <button
        className="btn btn--secondary"
        onClick={handleRegenerate}
        disabled={loading}
        aria-label={`Regenerate autopsy for patent ${patentId}`}
      >
        {loading ? 'Regenerating...' : 'Regenerate autopsy'}
      </button>
    </div>
  );
}
