import { parseScenario, type ComponentKind, type Scenario } from "@sysbox/schema";
import flashSale from "../../../scenarios/flash-sale.json";
import realtimeChat from "../../../scenarios/realtime-chat.json";
import socialFeedSearch from "../../../scenarios/social-feed-search.json";
import uploadPipeline from "../../../scenarios/upload-pipeline.json";
import urlShortener from "../../../scenarios/url-shortener.json";

/** The Scenarios shipped with the app, easiest first. A test in `scenarios/` keeps each one valid and achievable. */
export const BUNDLED_SCENARIOS: readonly Scenario[] = [urlShortener, flashSale, uploadPipeline, socialFeedSearch, realtimeChat].map((json) => {
  const result = parseScenario(json);
  if (!result.ok) throw new Error(`bundled Scenario "${json.id}" is invalid: ${result.issues.map((i) => i.message).join("; ")}`);
  return result.scenario;
});

/** Component kinds the learner may place in a Scenario: the ones it lists, and Clients so traffic can be tuned. */
export function scenarioKinds(scenario: Scenario): ComponentKind[] {
  return ["client", ...scenario.availableComponents.filter((kind) => kind !== "client")];
}
