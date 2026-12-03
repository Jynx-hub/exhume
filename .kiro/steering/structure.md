---
inclusion: always
---
# Proposed layout
- `app/` Next.js routes and UI
- `lib/uspto/` data puller and local index
- `lib/llm/` model adapter interface and provider implementations
- `lib/agent/` draft, critique, revise loop
- `lib/library/` failure library read/write
- `data/` local JSON (git-ignored except small fixtures)
- `tests/` Vitest suites
- `.kiro/` steering, hooks, and specs (never git-ignored)
