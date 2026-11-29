import { useId, useState } from "react";
import { usePrefs } from "../prefs";

/** The "i" next to a label: a button that shows what the field or Objective means, for touch and keyboard as well as hover. */
export function InfoTip({ help, label }: { help: string; label?: string }) {
  const { t } = usePrefs();
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <button
        type="button"
        className="info"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label ?? t("inspector.help.label")}
        title={help}
        onClick={() => setOpen(!open)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && open) {
            event.stopPropagation();
            setOpen(false);
          }
        }}
      >
        i
      </button>
      <span id={id} className="info-text" hidden={!open}>
        {help}
      </span>
    </>
  );
}
