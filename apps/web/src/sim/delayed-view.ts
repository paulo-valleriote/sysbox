import type { Snapshot } from "@sysbox/engine";
import type { Design } from "@sysbox/schema";

/** Edges crossed, at the fewest, from any Client to each component; Clients are 0. */
export function hopDepths(design: Design): Map<string, number> {
  const depths = new Map<string, number>();
  let level = design.components.filter((c) => c.kind === "client").map((c) => c.id);
  level.forEach((id) => depths.set(id, 0));
  for (let depth = 1; level.length > 0; depth++) {
    const next: string[] = [];
    for (const edge of design.edges) {
      if (!level.includes(edge.from) || depths.has(edge.to)) continue;
      depths.set(edge.to, depth);
      next.push(edge.to);
    }
    level = next;
  }
  return depths;
}

/**
 * The simulation computes a request's arrival at a component instantly, while its particle needs
 * `travelMs` of wall time per edge. Showing each component's state as it was `depth * travelMs` ago
 * keeps its meters from moving before the particles reach it.
 */
export class DelayedSnapshots {
  private frames: { wall: number; snapshot: Snapshot }[] = [];

  push(wall: number, snapshot: Snapshot): void {
    this.frames.push({ wall, snapshot });
  }

  clear(): void {
    this.frames = [];
  }

  /**
   * The newest snapshot, with each component's stats taken from `depth(id) * travelMs` before `now`.
   * `busy` is averaged over the `travelMs / 2` before that, so that it moves at the pace of the particles
   * rather than at that of a service time, which at low speeds is far quicker than an edge crossing.
   */
  view(now: number, travelMs: number, depthOf: (id: string) => number): Snapshot | null {
    const latest = this.frames.at(-1);
    if (latest === undefined) return null;
    const window = travelMs / 2;
    const components: Snapshot["components"] = {};
    let oldest = now;
    for (const id of Object.keys(latest.snapshot.components)) {
      const at = now - depthOf(id) * travelMs;
      oldest = Math.min(oldest, at - window);
      const frame = this.frames.findLast((f) => f.wall <= at) ?? this.frames[0]!;
      const stats = frame.snapshot.components[id] ?? latest.snapshot.components[id]!;
      const inWindow = this.frames.filter((f) => f.wall <= at && f.wall >= at - window && f.snapshot.components[id] !== undefined);
      const busy = inWindow.length === 0 ? stats.busy : inWindow.reduce((sum, f) => sum + f.snapshot.components[id]!.busy, 0) / inWindow.length;
      components[id] = busy === stats.busy ? stats : { ...stats, busy };
    }
    // Keep the newest frame that is already older than anything still asked for.
    const keep = this.frames.findLastIndex((f) => f.wall <= oldest);
    if (keep > 0) this.frames.splice(0, keep);
    return { ...latest.snapshot, components };
  }
}
