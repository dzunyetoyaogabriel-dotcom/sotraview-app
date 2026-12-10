import { useCallback, useEffect, useState } from "react";

// Favoris (arrêts et lignes du quotidien) -- stockés uniquement dans le
// navigateur de la personne (localStorage), sans compte ni serveur. Un choix
// volontaire : la plupart des usagers ont 1-2 arrêts habituels, pas besoin
// de compte pour ça, et ça marche même hors ligne.

const STOPS_KEY = "sotraview:favorite-stops";
const LINES_KEY = "sotraview:favorite-lines";

function readList(key: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function writeList(key: string, list: string[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // stockage indisponible (navigation privée, quota plein...) -- on continue
    // sans bloquer l'usager, le favori ne sera juste pas retenu.
  }
}

/**
 * Favoris d'arrêts et de lignes. `hydrated` passe à true une fois la lecture
 * de localStorage faite côté client -- utile pour éviter d'afficher une
 * section "Mes favoris" vide une fraction de seconde pendant le rendu serveur.
 */
export function useFavorites() {
  const [stops, setStops] = useState<string[]>([]);
  const [lines, setLines] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setStops(readList(STOPS_KEY));
    setLines(readList(LINES_KEY));
    setHydrated(true);
  }, []);

  const toggleStop = useCallback((code: string) => {
    setStops((prev) => {
      const next = prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code];
      writeList(STOPS_KEY, next);
      return next;
    });
  }, []);

  const toggleLine = useCallback((code: string) => {
    setLines((prev) => {
      const next = prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code];
      writeList(LINES_KEY, next);
      return next;
    });
  }, []);

  /** Retire tous les arrêts et lignes favoris (ex. depuis les Paramètres). */
  const clearAll = useCallback(() => {
    writeList(STOPS_KEY, []);
    writeList(LINES_KEY, []);
    setStops([]);
    setLines([]);
  }, []);

  return {
    favoriteStops: stops,
    favoriteLines: lines,
    isStopFavorite: (code: string) => stops.includes(code),
    isLineFavorite: (code: string) => lines.includes(code),
    toggleStop,
    toggleLine,
    clearAll,
    hydrated,
  };
}
