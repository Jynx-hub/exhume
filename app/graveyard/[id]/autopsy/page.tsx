import { notFound } from 'next/navigation';
import Link from 'next/link';
import * as fs from 'fs';
import * as path from 'path';
import { AutopsyReportSchema, type AutopsyReport } from '../../../../lib/agent/schema';
import { getIndex } from '../../../../lib/uspto/singleton';
import RegenerateAutopsyClient from './RegenerateAutopsyClient';
import { deriveCauseOfDeath } from '../../../../lib/agent/cause-of-death';
import type { PatentStatus } from '../../../../lib/uspto/schema';

function readAutopsy(id: string): AutopsyReport | null {
  const p = path.resolve(process.cwd(), 'data', 'autopsies', `${id}.json`);
  if (!fs.existsSync(p)) return null;
  try {
    const raw = fs.readFileSync(p, 'utf-8');
    const parsed = AutopsyReportSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps) {
  const { id } = await params;
  return { title: `Autopsy: ${id}` };
}

export default async function AutopsyPage({ params }: PageProps) {
  const { id } = await params;
  const decodedId = decodeURIComponent(id);

  const report = readAutopsy(decodedId);
  if (!report) {
    notFound();
  }

  // Load patent metadata for the definition list
  let patentMeta: { title: string; status: string; statusDate: string; filingDate: string; class: string; sample?: boolean } | null = null;
  try {
    const index = await getIndex();
    const patent = await index.get(decodedId);
    if (patent) {
      patentMeta = {
        title: patent.title,
        status: patent.status,
        statusDate: patent.statusDate,
        filingDate: patent.filingDate,
        class: patent.class,
        sample: patent.sample,
      };
    }
  } catch {
    // Proceed without patent metadata
  }

  const causeOfDeath = deriveCauseOfDeath(report, patentMeta?.status as PatentStatus | undefined);

  return (
    <div className="autopsy-layout">
      <nav aria-label="Breadcrumb" style={{ display: 'flex', gap: '0.5rem', fontSize: '0.8rem', color: 'var(--fg-muted)', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
        <Link href="/graveyard" style={{ color: 'var(--fg-muted)' }}>Graveyard</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/graveyard/${encodeURIComponent(decodedId)}`} style={{ color: 'var(--fg-muted)' }}>
          {decodedId}
        </Link>
        <span aria-hidden="true">/</span>
        <span>Autopsy</span>
      </nav>

      {/* Certificate header */}
      <div className="certificate-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.5rem' }}>
          <p className="certificate-header__label" style={{ margin: 0 }}>Certificate of death</p>
          {patentMeta?.sample && (
            <span className="badge badge--sample" aria-label="Sample record">Sample record</span>
          )}
        </div>
        <h1 className="certificate-header__cause">{causeOfDeath}</h1>

        {/* Disclaimer — plain muted line, no box */}
        <p className="disclaimer-banner" role="note" aria-label="Research disclaimer">
          This report is research support, not legal advice. Consult a registered patent attorney before making any decisions based on this analysis.
        </p>

        {!report.prosecutionRecordAvailable && (
          <p className="prosecution-notice" role="note">
            Prosecution record unavailable. Statutory analysis is inferred from claims only.
          </p>
        )}

        {patentMeta && (
          <dl className="certificate-header__dl">
            <dt className="certificate-header__dt">Patent</dt>
            <dd className="certificate-header__dd">{decodedId}{patentMeta.title ? `, ${patentMeta.title}` : ''}</dd>
            <dt className="certificate-header__dt">Status</dt>
            <dd className="certificate-header__dd" style={{ textTransform: 'capitalize' }}>{patentMeta.status}</dd>
            <dt className="certificate-header__dt">Date of death</dt>
            <dd className="certificate-header__dd">{formatDate(patentMeta.statusDate)}</dd>
            <dt className="certificate-header__dt">Filed</dt>
            <dd className="certificate-header__dd">{formatDate(patentMeta.filingDate)}</dd>
            <dt className="certificate-header__dt">Class</dt>
            <dd className="certificate-header__dd">{patentMeta.class}</dd>
          </dl>
        )}
      </div>

      {/* Lead summary */}
      <p className="autopsy-lead">{report.summary}</p>

      {/* Statutes */}
      {report.statutory.length > 0 && (
        <section className="autopsy-section" aria-labelledby="statutory-heading">
          <h2 id="statutory-heading" className="autopsy-section__heading">Statutes</h2>
          {report.statutory.map((item, i) => (
            <div key={i} className="statutory-item">
              <div className="statutory-item__header">
                <span className="statutory-item__section">{item.section}</span>
                <span
                  className={`finding-label finding-label--${item.finding}`}
                  aria-label={item.finding === 'found' ? 'Found in prosecution record' : 'Inferred from claims'}
                >
                  {item.finding === 'found' ? 'Found in record' : 'Inferred'}
                </span>
              </div>
              <p className="statutory-item__explanation">{item.explanation}</p>
              <p className="statutory-item__detail">{item.detail}</p>
            </div>
          ))}
        </section>
      )}

      {/* Weak claim shapes */}
      {report.weakClaimShapes.length > 0 && (
        <section className="autopsy-section" aria-labelledby="shapes-heading">
          <h2 id="shapes-heading" className="autopsy-section__heading">Weak claim shapes</h2>
          {report.weakClaimShapes.map((shape, i) => (
            <div key={i} className="claim-shape-item">
              <div className="claim-shape-item__shape">Claim {shape.claimNumber}, {shape.shape}</div>
              <p className="claim-shape-item__description">{shape.description}</p>
              <p className="claim-shape-item__text">&ldquo;{shape.claimText}&rdquo;</p>
            </div>
          ))}
        </section>
      )}

      {/* Examiner objections */}
      {report.examinerObjections.length > 0 && (
        <section className="autopsy-section" aria-labelledby="objections-heading">
          <h2 id="objections-heading" className="autopsy-section__heading">Examiner objections</h2>
          {report.examinerObjections.map((obj, i) => (
            <div key={i} className="objection-item">
              <div className="objection-item__meta">
                <div className="objection-item__date">{formatDate(obj.date)}</div>
                <div className="objection-item__statute">{obj.statute}</div>
              </div>
              <div className="objection-item__text">{obj.text}</div>
            </div>
          ))}
        </section>
      )}

      {/* Footer actions */}
      <div className="detail-actions">
        <RegenerateAutopsyClient patentId={decodedId} />
        <Link href={`/graveyard/${encodeURIComponent(decodedId)}`} className="btn btn--secondary">
          Back to patent
        </Link>
      </div>

      <p style={{ fontSize: '0.75rem', color: 'var(--fg-dim)', marginTop: '2rem', fontVariantNumeric: 'tabular-nums' }}>
        Generated {formatDate(report.generatedAt)}
      </p>
    </div>
  );
}
