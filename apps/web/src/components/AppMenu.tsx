import { LOCALES, type Locale } from "../i18n";
import { THEMES } from "../model/theme";
import { usePrefs } from "../prefs";

export type View = "home" | "playground" | "scenario" | "create";

/** The four node silhouettes (gate, cylinder, pill, rounded box), one of them filling like a load meter. */
function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 32 32" width="28" height="28" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M8 2.9H12.5Q14.1 2.9 14.1 4.5V11.5Q14.1 13.1 12.5 13.1H8A5.1 5.1 0 0 1 8 2.9Z" />
      <path d="M18 5.5V11.5A6 2.4 0 0 0 30 11.5V5.5" />
      <ellipse cx="24" cy="5.5" rx="6" ry="2.4" />
      <rect x="2" y="19.5" width="12" height="8" rx="4" />
      <rect x="18.9" y="18.9" width="10.2" height="10.2" rx="2.4" />
      <path d="M19 24.5H29V26.5Q29 29 26.5 29H21.5Q19 29 19 26.5Z" fill="currentColor" fillOpacity="0.3" stroke="none" />
    </svg>
  );
}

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
      <div className="brand">
        <BrandMark />
        <span>Sysbox</span>
      </div>
      <div className="view-tabs">
        {tabs.map(({ id, label }) => (
          <button key={id} type="button" title={label} aria-current={view === id ? "page" : undefined} onClick={() => onView(id)}>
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
