import { notFound } from 'next/navigation';
import Link from 'next/link';
import * as fs from 'fs';
import * as path from 'path';
import { getIndex } from '../../../lib/uspto/singleton';
import GenerateAutopsyClient from './GenerateAutopsyClient';

function statusLabel(s: string): string {
  if (s === 'lapsed') return 'Lapsed';
  if (s === 'expired') return 'Expired';
  if (s === 'abandoned') return 'Abandoned';
  return s;
}

function autopsyExists(id: string): boolean {
  const p = path.resolve(process.cwd(), 'data', 'autopsies', `${id}.json`);
  return fs.existsSync(p);
}

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps) {
  const { id } = await params;
  return {
    title: `Patent ${id}`,
  };
}

export default async function PatentDetailPage({ params }: PageProps) {
  const { id } = await params;
  const decodedId = decodeURIComponent(id);

  const index = await getIndex();
  const patent = await index.get(decodedId);

  if (!patent) {
    notFound();
  }

  const hasAutopsy = autopsyExists(decodedId);

  return (
    <div className="detail-layout">
      <nav className="detail-breadcrumb" aria-label="Breadcrumb">
        <Link href="/graveyard">Graveyard</Link>
        <span aria-hidden="true">/</span>
        <span>{decodedId}</span>
      </nav>

      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
        <h1 className="detail-title" style={{ margin: 0, flex: 1 }}>{patent.title}</h1>
        {patent.sample && (
          <span className="badge badge--sample" aria-label="Sample record" style={{ marginTop: '0.4rem' }}>
            Sample record
          </span>
        )}
      </div>

      <div className="detail-meta" aria-label="Patent metadata">
        <span>{patent.patentNumber}</span>
        <span
          className={`badge badge--${patent.status}`}
          aria-label={`Status: ${statusLabel(patent.status)}`}
        >
          {statusLabel(patent.status)}
        </span>
        <span>Status date: {patent.statusDate}</span>
        <span>Filed: {patent.filingDate}</span>
        {patent.grantDate && <span>Granted: {patent.grantDate}</span>}
        <span>Class: {patent.class}</span>
      </div>

      <section className="detail-section" aria-labelledby="abstract-heading">
        <h2 id="abstract-heading" className="detail-section__heading">Abstract</h2>
        <p style={{ fontSize: '0.9rem', lineHeight: '1.7', color: 'var(--fg-muted)' }}>
          {patent.abstract}
        </p>
      </section>

      <section className="detail-section" aria-labelledby="claims-heading">
        <h2 id="claims-heading" className="detail-section__heading">Claims</h2>
        <ol className="claims-list" aria-label="Patent claims">
          {patent.claims.map((claim, i) => (
            <li key={i} className="claims-list__item" data-num={`${i + 1}.`}>
              {claim.replace(/^\d+\.\s*/, '')}
            </li>
          ))}
        </ol>
      </section>

      {patent.prosecutionHistory && patent.prosecutionHistory.rejections.length > 0 && (
        <section className="detail-section" aria-labelledby="prosecution-heading">
          <h2 id="prosecution-heading" className="detail-section__heading">Prosecution History</h2>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {patent.prosecutionHistory.rejections.map((r, i) => (
              <li key={i} className="objection-item">
                <div className="objection-item__meta">
                  <div className="objection-item__date">{r.office_action_date}</div>
                  <div className="objection-item__statute">{r.statute}</div>
                </div>
                <div className="objection-item__text">{r.text}</div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="detail-actions">
        {hasAutopsy ? (
          <Link href={`/graveyard/${encodeURIComponent(decodedId)}/autopsy`} className="btn btn--primary">
            View Autopsy
          </Link>
        ) : (
          <GenerateAutopsyClient patentId={decodedId} />
        )}
        <Link href="/graveyard" className="btn btn--secondary">
          Back to Graveyard
        </Link>
      </div>
    </div>
  );
}
