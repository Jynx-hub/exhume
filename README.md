# Exhume

> Bring dead patents back to life.

Exhume is a patent research and drafting platform. It finds patents that have lapsed, expired, or been abandoned, explains why they died, and helps an inventor draft new, tightly written claims in the space those patents left open.

## The problem

- Patents fail in three ways: **loopholes** (claim language a competitor can design around), **time** (weeks of attorney drafting), and **incorrectness** (subject-matter eligibility, indefiniteness, antecedent-basis gaps, prior-art anticipation).
- Lapsed and abandoned patents are public record and often point to open, unclaimed territory, but they are very hard to search and interpret.
- Small teams and solo inventors cannot afford this analysis.

## Who it is for

Solo inventors, startup founders, and small legal teams working on software and electronics inventions.

## Core features (MVP)

1. **Graveyard search.** Query public USPTO data for lapsed, expired, and abandoned software and electronics patents by topic, class, and date.
2. **Autopsy.** For any dead patent, produce a plain-English report of why it died: statutory basis (§101, §102, §103, §112), the weak claim shapes, and the examiner objections.
3. **Failure library.** A persistent, searchable library of loophole patterns, indexed by statute, patent class, and claim shape. It grows with every autopsy and every draft.
4. **Resurrect.** Take an invention idea and draft a filing-ready specification and claim set, checked against the failure library so known weaknesses are avoided.
5. **Gap report.** Point the engine at an idea and get a whitespace and patentability report.
6. **Hit report.** Point the engine at an existing patent and get a loophole and invalidity report.

## Scope

- Domain: software and electronics patents only.
- Data: USPTO Open Data Portal, plain JSON on disk, no database.
- Model: any hosted LLM API behind a single adapter interface, so the provider can be swapped with one setting.
- No GPUs and no self-hosted model serving.

## Architecture (planned)

| Layer | Choice |
|---|---|
| UI | Web app with a dark, haunting theme |
| API | Single backend service |
| Data | USPTO puller to local JSON, search over the local index |
| Agent | Explicit draft, critique, revise loop that reads and writes the failure library |
| Model | Hosted LLM behind one adapter |

## Status

Built for Kiroween 2026 using Kiro. Specs, steering, and hooks live in [`.kiro/`](.kiro).

## License

MIT
