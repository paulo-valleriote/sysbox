import type { Edge } from "@sysbox/schema";

/** Owns a Design's edges and the round-robin turn of each component sending over them. */
export class Router {
  private out = new Map<string, Edge[]>();
  private turns = new Map<string, number>();

  constructor(edges: Edge[]) {
    for (const edge of edges) {
      const list = this.out.get(edge.from) ?? [];
      list.push(edge);
      this.out.set(edge.from, list);
    }
  }

  hasEdges(from: string): boolean {
    return (this.out.get(from) ?? []).length > 0;
  }

  targetsOf(from: string): string[] {
    return (this.out.get(from) ?? []).map((e) => e.to);
  }

  /** Outgoing edges of `from` that accept the class. */
  candidates(from: string, classId: string): Edge[] {
    return (this.out.get(from) ?? []).filter((e) => e.classes === undefined || e.classes.includes(classId));
  }

  /**
   * The next edge in the round-robin for the class, skipping edges `usable` rejects; the turn
   * moves past the edge chosen. Undefined (turn unchanged) when no edge qualifies.
   */
  next(from: string, classId: string, usable: (edge: Edge) => boolean = () => true): Edge | undefined {
    const candidates = this.candidates(from, classId);
    const turn = this.turns.get(from) ?? 0;
    const offset = candidates.findIndex((_, i) => usable(candidates[(turn + i) % candidates.length]!));
    if (offset === -1) return undefined;
    this.turns.set(from, turn + offset + 1);
    return candidates[(turn + offset) % candidates.length];
  }
}
