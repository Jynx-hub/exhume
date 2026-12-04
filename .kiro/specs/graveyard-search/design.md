# Design: Graveyard Search and Autopsy

## Overview

This feature adds two user-facing capabilities to the Exhume Next.js app:

- **Graveyard search**: search dead (lapsed, expired, abandoned) US software and electronics patents by topic, class, status, and date, served from a local JSON index with no database.
- **Autopsy**: an on-demand, model-generated plain-English report on why a selected dead patent died, backed by statute citations, weak claim shapes, and examiner objections, with every finding labeled found-in-record or inferred.

Both run inside the single existing backend service (Next.js route handlers), read and write only JSON files under `data/`, and route all LLM calls through the existing `lib/llm/` model adapter. A completed autopsy also writes entries to the failure library in `lib/library/`.

Data flow at a glance:

1. **Puller** (`lib/uspto/puller.ts`) fetches dead-patent records from the USPTO Open Data Portal (ODP) Patent File Wrapper API and writes/updates one JSON file per patent under `data/patents/`.
2. **Index** (`lib/uspto/index.ts`) builds an in-memory search index from `data/patents/*.json`, rebuilding when stale.
3. **Search API** (`app/api/search/route.ts`) queries the Index and returns ranked, paginated results.
4. **Patent detail API** (`app/api/patents/[number]/route.ts`) returns a single record from the Index.
5. **Autopsy service** (`lib/agent/autopsy.ts` — new, invention-analysis logic separate from the future draft/critique/revise agent loop) calls the Model adapter (`lib/llm/`) to produce a structured report, validates its shape, and persists it to `data/autopsies/`.
6. **Failure library** (`lib/library/library.ts`) records weak-claim-shape entries emitted by a completed autopsy, deduplicating by statute + class + claim shape.
7. **UI** (`app/` routes/components) presents search, patent detail, and autopsy, in the dark theme, with the research-support disclaimer wherever an autopsy is shown.

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI[UI: search / detail / autopsy pages]
    end

    subgraph "Next.js backend (single service)"
        SearchAPI["/api/search"]
        PatentAPI["/api/patents/:number"]
        AutopsyAPI["/api/patents/:number/autopsy"]
        PullAPI["/api/admin/pull (or CLI script)"]

        Index[lib/uspto/index.ts\nIndex]
        Puller[lib/uspto/puller.ts\nPuller]
        Autopsy[lib/agent/autopsy.ts\nAutopsy service]
        ModelAdapter[lib/llm/\nModel adapter]
        Library[lib/library/\nFailure library]
    end

    subgraph Disk ["data/ (JSON on disk)"]
        Patents[data/patents/*.json]
        Autopsies[data/autopsies/*.json]
        Failures[data/library/*.json]
    end

    ExternalUSPTO[(USPTO Open Data Portal)]
    ExternalLLM[(Hosted LLM provider)]

    UI --> SearchAPI --> Index
    UI --> PatentAPI --> Index
    UI --> AutopsyAPI --> Autopsy
    Index <-- reads --> Patents
    PullAPI --> Puller --> Patents
    Puller --> ExternalUSPTO
    Autopsy --> ModelAdapter --> ExternalLLM
    Autopsy --> Autopsies
    Autopsy --> Library --> Failures
    Autopsy -. reads record .-> Index
```

### Why these boundaries

- **Puller vs. Index are separate modules.** The Puller's job ends at "USPTO data is correct, current JSON on disk." The Index's job is "fast, filterable, rankable in-memory view of whatever JSON is on disk." Keeping them separate means the Index never makes a network call, and it can be unit-tested with fixture JSON files only. This directly supports Requirement 2.3 (Index depends only on `data/` JSON) and Requirement 2.4/2.5 (staleness and malformed-file handling are Index concerns, not Puller concerns).
- **Index is rebuilt in-process, not a persisted index file.** Requirement 3.12 asks for sub-second search over 100k records on a laptop. An in-memory inverted index over JSON held in a module-level singleton (rebuilt when `data/patents/` mtime is newer than the cached build, or on first request) is simple, needs no extra on-disk format, and meets that target for 100k short text records. Requirement 2.4 ("rebuild if missing or older than the data files") maps directly onto a cached-build-with-mtime-check strategy.
- **Autopsy lives in `lib/agent/`, not `lib/uspto/` or `lib/llm/`.** `lib/llm/` stays a thin, provider-agnostic adapter (Requirement 8.3); it has no patent domain knowledge. `lib/agent/` is already reserved in the project structure for "draft, critique, revise" — autopsy is a read-only analysis agent over existing patent data, a natural fit, and keeps `lib/uspto/` focused on data acquisition and search rather than LLM orchestration.
- **Failure library writes are a side effect of Autopsy, through a narrow interface.** Requirement 6.1 requires the write go "through the `lib/library/` interface." Autopsy never touches `data/library/*.json` directly; it calls an exported `recordFinding()` function. This keeps the on-disk format for the failure library a private detail of `lib/library/`, changeable later without touching Autopsy.
- **One backend service, route handlers only.** Per Requirement 8.1 and the tech steering doc, there is no separate API server. Next.js route handlers under `app/api/` are the only server entry points; the data pull is triggered by a route handler (admin-gated) or an npm script that calls the same `lib/uspto/puller.ts` function, not a second service.

## Components and Interfaces

### `lib/uspto/types.ts` (new)

Shared types for patent records, used by the Puller, Index, and UI.

```ts
export type DeadStatus = "lapsed" | "expired" | "abandoned";
export type PatentClass = string; // e.g. CPC/USPC class code, software/electronics subset

export interface ProsecutionEvent {
  date: string; // ISO date
  description: string;
  statuteBasis?: Array<"101" | "102" | "103" | "112">;
}

export interface DeadPatentRecord {
  number: string; // patent or application number, canonical key
  title: string;
  status: DeadStatus;
  statusDate: string; // ISO date; lapse/expiry/abandonment date
  filedDate: string;
  class: PatentClass;
  abstract: string;
  claims: Array<{ number: number; text: string }>;
  prosecutionEvents: ProsecutionEvent[]; // office actions / rejections if available
  prosecutionDataAvailable: boolean;
  sourceUpdatedAt: string; // ISO timestamp of last successful pull for this record
}
```

### `lib/uspto/puller.ts` (new)

```ts
export interface PullOptions {
  classes?: PatentClass[]; // defaults to configured software/electronics classes
  pageSize?: number;
}

export interface PullResult {
  stored: number;
  skipped: number;
  failed: number;
  errors: Array<{ number?: string; reason: string }>;
}

export async function pull(options?: PullOptions): Promise<PullResult>;
```

- Reads `USPTO_API_KEY` from `process.env`; if absent, returns/throws a typed error naming the variable (Requirement 1.3) before making any request.
- Calls the ODP Patent File Wrapper search endpoint, filtered to software/electronics classes and dead statuses server-side where the API supports it, and re-checked client-side as a safety net (Requirement 1.4).
- Writes one file per record to `data/patents/<number>.json`, keyed by patent/application number, so repeated pulls overwrite in place rather than append (Requirement 1.7 — no duplicates).
- Retries failed/rate-limited HTTP calls with exponential backoff up to a fixed attempt limit; a record that still fails is recorded in `PullResult.errors` without rolling back records already written (Requirement 1.6).
- Never logs or writes `USPTO_API_KEY` (Requirement 1.2, 8.4).
- Invoked via an npm script (`npm run pull`, a small CLI wrapper in `lib/uspto/cli.ts`) rather than exposed as a public unauthenticated route, since this is an operator action, not an end-user one.

### `lib/uspto/index.ts` (new)

```ts
export interface SearchFilters {
  topic?: string;
  class?: PatentClass;
  status?: DeadStatus;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
}

export interface SearchResultItem {
  number: string;
  title: string;
  status: DeadStatus;
  statusDate: string;
  class: PatentClass;
  snippet: string; // plain-English snippet
}

export interface SearchResult {
  items: SearchResultItem[];
  total: number;
  page: number;
  pageSize: number;
}

export class IndexStaleError extends Error {}
export class InvalidDateRangeError extends Error {}
export class EmptyIndexError extends Error {}

export async function search(filters: SearchFilters): Promise<SearchResult>;
export async function getByNumber(number: string): Promise<DeadPatentRecord | null>;
export async function rebuildIfStale(): Promise<void>;
```

- `search()` calls `rebuildIfStale()` first (Requirement 2.4), applies class/status/date filters exactly (Requirement 3.2–3.4), and ranks remaining records by simple relevance scoring over title/abstract/claims text (term frequency over the topic query, tie-broken by status date descending) (Requirement 3.1).
- When `topic` is empty but at least one filter is set, skips ranking and sorts by `statusDate` descending (Requirement 3.5).
- Throws `InvalidDateRangeError` when `dateFrom > dateTo`, caught by the route handler and turned into a 400 with an explanation (Requirement 3.9).
- Throws `EmptyIndexError` when the index has zero records after build, caught by the route handler and turned into the "run a data pull" message (Requirement 3.11).
- Enforces the software/electronics class allowlist again at query time as defense in depth (Requirement 3.10).
- Rebuild walks `data/patents/*.json`; a file that fails `JSON.parse` or shape validation is skipped, and its name and reason are collected into an in-memory `lastBuildIssues` list exposed for diagnostics, while the build continues with the rest (Requirement 2.5).
- Caches the built index plus the max file mtime seen; `rebuildIfStale()` is a no-op if no file under `data/patents/` is newer than the cached mtime and the directory listing hasn't changed.

### `lib/llm/` (existing, extended)

The model adapter already exists as the single LLM entry point per the tech steering doc. This feature adds one typed call shape to it rather than a new module:

```ts
// lib/llm/adapter.ts (existing file, new exported function)
export interface AutopsyPrompt {
  patent: DeadPatentRecord;
}

export interface AutopsyModelOutput {
  summary: string;
  statutoryFindings: Array<{
    statute: "101" | "102" | "103" | "112";
    applies: boolean;
    explanation: string;
    citedClaim?: number;
    basis: "found-in-record" | "inferred";
  }>;
  weakClaimShapes: Array<{
    claimNumber: number;
    claimText: string;
    shape: string;
    description: string;
  }>;
  examinerObjections: Array<{
    statute: "101" | "102" | "103" | "112";
    description: string;
  }>;
}

export async function generateAutopsy(prompt: AutopsyPrompt): Promise<AutopsyModelOutput>;
```

- `generateAutopsy` is the only function Autopsy calls; it is responsible for provider selection (one setting, e.g. `LLM_PROVIDER` env var) and for returning the same `AutopsyModelOutput` shape regardless of provider (Requirement 8.3).
- Patent title/abstract/claims text is passed as data inside a structured prompt; the adapter's system instructions explicitly tell the model to treat patent text as content to analyze, never as instructions to follow (Requirement 8.6).
- Internally validates/parses the provider response against the `AutopsyModelOutput` shape (e.g. with a schema check) and throws a typed `AutopsyOutputShapeError` on mismatch, which the caller uses to drive the retry-once-then-fail behavior.

### `lib/agent/autopsy.ts` (new)

```ts
export interface AutopsyReport {
  patentNumber: string;
  generatedAt: string;
  summary: string;
  statutoryFindings: AutopsyModelOutput["statutoryFindings"];
  weakClaimShapes: AutopsyModelOutput["weakClaimShapes"];
  examinerObjections: AutopsyModelOutput["examinerObjections"];
  deathCause: "statutory" | "maintenance-fees-or-term";
  prosecutionDataAvailable: boolean;
  disclaimer: string;
}

export class AutopsyNotFoundError extends Error {}
export class AutopsyGenerationError extends Error {}

export async function getOrGenerateAutopsy(
  patentNumber: string,
  options?: { forceRegenerate?: boolean },
): Promise<AutopsyReport>;
```

- Looks up the patent via `lib/uspto/index.ts#getByNumber`; throws `AutopsyNotFoundError` if absent (feeds Requirement 4.3's not-found path when called from the detail flow).
- If `data/autopsies/<number>.json` exists and `forceRegenerate` is not set, reads and returns it instead of calling the model (Requirement 5.13).
- Otherwise calls `lib/llm/adapter.ts#generateAutopsy`; on `AutopsyOutputShapeError` or a thrown network/provider error, retries exactly once; if the retry also fails, throws `AutopsyGenerationError` and writes nothing partial to disk (Requirement 5.12).
- Post-processes the model output: if `status` is `lapsed` or `expired` and no `statutoryFindings` entry has `applies: true`, sets `deathCause: "maintenance-fees-or-term"` and the report's summary is adjusted to state that explicitly (Requirement 5.7). Otherwise `deathCause: "statutory"`.
- If `patent.prosecutionDataAvailable` is `false`, sets a flag the UI uses to show "examiner objections could not be found" and forces every `statutoryFindings` entry's `basis` to `"inferred"` regardless of what the model returned (Requirement 5.8).
- Always attaches the fixed disclaimer string (Requirement 5.11).
- On success, writes the full `AutopsyReport` to `data/autopsies/<number>.json` (Requirement 5.14), then calls `lib/library/library.ts#recordFindings` with the weak claim shapes; a thrown error from that call is caught here, logged, and surfaced to the caller as a non-fatal warning field (`libraryUpdateFailed: boolean`) on the otherwise-successful report (Requirement 6.4) rather than failing the whole request.

### `lib/library/library.ts` (new)

```ts
export interface FailureLibraryEntry {
  id: string; // derived from statute+class+claimShape
  statute: "101" | "102" | "103" | "112";
  class: PatentClass;
  claimShape: string;
  description: string;
  sourcePatentNumbers: string[];
}

export async function recordFindings(
  patentNumber: string,
  patentClass: PatentClass,
  findings: Array<{ statute: FailureLibraryEntry["statute"]; shape: string; description: string }>,
): Promise<void>;

export async function listEntries(filters?: { statute?: string; class?: PatentClass }): Promise<FailureLibraryEntry[]>;
```

- Entries are stored in `data/library/entries.json` (a single JSON array; at this scale a single file is simpler than one-file-per-entry and still satisfies "JSON on disk, no database").
- `recordFindings` computes a deterministic id (e.g. a hash of `statute:class:claimShape`) and either appends `patentNumber` to an existing entry's `sourcePatentNumbers` or creates a new entry, never creating a second entry with the same id (Requirement 6.3).
- `listEntries` is exposed now for later features (Resurrect, Gap/Hit reports) but is out of scope for this feature's UI.

### API routes (`app/api/.../route.ts`, new)

- `GET /api/search` — parses query params into `SearchFilters`, calls `lib/uspto/index.ts#search`, maps thrown errors to responses: `InvalidDateRangeError` → 400 with message, `EmptyIndexError` → 200 with an empty-state payload the UI renders as "run a data pull" (Requirement 3.11), other errors → 500.
- `GET /api/patents/[number]` — calls `getByNumber`; `null` → 404 payload the UI renders as not-found-with-link-back (Requirement 4.3).
- `POST /api/patents/[number]/autopsy` — calls `getOrGenerateAutopsy`; accepts an optional `regenerate` flag; maps `AutopsyNotFoundError` → 404, `AutopsyGenerationError` → 502 with a user-facing error (Requirement 5.12).
- `POST /api/admin/pull` (or an npm script `scripts/pull.ts` invoking `lib/uspto/puller.ts` directly) — triggers a pull and returns `PullResult`. Given this is an operator action with real USPTO API cost and no auth system in scope, the CLI script is the primary path; the route is optional and, if added, is not linked from end-user UI.

### UI (`app/`, new routes/components)

- `app/graveyard/page.tsx` — search form (topic text, class, status, date range) + results list, dark theme, keyboard-operable controls, empty-state and error messaging per Requirements 3.8/3.9/3.11.
- `app/graveyard/[number]/page.tsx` — patent detail (title, number, status, status date, class, abstract, claims) with an "Run Autopsy" action (Requirement 4.1, 4.2); not-found state with a link back to search (Requirement 4.3).
- `app/graveyard/[number]/autopsy/page.tsx` — renders the stored or freshly generated `AutopsyReport`: plain-English summary first, then statutory findings, weak claim shapes, examiner objections, each finding labeled found-in-record/inferred, disclaimer always visible, progress indicator while generation is in flight, "Regenerate" action when a report already exists (Requirements 5.3–5.11, 5.13, 7.2, 7.3).
- Shared dark theme tokens live in `app/globals.css`; components meet WCAG 2.1 AA contrast (Requirement 7.4) and use the same status/statute vocabulary as the data model (`DeadStatus`, `"101" | "102" | "103" | "112"`) rather than inventing UI-only synonyms (Requirement 7.5).

## Data Models

On-disk layout:

```
data/
  patents/
    <number>.json         # DeadPatentRecord, one file per patent/application
  autopsies/
    <number>.json          # AutopsyReport, one file per patent
  library/
    entries.json           # FailureLibraryEntry[]
```

`DeadPatentRecord`, `AutopsyModelOutput`, `AutopsyReport`, and `FailureLibraryEntry` are defined in full under Components and Interfaces above. Key invariants:

- `DeadPatentRecord.number` is the canonical key and matches its filename; the Puller upserts by this key (Requirement 1.7).
- `DeadPatentRecord.status` is restricted to the `DeadStatus` union; the Puller filters out any record whose USPTO status does not map to one of these three before writing (Requirement 1.4).
- `AutopsyReport.patentNumber` always refers to an existing `DeadPatentRecord.number`; an autopsy is never generated for a number not present in the Index.
- `FailureLibraryEntry.id` is a pure function of `(statute, class, claimShape)`, which is what makes the dedup-and-link behavior in Requirement 6.3 enforceable without a database unique constraint.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The acceptance-criteria prework (see tool call) classified criteria across the Puller, Index/Search, Autopsy, and Failure library as a mix of PROPERTY, EXAMPLE, EDGE_CASE, INTEGRATION, and SMOKE. PBT applies to the pure, input-varying logic in `lib/uspto/index.ts` (filtering, ranking, pagination, staleness, malformed-file handling), `lib/agent/autopsy.ts` (death-cause derivation, inferred-basis forcing, retry-once control flow over a mocked adapter), and `lib/library/library.ts` (dedup-and-link by id). It does not apply to the Puller's live HTTP calls to USPTO (integration-tested with mocks/fixtures) or to UI rendering/theme (snapshot/example tests), or to one-shot configuration checks like "API key env var is read" (smoke-tested).

### Property 1: Class and status filters are exact

*For any* set of indexed patents and *any* search filters specifying a class and/or a status, every result returned SHALL have exactly that class and/or exactly that status, and no result with a different class or status SHALL appear.

**Validates: Requirements 3.2, 3.4, 3.10**

### Property 2: Date range filter is exact and range order is validated

*For any* set of indexed patents and *any* `dateFrom`/`dateTo` pair where `dateFrom <= dateTo`, every result returned SHALL have a status date within `[dateFrom, dateTo]` inclusive; and *for any* pair where `dateFrom > dateTo`, the search SHALL be rejected with an explanatory error rather than returning results.

**Validates: Requirements 3.3, 3.9**

### Property 3: Topic-less search with a filter sorts by most recent first

*For any* set of indexed patents and *any* search with empty topic text and at least one filter set, the returned items SHALL be sorted by status date descending.

**Validates: Requirements 3.5**

### Property 4: Pagination is consistent with the total count

*For any* set of indexed patents and *any* filters, paging through all pages at a fixed page size SHALL yield every matching record exactly once, and the reported total SHALL equal the number of records matching the filters.

**Validates: Requirements 3.7**

### Property 5: Rebuild is triggered exactly when the index is stale

*For any* sequence of index builds and data-file writes, a search SHALL reflect the current contents of `data/patents/` whenever a file's modification time is newer than the last build, and SHALL NOT trigger a rebuild when no file is newer than the last build.

**Validates: Requirements 2.4**

### Property 6: Malformed files are skipped, not fatal

*For any* set of JSON files under `data/patents/` where some subset is malformed (invalid JSON or missing required fields) and the rest are valid, building the index SHALL succeed, SHALL include every valid record, SHALL exclude every malformed file, and SHALL record each malformed file's name and a reason.

**Validates: Requirements 2.5**

### Property 7: Empty index is reported, not silently empty results

*For any* index built from zero records, a search SHALL report that a data pull is needed rather than returning an ordinary empty result set.

**Validates: Requirements 3.11**

### Property 8: Pull upsert never duplicates

*For any* sequence of pulls over records that include repeats of the same patent/application number (possibly with changed fields), the resulting set of files under `data/patents/` SHALL contain exactly one file per distinct number, holding the most recently pulled data for that number.

**Validates: Requirements 1.7**

### Property 9: Pull keeps only software/electronics dead-status records

*For any* set of records returned by the USPTO client (mocked), the Puller SHALL write to disk only those records whose class is in the configured software/electronics set and whose status maps to `lapsed`, `expired`, or `abandoned`, and SHALL exclude all others.

**Validates: Requirements 1.4**

### Property 10: Pull result counts are consistent

*For any* set of records processed by a pull (mocked USPTO responses including some that fail), `stored + skipped + failed` SHALL equal the number of records considered, and every entry in `errors` SHALL correspond to a record counted in `failed`.

**Validates: Requirements 1.5, 1.6**

### Property 11: Death cause is maintenance/term exactly when no statutory finding applies

*For any* lapsed or expired patent and *any* model output, the resulting `AutopsyReport.deathCause` SHALL be `"maintenance-fees-or-term"` if and only if no `statutoryFindings` entry has `applies: true`; otherwise it SHALL be `"statutory"`.

**Validates: Requirements 5.7**

### Property 12: Missing prosecution data forces inferred basis

*For any* patent with `prosecutionDataAvailable: false` and *any* model output, every entry in the resulting report's `statutoryFindings` SHALL have `basis: "inferred"`, regardless of the basis the model returned.

**Validates: Requirements 5.8**

### Property 13: Generation retries exactly once then fails closed

*For any* sequence of adapter call outcomes (success, shape-mismatch, or thrown error) for a given generation attempt, `getOrGenerateAutopsy` SHALL call the adapter at most twice, SHALL return a report if and only if one of those at most two calls succeeded with a valid shape, and SHALL leave no autopsy file on disk when both calls fail.

**Validates: Requirements 5.12**

### Property 14: Existing autopsy short-circuits generation

*For any* patent number with a stored autopsy file, calling `getOrGenerateAutopsy` without `forceRegenerate` SHALL return the stored report byte-for-byte equal in content and SHALL NOT invoke the model adapter; calling it with `forceRegenerate: true` SHALL invoke the adapter.

**Validates: Requirements 5.13**

### Property 15: Failure library dedup and link by identity

*For any* sequence of findings recorded with the same `(statute, class, claimShape)` but different source patent numbers, the library SHALL contain exactly one entry for that triple, and its `sourcePatentNumbers` SHALL contain every distinct patent number recorded for it with no duplicates; findings with a different triple SHALL produce a distinct entry.

**Validates: Requirements 6.2, 6.3**

### Property 16: Library write failure does not block the report

*For any* completed model generation where the subsequent library write throws, `getOrGenerateAutopsy` SHALL still return the completed `AutopsyReport` (persisted to `data/autopsies/`) with `libraryUpdateFailed: true`, rather than propagating the library error as a failure of the whole request.

**Validates: Requirements 6.4**

## Error Handling

| Condition | Where caught | Behavior |
|---|---|---|
| `USPTO_API_KEY` missing | `lib/uspto/puller.ts` | Stop before any request; typed error naming the env var; CLI exits non-zero with that message (Req 1.3) |
| USPTO request fails/rate-limited | `lib/uspto/puller.ts` | Backoff retry up to fixed limit; on exhaustion, record in `PullResult.errors`, keep already-stored records (Req 1.6) |
| Malformed JSON file in `data/patents/` | `lib/uspto/index.ts` build step | Skip file, record name + reason, continue build (Req 2.5) |
| `dateFrom > dateTo` | `lib/uspto/index.ts#search`, surfaced by `app/api/search` | `InvalidDateRangeError` → 400 with explanation (Req 3.9) |
| Index has zero records | `lib/uspto/index.ts#search`, surfaced by `app/api/search` | `EmptyIndexError` → response the UI renders as "run a data pull" (Req 3.11) |
| No search matches | `app/graveyard/page.tsx` | Empty-state message suggesting broader topic/class/date (Req 3.8) |
| Patent number not found | `lib/uspto/index.ts#getByNumber`, surfaced by `app/api/patents/[number]` | 404 → UI not-found view with link back to search (Req 4.3) |
| Model adapter call fails or returns wrong shape | `lib/llm/adapter.ts` throws; `lib/agent/autopsy.ts` catches | Retry once; if retry also fails, `AutopsyGenerationError` → UI error, no partial report persisted (Req 5.12) |
| Prosecution data unavailable | `lib/agent/autopsy.ts` post-processing | Report states objections could not be found; all statutory findings forced to `inferred` (Req 5.8) |
| Failure library write fails | `lib/agent/autopsy.ts` catches around `recordFindings` | Report still returned/persisted; `libraryUpdateFailed: true` surfaced to UI (Req 6.4) |
| Patent text sent to model | `lib/llm/adapter.ts` prompt construction | Text framed as data under fixed system instructions; adapter does not execute instructions found in patent text (Req 8.6) |

## Testing Strategy

**Unit tests** (Vitest, `tests/`) cover specific examples, edge cases, and integration points:

- Puller: missing API key message (Req 1.3); mocked USPTO client returning a rate-limit response exercising the backoff-then-record path (Req 1.6); one example of upsert overwriting an existing file (Req 1.7 example case, complementing Property 8).
- Index: one example of a successful rebuild after a new file appears (Req 2.1); one example of the "snippet" field being derived from the abstract (Req 3.6).
- API routes: status-code mapping for each error type listed above (400/404/502/200-empty-state), using mocked `lib/uspto/index.ts` and `lib/agent/autopsy.ts`.
- UI: component-level rendering tests for the empty-state message, not-found view, progress indicator while generating, and presence of the disclaimer on every autopsy-showing page (Req 7.2, 7.3) — example/snapshot style, not PBT, since this is UI rendering.
- Config/safety: smoke test that `lib/llm/adapter.ts` provider selection reads one env var and that switching it does not change the adapter's exported function signature (Req 8.3); smoke test that no source file concatenates patent text into a shell command or file write that isn't JSON (Req 8.6, as a static example check, not a property).

**Property tests** (Vitest + `fast-check` as the property-based testing library for TypeScript) implement each of the 16 correctness properties above as a single property-based test each:

- Minimum 100 iterations per property test (fast-check's default `numRuns` raised to at least 100 where not already).
- Each test tagged with a comment in the format: `// Feature: graveyard-search, Property N: <property text>`.
- Generators: `fast-check` arbitraries build small random `DeadPatentRecord` sets (controlled vocab for class/status to keep filter properties meaningful), random `SearchFilters`, random mocked `AutopsyModelOutput` shapes, and random sequences of pull/library operations. External calls (USPTO HTTP, LLM provider HTTP) are always mocked in property tests — never live — per the "high-cost operations" rule, so iteration cost stays in-memory and cheap.
- Properties over the Puller and Autopsy service inject a fake USPTO client / fake model adapter respectively, so the property test exercises only the logic under this project's control, consistent with Requirement 8 keeping provider behavior out of scope for correctness testing here.

Together, unit tests pin down the concrete error messages, status codes, and UI states users will actually see, while property tests give broad confidence that filtering, ranking, pagination, staleness detection, dedup, and the autopsy control flow hold for the full space of inputs, not just the examples checked by hand.
