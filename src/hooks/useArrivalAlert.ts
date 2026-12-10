import { useEffect, useRef, useState } from "react";

const THRESHOLD_MIN = 3;

type Permission = NotificationPermission | "unsupported";

function currentPermission(): Permission {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}

/**
 * Notification locale (navigateur) quand un bus surveillé approche.
 *
 * Fonctionne tant que cet onglet SOTRAVIEW reste ouvert (ou en arrière-plan) --
 * ce n'est pas une notification push serveur, donc rien n'arrive si l'appli
 * est complètement fermée. `minutes` doit être le temps d'attente en direct,
 * mis à jour régulièrement par l'appelant (ex. toutes les 15 s).
 */
export function useArrivalAlert(minutes: number | null | undefined, label: string) {
  const [watching, setWatching] = useState(false);
  const [permission, setPermission] = useState<Permission>(() => currentPermission());
  const firedRef = useRef(false);

  useEffect(() => {
    if (!watching || firedRef.current || minutes == null) return;
    if (minutes <= THRESHOLD_MIN) {
      firedRef.current = true;
      setWatching(false);
      try {
        new Notification("Bus bientôt à l'arrêt", {
          body: `${label} — environ ${Math.max(0, Math.round(minutes))} min`,
          icon: "/icon-192.png",
          tag: `sotraview-${label}`,
        });
      } catch {
        /* Notification indisponible (ex. contexte non sécurisé) : on ignore. */
      }
    }
  }, [minutes, watching, label]);

  const enable = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    let perm = Notification.permission;
    if (perm === "default") {
      perm = await Notification.requestPermission();
    }
    setPermission(perm);
    if (perm === "granted") {
      firedRef.current = false;
      setWatching(true);
    }
  };

  const disable = () => setWatching(false);

  return { watching, permission, enable, disable };
}
