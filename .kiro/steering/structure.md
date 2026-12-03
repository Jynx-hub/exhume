# Structure (proposed)

```
exhume/
├── app/          # Next.js routes and UI
├── lib/
│   ├── uspto/    # data puller and local index
│   ├── llm/      # model adapter interface and provider implementations
│   ├── agent/    # draft, critique, revise loop
│   └── library/  # failure library read/write
├── data/         # local JSON (git-ignored except small fixtures)
├── tests/        # Vitest suites
└── .kiro/        # steering, hooks, and specs (never git-ignored)
```

- Every LLM call goes through `lib/llm/`.
- Keep this layout unless a spec changes it.
- Never add `.kiro` to `.gitignore`.
