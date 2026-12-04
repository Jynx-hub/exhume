# Tasks: Graveyard Search and Autopsy

Tasks are ordered so the app is demoable as early as possible: fixture data first, then UI, then live data and LLM. Each task is small and independently mergeable. Requirement numbers reference `requirements.md`.

---

## 1. Project scaffolding

- [x] **1.1** Initialise Next.js with App Router and strict-mode TypeScript. Add `eslint`, `prettier`, and `vitest` configs. Create the directory structure from `structure.md` (`app/`, `lib/uspto/`, `lib/llm/`, `lib/agent/`, `lib/library/`, `data/`, `tests/`).  
  _Satisfies: Req 8.7 (strict TypeScript, Vitest setup)_

- [x] **1.2** Add `.env.example` listing every environment variable (`USPTO_API_KEY`, `LLM_PROVIDER`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`) with placeholder values and inline comments. `LLM_PROVIDER` defaults to `fixture`. Add `data/` to `.gitignore` except `data/.gitkeep`.  
  _Satisfies: Req 8.4 (secrets in env, never committed)_

---

## 2. Fixture dataset

- [x] **2.1** Write 10 dead patent JSON fixture files under `tests/fixtures/patents/` covering: lapsed (§101 rejection), abandoned (§112 rejection), expired (term, no rejection), abandoned (§102 rejection), abandoned (§103 rejection), plus five more with varied classes (G06F, H04L, H04W) and mixed prosecution histories. Patent numbers must use the format `SAMPLE-NNNN` (e.g. `SAMPLE-0001`). Every fixture record must include `"sample": true`. These are synthetic records and must never look like real patents. Check them into git.  
  _Satisfies: design fixture dataset requirement; enables Req 2, 3, 4 without API key_

- [x] **2.2** Write a `tests/fixtures/llm-responses.json` file containing canned autopsy responses keyed by patent number (e.g. `"autopsy-SAMPLE-0001"`) for each fixture patent. These are valid `AutopsyReport` JSON objects.  
  _Satisfies: Req 5.2 (fixture provider), Req 8.3 (provider-independent behaviour)_

---

## 3. Failure library

- [x] **3.1** Write `lib/library/failure-library.ts`: `FailureLibrary` class with `add()`, `search()`, and `getAll()` methods operating on `data/failure-library.json`. Implement deduplication by statute + class + shape. Create `data/failure-library.json` with an empty `entries` array if the file does not exist.  
  _Satisfies: Req 6.1, 6.2, 6.3_

- [x] **3.2** Write Vitest unit tests for `FailureLibrary`: add single entry, deduplication (same entry twice), dedupe with new source patent, search filtering, error when write fails (graceful). Add fast-check property test **P5**: add same entry twice, assert state equals add once (idempotence).  
  _Satisfies: Req 6.3, 6.4, Req 8.7_

---

## 4. Model adapter

- [x] **4.1** Write `lib/llm/adapter.ts`: define `LLMMessage`, `LLMRequest`, `LLMResponse`, `LLMProvider` interfaces and `getProvider()` factory that reads `LLM_PROVIDER` from env and returns the right provider. Defaults to `fixture` when `LLM_PROVIDER` is unset. Throw `UnknownProviderError` if the value is unrecognised.  
  _Satisfies: Req 5.2, Req 8.3_

- [x] **4.2** Write `lib/llm/providers/fixture.ts`: deterministic offline provider that looks up the patent number in `tests/fixtures/llm-responses.json` and returns the canned response. Falls back to a generic valid `AutopsyReport` JSON for unrecognised keys.  
  _Satisfies: Req 5.2, Req 8.3, Req 8.5 (no GPUs/self-hosted serving)_

- [x] **4.3** Write `lib/llm/providers/anthropic.ts`: Anthropic provider that uses the official `@anthropic-ai/sdk`. Constructs `new Anthropic()` (reads `ANTHROPIC_API_KEY`). Default model `claude-opus-5-5` (override with `ANTHROPIC_MODEL`). Does not send `temperature`, `top_p`, or `top_k`. `max_tokens` 16000, `output_config: { effort: 'high' }`. When `jsonSchema` is set on `LLMRequest`, sends `output_config.format = { type: 'json_schema', schema: <value> }`. Calls `client.beta.messages.create` with `betas: ['server-side-fallback-2026-07-01']` and `fallbacks: 'default'`. Throws `LLMProviderError` on refusal or `APIError`. Reads only `'text'` content blocks. Never logs the key.  
  _Satisfies: Req 5.2, Req 8.3, Req 8.4_

- [x] **4.4** Write Vitest unit tests for the model adapter: fixture provider returns canned responses, unknown provider throws `UnknownProviderError`, `getProvider()` selects by `LLM_PROVIDER`, defaults to `fixture` when env var is unset.  
  _Satisfies: Req 8.7_

---

## 5. Local index

- [x] **5.1** Write Zod schemas for `PatentRecord` and `IndexEntry` in `lib/uspto/schema.ts`. Both types include an optional `sample?: boolean` field. These are the canonical types used by both the puller and the index.  
  _Satisfies: Req 2 (data model), Req 8.7 (strict TypeScript)_

- [x] **5.2** Write `lib/uspto/index.ts`: `GraveyardIndex` class with `build()`, `search()`, `get()`, `needsRebuild()`, and `getStats()`. When `data/patents/` is empty, `build()` falls back to loading fixture patents from `tests/fixtures/patents/` so the app is demoable with no USPTO key. Implement TF-IDF topic scoring, date range filtering, class filtering, status filtering, and pagination. `build()` skips malformed JSON files and logs filename + reason. `search()` throws `InvalidDateRangeError` when `fromDate` > `toDate`.  
  _Satisfies: Req 2.1, 2.2, 2.3, 2.4, 2.5, Req 3.1–3.12_

- [x] **5.3** Write Vitest unit tests for `GraveyardIndex` using the fixture dataset: build index, search by topic, search by class, search by status, search by date range, invalid date range error, pagination, `get()` by patent number, missing patent returns null, empty data directory (falls back to fixtures), malformed file skipped. Add fast-check property tests: **P1** (date filters in range), **P2** (class filter matches), **P3** (no duplicate results across pages), **P4** (total equals sum across pages).  
  _Satisfies: Req 2.2, 2.5, Req 3.2–3.12, Req 8.7_

- [x] **5.4** Write `lib/uspto/stemmer.ts`: a fresh light suffix-stripping stemmer (no external dependency) that conflates common English inflections (-ing, -ion, -ions, -ed, -es, -s, -ly, -ment, -ation, etc.) and drops a stopword list. Apply it to both indexed text and query terms in `GraveyardIndex`. Write Vitest tests covering encrypt/encrypting/encryption, compress/compression, network/networks, stopword removal, minimum-length guard, and fast-check property **P-stem** (stem(stem(w)) === stem(w)).  
  _Satisfies: Req 3.13 (word-form matching)_

---

## 6. Autopsy agent

- [x] **6.1** Write Zod schema for `AutopsyReport` in `lib/agent/schema.ts`.  
  _Satisfies: Req 5 (autopsy report structure validation)_

- [x] **6.2** Write `lib/agent/autopsy.ts`: `generateAutopsy(patent)` function that builds a prompt, calls the model adapter with `responseFormat: 'json'`, validates the response with the Zod schema, retries once on failure, throws `AutopsyGenerationError` if still failing after retry. Writes each weak claim shape to the failure library. Prompt prepends safety instruction treating patent text as data.  
  _Satisfies: Req 5.1, 5.2, 5.3–5.11, 5.12, 5.14, Req 6.1, 6.2, Req 8.6_

- [x] **6.3** Write Vitest unit tests for `generateAutopsy`: valid response parses correctly, schema validation failure triggers retry, two failures throw, failure library called with shapes, failure library write failure does not block autopsy result.  
  _Satisfies: Req 5.12, Req 6.4, Req 8.7_

---

## 7. Next.js UI: core layout and search page

- [x] **7.1** Create `app/layout.tsx` with the dark haunting theme: deep black background, pale grey text, global CSS variables. Ensure WCAG 2.1 AA contrast. Add site header with app name and graveyard link.  
  _Satisfies: Req 7.1, 7.4_

- [x] **7.2** Create `app/graveyard/page.tsx` server component: search form (topic input, class dropdown, status dropdown, date range pickers), results list showing title, patent number, status badge, status date, class, snippet, pagination controls, empty state message, and "run a data pull" message when index is empty. Show "Sample record" badge on results with `sample: true`.  
  _Satisfies: Req 3.1–3.12, Req 7.1, 7.4, 7.5_

- [ ] **7.3** Write Vitest tests for the search page component (render with fixture index): results shown, empty state shown, invalid date range error shown.  
  _Satisfies: Req 3.8, 3.9, 3.11, Req 8.7_

- [x] **7.4** Visual design pass: one accent, certificate layout, product-focused home, sentence-case headings, neutral badges, no glows, tabular figures, formatted dates. Update design.md with visual design section.  
  _Satisfies: Req 7.4 (visual consistency)_

---

## 8. Next.js UI: patent detail page

- [x] **8.1** Create `app/graveyard/[id]/page.tsx` server component: show title, patent number, status, status date, class, abstract, numbered claims, "Sample record" badge when `sample: true`, "Generate Autopsy" button, "View Autopsy" link if autopsy exists, 404 page with back-to-search link if patent not found.  
  _Satisfies: Req 4.1, 4.2, 4.3_

- [ ] **8.2** Write Vitest tests for the detail page component: renders patent, renders 404, shows "View Autopsy" link when autopsy exists, shows "Sample record" badge for sample records.  
  _Satisfies: Req 4.1, 4.3, Req 8.7_

---

## 9. Autopsy API route and view page

- [x] **9.1** Create `app/api/autopsy/[id]/route.ts`: POST handler. Loads patent from index, checks for existing autopsy, calls `generateAutopsy`, writes result to `data/autopsies/{id}.json`, returns report JSON. Returns 404 if patent not found. Returns 500 with error message if autopsy generation fails without returning partial report.  
  _Satisfies: Req 5.1, 5.12, 5.13, 5.14_

- [x] **9.2** Create `app/graveyard/[id]/autopsy/page.tsx` server component: reads `data/autopsies/{id}.json`, renders disclaimer, plain-English summary, statutory analysis sections, weak claim shapes, examiner objections, legal detail, finding labels ("Found in prosecution record" / "Inferred from claims"), prosecution-unavailable notice when applicable, "Regenerate Autopsy" button.  
  _Satisfies: Req 5.3–5.11, Req 7.2, 7.3, 7.5_

- [ ] **9.3** Write Vitest tests for the autopsy API route: returns existing autopsy without calling model, calls model and stores report when no autopsy exists, returns 404 for unknown patent, returns 500 on model failure.  
  _Satisfies: Req 5.12, 5.13, Req 8.7_

- [ ] **9.4** Write Vitest tests for the autopsy view page: renders all sections from fixture autopsy, shows prosecution-unavailable notice, shows disclaimer, renders "Regenerate Autopsy" button.  
  _Satisfies: Req 5.3–5.11, Req 7.2, Req 8.7_

---

## 10. Integration test with fixture dataset

- [x] **10.1** Write an integration test in `tests/integration/graveyard.test.ts` that runs the full search flow using only fixtures: build index from `tests/fixtures/patents/`, search with a topic, verify results, open a patent, generate autopsy (using fixture LLM provider), verify autopsy structure, verify failure library updated.  
  _Satisfies: all requirements end-to-end, verifies app runs without any API key_

---

## 11. USPTO Puller

- [ ] **11.1** Write `lib/uspto/puller.ts`: `pull()` function. Reads `USPTO_API_KEY` from env (throws if missing). Fetches records from `api.uspto.gov` filtered to dead software/electronics patents. Writes each as `data/patents/{number}.json`. Implements exponential backoff retry (3 attempts). Upserts by patent number. Returns `PullResult`.  
  _Satisfies: Req 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7_

- [ ] **11.2** Write Vitest unit tests for the puller: mock `api.uspto.gov`, verify file writes, missing API key throws correct error, rate limit retries, upsert does not duplicate, failed records tracked in result, software/electronics filter applied.  
  _Satisfies: Req 1.1–1.7, Req 8.7_

---

## 12. Puller CLI script

- [ ] **12.1** Write `scripts/pull.ts`: thin CLI wrapper around `pull()`. Prints `PullResult` summary to stdout. Runnable via `npx tsx scripts/pull.ts`.  
  _Satisfies: Req 1.5 (report stored/skipped/failed)_

---

## 13. Auto-rebuild on stale index

- [x] **13.1** Add a `beforeRequest` check in the search API path: call `index.needsRebuild()` and if true, call `index.build()` before serving the query. Write a Vitest test verifying the rebuild is triggered when data files are newer than the last build.  
  _Satisfies: Req 2.4_

---

## 14. Final checks

- [ ] **14.1** Run the full Vitest suite and verify all tests pass with `LLM_PROVIDER=fixture` and no USPTO or LLM API keys set.  
  _Satisfies: Req 8.7, app demoable without API keys_

- [ ] **14.2** Run ESLint and Prettier over all source files. Fix any errors.  
  _Satisfies: Req 8.7 (tooling)_

- [ ] **14.3** Verify WCAG 2.1 AA contrast manually for the dark theme: check text on background colours with a contrast checker. Update CSS variables if any fail.  
  _Satisfies: Req 7.4_

- [ ] **14.4** Smoke test the demo path end-to-end in the browser with `LLM_PROVIDER=fixture`: visit `/graveyard`, search, open a patent, generate autopsy, view report.  
  _Satisfies: all UI requirements, Req 7_

---

## Demoability checkpoints

| After task | What you can demo |
|------------|-------------------|
| 2.1        | Fixture data exists in repo |
| 5.2        | Index search runs in tests (loads sample fixtures when data/ is empty) |
| 7.2        | Search page renders with fixture results, "Sample record" badges visible |
| 8.1        | Full search → detail flow works in browser |
| 9.2        | Full search → detail → autopsy view works in browser (all fixture, no API keys) |
| 10.1       | End-to-end integration test passes |
| 11.1       | Live USPTO pull works with real API key |
