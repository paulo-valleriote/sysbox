// Minimal valid Scenario input (pre-defaults), shared by schema tests.
export function minimalScenario(): Record<string, any> {
  return {
    id: "hello",
    title: "Hello",
    description: "One client talking to one service.",
    requestClasses: [{ id: "read", share: 1 }],
    availableComponents: ["service", "database"],
    design: {
      components: [
        { id: "client", kind: "client", params: { rps: 10 } },
        { id: "api", kind: "service", params: { serviceTime: { meanMs: 10 } } },
      ],
      edges: [{ id: "e1", from: "client", to: "api" }],
    },
    timeline: {
      durationMs: 60_000,
      events: [{ atMs: 30_000, action: { kind: "set-rate", rps: 50 } }],
    },
    objectives: [{ id: "fast", kind: "latency-p99", maxMs: 200 }],
  };
}
