import { type SearchQuery } from '../../lib/uspto/index';
import { getIndex } from '../../lib/uspto/singleton';
import Link from 'next/link';

export const metadata = {
  title: 'Graveyard',
  description: 'Search lapsed, expired, and abandoned software and electronics patents.',
};

function statusLabel(s: string): string {
  if (s === 'lapsed') return 'Lapsed';
  if (s === 'expired') return 'Expired';
  if (s === 'abandoned') return 'Abandoned';
  return s;
}

interface PageSearchParams {
  topic?: string;
  class?: string;
  status?: string;
  from?: string;
  to?: string;
  page?: string;
}

interface SearchPageProps {
  searchParams: Promise<PageSearchParams>;
}

export default async function GraveyardPage({ searchParams }: SearchPageProps) {
  const params = await searchParams;

  const topic = params.topic?.trim() || undefined;
  const cls = params.class || undefined;
  const status =
    params.status === 'lapsed' || params.status === 'expired' || params.status === 'abandoned'
      ? params.status
      : undefined;
  const fromDate = params.from || undefined;
  const toDate = params.to || undefined;
  const page = Math.max(1, parseInt(params.page ?? '1', 10) || 1);

  const query: SearchQuery = {
    topic,
    class: cls,
    status,
    fromDate,
    toDate,
    page,
    pageSize: 20,
  };

  let result: Awaited<ReturnType<Awaited<ReturnType<typeof getIndex>>['search']>> | null = null;
  let errorMessage: string | null = null;
  let isEmpty = false;

  try {
    const index = await getIndex();
    const stats = index.getStats();
    if (stats.recordCount === 0) {
      isEmpty = true;
    } else {
      result = await index.search(query);
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'InvalidDateRangeError') {
      errorMessage = 'The start date must be before the end date.';
    } else {
      errorMessage = 'An error occurred while searching. Please try again.';
    }
  }

  const totalPages = result ? Math.ceil(result.total / (result.pageSize || 20)) : 0;

  function buildUrl(overrides: Record<string, string | undefined>): string {
    const p: Record<string, string> = {};
    if (topic) p['topic'] = topic;
    if (cls) p['class'] = cls;
    if (status) p['status'] = status;
    if (fromDate) p['from'] = fromDate;
    if (toDate) p['to'] = toDate;
    p['page'] = String(page);
    Object.assign(p, overrides);
    const qs = new URLSearchParams(
      Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== '')),
    );
    return `/graveyard?${qs.toString()}`;
  }

  const classOptions = [
    { value: '', label: 'All classes' },
    { value: 'G06F', label: 'G06F: Computing' },
    { value: 'H04L', label: 'H04L: Networks' },
    { value: 'H04W', label: 'H04W: Wireless' },
    { value: 'G06N', label: 'G06N: AI and ML' },
    { value: 'G06Q', label: 'G06Q: Commerce' },
    { value: 'H04N', label: 'H04N: Multimedia' },
    { value: 'H04B', label: 'H04B: Transmission' },
  ];

  const statusOptions = [
    { value: '', label: 'All statuses' },
    { value: 'lapsed', label: 'Lapsed' },
    { value: 'expired', label: 'Expired' },
    { value: 'abandoned', label: 'Abandoned' },
  ];

  return (
    <div className="search-layout">
      <h1 className="search-layout__heading">Graveyard</h1>

      <form method="get" action="/graveyard" className="search-form" role="search" aria-label="Search patents">
        <div className="search-form__row">
          <div className="search-form__field search-form__field--topic">
            <label className="search-form__label" htmlFor="topic">Topic</label>
            <input
              id="topic"
              name="topic"
              className="search-form__input"
              type="text"
              defaultValue={topic ?? ''}
              placeholder="machine learning, encryption, 5G"
              autoComplete="off"
            />
          </div>

          <div className="search-form__field">
            <label className="search-form__label" htmlFor="class">Class</label>
            <select id="class" name="class" className="search-form__select" defaultValue={cls ?? ''}>
              {classOptions.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>

          <div className="search-form__field">
            <label className="search-form__label" htmlFor="status">Status</label>
            <select id="status" name="status" className="search-form__select" defaultValue={status ?? ''}>
              {statusOptions.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="search-form__row">
          <div className="search-form__field">
            <label className="search-form__label" htmlFor="from">Status date from</label>
            <input
              id="from"
              name="from"
              className="search-form__input"
              type="date"
              defaultValue={fromDate ?? ''}
            />
          </div>

          <div className="search-form__field">
            <label className="search-form__label" htmlFor="to">Status date to</label>
            <input
              id="to"
              name="to"
              className="search-form__input"
              type="date"
              defaultValue={toDate ?? ''}
            />
          </div>

          <div className="search-form__field" style={{ justifyContent: 'flex-end' }}>
            <button type="submit" className="search-form__submit">
              Search
            </button>
          </div>
        </div>
      </form>

      {errorMessage && (
        <div className="error-banner" role="alert">{errorMessage}</div>
      )}

      {isEmpty && (
        <div className="empty-state" aria-live="polite">
          <p className="empty-state__title">No patents in the graveyard.</p>
          <p>Run a data pull to get started.</p>
        </div>
      )}

      {!isEmpty && !errorMessage && result && (
        <>
          <p className="results-meta" aria-live="polite">
            {result.total === 0
              ? 'No patents found.'
              : `${result.total.toLocaleString()} patent${result.total === 1 ? '' : 's'} found, page ${result.page} of ${Math.max(1, totalPages)}`}
          </p>

          {result.total === 0 ? (
            <div className="empty-state" aria-live="polite">
              <p className="empty-state__title">No patents found.</p>
              <p>Try broadening your topic, class, or date filters.</p>
            </div>
          ) : (
            <ul className="result-list" aria-label="Search results">
              {result.results.map((entry) => (
                <li key={entry.patentNumber} className="result-card">
                  <div className="result-card__header">
                    <Link
                      href={`/graveyard/${entry.patentNumber}`}
                      className="result-card__title"
                    >
                      {entry.title}
                    </Link>
                    <span className={`badge badge--${entry.status}`} aria-label={`Status: ${statusLabel(entry.status)}`}>
                      {statusLabel(entry.status)}
                    </span>
                    {entry.sample && (
                      <span className="badge badge--sample" aria-label="Sample record">
                        Sample record
                      </span>
                    )}
                  </div>
                  <div className="result-card__meta">
                    <span>{entry.patentNumber}</span>
                    <span>Class {entry.class}</span>
                    <span>{entry.statusDate}</span>
                  </div>
                  <p className="result-card__snippet">{entry.snippet}</p>
                </li>
              ))}
            </ul>
          )}

          {totalPages > 1 && (
            <nav className="pagination" aria-label="Search result pages">
              {page > 1 && (
                <Link href={buildUrl({ page: String(page - 1) })} className="pagination__btn">
                  Previous
                </Link>
              )}
              <span className="pagination__info">
                Page {page} of {totalPages}
              </span>
              {page < totalPages && (
                <Link href={buildUrl({ page: String(page + 1) })} className="pagination__btn">
                  Next
                </Link>
              )}
            </nav>
          )}
        </>
      )}
    </div>
  );
}
