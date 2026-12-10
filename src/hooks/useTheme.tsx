import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type Theme = "light" | "dark" | "system";

const STORAGE_KEY = "sotraview:theme";

type ThemeContextValue = {
  /** Préférence choisie par la personne ("system" = suit l'appareil). */
  theme: Theme;
  /** Thème réellement appliqué à l'écran (résout "system"). */
  resolvedTheme: "light" | "dark";
  setTheme: (theme: Theme) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStoredTheme(): Theme {
  if (typeof window === "undefined") return "system";
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === "light" || raw === "dark" || raw === "system") return raw;
  } catch {
    /* ignore */
  }
  return "system";
}

function applyThemeClass(isDark: boolean) {
  document.documentElement.classList.toggle("dark", isDark);
}

/**
 * Fournit le thème (clair / sombre / système) à toute l'appli et applique la
 * classe `.dark` sur `<html>` en conséquence. Persisté dans localStorage --
 * voir aussi le script anti-flash dans `__root.tsx` qui applique la classe
 * avant même l'hydratation React.
 *
 * Le choix "système" est volontairement toujours résolu en clair : SOTRAVIEW
 * ne suit pas le mode sombre du système d'exploitation, seul un choix
 * explicite de "Sombre" active le thème sombre.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => readStoredTheme());
  const resolvedTheme: "light" | "dark" = theme === "dark" ? "dark" : "light";

  useEffect(() => {
    applyThemeClass(resolvedTheme === "dark");
  }, [resolvedTheme]);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme }}>{children}</ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme doit être utilisé à l'intérieur de <ThemeProvider>.");
  return ctx;
}
