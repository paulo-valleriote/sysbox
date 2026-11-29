import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { pickLocale, translate, type Locale, type MessageKey } from "./i18n";
import { applyTheme, parseTheme, type ThemePreference } from "./model/theme";

const LOCALE_KEY = "sysbox.locale";
const THEME_KEY = "sysbox.theme";

/** Storage can be missing or throw (private windows, blocked site data); preferences are a convenience. */
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // not remembered; the choice still applies for this visit
  }
}

type Prefs = {
  locale: Locale;
  setLocale(locale: Locale): void;
  theme: ThemePreference;
  setTheme(theme: ThemePreference): void;
  t(key: MessageKey, params?: Record<string, string | number>): string;
};

const PrefsContext = createContext<Prefs | null>(null);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => pickLocale(read(LOCALE_KEY), navigator.languages));
  const [theme, setThemeState] = useState<ThemePreference>(() => parseTheme(read(THEME_KEY)));

  useEffect(() => applyTheme(theme, document.documentElement), [theme]);
  useEffect(() => void (document.documentElement.lang = locale), [locale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    write(LOCALE_KEY, next);
  }, []);
  const setTheme = useCallback((next: ThemePreference) => {
    setThemeState(next);
    write(THEME_KEY, next);
  }, []);

  const value = useMemo<Prefs>(
    () => ({ locale, setLocale, theme, setTheme, t: (key, params) => translate(locale, key, params) }),
    [locale, setLocale, theme, setTheme],
  );
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): Prefs {
  const prefs = useContext(PrefsContext);
  if (prefs === null) throw new Error("usePrefs needs a PrefsProvider");
  return prefs;
}
