import { useCallback, useState } from "react";

const KEY = "sotraview:recent-journeys";
const MAX_ENTRIES = 5;

export type RecentJourney = { from: string; to: string };

function read(): RecentJourney[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function write(list: RecentJourney[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

/** Historique (dernières recherches) distinct des favoris, mémorisé sur l'appareil. */
export function useRecentJourneys() {
  const [recent, setRecent] = useState<RecentJourney[]>(() => read());

  const record = useCallback((entry: RecentJourney) => {
    setRecent((prev) => {
      const withoutDup = prev.filter((j) => !(j.from === entry.from && j.to === entry.to));
      const next = [entry, ...withoutDup].slice(0, MAX_ENTRIES);
      write(next);
      return next;
    });
  }, []);

  const remove = useCallback((entry: RecentJourney) => {
    setRecent((prev) => {
      const next = prev.filter((j) => !(j.from === entry.from && j.to === entry.to));
      write(next);
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    setRecent([]);
    write([]);
  }, []);

  return { recent, record, remove, clear };
}
