import { describe, expect, it } from 'vitest';
import { deriveCauseOfDeath } from '../lib/agent/cause-of-death';
import type { AutopsyReport } from '../lib/agent/schema';

function report(overrides: Partial<AutopsyReport>): AutopsyReport {
  return {
    patentNumber: 'SAMPLE-TEST',
    summary: 'Test summary.',
    statutory: [],
    weakClaimShapes: [],
    examinerObjections: [],
    prosecutionRecordAvailable: true,
    generatedAt: '2026-12-04T00:00:00.000Z',
    ...overrides,
  } as AutopsyReport;
}

describe('deriveCauseOfDeath', () => {
  it('uses the found statute and the first weak claim shape, kept short', () => {
    const r = report({
      statutory: [{ section: '§103', finding: 'found', explanation: 'Long explanation.', detail: 'x' }],
      weakClaimShapes: [
        {
          claimNumber: 1,
          shape: 'obvious-combination-of-known-elements',
          description: 'A very long description that should never become the headline.',
          claimText: '1. A method',
        },
      ],
    } as Partial<AutopsyReport>);
    expect(deriveCauseOfDeath(r, 'abandoned')).toBe(
      'Died of §103: obvious combination of known elements',
    );
  });

  it('falls back to a plain statute reason when no shape exists', () => {
    const r = report({
      statutory: [{ section: '§101', finding: 'found', explanation: 'x', detail: 'x' }],
    } as Partial<AutopsyReport>);
    expect(deriveCauseOfDeath(r, 'abandoned')).toBe('Died of §101: claimed an abstract idea');
  });

  it('labels an inferred statute as probable, not certain', () => {
    const r = report({
      statutory: [{ section: '§112', finding: 'inferred', explanation: 'x', detail: 'x' }],
    } as Partial<AutopsyReport>);
    expect(deriveCauseOfDeath(r, 'abandoned')).toMatch(/^Probable cause, §112/);
  });

  it('uses status when there is no statutory defect (Req 5.7)', () => {
    expect(deriveCauseOfDeath(report({}), 'expired')).toBe('Died at the end of its term');
    expect(deriveCauseOfDeath(report({}), 'lapsed')).toBe('Died of unpaid maintenance fees');
    expect(deriveCauseOfDeath(report({}), undefined)).toBe('Cause of death not found in the record');
  });
});
