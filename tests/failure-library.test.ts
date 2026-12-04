import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import {
  FailureLibrary,
  type AddEntryInput,
  type Statute,
} from '../lib/library/failure-library';

function tempLibraryPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exhume-fl-'));
  return path.join(dir, 'failure-library.json');
}

function makeInput(overrides: Partial<AddEntryInput> = {}): AddEntryInput {
  return {
    statute: '§101',
    class: 'G06F',
    shape: 'abstract-idea-plus-generic-computer',
    description: 'Claim recites abstract idea implemented on generic computer.',
    sourcePatent: 'SAMPLE-0001',
    ...overrides,
  };
}

describe('FailureLibrary', () => {
  it('adds a single entry and retrieves it', async () => {
    const lib = new FailureLibrary(tempLibraryPath());
    await lib.add(makeInput());
    const all = await lib.getAll();
    expect(all).toHaveLength(1);
    expect(all[0].statute).toBe('§101');
    expect(all[0].class).toBe('G06F');
    expect(all[0].shape).toBe('abstract-idea-plus-generic-computer');
    expect(all[0].sourcePatents).toEqual(['SAMPLE-0001']);
    expect(all[0].id).toBeTruthy();
    expect(all[0].createdAt).toBeTruthy();
    expect(all[0].updatedAt).toBeTruthy();
  });

  it('deduplicates when the same entry is added twice', async () => {
    const lib = new FailureLibrary(tempLibraryPath());
    await lib.add(makeInput());
    await lib.add(makeInput());
    const all = await lib.getAll();
    expect(all).toHaveLength(1);
    expect(all[0].sourcePatents).toHaveLength(1);
  });

  it('appends new source patent to existing entry on duplicate', async () => {
    const lib = new FailureLibrary(tempLibraryPath());
    await lib.add(makeInput({ sourcePatent: 'SAMPLE-0001' }));
    await lib.add(makeInput({ sourcePatent: 'SAMPLE-0002' }));
    const all = await lib.getAll();
    expect(all).toHaveLength(1);
    expect(all[0].sourcePatents).toEqual(['SAMPLE-0001', 'SAMPLE-0002']);
  });

  it('does not duplicate source patent when same patent added again', async () => {
    const lib = new FailureLibrary(tempLibraryPath());
    await lib.add(makeInput({ sourcePatent: 'SAMPLE-0001' }));
    await lib.add(makeInput({ sourcePatent: 'SAMPLE-0001' }));
    const all = await lib.getAll();
    expect(all[0].sourcePatents).toHaveLength(1);
  });

  it('creates a new entry for a different statute', async () => {
    const lib = new FailureLibrary(tempLibraryPath());
    await lib.add(makeInput({ statute: '§101' }));
    await lib.add(makeInput({ statute: '§102' }));
    const all = await lib.getAll();
    expect(all).toHaveLength(2);
  });

  it('creates a new entry for a different shape', async () => {
    const lib = new FailureLibrary(tempLibraryPath());
    await lib.add(makeInput({ shape: 'shape-a' }));
    await lib.add(makeInput({ shape: 'shape-b' }));
    const all = await lib.getAll();
    expect(all).toHaveLength(2);
  });

  it('deduplicates case-insensitively on shape', async () => {
    const lib = new FailureLibrary(tempLibraryPath());
    await lib.add(makeInput({ shape: 'Abstract-Idea' }));
    await lib.add(makeInput({ shape: 'abstract-idea' }));
    const all = await lib.getAll();
    expect(all).toHaveLength(1);
  });

  it('filters by statute', async () => {
    const lib = new FailureLibrary(tempLibraryPath());
    await lib.add(makeInput({ statute: '§101', shape: 'shape-a' }));
    await lib.add(makeInput({ statute: '§102', shape: 'shape-b' }));
    const results = await lib.search({ statute: '§101' });
    expect(results).toHaveLength(1);
    expect(results[0].statute).toBe('§101');
  });

  it('filters by class', async () => {
    const lib = new FailureLibrary(tempLibraryPath());
    await lib.add(makeInput({ class: 'G06F', shape: 'shape-a' }));
    await lib.add(makeInput({ class: 'H04L', shape: 'shape-b' }));
    const results = await lib.search({ class: 'G06F' });
    expect(results).toHaveLength(1);
    expect(results[0].class).toBe('G06F');
  });

  it('filters by shape (case-insensitive)', async () => {
    const lib = new FailureLibrary(tempLibraryPath());
    await lib.add(makeInput({ shape: 'Abstract-Idea', statute: '§101' }));
    await lib.add(makeInput({ shape: 'other-shape', statute: '§102' }));
    const results = await lib.search({ shape: 'abstract-idea' });
    expect(results).toHaveLength(1);
  });

  it('returns all entries when search query is empty', async () => {
    const lib = new FailureLibrary(tempLibraryPath());
    await lib.add(makeInput({ statute: '§101', shape: 'shape-a' }));
    await lib.add(makeInput({ statute: '§102', shape: 'shape-b' }));
    const results = await lib.search({});
    expect(results).toHaveLength(2);
  });

  it('gracefully returns empty when library file does not exist', async () => {
    const lib = new FailureLibrary(tempLibraryPath());
    const all = await lib.getAll();
    expect(all).toEqual([]);
  });

  it('throws when write fails (directory not writable)', async () => {
    const lib = new FailureLibrary('/nonexistent/path/failure-library.json');
    await expect(lib.add(makeInput())).rejects.toThrow();
  });
});

// P5: fast-check property test — idempotence of add
describe('FailureLibrary P5: add idempotence', () => {
  const statutes: Statute[] = ['§101', '§102', '§103', '§112'];

  it('add(e); add(e) produces the same state as add(e)', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          statute: fc.constantFrom(...statutes),
          class: fc.constantFrom('G06F', 'H04L', 'H04W'),
          shape: fc.string({ minLength: 1, maxLength: 40 }),
          description: fc.string({ minLength: 1, maxLength: 100 }),
          sourcePatent: fc.string({ minLength: 1, maxLength: 20 }),
        }),
        async (input) => {
          const pathOnce = tempLibraryPath();
          const pathTwice = tempLibraryPath();

          const libOnce = new FailureLibrary(pathOnce);
          await libOnce.add(input);
          const afterOnce = await libOnce.getAll();

          const libTwice = new FailureLibrary(pathTwice);
          await libTwice.add(input);
          await libTwice.add(input);
          const afterTwice = await libTwice.getAll();

          // Same number of entries
          expect(afterTwice).toHaveLength(afterOnce.length);
          // Same statute, class, shape
          expect(afterTwice[0].statute).toBe(afterOnce[0].statute);
          expect(afterTwice[0].class).toBe(afterOnce[0].class);
          expect(afterTwice[0].shape).toBe(afterOnce[0].shape);
          // Same source patents
          expect(afterTwice[0].sourcePatents).toEqual(
            afterOnce[0].sourcePatents,
          );
        },
      ),
      { numRuns: 50 },
    );
  });
});
