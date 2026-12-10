import { useCallback, useEffect, useState } from "react";

const HOME_KEY = "sotraview:home-stop";
const WORK_KEY = "sotraview:work-stop";

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value) window.localStorage.setItem(key, value);
    else window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

/**
 * Raccourcis "Domicile" / "Travail" affichés sur la page d'accueil : un
 * arrêt par emplacement, mémorisé sur cet appareil (comme les favoris).
 */
export function useQuickPlaces() {
  const [home, setHomeState] = useState<string | null>(null);
  const [work, setWorkState] = useState<string | null>(null);

  useEffect(() => {
    setHomeState(read(HOME_KEY));
    setWorkState(read(WORK_KEY));
  }, []);

  const setHome = useCallback((code: string) => {
    write(HOME_KEY, code);
    setHomeState(code);
  }, []);

  const setWork = useCallback((code: string) => {
    write(WORK_KEY, code);
    setWorkState(code);
  }, []);

  return { home, work, setHome, setWork };
}
