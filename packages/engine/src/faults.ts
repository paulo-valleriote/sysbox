import type { Fault } from "@sysbox/schema";
import { SimulationError } from "./errors";

/** What the active Faults do to one Component. */
export interface ComponentEffects {
  /** Instances taken out of service. */
  killed: number;
  /** Fraction of capacity left after saturation (1 = untouched). */
  freeShare: number;
  /** Multiplier on service time. */
  slowdown: number;
  /** Chance that a served request fails. */
  errorChance: number;
}

/** What the active Faults do to one edge. */
export interface EdgeEffects {
  /** Chance that a call gets through (0 on a partition). */
  survival: number;
  addedMs: number;
}

const edgeKinds: ReadonlySet<Fault["kind"]> = new Set(["network-latency", "partition"]);

/** The Faults currently injected, and what they add up to for each Component or edge. */
export class Faults {
  private active = new Map<string, Fault>();

  constructor(
    private componentIds: ReadonlySet<string>,
    private edgeIds: ReadonlySet<string>,
  ) {}

  /** True when the Fault targets a Component, false when it targets an edge. */
  inject(fault: Fault): boolean {
    const isEdge = this.edgeIds.has(fault.target);
    if (!isEdge && !this.componentIds.has(fault.target)) throw new SimulationError("fault-unknown-target", `unknown fault target "${fault.target}"`, { target: fault.target });
    const edgeFault = edgeKinds.has(fault.kind);
    if (edgeFault && !isEdge) throw new SimulationError("fault-needs-edge", `${fault.kind} targets an edge; "${fault.target}" is not one`, { kind: fault.kind, target: fault.target });
    if (!edgeFault && isEdge) throw new SimulationError("fault-needs-component", `${fault.kind} targets a component; "${fault.target}" is an edge`, { kind: fault.kind, target: fault.target });
    this.active.set(fault.id, fault);
    return !isEdge;
  }

  /** The Fault lifted. */
  clear(id: string): Fault {
    const fault = this.active.get(id);
    if (fault === undefined) throw new Error(`unknown fault "${id}"`);
    this.active.delete(id);
    return fault;
  }

  onComponent(id: string): ComponentEffects {
    const effects: ComponentEffects = { killed: 0, freeShare: 1, slowdown: 1, errorChance: 0 };
    let ok = 1;
    for (const f of this.on(id)) {
      if (f.kind === "kill-instances") effects.killed += f.count;
      else if (f.kind === "saturate") effects.freeShare *= 1 - f.ratio;
      else if (f.kind === "slow-down") effects.slowdown *= f.factor;
      else if (f.kind === "error-rate") ok *= 1 - f.ratio;
    }
    effects.errorChance = 1 - ok;
    return effects;
  }

  onEdge(id: string): EdgeEffects {
    const effects: EdgeEffects = { survival: 1, addedMs: 0 };
    for (const f of this.on(id)) {
      if (f.kind === "partition") effects.survival = 0;
      else if (f.kind === "network-latency") {
        effects.survival *= 1 - f.lossRatio;
        effects.addedMs += f.addedMs;
      }
    }
    return effects;
  }

  private on(target: string): Fault[] {
    return [...this.active.values()].filter((f) => f.target === target);
  }
}
