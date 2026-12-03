# Tech

- **Language:** TypeScript everywhere, strict mode.
- **Web:** Next.js app.
- **Backend:** one backend service. Do not split it into multiple services.
- **Data:** USPTO Open Data Portal pulled to local JSON files. Search runs over a local index built from them. No database. The failure library is also JSON on disk.
- **LLM:** a hosted LLM API behind a single adapter interface. All model calls go through it, and the provider is swapped with one setting. No provider SDK calls outside the adapter.
- **Agent loop:** explicit draft, critique, revise steps that read and write the failure library.
- **Infrastructure:** no GPUs, no self-hosted model serving.
- **Tooling:** Vitest for tests, ESLint and Prettier for lint and format.
- **Secrets:** API keys come from environment variables and are never committed.
