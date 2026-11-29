import { designSchema, type DesignInput } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { lintDesign } from "./lint";

const t = { meanMs: 10 };
const client = { id: "client", kind: "client", params: { rps: 10 } } as const;
const comp = (id: string, kind: string, params: Record<string, unknown> = {}) => ({
  id,
  kind,
  params: { serviceTime: t, ...params },
});
const edge = (from: string, to: string) => ({ id: `${from}-${to}`, from, to });

function lint(input: DesignInput) {
  return lintDesign(designSchema.parse(input));
}
const codes = (input: DesignInput) => lint(input).map((w) => w.code);

describe("lintDesign", () => {
  it("has nothing to say about a sound client -> lb -> service -> cache -> database design", () => {
    expect(
      lint({
        components: [client, comp("lb", "load-balancer"), comp("a", "service"), comp("a2", "service"), comp("c", "cache"), comp("db", "database")],
        edges: [edge("client", "lb"), edge("lb", "a"), edge("lb", "a2"), edge("a", "c"), edge("c", "db"), edge("a2", "db")],
      } as DesignInput),
    ).toEqual([]);
  });

  it("asks for a client when there is none", () => {
    expect(codes({ components: [comp("a", "service")] } as DesignInput)).toContain("no-client");
    expect(codes({ components: [] })).toEqual([]); // an empty canvas is just empty
  });

  it("flags a client that sends nowhere", () => {
    const warnings = lint({ components: [client] } as DesignInput);
    expect(warnings).toContainEqual(expect.objectContaining({ code: "client-unconnected", componentId: "client" }));
  });

  it("flags components no client can reach", () => {
    const warnings = lint({
      components: [client, comp("a", "service"), comp("orphan", "service")],
      edges: [edge("client", "a")],
    } as DesignInput);
    expect(warnings).toEqual([expect.objectContaining({ code: "unreachable", componentId: "orphan" })]);
  });

  it("flags loops, which would circulate requests forever", () => {
    const warnings = lint({
      components: [client, comp("a", "service"), comp("b", "service")],
      edges: [edge("client", "a"), edge("a", "b"), edge("b", "a")],
    } as DesignInput);
    expect(warnings).toContainEqual(expect.objectContaining({ code: "cycle", level: "error" }));
  });

  it("flags a database that forwards requests onward", () => {
    expect(
      codes({
        components: [client, comp("db", "database"), comp("a", "service")],
        edges: [edge("client", "db"), edge("db", "a")],
      } as DesignInput),
    ).toContain("database-forwards");
  });

  it("flags a cache with nothing behind it", () => {
    expect(
      codes({ components: [client, comp("c", "cache")], edges: [edge("client", "c")] } as DesignInput),
    ).toContain("cache-without-origin");
  });

  it("flags a queue that nothing consumes", () => {
    expect(
      codes({ components: [client, comp("q", "queue")], edges: [edge("client", "q")] } as DesignInput),
    ).toContain("queue-without-consumer");
  });

  it("flags a worker fed directly instead of through a queue", () => {
    expect(
      codes({ components: [client, comp("w", "worker")], edges: [edge("client", "w")] } as DesignInput),
    ).toContain("worker-without-queue");
  });

  it("flags a load balancer with fewer than two targets", () => {
    expect(
      codes({
        components: [client, comp("lb", "load-balancer"), comp("a", "service")],
        edges: [edge("client", "lb"), edge("lb", "a")],
      } as DesignInput),
    ).toContain("single-target-balancer");
  });

  it("ties each warning to the component or edge it is about", () => {
    const [warning] = lint({
      components: [client, comp("lb", "load-balancer"), comp("a", "service")],
      edges: [edge("client", "lb"), edge("lb", "a")],
    } as DesignInput);
    expect(warning).toMatchObject({ componentId: "lb", level: "warning", message: expect.stringContaining("load balancer") });
  });

  it("warns about a CDN with no origin behind it", () => {
    expect(
      codes({ components: [client, comp("cdn", "cdn")], edges: [edge("client", "cdn")] } as DesignInput),
    ).toContain("cache-without-origin");
  });
});
