import { useRef, useState } from "react";
import type { EditorState } from "../model/editor";
import { usePrefs } from "../prefs";
import { exportDesign, importDesign } from "../model/design-file";
import { toMermaid } from "../model/mermaid";

type Loaded = Extract<ReturnType<typeof importDesign>, { ok: true }>;

/** Saves the Design to a file and loads one back. */
export function FileMenu({ editor, onLoad }: { editor: EditorState; onLoad(loaded: Loaded): void }) {
  const { t, locale } = usePrefs();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<"copied" | "failed" | null>(null);

  function download() {
    const url = URL.createObjectURL(new Blob([exportDesign(editor.design, editor.positions)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "design.sysbox.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function copyMermaid() {
    try {
      await navigator.clipboard.writeText(toMermaid(editor.design));
      setCopied("copied");
    } catch {
      setCopied("failed");
    }
  }

  async function pick(file: File | undefined) {
    if (file === undefined) return;
    const result = importDesign(await file.text(), locale);
    if (result.ok) {
      setError(null);
      onLoad(result);
    } else setError(result.error);
    if (input.current) input.current.value = "";
  }

  return (
    <section className="file-menu" aria-label={t("file.label")}>
      <h2>{t("file.title")}</h2>
      <div className="file-buttons">
        <button type="button" onClick={download}>{t("file.export")}</button>
        <button type="button" onClick={() => input.current?.click()}>{t("file.import")}</button>
        <button type="button" onClick={() => void copyMermaid()}>{t("file.mermaid")}</button>
      </div>
      <input ref={input} type="file" accept=".json,application/json" hidden onChange={(e) => void pick(e.target.files?.[0])} />
      {error !== null && <p role="alert" className="file-error">{error}</p>}
      {copied !== null && <p role="status" className="hint">{t(copied === "copied" ? "file.mermaid.copied" : "file.mermaid.failed")}</p>}
      <p className="hint">{t("file.autosaved")}</p>
    </section>
  );
}
