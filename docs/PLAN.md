# Implementation plan

Decisions live in `GLOSSARY.md` and `docs/adr/`. Each phase ends with something runnable and tested.

## Phase 1: schema + minimal engine (TDD)
- npm workspaces: `packages/schema`, `packages/engine`, `apps/web`, `scenarios/`.
- Zod schema for Scenario, Design, Component params, Request class, Timeline, Objective (9 kinds), Fault (6 kinds); JSON Schema generated from it.
- Engine core: seeded PRNG, event loop, base Component model (instances x concurrency x bounded queue x lognormal service time), edges with timeout/retry, Client source, request routing.
- Tests: determinism by seed, request conservation, M/M/1 and M/M/c vs. theory, Little's law.

## Phase 2: canvas + Playground
- React Flow canvas, palette, inspector (Parameters / Learn / Metrics), run bar with speed and Pressure sliders.
- Engine in a Web Worker, snapshots to UI at ~10 Hz, particle animation from sampled requests.
- First Components: Client, Load Balancer, Service, Cache, Database (+ read replicas, lag), Queue, Worker.
- Lint warnings for suspicious connections; undo/redo; keyboard add/connect.
- Done. Not in this phase: Tier presets, persistence (Phase 3), live edits to edge settings (they restart the run), stale/lag visuals beyond the Metrics counter.
- Particles follow one sampled request along its whole path (rest at a component while it waits there); moving a component is one undo step per drag; numeric fields show why a value is rejected.
- Modeling notes: a Cache stores a key only once the origin has answered, and never answers writes; a Queue acknowledges producers at once, holds messages while it has no consumer, and delivers to any consumer with a free server; Database replicas each have the primary's capacity; Request classes gained `write`.

## Phase 3: Evaluation + first Scenario
- Timeline execution, Objective checks, Diagnosis (bottleneck detection), cost points.
- Fault injection (6 kinds), circuit breaker, load shedding, autoscaling.
- Scenario 1 (URL Shortener) with a verified `referenceDesign` in CI.
- IndexedDB persistence, Design export/import.
- Done in the engine and file layer: Faults (`injectFault`/`clearFault`), edge circuit breaker, `shedQueueRatio`, `autoscale`, `evaluate()` (Timeline, 9 Objectives, Diagnosis), `designCost`, URL Shortener with CI-checked `referenceDesign`, autosave to IndexedDB, Design file export/import. Not yet: a Scenario/Evaluation screen in the web app (Playground only), Tiers (cost uses a per-kind unit stand-in), Faults controls in the Playground.

## Phase 4: remaining Components, Scenarios, import flow
- CDN, WAF, API Gateway, Object Storage, External API, Search, Secrets, Serverless Function; `maxConnections` and push/fan-out.
- Scenarios 2-5 (Flash Sale, Upload Pipeline, Social Feed/Search, Real-time Chat).
- Weighted-request scaling (ADR 0003) and the 1M rps ceiling.
- "Create scenario" screen: generated prompt, paste and validate, repair prompt, feasibility check.
- i18n scaffolding for UI strings, light/dark themes.
- Done: all eight Components (CDN, WAF, API Gateway, Object Storage, External API, Search, Secrets, Serverless Function with cold starts); `maxConnections` on every capacity Component; rate limits (`rateLimitRps`) on WAF, API Gateway and External API; Queue `delivery` pull/push/fan-out; Scenarios 2-5 with CI-checked `referenceDesign`s; weighted requests above 20k simulated rps (`weight`, chosen from the Timeline's peak by `evaluate()`; counts reported at real scale, capacities rounded to whole servers while service times stay untouched, so latency is preserved; the Playground weighs for the slider's maximum Pressure) and the 1M rps ceiling in the schema and the engine; "Create scenario" screen (generated prompt, paste and validate, repair prompt, feasibility check against the reference design); i18n scaffolding (en, pt-BR) for the app chrome and the new screen; light/dark/system themes.
- Not in this phase: translating the Learn texts and Inspector labels, Faults controls in the app, Tiers, persisting a Scenario in progress, marking Scenarios done, a library of custom Scenarios.
- Done after: Home screen (what Sysbox is, "Start now" into the Playground, cards for the five bundled Scenarios, "Create scenario"); Scenario mode with its own Design, a palette limited to `availableComponents`, a brief with Objectives and an "Evaluate" button (runs `evaluate()` in a worker and lists each Objective as met or not, with the Diagnosis). The live simulation does not replay the Timeline.

## Phase 5: clearer simulation (UX)
Problem: the learner sees more ms than the Objective allows and gets lost in each Component's settings. Causes found: the live p99 is a recent window over all classes at base rps × Pressure (no Timeline), while an Objective is the whole-Timeline p99 of one class; "Mean service time" looks like the Objective's number but is not; Diagnosis names the bottleneck but not where the ms went; the Inspector is a flat list with help only in the Learn tab. Focus is Scenario mode; the Playground stays free.

### Slice 1: explain the ms
- Service time and Latency are separate terms (`GLOSSARY.md`); UI labels and tooltips use them consistently ("Tempo de serviço" is not the Latency).
- Objective tooltips explain the metric in plain language (percentile, scope: whole Timeline, per class) and what "Actual" means.
- Engine records time per Component per request (queue wait, service time, retries/timeouts); Diagnosis breaks down a failed latency Objective's class along its path, e.g. `redirect p99 = 340 ms → api: 280 ms (queue 250) · db: 50 ms`.

- Done: `simulate`/`createSimulation` take `profiles` (observe only: same run, same rng); `evaluate()` reruns the Timeline once when a latency Objective fails and returns `latencyBreakdowns` by Objective id (mean wait/service per Component of the requests slower than the limit, plus `otherMs` for hops, timeouts and retries). The Scenario panel lists them under the failed Objective with a one-line reading (queue, service or timeouts); every Objective has an "i" tooltip; the Inspector's service time field is "Service time (mean)" with a tooltip saying it is not the Latency. Only that Inspector field is translated so far (slice 2 does the rest).

### Slice 2: configuration panel
- Tier (small / medium / large) sets only `concurrency` per instance: medium = the kind's reference concurrency (cost.ts `UNIT`), small = half, large = double. Cost = kind points × instances × (0.5 | 1 | 2); existing Scenario costs unchanged. Values matching no Tier show as "Custom".
- Parameters tab: Basic (Instances, Tier) always visible; Advanced collapsed (concurrency, queue, service time, distribution, maxConnections, kind-specific fields).
- Tooltip on every field (effect in one line); a dot on fields changed from the Scenario's start, with per-field revert.
- Inspector labels and Learn texts translated to pt-BR through the i18n scaffold.

- Done: engine `tiers.ts` (`TIERS`, `tierConcurrency`, `tierOf`; cost is unchanged because medium is the old reference); Inspector rebuilt from `model/param-fields.ts` (a table of fields per kind: Basic = Instances + Tier, Advanced folded with a count of changed fields); tooltip on every field and on the Tier; fields that differ from the Scenario's starting Design get a bar and a revert button (also on connections); Inspector, Metrics and the Learn texts in en and pt-BR (Component names stay as technical terms). Serverless Function has no Tier. Not done: the Playground has no starting Design, so no marks there.

### Slice 3: live Timeline
- In Scenario mode Play runs the Timeline, with markers for its events (e.g. 1:00 traffic ×5, 2:00 api down).
- Each Objective shows its value so far next to its limit, with the same definition as Evaluate; Evaluate becomes "run to the end and get the verdict".
- Pressure slider hidden in Scenario mode (Timeline sets the load); kept in the Playground.
- Done: `TimelineRun` in the engine plays the Timeline in slices and reads the Objectives at any moment; `evaluate()` is now `TimelineRun` run to the end, so the live end of a run and the Evaluation give the same numbers (checked in a test and in the browser: 35129 ms / 15.16% both). In the app, on a Scenario Play runs the Timeline (the runner stops at its end; Play after the end starts over), the Objectives show "so far" values with the limit (throughput and an unmeasured recovery say "known at the end"), a strip shows progress and what happens when, Pressure and the Request mix are hidden, speeds offered are 0.5, 1, 5, 10, and any edit of the Design plays the Timeline again from the start so the verdict is reproducible. The run bar's p99 is labelled "p99 (last 5 s)" with a tooltip saying it differs from the Objective's.
- Not done: the Client card still shows the Design's rps, not the Timeline's current rate.

## Phase 6: interview-style look (visual only)
Goal: the canvas reads like a system-design interview whiteboard (Mermaid-like), and a Scenario reads like an interview prompt. Visual only: the engine, the schema, the bundled Scenarios and the "Create scenario" prompt do not change; `GLOSSARY.md` does not change (interview flavor lives in section titles, never in domain terms: an Objective stays "Objetivo"). Every new string goes through the i18n scaffold in en and pt-BR.

### Slice 1: whiteboard (Playground and Scenario)
- Flat, clean look, no new dependency (ADR 0004). The shape tells the kind: cylinder for Database and Object Storage, pill for Queue, rounded rectangle for the rest. Color means load only (cool / warm / hot); the 14 per-kind border colors go away, on the canvas and in the Palette.
- The node is lean: kind, name and `×N` instances. Load shows on the shape itself; `role="meter"` stays, and "N% busy" is written on the node only when warm or hot (color is never the only cue). Queue depth and rejected count are badges, shown only above 0. The capacity summary, the busy % and the instance chips move to the Inspector (Metrics) and the tooltip.
- Palette items carry a small glyph of the node's shape.
- Arrows keep their static label (timeout/retries) and the particles.
- "Organizar" button: re-applies the left-to-right `layout()`; dragging stays free, no forced auto-layout.
- Done: `model/node-shape.ts` (`shapeOf`); nodes are drawn by shape (cylinder and pill in plain CSS) with the load filling the shape from below (`role="meter"` kept on the fill), kind, name and `×N`, "N% busy" only when warm/hot, queue and rejected as badges above 0, a tooltip with capacity and instances; the 14 `--kind-*` colors are gone (canvas, Palette, `DESIGN.md`); Palette items carry a shape glyph; the Inspector's Metrics tab shows Capacity and Instances even before Play; `arrange` editor action (undoable) behind an "Arrange" button on the canvas. Checked in the browser (Playground and Scenario). Arrange fits the view afterwards; the node tooltip also carries the live busy %. Not done: the instance chips became a number (no chips).

### Slice 2: the prompt (Scenario)
- `ScenarioPanel` stays in the right column above the Inspector, in four collapsible sections: Enunciado (`description`), Tráfego esperado, Objetivos (as today) and Follow-ups (the Timeline, as today).
- Tráfego esperado is rps per Request class, from the first rate to the peak. It comes from `scenario.design` and `timeline`, never from the learner's edited Design (the Client's rps is editable), so the prompt does not move when the learner experiments. Pure model function, tested.
- Home copy says "cenário", never "entrevista"; text only.
- Done: `model/expected-traffic.ts` (`expectedTraffic(scenario)`: rps per Request class, first rate to peak, from the engine's new exported `timelineRates` (the one place that replays the Timeline's `set-rate` events; the engine's own `peakRps` uses it too, same behavior), reading only `scenario.design` and `timeline`); `ScenarioPanel` in four `<details open>` sections (Problem statement, Expected traffic, Objectives, Follow-ups) with Evaluate/Restart above and the result below; Home texts say Scenario (en) / cenário (pt-BR). The Create page's intro and step 1 also say Scenario/cenário now. Only engine change of the phase: `timelineRates` exported (a refactor, no behavior change).

### Slice 3: Mermaid export (Playground)
- "Copiar como Mermaid" in `FileMenu` (`flowchart LR`; shapes follow the canvas: cylinder, pill, rounded rectangle; edge label = timeout/retries when set). Export only, no import (a text DSL is new logic). `FileMenu` is not shown in a Scenario, so neither is this.
- Done: `model/mermaid.ts` (`toMermaid(design)`: `flowchart LR`, `[( )]` / `([ ])` / `( )` by `shapeOf`, node label `name (Kind)`, edge label `timeout N ms, N retries` in fixed English, ids sanitized and unique, labels escaped); "Copy as Mermaid" button in `FileMenu` with a status line (copied / could not copy). Verified in the browser that the button shows in the Playground and not in a Scenario; the pasted output was not rendered in mermaid.live.

## Autoscaling and the single Queue (ADR 0005)
- Autoscaling: the engine creates the `Autoscaler` and its 5 s tick when `autoscale` is switched on while running (it used to exist only for Designs built with it); editing other parameters keeps the scaled size, and switching it off returns to the configured `instances`. `Snapshot` components carry `instances` (the running size); the node, its tooltip and the Inspector show it (`5 / 8` with a maximum).
- Waiting only in the Queue: `queueCapacity` and `shedQueueRatio` are gone from every Component (older files ignore them on load). A Component with every slot busy rejects at once (Pool has no waiting room; the Erlang B/C figures are pinned in `simulate.test.ts`). The Queue has `mode: async | sync` (default async): sync holds the caller, who is answered by the consumer, the wait counts in Latency and is attributed to the Queue in the latency breakdown, and a message whose caller already gave up (edge timeout or retry) is dropped when it reaches the head. A sync Queue delivers fan-out as pull. `max-queue-depth` must name a Queue (in the design or the reference design; checked by `parseScenario`). Diagnosis levers: `add-queue` for a rejecting non-Queue Component, `shrink-message-queue` when waiting in a Queue dominates the slow requests; `shrink-queue` and `shed-earlier` are gone. The five Scenarios keep their reference designs (still passing); flash-sale's Objective is now `orders-calm` on the `orders` Queue; the starter Design has three api instances so it opens healthy.

## Fewer Component kinds
- Worker, External API, Search and Secrets were a Service with other defaults, CDN a Cache, WAF an API Gateway: the engine had no behavior of its own for them. The nine kinds left are Client, Load Balancer, Service, Cache, Database, Queue, API Gateway, Object Storage and Serverless Function (the only one with its own behavior besides Cache, Database, Queue and the rate limiter).
- `rateLimitRps` is a parameter of Service, Load Balancer, API Gateway and Object Storage (the kinds that run the plain/limiter behavior), so a Service can stand for a third party with a quota. `weighting` divides it for any Component that has it. The lint `worker-without-queue` is gone; `add-workers` is a lever of the Queue only.
- Saved Designs: `migrateRemovedKinds` (in `@sysbox/schema`) turns the removed kinds into their replacement, params unchanged; the design file is version 2 and still opens version 1; the autosave load migrates too. `componentSchema` accepts only the nine kinds, so a pasted Scenario that uses an old one fails validation and goes to the repair prompt.
- The four bundled Scenarios that used them were rewritten with the same params. Cost is relative to each kind's reference concurrency, so it moved (CDN 1000 -> Cache 64, External API 20 -> Service 4); the cost Objectives' `maxPoints` were rescaled to keep the margin over the reference design (flash-sale 150 -> 170, upload-pipeline 90 -> 190, realtime-chat 135 -> 110, social-feed-search 120 -> 110).

## Possible later (changes to the logic)
- Live throughput per edge on the canvas arrows. The engine's `Snapshot` has stats per Component but none per edge, so this needs the engine to count requests by edge (observe-only, like `profiles`). Left out of the interview-style refactor, which is visual only; arrows keep their static label (timeout/retries) and particles.
