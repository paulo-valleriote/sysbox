export const THEMES = ["system", "light", "dark"] as const;
export type ThemePreference = (typeof THEMES)[number];

/** A stored value as a preference; anything unknown means follow the system. */
export function parseTheme(value: string | null | undefined): ThemePreference {
  return THEMES.includes(value as ThemePreference) ? (value as ThemePreference) : "system";
}

/** The value of `data-theme` on the root element; `null` leaves the choice to the system. */
export function themeAttribute(preference: ThemePreference): "light" | "dark" | null {
  return preference === "system" ? null : preference;
}

export function applyTheme(preference: ThemePreference, root: Pick<HTMLElement, "setAttribute" | "removeAttribute">) {
  const attribute = themeAttribute(preference);
  if (attribute === null) root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", attribute);
}
