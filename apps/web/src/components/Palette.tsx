import type { ComponentKind } from "@sysbox/schema";
import { LEARN, paletteLabel } from "../learn";
import { usePrefs } from "../prefs";
import { DRAG_MIME } from "./CanvasPane";
import { shapeOf } from "../model/node-shape";

export function Palette({ kinds, onAdd }: { kinds: readonly ComponentKind[]; onAdd(kind: ComponentKind): void }) {
  const { t } = usePrefs();
  return (
    <nav className="palette" aria-label={t("palette.title")}>
      <h2>{t("palette.title")}</h2>
      <ul>
        {kinds.map((kind, index) => (
          <li key={kind}>
            <button
              type="button"
              className="palette-item"
              draggable
              onDragStart={(event) => {
                event.dataTransfer.setData(DRAG_MIME, kind);
                event.dataTransfer.effectAllowed = "copy";
              }}
              onClick={() => onAdd(kind)}
              title={LEARN[kind].label}
              aria-keyshortcuts={String(index + 1)}
            >
              <span className={`shape-glyph shape-${shapeOf(kind)}`} aria-hidden />
              <span>{paletteLabel(kind)}</span>
              <kbd>{index + 1}</kbd>
            </button>
          </li>
        ))}
      </ul>
      <p className="hint">{t("palette.hint")}</p>
      <details className="shortcuts">
        <summary>{t("palette.keyboard")}</summary>
        <dl>
          <dt>1-9</dt><dd>{t("palette.key.add")}</dd>
          <dt>n / p</dt><dd>{t("palette.key.select")}</dd>
          <dt>c</dt><dd>{t("palette.key.connect")}</dd>
          <dt>Esc</dt><dd>{t("palette.key.cancel")}</dd>
          <dt>Del</dt><dd>{t("palette.key.delete")}</dd>
          <dt>Ctrl+Z / Ctrl+Y</dt><dd>{t("palette.key.undo")}</dd>
          <dt>Space</dt><dd>{t("palette.key.play")}</dd>
        </dl>
      </details>
    </nav>
  );
}
