import type { DesignInput } from "@sysbox/schema";
import { createSimulation } from "../src/index";

const exp = (meanMs: number) => ({ meanMs, distribution: "exponential" as const });

const design: DesignInput = {
  components: [
    { id: "client", kind: "client", params: { rps: 12_000 } },
    { id: "api", kind: "service", params: { instances: 100, concurrency: 20, queueCapacity: 5000, serviceTime: exp(5) } },
    { id: "db", kind: "database", params: { instances: 1, concurrency: 400, queueCapacity: 5000, serviceTime: exp(2) } },
  ],
  edges: [
    { id: "e1", from: "client", to: "api" },
    { id: "e2", from: "api", to: "db" },
  ],
};

const SIMULATED_S = 60;
const RUNS = 5;
const TARGET_MS_PER_S = 10_000 / 600; // 10 min of Evaluation in 10 s (ADR 0003)

const samples: number[] = [];
for (let i = 0; i < RUNS; i++) {
  const sim = createSimulation(design, { seed: 1 });
  const start = performance.now();
  sim.advanceTo(SIMULATED_S * 1000);
  const result = sim.result();
  samples.push((performance.now() - start) / SIMULATED_S);
  if (i === 0) console.log(`weight ${sim.weight}, ${result.requests.generated} requests generated`);
}
const best = Math.min(...samples);
console.log(`ms per simulated second: ${samples.map((s) => s.toFixed(1)).join(", ")} (best ${best.toFixed(1)}, target <= ${TARGET_MS_PER_S.toFixed(1)})`);
