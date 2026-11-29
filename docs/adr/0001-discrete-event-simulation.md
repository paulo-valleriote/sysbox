# Simulate with a discrete-event engine, not a fluid/rate model

Each request is an individual entity moving through components with sampled latencies, queues and timeouts, driven by a seeded PRNG so runs are reproducible. A rate-based (fluid) model is cheaper but hides tail latency (p99), real queue build-up, partial failures and retry storms, which are exactly what the playground exists to teach. The engine is pure TypeScript with no UI dependency and runs in a Web Worker; the canvas animates a sample of requests while metrics come from all of them.
