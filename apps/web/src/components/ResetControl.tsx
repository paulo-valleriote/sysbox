import { useState } from "react";
import { usePrefs } from "../prefs";
import { ConfirmDialog } from "./ConfirmDialog";

interface Props {
  label: string;
  title: string;
  message: string;
  onConfirm(): void;
}

/** A reset button that always asks first. Confirming runs onConfirm and closes the question. */
export function ResetControl({ label, title, message, onConfirm }: Props) {
  const { t } = usePrefs();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAsking(true)}>{label}</button>
      <ConfirmDialog
        open={asking}
        title={title}
        message={message}
        confirmLabel={t("reset.confirm")}
        cancelLabel={t("reset.cancel")}
        onConfirm={() => {
          setAsking(false);
          onConfirm();
        }}
        onCancel={() => setAsking(false)}
      />
    </>
  );
}
