---
inclusion: always
---
# Tech stack
- TypeScript everywhere; Next.js web app; one backend service.
- Data: USPTO Open Data Portal pulled to local JSON files. No database.
- Model: a hosted LLM API behind a single adapter interface so the provider is swappable with one setting.
- No GPUs, no self-hosted model serving.
- Agent loop: explicit draft, critique, revise steps that read and write the failure library.
- Tests with Vitest; lint and format with ESLint and Prettier.
