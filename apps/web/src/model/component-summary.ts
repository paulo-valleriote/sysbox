import type { Component } from "@sysbox/schema";

/** One line of capacity for a Component card. */
export function summaryOf(component: Component): string {
  if (component.kind === "client") return `${component.params.rps} req/s`;
  const { instances, concurrency, serviceTime } = component.params;
  const base = `${instances} × ${concurrency} slots, ${serviceTime.meanMs} ms`;
  switch (component.kind) {
    case "cache":
      return `${base}, ${component.params.maxKeys} keys`;
    case "cdn":
      return `${base}, ${component.params.maxKeys} keys`;
    case "database":
      return `${base}, ${component.params.readReplicas} replicas`;
    case "waf":
    case "api-gateway":
    case "external-api":
      return component.params.rateLimitRps === undefined ? base : `${base}, limit ${component.params.rateLimitRps}/s`;
    case "queue":
      return `${base}, ${component.params.delivery}`;
    case "serverless-function":
      return `${base}, cold ${component.params.coldStartMs} ms`;
    default:
      return base;
  }
}
