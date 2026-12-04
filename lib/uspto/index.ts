import * as fs from 'fs';
import * as path from 'path';
import {
  PatentRecordSchema,
  type PatentRecord,
  type IndexEntry,
  type PatentStatus,
} from './schema';
import { tokenizeAndStem } from './stemmer';

export class InvalidDateRangeError extends Error {
  constructor() {
    super('fromDate must be before toDate.');
    this.name = 'InvalidDateRangeError';
  }
}

export class IndexNotBuiltError extends Error {
  constructor() {
    super('Index has not been built. Call build() first.');
    this.name = 'IndexNotBuiltError';
  }
}

export interface SearchQuery {
  topic?: string;
  class?: string;
  status?: PatentStatus;
  fromDate?: string;
  toDate?: string;
  page?: number;
  pageSize?: number;
}

export interface SearchResult {
  results: IndexEntry[];
  total: number;
  page: number;
  pageSize: number;
}

interface TermFrequency {
  [term: string]: number;
}

interface IndexedRecord {
  entry: IndexEntry;
  fullRecord: PatentRecord;
  tf: TermFrequency;
}

function computeTF(text: string): TermFrequency {
  const tokens = tokenizeAndStem(text);
  const freq: TermFrequency = {};
  for (const t of tokens) {
    freq[t] = (freq[t] ?? 0) + 1;
  }
  const total = tokens.length || 1;
  for (const t of Object.keys(freq)) {
    freq[t] = (freq[t] ?? 0) / total;
  }
  return freq;
}

function computeIDF(
  records: IndexedRecord[],
  terms: string[],
): Map<string, number> {
  const n = records.length;
  const idf = new Map<string, number>();
  for (const term of terms) {
    const docCount = records.filter((r) => term in r.tf).length;
    idf.set(term, Math.log((n + 1) / (docCount + 1)) + 1);
  }
  return idf;
}

function tfidfScore(
  tf: TermFrequency,
  idf: Map<string, number>,
  queryTerms: string[],
): number {
  return queryTerms.reduce((sum, term) => {
    return sum + (tf[term] ?? 0) * (idf.get(term) ?? 0);
  }, 0);
}

export class GraveyardIndex {
  private records: IndexedRecord[] = [];
  private built = false;
  private lastBuilt: Date | null = null;
  private readonly dataDir: string;
  private readonly fixtureDir: string;

  constructor(dataDir?: string, fixtureDir?: string) {
    this.dataDir = dataDir ?? path.resolve(process.cwd(), 'data', 'patents');
    this.fixtureDir =
      fixtureDir ??
      path.resolve(process.cwd(), 'tests', 'fixtures', 'patents');
  }

  async build(): Promise<void> {
    let dir = this.dataDir;
    let usingFixtures = false;

    // Fall back to fixture patents when the data directory is empty
    if (!this.hasPatentFiles(dir)) {
      dir = this.fixtureDir;
      usingFixtures = true;
    }

    const loaded = this.loadDir(dir, usingFixtures);
    this.records = loaded;
    this.built = true;
    this.lastBuilt = new Date();
  }

  private hasPatentFiles(dir: string): boolean {
    if (!fs.existsSync(dir)) return false;
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
    return files.length > 0;
  }

  private loadDir(dir: string, fromFixtures: boolean): IndexedRecord[] {
    if (!fs.existsSync(dir)) return [];

    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
    const loaded: IndexedRecord[] = [];

    for (const file of files) {
      const filePath = path.join(dir, file);
      try {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const json = JSON.parse(raw) as unknown;
        const result = PatentRecordSchema.safeParse(json);
        if (!result.success) {
          console.error(
            `[GraveyardIndex] Skipping malformed file "${file}": ${result.error.message}`,
          );
          continue;
        }
        const record = result.data;
        const searchText = `${record.title} ${record.abstract}`;
        const tf = computeTF(searchText);
        const snippet = record.abstract.slice(0, 200);
        const entry: IndexEntry = {
          patentNumber: record.patentNumber,
          sample: fromFixtures ? (record.sample ?? true) : record.sample,
          title: record.title,
          status: record.status,
          statusDate: record.statusDate,
          class: record.class,
          abstract: record.abstract,
          snippet,
        };
        loaded.push({ entry, fullRecord: record, tf });
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        console.error(
          `[GraveyardIndex] Skipping malformed file "${file}": ${reason}`,
        );
      }
    }

    return loaded;
  }

  async search(query: SearchQuery): Promise<SearchResult> {
    if (!this.built) throw new IndexNotBuiltError();

    if (query.fromDate && query.toDate && query.fromDate > query.toDate) {
      throw new InvalidDateRangeError();
    }

    let candidates = this.records;

    // Status filter
    if (query.status) {
      candidates = candidates.filter(
        (r) => r.entry.status === query.status,
      );
    }

    // Class filter
    if (query.class) {
      candidates = candidates.filter((r) => r.entry.class === query.class);
    }

    // Date range filter
    if (query.fromDate) {
      candidates = candidates.filter(
        (r) => r.entry.statusDate >= query.fromDate!,
      );
    }
    if (query.toDate) {
      candidates = candidates.filter(
        (r) => r.entry.statusDate <= query.toDate!,
      );
    }

    // TF-IDF scoring or recency ordering
    if (query.topic && query.topic.trim().length > 0) {
      const queryTerms = tokenizeAndStem(query.topic);
      const idf = computeIDF(candidates, queryTerms);
      candidates = candidates
        .map((r) => ({
          record: r,
          score: tfidfScore(r.tf, idf, queryTerms),
        }))
        .filter((x) => x.score > 0 || queryTerms.length === 0)
        .sort((a, b) => b.score - a.score)
        .map((x) => x.record);
    } else {
      candidates = [...candidates].sort(
        (a, b) =>
          b.entry.statusDate.localeCompare(a.entry.statusDate),
      );
    }

    const total = candidates.length;
    const pageSize = query.pageSize ?? 20;
    const page = query.page ?? 1;
    const start = (page - 1) * pageSize;
    const sliced = candidates.slice(start, start + pageSize);

    return {
      results: sliced.map((r) => r.entry),
      total,
      page,
      pageSize,
    };
  }

  async get(patentNumber: string): Promise<PatentRecord | null> {
    if (!this.built) throw new IndexNotBuiltError();
    const found = this.records.find(
      (r) => r.entry.patentNumber === patentNumber,
    );
    return found ? found.fullRecord : null;
  }

  needsRebuild(): boolean {
    if (!this.built || this.lastBuilt === null) return true;
    if (!fs.existsSync(this.dataDir)) return false;
    const files = fs.readdirSync(this.dataDir).filter((f) => f.endsWith('.json'));
    for (const file of files) {
      const stat = fs.statSync(path.join(this.dataDir, file));
      if (stat.mtime > this.lastBuilt) return true;
    }
    return false;
  }

  getStats(): { recordCount: number; lastBuilt: Date | null } {
    return {
      recordCount: this.records.length,
      lastBuilt: this.lastBuilt,
    };
  }
}
