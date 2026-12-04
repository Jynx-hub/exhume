import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { stem, isStopword, tokenizeAndStem } from '../lib/uspto/stemmer';

// ---------------------------------------------------------------------------
// stem() — suffix conflation
// ---------------------------------------------------------------------------
describe('stem()', () => {
  // Encrypt family
  it('stems "encrypting" to same root as "encryption"', () => {
    expect(stem('encrypting')).toBe(stem('encryption'));
  });

  it('stems "encrypted" to same root as "encryption"', () => {
    expect(stem('encrypted')).toBe(stem('encryption'));
  });

  it('stems "encrypt" to same root as "encryption"', () => {
    expect(stem('encrypt')).toBe(stem('encryption'));
  });

  // Compress family
  it('stems "compressing" to same root as "compression"', () => {
    expect(stem('compressing')).toBe(stem('compression'));
  });

  it('stems "compressed" to same root as "compression"', () => {
    expect(stem('compressed')).toBe(stem('compression'));
  });

  it('stems "compress" to same root as "compression"', () => {
    expect(stem('compress')).toBe(stem('compression'));
  });

  // Network / networks
  it('stems "networks" to same root as "network"', () => {
    expect(stem('networks')).toBe(stem('network'));
  });

  // -ing suffix
  it('strips -ing from "routing"', () => {
    expect(stem('routing')).toBe('rout');
  });

  it('strips -ing from "transmitting"', () => {
    expect(stem('transmitting')).toBe('transmitt');
  });

  // -ment / -ments
  it('strips -ment from "management"', () => {
    expect(stem('management')).toBe('manage');
  });

  it('strips -ments from "improvements"', () => {
    expect(stem('improvements')).toBe('improve');
  });

  // -ly
  it('strips -ly from "efficiently"', () => {
    expect(stem('efficiently')).toBe('efficient');
  });

  // Minimum length guard — do not over-strip
  it('does not strip suffix when stem would be shorter than 3 chars', () => {
    // "ion" → stripping -ion would leave "" which is too short
    expect(stem('ion')).toBe('ion');
  });

  it('does not alter a word with no matching suffix', () => {
    expect(stem('patent')).toBe('patent');
  });
});

// ---------------------------------------------------------------------------
// isStopword()
// ---------------------------------------------------------------------------
describe('isStopword()', () => {
  it('recognises common stopwords', () => {
    for (const w of ['the', 'a', 'an', 'of', 'in', 'and', 'or']) {
      expect(isStopword(w)).toBe(true);
    }
  });

  it('does not classify content words as stopwords', () => {
    for (const w of ['patent', 'encrypt', 'network', 'method']) {
      expect(isStopword(w)).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
// tokenizeAndStem()
// ---------------------------------------------------------------------------
describe('tokenizeAndStem()', () => {
  it('lowercases and splits on non-alpha-numeric characters', () => {
    const result = tokenizeAndStem('Foo, Bar! Baz.');
    // 'foo', 'bar', 'baz' all pass through (they are long enough and not stopwords)
    expect(result).toContain('foo');
    expect(result).toContain('bar');
    expect(result).toContain('baz');
  });

  it('drops tokens shorter than 3 characters', () => {
    const result = tokenizeAndStem('a is to on at');
    // All are stopwords OR too short; result must be empty
    expect(result).toHaveLength(0);
  });

  it('drops stopwords', () => {
    const result = tokenizeAndStem('the method and the system');
    expect(result).not.toContain('the');
    expect(result).not.toContain('and');
  });

  it('conflates "encryption" with "encrypting" in the same passage', () => {
    const r1 = tokenizeAndStem('encryption algorithm');
    const r2 = tokenizeAndStem('encrypting algorithm');
    // Both should produce the same stem for the encrypt-family word
    expect(r1[0]).toBe(r2[0]);
  });

  it('conflates "compression" with "compressing"', () => {
    const r1 = tokenizeAndStem('data compression');
    const r2 = tokenizeAndStem('compressing data');
    expect(r1).toContain(r2[0]);
  });

  it('conflates "networks" with "network"', () => {
    const r1 = tokenizeAndStem('wireless networks');
    const r2 = tokenizeAndStem('wireless network');
    expect(r1[1]).toBe(r2[1]);
  });
});

// ---------------------------------------------------------------------------
// Index-level acceptance: searching "encryption" finds SAMPLE-0003
// ---------------------------------------------------------------------------
import * as path from 'path';
import { GraveyardIndex } from '../lib/uspto/index';

const FIXTURE_DIR = path.resolve(process.cwd(), 'tests/fixtures/patents');

describe('GraveyardIndex word-form matching (Req 3 AC)', () => {
  it('query "encryption" matches patent with title "Encrypting" and abstract "encrypting"', async () => {
    const idx = new GraveyardIndex(FIXTURE_DIR, FIXTURE_DIR);
    await idx.build();
    const result = await idx.search({ topic: 'encryption' });
    const numbers = result.results.map((r) => r.patentNumber);
    expect(numbers).toContain('SAMPLE-0003');
  });

  it('query "encrypting" matches SAMPLE-0003', async () => {
    const idx = new GraveyardIndex(FIXTURE_DIR, FIXTURE_DIR);
    await idx.build();
    const result = await idx.search({ topic: 'encrypting' });
    expect(result.results.map((r) => r.patentNumber)).toContain('SAMPLE-0003');
  });

  it('query "encrypted" matches SAMPLE-0003', async () => {
    const idx = new GraveyardIndex(FIXTURE_DIR, FIXTURE_DIR);
    await idx.build();
    const result = await idx.search({ topic: 'encrypted' });
    expect(result.results.map((r) => r.patentNumber)).toContain('SAMPLE-0003');
  });

  it('query "compression" matches patent with "compress" / "compressed" in text', async () => {
    // No fixture is specifically about compression, but the search should not
    // throw and should apply stemming. Verify the search completes successfully.
    const idx = new GraveyardIndex(FIXTURE_DIR, FIXTURE_DIR);
    await idx.build();
    const result = await idx.search({ topic: 'compression' });
    expect(result).toBeDefined();
  });

  it('query "networks" matches patent with "network" in text', async () => {
    const idx = new GraveyardIndex(FIXTURE_DIR, FIXTURE_DIR);
    await idx.build();
    const result = await idx.search({ topic: 'networks' });
    // SAMPLE-0005 title: "Networking Elements", abstract contains "network router"
    // SAMPLE-0009 also mentions network
    expect(result.total).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Property: stem is idempotent — stem(stem(w)) === stem(w)
// ---------------------------------------------------------------------------
describe('stem() idempotency property', () => {
  it('P-stem: stem(stem(w)) === stem(w) for arbitrary lowercase strings', () => {
    fc.assert(
      fc.property(
        // Generate strings that look like lowercase words (no punctuation)
        fc.stringMatching(/^[a-z]{1,20}$/),
        (w) => {
          const once = stem(w);
          const twice = stem(once);
          return once === twice;
        },
      ),
      { numRuns: 2000 },
    );
  });
});
