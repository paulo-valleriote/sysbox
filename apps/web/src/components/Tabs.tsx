import type { KeyboardEvent, ReactNode } from "react";

export const tabId = (prefix: string, id: string) => `${prefix}-tab-${id}`;
export const panelId = (prefix: string) => `${prefix}-panel`;

interface Props<T extends string> {
  /** Unique within the page; ties each tab to the panel it controls. */
  prefix: string;
  ids: readonly T[];
  selected: T;
  onSelect(id: T): void;
  label(id: T): ReactNode;
  className?: string;
}

/** A tablist with the keyboard pattern: one tab stop, arrows, Home and End move and select. */
export function Tabs<T extends string>({ prefix, ids, selected, onSelect, label, className }: Props<T>) {
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = ids.indexOf(selected);
    const next =
      event.key === "ArrowRight" ? (index + 1) % ids.length
      : event.key === "ArrowLeft" ? (index - 1 + ids.length) % ids.length
      : event.key === "Home" ? 0
      : event.key === "End" ? ids.length - 1
      : undefined;
    if (next === undefined) return;
    event.preventDefault();
    const id = ids[next]!;
    onSelect(id);
    document.getElementById(tabId(prefix, id))?.focus();
  };
  return (
    <div role="tablist" className={className} onKeyDown={onKeyDown}>
      {ids.map((id) => (
        <button
          key={id}
          id={tabId(prefix, id)}
          role="tab"
          type="button"
          aria-selected={selected === id}
          aria-controls={panelId(prefix)}
          tabIndex={selected === id ? 0 : -1}
          onClick={() => onSelect(id)}
        >
          {label(id)}
        </button>
      ))}
    </div>
  );
}
