/**
 * Integration test: full search flow using only fixture data and the fixture LLM provider.
 * No real API keys needed.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as path from 'path';
import * as os from 'os';
import * as fs from 'fs';
import { GraveyardIndex } from '../../lib/uspto/index';
import { generateAutopsy } from '../../lib/agent/autopsy';
import { FailureLibrary } from '../../lib/library/failure-library';
import { AutopsyReportSchema } from '../../lib/agent/schema';

const FIXTURE_DIR = path.resolve(process.cwd(), 'tests', 'fixtures', 'patents');

// Use fixture dir as both data and fixture dir so fixtures load as data
function makeIndex(): GraveyardIndex {
  return new GraveyardIndex(FIXTURE_DIR, FIXTURE_DIR);
}

let tmpDir: string;

beforeAll(() => {
  process.env['LLM_PROVIDER'] = 'fixture';
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exhume-int-'));
});

afterAll(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  delete process.env['LLM_PROVIDER'];
});

describe('Full search flow (fixture data only)', () => {
  it('builds the index from fixture patents', async () => {
    const index = makeIndex();
    await index.build();
    const stats = index.getStats();
    expect(stats.recordCount).toBeGreaterThanOrEqual(10);
    expect(stats.lastBuilt).toBeInstanceOf(Date);
  });

  it('searches by topic and returns relevant results', async () => {
    const index = makeIndex();
    await index.build();
    const result = await index.search({ topic: 'machine learning' });
    expect(result.total).toBeGreaterThan(0);
    expect(result.results.length).toBeGreaterThan(0);
    // All results have required fields
    for (const r of result.results) {
      expect(r.patentNumber).toBeTruthy();
      expect(r.title).toBeTruthy();
      expect(['lapsed', 'expired', 'abandoned']).toContain(r.status);
    }
  });

  it('searches by class and status', async () => {
    const index = makeIndex();
    await index.build();
    const result = await index.search({ class: 'G06F', status: 'lapsed' });
    for (const r of result.results) {
      expect(r.class).toBe('G06F');
      expect(r.status).toBe('lapsed');
    }
  });

  it('retrieves a specific patent by number', async () => {
    const index = makeIndex();
    await index.build();
    const patent = await index.get('SAMPLE-0001');
    expect(patent).not.toBeNull();
    expect(patent?.patentNumber).toBe('SAMPLE-0001');
    expect(patent?.sample).toBe(true);
    expect(Array.isArray(patent?.claims)).toBe(true);
  });

  it('returns null for a non-existent patent', async () => {
    const index = makeIndex();
    await index.build();
    const patent = await index.get('DOES-NOT-EXIST-9999');
    expect(patent).toBeNull();
  });

  it('generates autopsy for SAMPLE-0001 using fixture provider', async () => {
    const index = makeIndex();
    await index.build();
    const patent = await index.get('SAMPLE-0001');
    expect(patent).not.toBeNull();

    const libPath = path.join(tmpDir, 'failure-library.json');
    const lib = new FailureLibrary(libPath);
    const report = await generateAutopsy(patent!, lib);

    // Report structure is valid
    expect(AutopsyReportSchema.safeParse(report).success).toBe(true);
    expect(report.patentNumber).toBe('SAMPLE-0001');
    expect(report.summary).toBeTruthy();
    expect(typeof report.prosecutionRecordAvailable).toBe('boolean');
    expect(typeof report.generatedAt).toBe('string');
  });

  it('failure library is updated after autopsy', async () => {
    const index = makeIndex();
    await index.build();
    const patent = await index.get('SAMPLE-0001');
    expect(patent).not.toBeNull();

    const libPath = path.join(tmpDir, 'failure-library-update.json');
    const lib = new FailureLibrary(libPath);
    const report = await generateAutopsy(patent!, lib);

    if (report.weakClaimShapes.length > 0) {
      const all = await lib.getAll();
      expect(all.length).toBeGreaterThan(0);
      const sources = all.flatMap((e) => e.sourcePatents);
      expect(sources).toContain('SAMPLE-0001');
    }
  });

  it('sample fixtures have sample:true set', async () => {
    const index = makeIndex();
    await index.build();
    const result = await index.search({ pageSize: 100 });
    for (const r of result.results) {
      expect(r.sample).toBe(true);
    }
  });

  it('pagination returns consistent total across pages', async () => {
    const index = makeIndex();
    await index.build();
    const pageSize = 3;
    const first = await index.search({ pageSize, page: 1 });
    const { total } = first;

    let collected: string[] = [...first.results.map((r) => r.patentNumber)];
    const pages = Math.ceil(total / pageSize);
    for (let p = 2; p <= pages; p++) {
      const r = await index.search({ pageSize, page: p });
      collected = collected.concat(r.results.map((x) => x.patentNumber));
    }

    // No duplicates
    const unique = new Set(collected);
    expect(unique.size).toBe(collected.length);
    // Total matches
    expect(collected.length).toBe(total);
  });
});
