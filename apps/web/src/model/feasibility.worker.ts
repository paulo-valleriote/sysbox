import { checkFeasibility } from "./create-scenario";
import type { FeasibilityRequest, FeasibilityResponse } from "./feasibility-client";

const scope = self as unknown as {
  postMessage(message: FeasibilityResponse): void;
  onmessage: ((event: MessageEvent<FeasibilityRequest>) => void) | null;
};

scope.onmessage = ({ data }) => {
  scope.postMessage({ id: data.id, feasibility: checkFeasibility(data.scenario) });
};
