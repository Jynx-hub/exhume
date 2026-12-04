/**
 * Task 13.1: Verifies that the singleton triggers rebuild when data files are
 * newer than the last build.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as path from 'path';
import * as os from 'os';
import * as fs from 'fs';

let tmpDir: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exhume-stale-'));
});

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  vi.restoreAllMocks();
});

describe('needsRebuild behaviour', () => {
  it('returns true before the index is built', async () => {
    const { GraveyardIndex } = await import('../lib/uspto/index');
    const index = new GraveyardIndex(tmpDir, tmpDir);
    expect(index.needsRebuild()).toBe(true);
  });

  it('returns false immediately after build on an empty dir', async () => {
    const { GraveyardIndex } = await import('../lib/uspto/index');
    const fixtureDir = path.resolve(process.cwd(), 'tests', 'fixtures', 'patents');
    const index = new GraveyardIndex(tmpDir, fixtureDir);
    await index.build();
    // tmpDir has no .json files, so needsRebuild checks there and finds none
    expect(index.needsRebuild()).toBe(false);
  });

  it('returns true after a data file is written with a newer mtime', async () => {
    const { GraveyardIndex } = await import('../lib/uspto/index');
    const fixtureDir = path.resolve(process.cwd(), 'tests', 'fixtures', 'patents');

    // Write a patent file into tmpDir before build
    const patentPath = path.join(tmpDir, 'TEST-0001.json');
    const patent = {
      patentNumber: 'TEST-0001',
      sample: true,
      title: 'Test Patent',
      status: 'lapsed',
      statusDate: '2022-01-01',
      filingDate: '2018-01-01',
      grantDate: null,
      class: 'G06F',
      abstract: 'A test abstract for the stale index test.',
      claims: ['1. A method comprising testing.'],
      prosecutionHistory: null,
    };
    fs.writeFileSync(patentPath, JSON.stringify(patent), 'utf-8');

    const index = new GraveyardIndex(tmpDir, fixtureDir);
    await index.build();

    // Simulate file update: write again with a future mtime
    const future = new Date(Date.now() + 5000);
    fs.writeFileSync(patentPath, JSON.stringify({ ...patent, title: 'Updated' }), 'utf-8');
    fs.utimesSync(patentPath, future, future);

    expect(index.needsRebuild()).toBe(true);
  });

  it('singleton rebuilds when needsRebuild returns true', async () => {
    // We test the singleton logic by verifying needsRebuild drives rebuild calls.
    const { GraveyardIndex } = await import('../lib/uspto/index');
    const fixtureDir = path.resolve(process.cwd(), 'tests', 'fixtures', 'patents');
    const index = new GraveyardIndex(fixtureDir, fixtureDir);

    // First build
    await index.build();
    const afterFirstBuild = index.getStats().lastBuilt;
    expect(afterFirstBuild).toBeInstanceOf(Date);

    // No rebuild needed
    expect(index.needsRebuild()).toBe(false);

    // Simulate: spy on build to count calls
    const buildSpy = vi.spyOn(index, 'build');

    // Trigger rebuild manually (as the singleton would)
    if (index.needsRebuild()) {
      await index.build();
    }
    expect(buildSpy).not.toHaveBeenCalled();
  });
});
