import type { CSSProperties, ReactNode } from "react";
import type { MessageKey } from "../i18n";
import { LEARN } from "../learn";
import type { NodeShape } from "../model/node-shape";
import { usePrefs } from "../prefs";

const MARK = "\u0000";

function Wire({ surge = 4, failing = false, ghost = false }: { surge?: number; failing?: boolean; ghost?: boolean }) {
  if (ghost) return <div className="wire ghost" />;
  return (
    <div className="wire">
      {Array.from({ length: 4 }, (_, i) => (
        <span key={i} className="p" style={{ "--i": i } as CSSProperties} />
      ))}
      {Array.from({ length: surge }, (_, i) => (
        <span key={`s${i}`} className="p surge" style={{ "--i": i + 0.5 } as CSSProperties} />
      ))}
      {failing && (
        <span className="fails">
          {Array.from({ length: 3 }, (_, i) => (
            <span key={i} className="p fail" style={{ "--i": i } as CSSProperties} />
          ))}
        </span>
      )}
    </div>
  );
}

function FlowNode({ id, shape, source = false, meter = false, children }: { id: string; shape: NodeShape; source?: boolean; meter?: boolean; children?: ReactNode }) {
  return (
    <div className={`fnode fnode-${id}`}>
      {!source && <span className="fhandle in" />}
      <div className={`fshape shape-${shape}${source ? " source" : ""}`}>
        {meter && (
          <div className="fclip">
            <div className="ffill" />
          </div>
        )}
        <div className="ftext">{children}</div>
      </div>
      <span className="fhandle out" />
    </div>
  );
}

/**
 * A Design running, scripted: Pressure rises, the Service heats up and becomes the bottleneck, rejects, gets more instances and cools.
 * The numbers are CSS counters on one timeline, so the loop costs no script. Without motion it rests on the bottleneck frame.
 */
export function HeroFlow() {
  const { t } = usePrefs();
  const count = (key: MessageKey, param: string, cls: string) => {
    const [before = "", after = ""] = t(key, { [param]: MARK }).split(MARK);
    return (
      <span className="fdata">
        {before}
        <span className={`num ${cls}`} />
        {after}
      </span>
    );
  };
  const label = (kind: keyof typeof LEARN, name: string, extra?: ReactNode) => (
    <>
      <span className="fkind">
        {LEARN[kind].label}
        {extra}
      </span>
      <span className="fname">{name}</span>
    </>
  );

  return (
    <div className="hero-flow" aria-hidden="true">
      <FlowNode id="client" shape="gate" source>
        {label("client", "client")}
        {count("node.rps", "rps", "n-rps")}
      </FlowNode>
      <Wire failing />
      <FlowNode id="api" shape="rounded" meter>
        <span className="fflag">{t("node.bottleneck")}</span>
        <span className="fflash" />
        {label(
          "service",
          "api",
          <span className="finst">
            {" "}
            <span className="inst-a">×2</span>
            <span className="inst-b">×4</span>
          </span>,
        )}
        {count("node.busy", "percent", "n-svc")}
        <span className="frej">{count("node.rejected", "count", "n-rej")}</span>
      </FlowNode>
      <Wire />
      <FlowNode id="queue" shape="pill" meter>
        {label("queue", "orders")}
        {count("node.busy", "percent", "n-q")}
      </FlowNode>
      <Wire />
      <FlowNode id="db" shape="cylinder" meter>
        {label("database", "db")}
        {count("node.busy", "percent", "n-db")}
      </FlowNode>
      <Wire ghost />
      <FlowNode id="ghost" shape="rounded">
        {label("cache", "cache")}
      </FlowNode>
    </div>
  );
}
