import type { Design } from "@sysbox/schema";

/** Request rate the Design's Clients generate together, before any Pressure. */
export function totalClientRps(design: Design): number {
  return design.components.reduce((sum, c) => sum + (c.kind === "client" ? c.params.rps : 0), 0);
}

/** What the Overview shows about the Design as a whole. */
export function summarizeDesign(design: Design) {
  return {
    components: design.components.length,
    connections: design.edges.length,
    instances: design.components.reduce((sum, c) => sum + (c.kind === "client" ? 0 : c.params.instances), 0),
    clientRps: totalClientRps(design),
  };
}
