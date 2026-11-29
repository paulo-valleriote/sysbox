import type { EvaluationRequest, EvaluationResponse } from "./evaluation-client";
import { evaluateDesign } from "./evaluation";

const scope = self as unknown as {
  postMessage(message: EvaluationResponse): void;
  onmessage: ((event: MessageEvent<EvaluationRequest>) => void) | null;
};

scope.onmessage = ({ data }) => {
  scope.postMessage({ id: data.id, report: evaluateDesign(data.scenario, data.design) });
};
