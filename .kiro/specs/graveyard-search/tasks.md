# Implementation Plan: Graveyard Search and Autopsy

## Overview

Implementation in strict-mode TypeScript with Vitest and fast-check. Order: shared types and test setup, Puller, Index and search, failure library, model adapter extension, Autopsy service, API routes, UI, then final wiring. Each step builds on the previous and ends integrated. External calls (USPTO, LLM) are mocked in all tests.

## Tasks

- [ ] 1. Set up shared types and test tooling
  - Create `lib/uspto/types.ts` with `DeadStatus`, `PatentClass`, `ProsecutionEvent`, `DeadPatentRecord`
  - Add `fast-check` as a dev dependency
  - Add a shared test helper with fast-check arbitraries for `DeadPatentRecord` and a temp-directory helper for `data/` fixtures
  - Make the data directory root configurable (default `data/`) so tests can use temp dirs
  - Add `.env.example` entries for `USPTO_API_KEY` and `LLM_PROVIDER`
  - _Requirements: 8.2, 8.4, 8.7_

- [ ] 2. Implement the Puller
  - [ ] 2.1 Implement `lib/uspto/puller.ts` with `pull()`, `PullOptions`, `PullResult`
    - Read `USPTO_API_KEY` from env, fail with a typed error naming the variable before any request; never log the key
    - Fetch from the ODP Patent File Wrapper API through an injectable client
    - Filter to software/electronics classes and dead statuses
    - Upsert one file per record at `data/patents/<number>.json`
    - Retry with exponential backoff up to a fixed limit, record failures, keep stored records
    - Report stored, skipped, failed counts and errors
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 8.4_

  - [ ]* 2.2 Write property test for pull upsert
    - **Property 8: Pull upsert never duplicates**
    - **Validates: Requirements 1.7**

  - [ ]* 2.3 Write property test for pull filtering
    - **Property 9: Pull keeps only software/electronics dead-status records**
    - **Validates: Requirements 1.4**

  - [ ]* 2.4 Write property test for pull result counts
    - **Property 10: Pull result counts are consistent**
    - **Validates: Requirements 1.5, 1.6**

  - [ ]* 2.5 Write unit tests for the Puller
    - Missing API key message, rate-limit backoff then record, key never appears in logs, upsert overwrite example
    - _Requirements: 1.2, 1.3, 1.6, 1.7_

  - [ ] 2.6 Add the CLI entry point
    - Create `lib/uspto/cli.ts` and an `npm run pull` script that calls `pull()` and exits non-zero on missing key
    - _Requirements: 1.1, 1.3_

- [ ] 3. Implement the Index and search
  - [ ] 3.1 Implement `lib/uspto/index.ts` build and staleness logic
    - Walk `data/patents/*.json`, validate shape, skip malformed files and record name and reason in `lastBuildIssues`
    - Cache the build with max mtime; implement `rebuildIfStale()`
    - Implement `getByNumber()`
    - _Requirements: 2.1, 2.3, 2.4, 2.5, 4.3, 8.2_

  - [ ] 3.2 Implement `search()`
    - Exact class, status, and date range filters with the software/electronics allowlist re-check
    - Term-frequency relevance ranking over title, abstract, claims; ties by status date descending
    - Topic-less search sorted by status date descending
    - Pagination with total count; snippet derived from abstract
    - Throw `InvalidDateRangeError` and `EmptyIndexError`
    - _Requirements: 2.2, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.9, 3.10, 3.11_

  - [ ]* 3.3 Write property test for class and status filters
    - **Property 1: Class and status filters are exact**
    - **Validates: Requirements 3.2, 3.4, 3.10**

  - [ ]* 3.4 Write property test for date range
    - **Property 2: Date range filter is exact and range order is validated**
    - **Validates: Requirements 3.3, 3.9**

  - [ ]* 3.5 Write property test for topic-less ordering
    - **Property 3: Topic-less search with a filter sorts by most recent first**
    - **Validates: Requirements 3.5**

  - [ ]* 3.6 Write property test for pagination
    - **Property 4: Pagination is consistent with the total count**
    - **Validates: Requirements 3.7**

  - [ ]* 3.7 Write property test for staleness
    - **Property 5: Rebuild is triggered exactly when the index is stale**
    - **Validates: Requirements 2.4**

  - [ ]* 3.8 Write property test for malformed files
    - **Property 6: Malformed files are skipped, not fatal**
    - **Validates: Requirements 2.5**

  - [ ]* 3.9 Write property test for empty index
    - **Property 7: Empty index is reported, not silently empty results**
    - **Validates: Requirements 3.11**

  - [ ]* 3.10 Write unit tests for the Index
    - Rebuild after a new file appears, snippet derived from abstract, search over a 100,000-record fixture completes within 1 second
    - _Requirements: 2.1, 3.6, 3.12_

- [ ] 4. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 5. Implement the failure library
  - [ ] 5.1 Implement `lib/library/library.ts`
    - `FailureLibraryEntry`, `recordFindings()`, `listEntries()`
    - Deterministic id from statute, class, claim shape; link new patent numbers to an existing entry without duplicates
    - Store in `data/library/entries.json`
    - _Requirements: 6.1, 6.2, 6.3, 8.2_

  - [ ]* 5.2 Write property test for dedup and link
    - **Property 15: Failure library dedup and link by identity**
    - **Validates: Requirements 6.2, 6.3**

- [ ] 6. Extend the model adapter
  - [ ] 6.1 Add `generateAutopsy()` to `lib/llm/adapter.ts`
    - Define `AutopsyPrompt`, `AutopsyModelOutput`, `AutopsyOutputShapeError`
    - Select provider via the single `LLM_PROVIDER` setting; same output shape for any provider
    - Frame patent text as data under fixed system instructions
    - Validate the response shape and throw `AutopsyOutputShapeError` on mismatch
    - _Requirements: 5.2, 8.3, 8.4, 8.5, 8.6_

  - [ ]* 6.2 Write unit tests for the adapter
    - Provider selection reads one env var, signature unchanged across providers, shape mismatch throws, patent text placed in the data section of the prompt
    - _Requirements: 8.3, 8.6_

- [ ] 7. Implement the Autopsy service
  - [ ] 7.1 Implement `lib/agent/autopsy.ts`
    - `AutopsyReport`, `AutopsyNotFoundError`, `AutopsyGenerationError`, `getOrGenerateAutopsy()`
    - Return the stored report from `data/autopsies/<number>.json` unless `forceRegenerate`
    - Retry the adapter once, fail closed with no file written
    - Derive `deathCause`; force `basis: "inferred"` when prosecution data is unavailable; attach the disclaimer and the objections-not-found flag
    - Persist the report, then call `recordFindings()`; catch library errors and set `libraryUpdateFailed`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11, 5.12, 5.13, 5.14, 6.1, 6.4_

  - [ ]* 7.2 Write property test for death cause
    - **Property 11: Death cause is maintenance/term exactly when no statutory finding applies**
    - **Validates: Requirements 5.7**

  - [ ]* 7.3 Write property test for inferred basis
    - **Property 12: Missing prosecution data forces inferred basis**
    - **Validates: Requirements 5.8**

  - [ ]* 7.4 Write property test for retry control flow
    - **Property 13: Generation retries exactly once then fails closed**
    - **Validates: Requirements 5.12**

  - [ ]* 7.5 Write property test for stored report short-circuit
    - **Property 14: Existing autopsy short-circuits generation**
    - **Validates: Requirements 5.13**

  - [ ]* 7.6 Write property test for library failure isolation
    - **Property 16: Library write failure does not block the report**
    - **Validates: Requirements 6.4**

  - [ ]* 7.7 Write unit tests for the Autopsy service
    - Report order puts summary before legal detail, each finding labeled, disclaimer present, claim numbers tie to claim text
    - _Requirements: 5.3, 5.5, 5.9, 5.10, 5.11_

- [ ] 8. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 9. Implement API routes
  - [ ] 9.1 Implement `app/api/search/route.ts`
    - Parse query params into `SearchFilters`; map `InvalidDateRangeError` to 400, `EmptyIndexError` to an empty-state payload, other errors to 500
    - _Requirements: 3.1, 3.8, 3.9, 3.11_

  - [ ] 9.2 Implement `app/api/patents/[number]/route.ts`
    - Return the record or a 404 payload
    - _Requirements: 4.1, 4.3_

  - [ ] 9.3 Implement `app/api/patents/[number]/autopsy/route.ts`
    - POST with optional `regenerate`; map `AutopsyNotFoundError` to 404, `AutopsyGenerationError` to 502
    - _Requirements: 5.1, 5.12, 5.13_

  - [ ]* 9.4 Write unit tests for the routes
    - Status-code mapping for each error type using mocked Index and Autopsy modules
    - _Requirements: 3.9, 3.11, 4.3, 5.12_

- [ ] 10. Implement the UI
  - [ ] 10.1 Add dark theme tokens to `app/globals.css`
    - WCAG 2.1 AA contrast, visible focus styles
    - _Requirements: 7.1, 7.4_

  - [ ] 10.2 Implement `app/graveyard/page.tsx`
    - Search form (topic, class, status, date range), results list with title, number, status, status date, class, snippet, pagination and total
    - Empty-state, invalid-range, and run-a-data-pull messages
    - _Requirements: 3.1, 3.6, 3.7, 3.8, 3.9, 3.11, 7.4, 7.5_

  - [ ] 10.3 Implement `app/graveyard/[number]/page.tsx`
    - Show title, number, status, status date, class, abstract, claims; "Run Autopsy" action; not-found view with link to search
    - _Requirements: 4.1, 4.2, 4.3_

  - [ ] 10.4 Implement `app/graveyard/[number]/autopsy/page.tsx`
    - Progress indicator during generation, plain-English summary first, then statutory findings, weak claim shapes, examiner objections with found-in-record or inferred labels
    - Always-visible disclaimer, regenerate action for stored reports, library-not-updated notice, error state without a partial report
    - _Requirements: 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11, 5.12, 5.13, 6.4, 7.2, 7.3, 7.5_

  - [ ]* 10.5 Write component tests for the UI
    - Empty state, not-found view, progress indicator, disclaimer on the autopsy page, keyboard operability of the search form
    - _Requirements: 3.8, 4.3, 7.2, 7.3, 7.4_

- [ ] 11. Final wiring and verification
  - [ ] 11.1 Link the graveyard from `app/page.tsx` and confirm strict type-check and lint pass
    - _Requirements: 8.1, 8.7_

  - [ ]* 11.2 Write an end-to-end integration test with fixtures
    - Fixture pull output, build the index, search, open a patent, generate an autopsy with a fake adapter, verify the failure library entry
    - _Requirements: 3.1, 4.1, 5.1, 5.14, 6.1_

- [ ] 12. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Property tests use fast-check with at least 100 runs and a tag comment `// Feature: graveyard-search, Property N: ...`
- USPTO and LLM calls are always mocked in tests

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "3.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "2.5", "2.6", "3.2"] },
    { "id": 3, "tasks": ["3.3", "3.4", "3.5", "3.6", "3.7", "3.8", "3.9", "3.10"] },
    { "id": 4, "tasks": ["4"] },
    { "id": 5, "tasks": ["5.1", "6.1"] },
    { "id": 6, "tasks": ["5.2", "6.2", "7.1"] },
    { "id": 7, "tasks": ["7.2", "7.3", "7.4", "7.5", "7.6", "7.7"] },
    { "id": 8, "tasks": ["8"] },
    { "id": 9, "tasks": ["9.1", "9.2", "9.3", "10.1"] },
    { "id": 10, "tasks": ["9.4", "10.2", "10.3", "10.4"] },
    { "id": 11, "tasks": ["10.5", "11.1"] },
    { "id": 12, "tasks": ["11.2"] },
    { "id": 13, "tasks": ["12"] }
  ]
}
```
