import { BaseEdge, EdgeLabelRenderer, getBezierPath, type Edge, type EdgeProps } from "@xyflow/react";
import { useSyncExternalStore } from "react";
import { useSimView } from "../sim-context";

/**
 * SMIL clocks start with the document, so an animation inserted later would already be over.
 * Starting it on mount makes every particle travel from the edge's start. Stable identity, so
 * re-renders do not restart it.
 */
const startAnimation = (element: SVGAnimateMotionElement | null) => element?.beginElement();

const REDUCED = "(prefers-reduced-motion: reduce)";
const subscribeReduced = (notify: () => void) => {
  const query = window.matchMedia?.(REDUCED);
  query?.addEventListener("change", notify);
  return () => query?.removeEventListener("change", notify);
};
const prefersReducedMotion = () => window.matchMedia?.(REDUCED).matches ?? false;

export type SimFlowEdge = Edge<{ label?: string }, "sim">;


export function SimEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, selected, data, markerEnd }: EdgeProps<SimFlowEdge>) {
  const { particles } = useSimView();
  const reduced = useSyncExternalStore(subscribeReduced, prefersReducedMotion);
  const [path, labelX, labelY] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  return (
    <>
      <BaseEdge id={id} path={path} markerEnd={markerEnd} className={selected ? "edge-selected" : undefined} interactionWidth={24} />
      {particles
        .filter((p) => p.edge === id)
        .map((p) =>
          reduced ? (
            // Reduced motion: the request does not travel; it shows at the edge's midpoint, still carrying its outcome color.
            <circle key={`${p.request}-${p.since}`} cx={labelX} cy={labelY} r={4} className={p.failed ? "particle still failed" : "particle still"} aria-hidden />
          ) : (
            // fill="freeze" leaves the particle at the end of the edge, resting at the component.
            <circle key={`${p.request}-${p.since}`} r={4} className={p.failed ? "particle failed" : "particle"} aria-hidden>
              <animateMotion ref={startAnimation} begin="indefinite" dur={`${p.travelMs / 1000}s`} path={path} fill="freeze" />
            </circle>
          ),
        )}
      {data?.label && (
        <EdgeLabelRenderer>
          <div className="edge-label" style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}>
            {data.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
