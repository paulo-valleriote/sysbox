import { describe, expect, it } from "vitest";
import { MAX_TOTAL_RPS, parseScenario } from "./index";
import { minimalScenario } from "./fixtures";

const svc = { meanMs: 5 };

describe("Phase 4 schema", () => {
  it.each(["cdn", "waf", "api-gateway", "object-storage", "external-api", "search", "secrets", "serverless-function"])(
    "accepts a %s component with defaults",
    (kind) => {
      const input = minimalScenario();
      input.design.components.push({ id: "x", kind, params: { serviceTime: svc } });
      input.availableComponents.push(kind);
      const result = parseScenario(input);
      expect(result.ok ? [] : result.issues).toEqual([]);
    },
  );

  it("fills the queue delivery and serverless cold-start defaults", () => {
    const input = minimalScenario();
    input.design.components.push(
      { id: "q", kind: "queue", params: { serviceTime: svc } },
      { id: "fn", kind: "serverless-function", params: { serviceTime: svc } },
    );
    const result = parseScenario(input);
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    const byId = Object.fromEntries(result.scenario.design.components.map((c) => [c.id, c]));
    expect(byId.q).toMatchObject({ params: { delivery: "pull" } });
    expect(byId.fn).toMatchObject({ params: { coldStartMs: 300, idleMs: 60_000 } });
  });

  it("rejects a delivery mode it does not know", () => {
    const input = minimalScenario();
    input.design.components.push({ id: "q", kind: "queue", params: { serviceTime: svc, delivery: "carrier-pigeon" } });
    expect(parseScenario(input).ok).toBe(false);
  });

  it("rejects clients asking for more than the ceiling in total", () => {
    const input = minimalScenario();
    input.design.components[0].params.rps = MAX_TOTAL_RPS;
    input.design.components.push({ id: "c2", kind: "client", params: { rps: 1 } });
    const result = parseScenario(input);
    expect(result.ok).toBe(false);
  });

  it("rejects a set-rate above the ceiling", () => {
    const input = minimalScenario();
    input.timeline.events[0].action.rps = MAX_TOTAL_RPS + 1;
    expect(parseScenario(input).ok).toBe(false);
  });

  it("accepts exactly the ceiling", () => {
    const input = minimalScenario();
    input.design.components[0].params.rps = MAX_TOTAL_RPS;
    input.timeline.events[0].action.rps = MAX_TOTAL_RPS;
    expect(parseScenario(input).ok).toBe(true);
  });
});
