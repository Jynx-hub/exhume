---
inclusion: always
---

# Testing rules

## Coverage

Every requirement in `requirements.md` must have at least one Vitest test. When you implement a requirement, write the test at the same time, not later.

## Property-based tests

Use `fast-check` for correctness properties. Each property test must name the property (P1, P2, etc.) and the requirement it validates in the test title, for example:

```ts
it('P1: date filter never returns patents outside the range (Req 2 AC1)', ...)
it('P-stem: stem(stem(w)) === stem(w), idempotence (Req 3.13)', ...)
```

## Mocking external calls

USPTO API calls and Anthropic API calls must always be mocked in tests. No test may reach a live external service.

Use the `fixture` provider (set via `LLM_PROVIDER=fixture`) for all LLM-dependent tests. Tests must pass with no API keys set.

## Running tests

All tests must pass when run as:

```sh
LLM_PROVIDER=fixture npx vitest run
```

This command must succeed with no `USPTO_API_KEY` or `ANTHROPIC_API_KEY` set.

## Test file location

Unit tests live under `tests/`. Integration tests live under `tests/integration/`. Component tests that require DOM live alongside their component in `app/` or `tests/`.

## Assertions

Do not assert on exact model output text. Assert on structure (Zod-validated shapes), counts, field presence, and boundary conditions.
