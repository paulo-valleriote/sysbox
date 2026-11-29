import { LOCALES, type Locale } from "../i18n";
import { THEMES } from "../model/theme";
import { usePrefs } from "../prefs";

export type View = "home" | "playground" | "scenario" | "create";

/** Switches between screens; the Scenario tab exists only while a Scenario is being played. */
export function AppNav({ view, onView, scenarioTitle = null }: { view: View; onView(view: View): void; scenarioTitle?: string | null }) {
  const { t } = usePrefs();
  const tabs: { id: View; label: string }[] = [
    { id: "home", label: t("nav.home") },
    { id: "playground", label: t("nav.playground") },
    ...(scenarioTitle === null ? [] : [{ id: "scenario" as const, label: t("nav.scenario", { title: scenarioTitle }) }]),
    { id: "create", label: t("nav.create") },
  ];
  return (
    <nav className="app-menu" aria-label="Sysbox">
      <div className="view-tabs">
        {tabs.map(({ id, label }) => (
          <button key={id} type="button" aria-current={view === id ? "page" : undefined} onClick={() => onView(id)}>
            {label}
          </button>
        ))}
      </div>
    </nav>
  );
}

/** The theme and language choices. */
export function PrefsMenu() {
  const { t, theme, setTheme, locale, setLocale } = usePrefs();
  return (
    <div className="prefs">
      <label>
        {t("prefs.theme")}
        <select value={theme} onChange={(e) => setTheme(e.target.value as (typeof THEMES)[number])}>
          {THEMES.map((id) => (
            <option key={id} value={id}>
              {t(`prefs.theme.${id}`)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("prefs.language")}
        <select value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
          {LOCALES.map((id) => (
            <option key={id} value={id}>
              {id === "en" ? "English" : "Português (BR)"}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
