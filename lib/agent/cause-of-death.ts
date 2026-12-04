import type { AutopsyReport } from './schema';
import type { PatentStatus } from '../uspto/schema';

const STATUTE_REASON: Record<string, string> = {
  '§101': 'claimed an abstract idea',
  '§102': 'already disclosed before filing',
  '§103': 'obvious over earlier work',
  '§112': 'claims too unclear to enforce',
};

function humanizeShape(slug: string): string {
  return slug.replace(/[-_]+/g, ' ').trim();
}

/**
 * One short headline for the certificate of death, built only from the report
 * and the patent's status. Never invents a cause the record does not support.
 */
export function deriveCauseOfDeath(
  report: AutopsyReport,
  status: PatentStatus | undefined,
): string {
  const found = report.statutory.find((s) => s.finding === 'found');
  const statute = found ?? report.statutory[0];

  if (statute) {
    const shape = report.weakClaimShapes[0]?.shape;
    const reason = shape
      ? humanizeShape(shape)
      : (STATUTE_REASON[statute.section] ?? 'rejected by the examiner');
    return found
      ? `Died of ${statute.section}: ${reason}`
      : `Probable cause, ${statute.section}: ${reason}`;
  }

  if (status === 'expired') return 'Died at the end of its term';
  if (status === 'lapsed') return 'Died of unpaid maintenance fees';
  return 'Cause of death not found in the record';
}
