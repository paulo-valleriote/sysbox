# Sysbox

A system design simulator that runs entirely in the browser. You assemble a design from components on a canvas, run traffic through it, apply pressure and see where it holds or breaks, and why.

No backend, no accounts, no telemetry and no network calls at runtime.

## Features

- **Playground:** a free canvas where simulated time can be sped up or paused and traffic is adjusted live. Nothing passes or fails.
- **Scenarios:** a problem statement, a weak starting design and measurable objectives (p99 latency, availability, cost and more). A deterministic timeline applies spikes and failures, and the diagnosis shows which component became the bottleneck.
- **Create scenario:** the app generates a prompt to use with any LLM; the response you paste back is validated and becomes a scenario.
- **Components:** Load Balancer, Service, Cache, Database (with read replicas), Queue, Worker, CDN, WAF, API Gateway, Object Storage, External API, Search, Secrets and Serverless Function.
- English and Portuguese (pt-BR) interface, light and dark themes, autosave to IndexedDB, design export/import as JSON and copy as Mermaid.

### Bundled scenarios

URL Shortener, Flash Sale, Upload Pipeline, Social Feed and Search, and Real-time Chat. The files live in [`scenarios/`](scenarios/).

## Getting started

Requires Node.js `^22.12.0`, `^24.0.0` or `>=26.0.0`.

```bash
git clone https://github.com/paulo-valleriote/sysbox.git
cd sysbox
npm install
npm run dev
```

Open the address Vite prints in the terminal.

To build the static version:

```bash
npm run build
npm run preview -w @sysbox/web
```

The output goes to `apps/web/dist` and can be served by any static server.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm test` | Tests (Vitest) |
| `npm run typecheck` | Type checking |
| `npm run generate:schema` | Regenerates the scenario JSON Schema |
| `npm run bench` | Engine benchmark |

Some tests measure engine execution time and may fail on slower machines.

## Project structure

```
apps/web          UI (React, React Flow, Vite, web workers)
packages/engine   Discrete-event simulation, evaluation and diagnosis
packages/schema   Zod schema and JSON Schema for scenarios and designs
scenarios         Bundled scenarios and their tests
docs              Implementation plan and architecture decision records (ADRs)
```

## Documentation

- [Glossary](GLOSSARY.md): domain vocabulary
- [Implementation plan](docs/PLAN.md)
- Architecture decisions: [`docs/adr/`](docs/adr/)

Costs shown in the app are abstract points for comparing designs, not real money.
