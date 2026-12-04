import * as fs from 'fs';
import * as path from 'path';
import Link from 'next/link';
import { AutopsyReportSchema, type AutopsyReport } from '../lib/agent/schema';
import { PatentRecordSchema, type PatentRecord } from '../lib/uspto/schema';
import { deriveCauseOfDeath } from '../lib/agent/cause-of-death';

const SAMPLE_ID = 'SAMPLE-0010';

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

function readPatentFixture(id: string): PatentRecord | null {
  const p = path.resolve(process.cwd(), 'tests', 'fixtures', 'patents', `${id}.json`);
  if (!fs.existsSync(p)) return null;
  try {
    const raw = fs.readFileSync(p, 'utf-8');
    const parsed = PatentRecordSchema.safeParse(JSON.parse(raw));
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

function firstTwoSentences(text: string): string {
  const matches = text.match(/[^.!?]+[.!?]+/g);
  if (!matches) return text;
  return matches.slice(0, 2).join(' ').trim();
}

export default function Home() {
  const report = readAutopsy(SAMPLE_ID);
  const patent = readPatentFixture(SAMPLE_ID);
  const causeOfDeath = report ? deriveCauseOfDeath(report, patent?.status) : null;
  const excerptSummary = report ? firstTwoSentences(report.summary) : null;
  const statusDate = patent?.statusDate ?? null;

  return (
    <section className="hero" aria-label="Exhume home">
      <h1 className="hero__title">
        Find out why a software patent died, and what it left open.
      </h1>
      <p className="hero__sub">
        Search lapsed, expired and abandoned US patents, then read a plain‑English autopsy of each one.
      </p>

      <form method="get" action="/graveyard" className="hero__search" role="search" aria-label="Search patents">
        <input
          name="topic"
          className="hero__search-input"
          type="text"
          placeholder="machine learning, encryption, 5G"
          autoComplete="off"
          aria-label="Topic"
        />
        <button type="submit" className="btn btn--primary">Search</button>
      </form>

      {report && causeOfDeath && excerptSummary && (
        <div className="sample-excerpt" aria-label="Sample autopsy excerpt">
          <p className="sample-excerpt__eyebrow">Example autopsy</p>
          <p className="sample-excerpt__cause">{causeOfDeath}</p>
          <div className="sample-excerpt__meta">
            <span>Status: abandoned</span>
            {statusDate && <span>Date of death: {formatDate(statusDate)}</span>}
            <span className="badge badge--sample" aria-label="Sample record">Sample record</span>
          </div>
          <p className="sample-excerpt__summary">{excerptSummary}</p>
          <Link href={`/graveyard/${SAMPLE_ID}/autopsy`} className="sample-excerpt__link">
            Read the full autopsy
          </Link>
        </div>
      )}
    </section>
  );
}
