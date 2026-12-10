import { useEffect, useState } from "react";
import { OUAGA_CENTER } from "@/lib/network";

type RainState = { raining: boolean; soonRaining: boolean } | null;

let cache: { at: number; value: RainState } | null = null;
const CACHE_MS = 10 * 60 * 1000;

/**
 * Avertit si de la pluie tombe actuellement ou est prévue dans l'heure sur
 * Ouagadougou (utile pour les portions de trajet à pied). API Open-Meteo,
 * gratuite, sans clé. Best-effort : renvoie `null` si indisponible plutôt
 * que de bloquer l'affichage du trajet.
 */
export function useRainWarning(): RainState {
  const [state, setState] = useState<RainState>(cache?.value ?? null);

  useEffect(() => {
    if (cache && Date.now() - cache.at < CACHE_MS) {
      setState(cache.value);
      return;
    }
    let cancelled = false;
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${OUAGA_CENTER.lat}&longitude=${OUAGA_CENTER.lng}` +
      `&current=precipitation&hourly=precipitation_probability&forecast_hours=2&timezone=auto`;
    fetch(url)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => {
        if (cancelled) return;
        const currentPrecip = Number(data?.current?.precipitation ?? 0);
        const nextHourProb = Number(data?.hourly?.precipitation_probability?.[1] ?? 0);
        const value: RainState = {
          raining: currentPrecip > 0,
          soonRaining: nextHourProb >= 50,
        };
        cache = { at: Date.now(), value };
        setState(value);
      })
      .catch(() => {
        if (!cancelled) setState(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
