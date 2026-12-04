# Kiro usage in Exhume

This document records how Kiro is used in this repository. It describes only what exists in the repo; it makes no claims about outcomes not observed.

---

## Spec-driven workflow

The graveyard search and autopsy feature was built using Kiro's spec workflow. The spec lives at `.kiro/specs/graveyard-search/` and contains three files.

**requirements.md** defines eight numbered requirements with acceptance criteria tied to user stories. Each acceptance criterion is numbered (e.g. Req 3 AC1) so tests can reference it precisely.

**design.md** is the technical design for all components: the USPTO puller, the local index, the Next.js pages and API routes, the model adapter, the autopsy agent, and the failure library. It includes the full interface definitions, behavior descriptions, edge cases, and a requirements traceability table mapping each requirement to the design component that satisfies it. The visual design section documents the palette, typography, and interaction rules that became the steering file.

**tasks.md** lists 25 tasks across 14 sections ordered so the app is demoable as early as possible (fixture data first, then UI, then live data and LLM). Each task carries a requirement reference in the form `_Satisfies: Req N.M_`. Tasks are marked `[x]` when complete and `[ ]` when pending. This traceability connects implementation to requirements without additional documentation.

Steven used the Kiro IDE for the initial requirements and design authoring. The CLI ran headless task execution from that spec.

---

## Steering files

Steering files in `.kiro/steering/` inject persistent context into every agent session. The front matter `inclusion` field controls when each file is active.

### product.md: `inclusion: always`

Describes the product: what Exhume does, the six core features, the user types, and the scope constraints (software and electronics patents only, research support not legal advice, dark haunting theme). This file was present before this Kiro setup and is kept as-is.

### tech.md: `inclusion: always`

Records the technology decisions: TypeScript strict mode everywhere, one Next.js backend service, USPTO data as local JSON, the single LLM adapter interface, Vitest and ESLint tooling, and the rule that secrets come from environment variables. Present before this Kiro setup.

### structure.md: `inclusion: always`

Documents the directory layout (`app/`, `lib/uspto/`, `lib/llm/`, `lib/agent/`, `lib/library/`, `data/`, `tests/`). Present before this Kiro setup.

### no-legacy-code.md: `inclusion: always`

Prohibits copying or adapting code from previous projects. Present before this Kiro setup.

### design.md: `inclusion: fileMatch on app/**`

Active only for files under `app/`. Documents the visual rules extracted from the spec design section: the two-color palette (`#0b0b0f` background, `#e8e6e3` foreground), the single accent (`#E9A23B`) and where it may appear (cause of death, one primary button, focus rings), neutral badge styling, EB Garamond and Source Serif 4 typography, sentence case everywhere, the prohibition on em dashes in UI copy, the disclaimer requirement on autopsy pages, and the rule that the UI must never display invented numbers or patent data.

### testing.md: `inclusion: always`

Requires a Vitest test for every requirement, mandates `fast-check` for correctness properties with property name and requirement reference in the test title, requires that all external calls (USPTO, Anthropic) are mocked, and specifies that `LLM_PROVIDER=fixture npx vitest run` must pass with no API keys.

### security.md: `inclusion: always`

Requires that patent text sent to the model is wrapped in `<patent-data>...</patent-data>` delimiters with an explicit instruction that the content is data only. API keys come from environment variables only and are never logged. Every model response must be validated with a Zod schema before use. Full prompts must not be logged.

---

## Hooks

Hooks in `.kiro/hooks/` run automatically on file events or on demand.

### lint-on-save.kiro.hook: `fileEdited: **/*.ts, **/*.tsx`

Runs `npx eslint <saved file>` on the saved file whenever a TypeScript or TSX file is edited. Reports errors and fixes only the ones in the saved file. Pre-existing hook.

### failure-library-docs.kiro.hook: `fileEdited: lib/library/**/*.ts`

When code in `lib/library/` changes, checks whether the failure library documentation still matches the code and prompts updating if not. Pre-existing hook.

### run-related-tests.kiro.hook: `fileEdited: lib/**/*.ts`

Runs `LLM_PROVIDER=fixture npx vitest related <file> --run` on the changed file. Reports failing tests and fixes only failures caused by the edit. Keeps the test suite green without running the full suite on every save.

### ui-copy-check.kiro.hook: `fileEdited: app/**/*.tsx`

When an app component is saved, checks every user-visible string for: em dashes (replace with comma or colon), title-case button labels (change to sentence case), invented numbers not from a data source (remove), and missing disclaimer on autopsy pages. Also verifies that patents with `sample: true` show a "Sample record" badge.

### spec-task-sync.kiro.hook: `fileEdited: lib/**/*.ts, app/**/*.tsx`

When a source file changes, looks up the matching task in `tasks.md`. If the change fully satisfies an open task, marks it `[x]`. If no task covers the change, adds a new task entry. Keeps the spec in sync with the implementation without manual bookkeeping.

### security-review.kiro.hook: `userTriggered`

Invoked manually. Reviews all files under `lib/agent/` and `lib/llm/` against `steering/security.md`. Checks five criteria: patent-text delimiters, key-only-from-env, schema validation of model output, prompt structure integrity, and no full-prompt logging. Reports findings with file and line number.

---

## Custom agents

Agents in `.kiro/agents/` define specialized roles with scoped tools and focused prompts.

### autopsy-reviewer.json

A read-only reviewer with `fs_read` and `grep` tools only (no writes). Its prompt checks four criteria against the autopsy source files and the requirements spec:

1. Legal accuracy of the §101, §102, §103, and §112 explanations in the prompt and schema.
2. Correct found-vs-inferred labeling: the `finding` field must be a required enum, "found" only when prosecution-record evidence exists, "inferred" when reasoning from claims alone.
3. Prompt-injection handling: patent text must be in `<patent-data>` delimiters with the data-only instruction.
4. Disclaimer presence: the report schema must carry or instruct the disclaimer text.

Resources pre-loaded into this agent: `lib/agent/autopsy.ts`, `lib/agent/schema.ts`, `steering/security.md`, `steering/testing.md`, and `specs/graveyard-search/requirements.md`.

### ui-checker.json

Uses the Playwright MCP server to open `http://localhost:3417`. Allowed tools are the Playwright MCP tools and `fs_read`. It navigates to `/graveyard` and `/graveyard/SAMPLE-0010/autopsy`, takes accessibility snapshots, and checks:

- Sentence case on headings and button labels.
- No em dashes in visible text.
- Accent color on at most one filled button per view.
- "Sample record" badge on sample patents.
- Disclaimer on the autopsy page.
- Cause-of-death text using the accent, nothing else prominent using it.
- Found-vs-inferred labels present on each statutory finding.
- Keyboard tab order and visible focus rings on interactive elements.
- Legibility of `--bg`/`--fg`, `--bg`/`--fg-muted`, and `--bg`/`--accent` pairings against the design palette.

### developer.json

The default developer flow agent. Implements tasks from the graveyard-search spec following all steering files. Configured with two hooks in its agent JSON: a `postToolUse` hook after `fs_write` that runs `npm run lint -- --quiet`, and a `stop` hook that runs `LLM_PROVIDER=fixture npm test` before finishing.

---

## MCP server

`.kiro/settings/mcp.json` configures the Playwright MCP server at workspace scope:

```json
{
  "mcpServers": {
    "playwright": {
      "command": "npx",
      "args": ["@playwright/mcp@latest", "--headless"],
      "env": {}
    }
  }
}
```

The `ui-checker` agent uses this server to open the running app at `http://localhost:3417` and check it without a headed browser. The server is headless by default and requires no additional configuration.

---

## Custom power: patent-autopsy

The `powers/patent-autopsy/` directory is a local Agent Plugin. It was built using the `power-builder` power and installed with:

```sh
kiro-cli powers install ./powers/patent-autopsy
```

The power contains one skill, `patent-law-primer`, which provides the patent-law reference material used by the autopsy feature. It covers:

- **§101 (Alice two-step):** both steps of the Mayo/Alice framework, common abstract-idea patterns in software patents, and when generic computer implementation fails step 2.
- **§102 (anticipation):** single-reference requirement, inherent disclosure, pre-AIA vs post-AIA prior-art categories, distinction from §103.
- **§103 (obviousness):** the Graham four-factor framework, the KSR flexible approach to combining references, person-of-ordinary-skill standard.
- **§112:** four distinct sub-issues, written description, enablement, definiteness, and antecedent basis, with specific software-patent failure patterns for each. Means-plus-function claiming under §112(f).
- **Weak claim shape taxonomy:** ten slugs used by the failure library (`abstract-idea-plus-generic-computer`, `result-without-algorithm`, `functional-at-point-of-novelty`, `single-reference-anticipation`, `obvious-combination-known-elements`, `missing-antecedent-basis`, `overbroad-functional-claim`, `mental-steps-claim`, `printed-matter-doctrine`, `means-plus-function-no-structure`), each with its applicable statutes.
- **Found-vs-inferred labeling rules:** precise definitions of when to use each label and when to include the prosecution-record-unavailable notice.
- **Maintenance-fee and term deaths:** instruction not to invent a statutory cause of death when the patent lapsed or expired without prosecution rejections.

The skill closes with accuracy and conservatism rules that match the security steering file's approach to untrusted data.

---

## Property-based tests

Each property uses `fast-check` and names the property and the requirement it validates in its test title.

| Property | Test file | Requirement validated |
|----------|-----------|----------------------|
| **P1**, date filter never returns patents outside the range | `tests/graveyard-index.test.ts` | Req 3 AC3 (date range filter) |
| **P2**, class filter never returns patents with wrong class | `tests/graveyard-index.test.ts` | Req 3 AC2 (class filter) |
| **P3**, pagination never returns duplicate entries across pages | `tests/graveyard-index.test.ts` | Req 3 AC7 (pagination) |
| **P4**, sum of results across pages equals total | `tests/graveyard-index.test.ts` | Req 3 AC7 (total count) |
| **P5**, `add(e); add(e)` produces the same state as `add(e)` (idempotence) | `tests/failure-library.test.ts` | Req 6 AC3 (failure library deduplication) |
| **P-stem**, `stem(stem(w)) === stem(w)` (idempotency) | `tests/stemmer.test.ts` | Req 3 AC13 (suffix-stripping stemmer) |

---

## CLI vs IDE

Steven used the Kiro IDE spec workflow to author the requirements and the initial technical design for the graveyard search and autopsy feature. The IDE's spec editor produced `requirements.md`, `design.md`, and the initial `tasks.md` with requirement traceability on each task.

The CLI ran headless task execution: picking up tasks from `tasks.md`, writing source files, running lint and tests, and marking tasks complete. The hooks (lint-on-save, run-related-tests, spec-task-sync) fire during CLI sessions the same way they do in the IDE.
