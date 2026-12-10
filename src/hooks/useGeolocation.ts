import { useCallback, useEffect, useRef, useState } from "react";

export type GeoStatus = "idle" | "locating" | "ok" | "error";

export type GeoErrorKind =
  "unsupported" | "insecure" | "denied" | "unavailable" | "timeout" | "unknown";

export type GeoPoint = { lat: number; lng: number; accuracy: number };

const STORAGE_KEY = "sotraview-geo-enabled";
const POSITION_KEY = "sotraview-geo-position";

const MESSAGES: Record<GeoErrorKind, string> = {
  unsupported: "Votre navigateur ne propose pas la géolocalisation.",
  insecure:
    "La géolocalisation exige une connexion sécurisée (https). Ouvrez l'application dans un onglet https.",
  denied:
    "Autorisation refusée. Autorisez la localisation pour ce site (icône cadenas dans la barre d'adresse), puis réessayez.",
  unavailable:
    "Position introuvable pour le moment. Activez le GPS / la localisation de l'appareil et réessayez.",
  timeout: "La localisation a pris trop de temps. Réessayez, de préférence près d'une fenêtre.",
  unknown: "Localisation impossible pour le moment.",
};

function isEmbedded() {
  try {
    return typeof window !== "undefined" && window.self !== window.top;
  } catch {
    return true;
  }
}

function haversineMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.sin(dLng / 2) ** 2 * Math.cos(la1) * Math.cos(la2);
  return 2 * R * Math.asin(Math.sqrt(h));
}

function readSavedPosition(): GeoPoint | null {
  try {
    const raw = localStorage.getItem(POSITION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GeoPoint;
    if (typeof parsed.lat === "number" && typeof parsed.lng === "number") return parsed;
  } catch {
    /* ignore */
  }
  return null;
}

export function useGeolocation() {
  const [status, setStatus] = useState<GeoStatus>("idle");
  const [position, setPosition] = useState<GeoPoint | null>(() =>
    typeof window === "undefined" ? null : readSavedPosition(),
  );
  const [errorKind, setErrorKind] = useState<GeoErrorKind | null>(null);
  const [permission, setPermission] = useState<PermissionState | null>(null);
  const [watching, setWatching] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const enabledRef = useRef(
    typeof window !== "undefined" && localStorage.getItem(STORAGE_KEY) === "1",
  );

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.permissions?.query) return;
    let active = true;
    navigator.permissions
      .query({ name: "geolocation" as PermissionName })
      .then((res) => {
        if (!active) return;
        setPermission(res.state);
        res.onchange = () => setPermission(res.state);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const fail = useCallback((kind: GeoErrorKind) => {
    setErrorKind(kind);
    setStatus((s) => (s === "ok" ? s : "error"));
  }, []);

  const handleError = useCallback(
    (err: GeolocationPositionError) => {
      if (err.code === err.PERMISSION_DENIED) fail("denied");
      else if (err.code === err.POSITION_UNAVAILABLE) fail("unavailable");
      else if (err.code === err.TIMEOUT) fail("timeout");
      else fail("unknown");
    },
    [fail],
  );

  const accept = useCallback((pos: GeolocationPosition) => {
    const point = {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy: pos.coords.accuracy,
    };
    // En mode suivi continu, une lecture ponctuelle moins precise (signal
    // brievement degrade) ne doit pas remplacer une meilleure position deja
    // obtenue -- sauf si l'appareil a visiblement bouge (>50m), auquel cas
    // la fraicheur prime sur la precision.
    setPosition((prev) => {
      if (prev && point.accuracy > prev.accuracy && haversineMeters(prev, point) < 50) {
        return prev;
      }
      return point;
    });
    setErrorKind(null);
    setStatus("ok");
    try {
      localStorage.setItem(POSITION_KEY, JSON.stringify(point));
    } catch {
      /* ignore */
    }
  }, []);

  const startWatch = useCallback(() => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) return;
    if (watchIdRef.current !== null) return;
    const id = navigator.geolocation.watchPosition(accept, handleError, {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 20000,
    });
    watchIdRef.current = id;
    setWatching(true);
  }, [accept, handleError]);

  // Réactivation automatique : si l'utilisateur avait déjà activé la localisation,
  // on relance le suivi dès le montage (retour sur l'onglet, changement de page).
  useEffect(() => {
    if (!enabledRef.current) return;
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) return;
    if (typeof window !== "undefined" && window.isSecureContext === false) return;
    setStatus((s) => (s === "ok" ? s : "locating"));
    startWatch();
  }, [startWatch]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && typeof navigator !== "undefined") {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  /** À appeler depuis un clic utilisateur. Active la localisation persistante. */
  const locate = useCallback(() => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      fail("unsupported");
      return;
    }
    if (typeof window !== "undefined" && window.isSecureContext === false) {
      fail("insecure");
      return;
    }
    setStatus("locating");
    setErrorKind(null);
    enabledRef.current = true;
    try {
      localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      /* ignore */
    }
    navigator.geolocation.getCurrentPosition(accept, handleError, {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 30000,
    });
    startWatch();
  }, [accept, handleError, fail, startWatch]);

  /** Désactive la localisation automatique (l'utilisateur choisira son arrêt à la main). */
  const disable = useCallback(() => {
    enabledRef.current = false;
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(POSITION_KEY);
    } catch {
      /* ignore */
    }
    if (watchIdRef.current !== null && typeof navigator !== "undefined") {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setWatching(false);
    setPosition(null);
    setStatus("idle");
    setErrorKind(null);
  }, []);

  const message = errorKind ? MESSAGES[errorKind] : null;

  return {
    status,
    position,
    errorKind,
    message,
    permission,
    embedded: isEmbedded(),
    watching,
    locate,
    disable,
    startWatch,
  };
}
