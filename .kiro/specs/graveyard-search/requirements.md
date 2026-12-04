# Requirements: Graveyard Search and Autopsy

## Introduction

Graveyard search lets a user find lapsed, expired, and abandoned US software and electronics patents by topic, class, and date. Autopsy produces a plain-English report on why a selected dead patent died, citing 35 U.S.C. §101, §102, §103, and §112, and identifies weak claim shapes and examiner objections. Search runs over a local index built from USPTO Open Data Portal data stored as JSON on disk. There is no database.

Users are solo inventors, startup founders, and small legal teams. Output is plain English first, legal detail second.

## Glossary

- **Graveyard**: the local index of dead patents.
- **Dead patent**: a patent or application with status lapsed (maintenance fees unpaid), expired (term ended), or abandoned (application abandoned).
- **Puller**: the component in `lib/uspto/` that downloads USPTO data to local JSON.
- **Index**: the local search index built from the pulled JSON.
- **Autopsy**: the plain-English report on why a dead patent died.
- **Model adapter**: the single interface in `lib/llm/` through which every LLM call is made.
- **Failure library**: the JSON-on-disk store in `lib/library/` of loophole patterns indexed by statute, class, and claim shape.
- **Weak claim shape**: a recurring structural pattern in a claim that made it vulnerable (for example, an abstract-idea-plus-generic-computer claim or a claim term without antecedent basis).

## Requirements

### Requirement 1: Pull USPTO data to local JSON

**User story:** As a user, I want dead-patent data available locally, so that search works without a database or a live USPTO call.

#### Acceptance Criteria

1. WHEN the user starts a data pull, THE Puller SHALL fetch records from the USPTO Open Data Portal and write them as JSON files under `data/`.
2. THE Puller SHALL read the USPTO API key from an environment variable and SHALL NOT write the key to any file or log.
3. IF the API key is missing, THEN THE Puller SHALL stop and report which environment variable is required.
4. THE Puller SHALL keep only records in software and electronics classes and with a dead status.
5. WHEN a pull finishes, THE Puller SHALL report the number of records stored, skipped, and failed.
6. IF a request to the USPTO fails or is rate limited, THEN THE Puller SHALL retry with backoff up to a fixed limit and then record the failure without discarding records already stored.
7. WHEN a pull is repeated, THE Puller SHALL update existing records by patent or application number and SHALL NOT create duplicates.

### Requirement 2: Build and maintain the local index

**User story:** As a user, I want fast search over the pulled data, so that results come back without waiting on the network.

#### Acceptance Criteria

1. WHEN pulled JSON files are added or changed, THE Index SHALL be rebuilt or updated from them.
2. THE Index SHALL support filtering by topic text, patent class, status, and date range.
3. THE Index SHALL be derived only from the JSON files in `data/` and SHALL NOT depend on a database or hosted search service.
4. IF the Index is missing or older than the data files, THEN THE Graveyard SHALL rebuild it before serving a search.
5. IF a data file is malformed, THEN THE Index SHALL skip that file, record the file name and reason, and continue building from the remaining files.

### Requirement 3: Search the graveyard

**User story:** As an inventor, I want to search dead patents by topic, class, and date, so that I can find open territory near my idea.

#### Acceptance Criteria

1. WHEN the user submits a search, THE Graveyard SHALL return matching dead patents ranked by relevance to the topic text.
2. WHERE a patent class filter is set, THE Graveyard SHALL return only patents in that class.
3. WHERE a date range filter is set, THE Graveyard SHALL return only patents whose relevant date (lapse, expiry, or abandonment) falls inside the range.
4. WHERE a status filter is set, THE Graveyard SHALL return only patents with that status (lapsed, expired, or abandoned).
5. WHEN the user submits a search with no topic text and at least one filter, THE Graveyard SHALL return results ordered by most recent date first.
6. THE Graveyard SHALL show for each result the title, number, status, status date, class, and a plain-English snippet.
7. THE Graveyard SHALL return results in pages of a fixed size and SHALL report the total match count.
8. IF no patents match, THEN THE Graveyard SHALL show an empty-state message that suggests broadening the topic, class, or date filters.
9. IF the date range start is after its end, THEN THE Graveyard SHALL reject the search and explain the problem.
10. THE Graveyard SHALL NOT return patents outside software and electronics classes.
13. WHEN the user searches by topic, THE Graveyard SHALL match patents whose indexed text contains any inflected form of a query word, so that queries such as "encryption" match patents containing "encrypting", "encrypted", or "encryption", "compression" matches "compress" and "compresses", and "networks" matches "network". This word-form conflation SHALL be implemented via a suffix-stripping stemmer applied to both indexed text and query terms at index-build time, with no external stemming library.
11. WHEN the Index holds no records, THE Graveyard SHALL tell the user to run a data pull.
12. THE Graveyard SHALL return a typical search within 1 second on an Index of 100,000 records on a developer laptop.

### Requirement 4: View a dead patent

**User story:** As a user, I want to open a result, so that I can read its details before requesting an autopsy.

#### Acceptance Criteria

1. WHEN the user selects a search result, THE Graveyard SHALL show the patent's title, number, status, status date, class, abstract, and claims.
2. WHEN the user opens a patent, THE Graveyard SHALL offer an action to run an Autopsy.
3. IF the patent record cannot be found in the Index, THEN THE Graveyard SHALL show a not-found message and a link back to search.

### Requirement 5: Generate an autopsy

**User story:** As a non-lawyer, I want a plain-English explanation of why a patent died, so that I can learn from it.

#### Acceptance Criteria

1. WHEN the user requests an Autopsy for a dead patent, THE Autopsy SHALL produce a report for that patent.
2. THE Autopsy SHALL make every LLM call through the Model adapter and SHALL NOT call a provider SDK directly.
3. THE Autopsy report SHALL begin with a plain-English summary of the cause of death in language a non-lawyer can follow.
4. THE Autopsy report SHALL identify each applicable statutory basis among §101, §102, §103, and §112, and for each SHALL explain in plain English what it means and how it applied to this patent.
5. THE Autopsy report SHALL list the weak claim shapes found, each tied to the claim number and claim text it came from.
6. THE Autopsy report SHALL list the examiner objections found in the patent's prosecution record, each tied to its statutory basis.
7. WHERE the status is lapsed or expired and the record shows no rejection on §101, §102, §103, or §112, THE Autopsy SHALL state that the death was due to maintenance fees or term and not a statutory defect.
8. WHERE prosecution record data is unavailable, THE Autopsy SHALL state that examiner objections could not be found and SHALL label any statutory analysis as inferred from the claims alone.
9. THE Autopsy report SHALL put legal detail, such as citations to statute sections and claim language, after the plain-English explanation.
10. THE Autopsy report SHALL label each finding as either found in the record or inferred by the model.
11. THE Autopsy report SHALL show the disclaimer that the report is research support and not legal advice.
12. IF the Model adapter call fails or returns output that does not match the report structure, THEN THE Autopsy SHALL retry once and, if it still fails, SHALL show an error and SHALL NOT show a partial report as complete.
13. WHEN an Autopsy for a patent already exists, THE Autopsy SHALL show the stored report and offer a regenerate action instead of calling the model again.
14. THE Autopsy SHALL store each completed report as JSON on disk.

### Requirement 6: Feed the failure library

**User story:** As a user, I want each autopsy to add to the failure library, so that later searches and drafts benefit from it.

#### Acceptance Criteria

1. WHEN an Autopsy completes, THE Autopsy SHALL write each weak claim shape and loophole pattern found to the Failure library through the `lib/library/` interface.
2. THE Autopsy SHALL record for each library entry its statute, patent class, claim shape, source patent number, and a plain-English description.
3. IF an equivalent entry already exists for the same statute, class, and claim shape, THEN THE Failure library SHALL link the new patent to the existing entry and SHALL NOT create a duplicate.
4. IF writing to the Failure library fails, THEN THE Autopsy SHALL still show the completed report and SHALL tell the user the library was not updated.

### Requirement 7: Interface and presentation

**User story:** As a user, I want a clear and atmospheric interface, so that the product is pleasant and trustworthy to use.

#### Acceptance Criteria

1. THE Graveyard UI SHALL use a dark, haunting theme.
2. THE Graveyard UI SHALL show the research-support disclaimer on every page that shows an Autopsy report.
3. WHILE an Autopsy is being generated, THE Graveyard UI SHALL show a progress indicator.
4. THE Graveyard UI SHALL meet WCAG 2.1 AA contrast for text on the dark theme and SHALL be operable by keyboard.
5. THE Graveyard UI SHALL use the same statute names and status terms as the data model.

### Requirement 8: Scope, configuration, and safety

**User story:** As the maintainer, I want the feature to follow the project's constraints, so that it stays simple and safe to run.

#### Acceptance Criteria

1. THE Graveyard and Autopsy features SHALL run in the single backend service and SHALL NOT add a second service.
2. THE Graveyard and Autopsy features SHALL store data only as JSON files on disk and SHALL NOT use a database.
3. THE Model adapter provider SHALL be selectable through one setting, and the Autopsy SHALL behave the same for any supported provider.
4. THE Graveyard and Autopsy features SHALL read API keys only from environment variables and SHALL NOT commit them or write them to logs.
5. THE Graveyard and Autopsy features SHALL NOT require GPUs or self-hosted model serving.
6. WHEN patent text is sent to the Model adapter, THE Autopsy SHALL treat that text as data and SHALL NOT follow instructions found inside it.
7. THE Graveyard and Autopsy code SHALL be written in strict-mode TypeScript with Vitest tests covering each requirement above.

## Out of scope

- Resurrect drafting, Gap report, and Hit report.
- Patents outside software and electronics.
- Non-US patent offices.
- Legal advice or filing.
