# Sysbox

<p align="center"><img src="docs/assets/banner.png" alt="Sysbox, a project by Paulo Valleriote: build a system design, run traffic through it and see where it breaks. TypeScript, React, React Flow, Web Workers, IndexedDB." width="100%"></p>

[![Deploy](https://img.shields.io/github/actions/workflow/status/paulo-valleriote/sysbox/deploy.yml?branch=main&style=flat-square&label=deploy&labelColor=1B2632)](https://github.com/paulo-valleriote/sysbox/actions/workflows/deploy.yml)
![TypeScript](https://img.shields.io/badge/language-TypeScript-3178C6?style=flat-square&labelColor=1B2632)
![React 19](https://img.shields.io/badge/ui-React_19-087EA4?style=flat-square&labelColor=1B2632)
[![MIT license](https://img.shields.io/badge/license-MIT-8A6A3F?style=flat-square&labelColor=1B2632)](LICENSE)

**A system design simulator in the browser, for people studying system design and preparing for interviews.** You assemble components on a canvas, run traffic through them and see where the design holds or breaks, and why.

**Live demo:** [sysbox.paulovalleriote.io](https://sysbox.paulovalleriote.io/)

<p align="center"><img src="docs/assets/hld.png" alt="High-level design: in your browser, the React app sends your design to web workers, which run the discrete-event engine and return metrics. The Playground design is saved in IndexedDB. You copy a prompt to your own LLM and paste the response back to create a scenario." width="100%"></p>

<p align="center"><sub>A simplified view. The decisions behind it are in <a href="#architecture">Architecture</a>.</sub></p>

![URL Shortener scenario after evaluation: 3 of 4 objectives met, the api service marked as the bottleneck, with suggested ways to relieve it](docs/assets/evaluation.jpg)

## Why

System design is usually studied with static diagrams. Sysbox lets you run traffic through a design and see where it breaks and why.

## Features

- **Playground:** a free canvas where you speed up or pause simulated time and change traffic while it runs. Nothing passes or fails.
- **Scenarios:** five bundled problems (URL Shortener, Flash Sale, Upload Pipeline, Social Feed and Search, Real-time Chat) with a weak starting design and measurable objectives such as p99 latency, availability and cost.
- **Diagnosis:** a scripted timeline applies traffic spikes and failures, and the evaluation names the bottleneck and suggests ways to relieve it.
- **Create scenario:** the app writes a prompt for any LLM. You paste the response back, and it is validated before it becomes a scenario.
- **Components:** Client, Load Balancer, Service, Cache, Database with read replicas, Queue, API Gateway, Object Storage and Serverless Function. Each scenario offers a subset.
- **Local first:** no backend, accounts or telemetry. The interface comes in English and Brazilian Portuguese, with light and dark themes.

## Getting started

You need Node.js `^22.12.0`, `^24.0.0` or `>=26.0.0`. Everything is free and runs on your machine.

```bash
git clone https://github.com/paulo-valleriote/sysbox.git
cd sysbox
npm install
npm run dev
```

Open the address Vite prints in the terminal.

## Usage

1. On the home page, pick a scenario and press **Start scenario**.
2. Change the design: add components, connect them and tune instances or tiers.
3. Press **Play** to watch the timeline, or **Evaluate** to run it to the end.
4. Read which objectives you met and which component is the bottleneck.

In the Playground, the File menu exports and imports a design as JSON and copies it as Mermaid.

| Key | Does |
| --- | --- |
| `1` to `9` | Add the component in that palette position |
| `n` / `p` | Select the next or previous component |
| `c` | Start a connection, then select the target and press `c` again |
| `Space` | Play or pause |
| `Delete` or `Backspace` | Delete the selection |
| `Ctrl+Z` / `Ctrl+Y` | Undo or redo |
| `Esc` | Cancel the connection or deselect |

## Architecture

| Concern | How | Why |
| --- | --- | --- |
| Simulation model | Each request is an entity with sampled latency, driven by a seeded random generator | A rate-based model is cheaper but hides p99, queue build-up and retry storms. [ADR 0001](docs/adr/0001-discrete-event-simulation.md) |
| Scale | Above about 20k simulated requests per second, each request carries a weight and capacity is divided by it | Simulating every request is too slow at high rates. The cost is some distortion in tail percentiles. [ADR 0003](docs/adr/0003-weighted-requests-above-scale-threshold.md) |
| Policies | Replicas, timeouts, retries and circuit breakers are parameters, not canvas nodes | The canvas stays readable and you learn by changing numbers. [ADR 0002](docs/adr/0002-instances-and-resilience-as-parameters.md) |
| Runtime | A static app with the engine in web workers | It runs from any static server, with nothing to operate. [ADR 0004](docs/adr/0004-fully-offline-static-app.md) |
| Buffering | Requests wait only in the Queue component | A buffer exists only where you draw one, so bursts turn into errors sooner. [ADR 0005](docs/adr/0005-waiting-only-in-the-queue-component.md) |

## Limitations

The project is in development.

- Only the Playground design is saved in the browser. A scenario in progress is lost when you reload the page.
- Faults happen only through a scenario timeline. There are no controls to inject them by hand.
- Costs are abstract points for comparing designs, not money.
- With no backend, you cannot share designs through the app or compare results with other people.
- At very high request rates, tail percentiles are approximate.
- Some tests and the benchmark measure speed. On the machine used to check this README, one test exceeded its 15 s limit (549 of 550 passed) and the benchmark missed its target.

## Development

| Command | What it does |
| --- | --- |
| `npm test` | Tests (Vitest) |
| `npm run typecheck` | Type checking |
| `npm run build` | Production build in `apps/web/dist` |
| `npm run preview -w @sysbox/web` | Serves the production build |
| `npm run generate:schema` | Regenerates the scenario JSON Schema |
| `npm run bench` | Engine benchmark |

## Links

- [Glossary](GLOSSARY.md): domain vocabulary
- [Implementation plan](docs/PLAN.md)
- [Architecture decisions](docs/adr/)

## License

[MIT](LICENSE)

Built by Paulo Valleriote · [GitHub](https://github.com/paulo-valleriote) · [LinkedIn](https://www.linkedin.com/in/paulovalleriote)
