import { queryOptions } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";

export type Stop = {
  code: string;
  name: string;
  district: string;
  lat: number;
  lng: number;
};

export type BusLine = {
  code: string;
  ref: string | null;
  name: string;
  headsign: string | null;
  color: string;
  headway_min: number;
  first_departure: string;
  last_departure: string;
  fare_fcfa: number;
  length_km: number | null;
  shape: [number, number][] | null;
};

export type LineStop = {
  line_code: string;
  stop_code: string;
  position: number;
  minutes_from_start: number;
  along_km: number | null;
};

export type Network = {
  stops: Stop[];
  lines: BusLine[];
  lineStops: LineStop[];
  stopByCode: Record<string, Stop>;
  lineByCode: Record<string, BusLine>;
  stopsByLine: Record<string, LineStop[]>;
  linesByStop: Record<string, string[]>;
};

const CACHE_KEY = "sotraview:network-cache";
const CACHE_AT_KEY = "sotraview:network-cache-at";

function readNetworkCache(): Network | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as Network) : null;
  } catch {
    return null;
  }
}

function writeNetworkCache(network: Network) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(network));
    window.localStorage.setItem(CACHE_AT_KEY, String(Date.now()));
  } catch {
    // Cache best-effort (ex. quota dépassé) : tant pis, on continue sans.
  }
}

/** Horodatage (ms) de la dernière fois où le réseau a été récupéré avec succès. */
export function networkCachedAt(): number | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(CACHE_AT_KEY);
  return raw ? Number(raw) : null;
}

let usedFallbackCache = false;
const fallbackListeners = new Set<() => void>();

function setUsedFallback(value: boolean) {
  if (usedFallbackCache === value) return;
  usedFallbackCache = value;
  fallbackListeners.forEach((l) => l());
}

/** Pour useSyncExternalStore : true si les dernières données viennent du cache local suite à un échec réseau. */
export function subscribeNetworkFallback(cb: () => void) {
  fallbackListeners.add(cb);
  return () => fallbackListeners.delete(cb);
}
export function getNetworkFallbackSnapshot() {
  return usedFallbackCache;
}

async function fetchNetwork(): Promise<Network> {
  try {
    const [stopsRes, linesRes, lineStopsRes] = await Promise.all([
      supabase.from("stops").select("code,name,district,lat,lng").order("name"),
      supabase.from("bus_lines").select("*").order("code"),
      supabase.from("line_stops").select("line_code,stop_code,position,minutes_from_start,along_km"),
    ]);

    if (stopsRes.error) throw stopsRes.error;
    if (linesRes.error) throw linesRes.error;
    if (lineStopsRes.error) throw lineStopsRes.error;

    const stops = (stopsRes.data ?? []) as Stop[];
    const lines = (linesRes.data ?? []) as unknown as BusLine[];
    const lineStops = (lineStopsRes.data ?? []) as unknown as LineStop[];

    const stopByCode: Record<string, Stop> = {};
    stops.forEach((s) => (stopByCode[s.code] = s));

    const lineByCode: Record<string, BusLine> = {};
    lines.forEach((l) => (lineByCode[l.code] = l));

    const stopsByLine: Record<string, LineStop[]> = {};
    const linesByStop: Record<string, string[]> = {};
    lineStops.forEach((ls) => {
      (stopsByLine[ls.line_code] ??= []).push(ls);
      const arr = (linesByStop[ls.stop_code] ??= []);
      if (!arr.includes(ls.line_code)) arr.push(ls.line_code);
    });
    Object.values(stopsByLine).forEach((arr) => arr.sort((a, b) => a.position - b.position));

    const network: Network = { stops, lines, lineStops, stopByCode, lineByCode, stopsByLine, linesByStop };
    writeNetworkCache(network);
    setUsedFallback(false);
    return network;
  } catch (err) {
    // Hors-ligne ou requête en échec : on retombe sur la dernière copie connue
    // plutôt que de casser toute l'appli.
    const cached = readNetworkCache();
    if (cached) {
      setUsedFallback(true);
      return cached;
    }
    throw err;
  }
}

export const networkQueryOptions = queryOptions({
  queryKey: ["sotraco-network"],
  queryFn: fetchNetwork,
  staleTime: 5 * 60 * 1000,
  initialData: () => readNetworkCache() ?? undefined,
  initialDataUpdatedAt: () => networkCachedAt() ?? undefined,
});

/** true si l'appli affiche actuellement une copie locale des données (échec réseau récent). */
export function useIsOfflineData() {
  return useSyncExternalStore(subscribeNetworkFallback, getNetworkFallbackSnapshot, () => false);
}

export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.sin(dLng / 2) ** 2 * Math.cos(la1) * Math.cos(la2);
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function walkMinutes(km: number) {
  return Math.max(1, Math.round((km / 4.8) * 60));
}

export const OUAGA_CENTER = { lat: 12.3686, lng: -1.5275 };
