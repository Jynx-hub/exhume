import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';

export type Statute = '§101' | '§102' | '§103' | '§112';

export interface FailureLibraryEntry {
  id: string;
  statute: Statute;
  class: string;
  shape: string;
  description: string;
  sourcePatents: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AddEntryInput {
  statute: Statute;
  class: string;
  shape: string;
  description: string;
  sourcePatent: string;
}

export interface SearchQuery {
  statute?: string;
  class?: string;
  shape?: string;
}

interface LibraryFile {
  entries: FailureLibraryEntry[];
}

export class FailureLibrary {
  private readonly filePath: string;

  constructor(filePath?: string) {
    this.filePath =
      filePath ??
      path.resolve(process.cwd(), 'data', 'failure-library.json');
  }

  private read(): LibraryFile {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(this.filePath)) {
      return { entries: [] };
    }
    const raw = fs.readFileSync(this.filePath, 'utf-8');
    return JSON.parse(raw) as LibraryFile;
  }

  private write(data: LibraryFile): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(this.filePath, JSON.stringify(data, null, 2), 'utf-8');
  }

  private normalize(value: string): string {
    return value.trim().toLowerCase();
  }

  private matches(entry: FailureLibraryEntry, input: AddEntryInput): boolean {
    return (
      entry.statute === input.statute &&
      this.normalize(entry.class) === this.normalize(input.class) &&
      this.normalize(entry.shape) === this.normalize(input.shape)
    );
  }

  private generateId(): string {
    return 'fl-' + crypto.randomBytes(6).toString('hex');
  }

  async add(input: AddEntryInput): Promise<void> {
    const data = this.read();
    const existing = data.entries.find((e) => this.matches(e, input));

    if (existing) {
      if (!existing.sourcePatents.includes(input.sourcePatent)) {
        existing.sourcePatents.push(input.sourcePatent);
        existing.updatedAt = new Date().toISOString();
      }
    } else {
      const now = new Date().toISOString();
      const newEntry: FailureLibraryEntry = {
        id: this.generateId(),
        statute: input.statute,
        class: input.class,
        shape: input.shape,
        description: input.description,
        sourcePatents: [input.sourcePatent],
        createdAt: now,
        updatedAt: now,
      };
      data.entries.push(newEntry);
    }

    this.write(data);
  }

  async search(query: SearchQuery): Promise<FailureLibraryEntry[]> {
    const data = this.read();
    return data.entries.filter((entry) => {
      if (query.statute !== undefined && entry.statute !== query.statute) {
        return false;
      }
      if (
        query.class !== undefined &&
        this.normalize(entry.class) !== this.normalize(query.class)
      ) {
        return false;
      }
      if (
        query.shape !== undefined &&
        this.normalize(entry.shape) !== this.normalize(query.shape)
      ) {
        return false;
      }
      return true;
    });
  }

  async getAll(): Promise<FailureLibraryEntry[]> {
    const data = this.read();
    return data.entries;
  }
}
