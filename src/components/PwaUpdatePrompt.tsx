import { useCallback, useEffect, useRef, useState } from "react";
import { checkForNewBuild, runPostUpdateMaintenance, UPDATE_EVENT } from "@/lib/pwa";

const CHECK_EVERY_MS = 10 * 60 * 1000; // vérification périodique
const FIRST_CHECK_MS = 15 * 1000; // premier contrôle peu après l'ouverture
const SNOOZE_MS = 60 * 60 * 1000; // « Plus tard » : on redemande dans une heure
const AUTO_WITHIN_MS = 45 * 1000; // appli ouverte depuis moins de 45 s : mise à jour sans demander
const AUTO_KEY = "sotraview:auto-update-at"; // garde-fou : au plus un rechargement automatique par minute

/**
 * Enregistre le service worker (public/sw.js) et propose la mise à jour de
 * l'appli quand une nouvelle version est en ligne -- uniquement avec l'accord de
 * la personne : rien ne se recharge tout seul au milieu d'une consultation.
 *
 * Mise à jour automatique, sans jamais couper une consultation :
 *   - si l'appli vient juste de s'ouvrir (moins de 45 s), on met à jour tout de suite ;
 *   - sinon le bandeau propose, et la mise à jour se fait toute seule dès que la
 *     personne quitte l'appli (changement d'application, écran verrouillé).
 *
 * Deux signaux déclenchent le bandeau :
 *   1. un nouveau service worker est prêt (le fichier sw.js a changé) ;
 *   2. la version publiée (/api/version) diffère de celle installée.
 * Les contrôles ont lieu à l'ouverture, au retour sur l'appli, au retour de la
 * connexion, et toutes les 10 minutes.
 *
 * Rendu une seule fois, tout en haut de l'arbre (voir __root.tsx).
 */
export function PwaUpdatePrompt() {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [buildChanged, setBuildChanged] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);

  const check = useCallback(async () => {
    try {
      await registrationRef.current?.update();
    } catch {
      /* hors ligne : on réessaiera */
    }
    await checkForNewBuild(); // prévient ce composant via UPDATE_EVENT si besoin
  }, []);

  // Nettoyage en arrière-plan juste après une mise à jour.
  useEffect(() => {
    void runPostUpdateMaintenance();
  }, []);

  // Service worker : enregistrement et détection d'une version en attente.
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    if (window.isSecureContext === false) return; // https requis (comme la géolocalisation)

    let cancelled = false;
    // Sans contrôleur au départ, c'est la toute première installation : pas de rechargement.
    const hadController = Boolean(navigator.serviceWorker.controller);

    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then((registration) => {
        if (cancelled) return;
        registrationRef.current = registration;

        if (registration.waiting && navigator.serviceWorker.controller) setWaitingWorker(registration.waiting);

        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              setWaitingWorker(installing);
              setDismissed(false);
            }
          });
        });
      })
      .catch(() => {
        /* l'appli fonctionne sans service worker */
      });

    let refreshing = false;
    const onControllerChange = () => {
      if (!hadController || refreshing) return;
      refreshing = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, []);

  // Contrôles périodiques de la version publiée.
  useEffect(() => {
    const run = () => {
      if (document.visibilityState === "visible" && navigator.onLine) void check();
    };
    const first = window.setTimeout(run, FIRST_CHECK_MS);
    const timer = window.setInterval(run, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", run);
    window.addEventListener("online", run);
    const onUpdate = () => {
      setBuildChanged(true);
      setDismissed(false);
    };
    window.addEventListener(UPDATE_EVENT, onUpdate);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", run);
      window.removeEventListener("online", run);
      window.removeEventListener(UPDATE_EVENT, onUpdate);
    };
  }, [check]);

  const apply = async () => {
    setBusy(true);
    if (waitingWorker) {
      // Le rechargement suit automatiquement (événement controllerchange).
      waitingWorker.postMessage({ type: "SKIP_WAITING" });
      window.setTimeout(() => window.location.reload(), 4000); // filet de sécurité
      return;
    }
    // Nouvelle version publiée sans nouveau service worker : un rechargement suffit.
    try {
      await registrationRef.current?.update();
    } catch {
      /* ignoré */
    }
    window.location.reload();
  };

  const later = () => {
    setDismissed(true);
    window.setTimeout(() => setDismissed(false), SNOOZE_MS);
  };

  // Mise à jour automatique (voir plus haut).
  const openedAt = useRef(Date.now());
  const applyRef = useRef(apply);
  applyRef.current = apply;
  const pending = Boolean(waitingWorker || buildChanged);
  useEffect(() => {
    if (!pending) return;
    const auto = () => {
      try {
        const last = Number(window.sessionStorage.getItem(AUTO_KEY) || 0);
        if (Date.now() - last < 60_000) return; // pas de boucle de rechargements
        window.sessionStorage.setItem(AUTO_KEY, String(Date.now()));
      } catch {
        /* stockage indisponible : on continue */
      }
      void applyRef.current();
    };
    if (Date.now() - openedAt.current < AUTO_WITHIN_MS) {
      auto();
      return;
    }
    const onHidden = () => {
      if (document.visibilityState === "hidden") auto();
    };
    document.addEventListener("visibilitychange", onHidden);
    return () => document.removeEventListener("visibilitychange", onHidden);
  }, [pending]);

  if (!pending || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 bottom-3 z-[2000] mx-auto max-w-sm rounded-xl border border-border bg-card px-4 py-3 text-sm shadow-lg"
    >
      <p className="font-semibold text-foreground">Nouvelle version disponible</p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Vos favoris et réglages sont conservés. Elle s\u2019installera aussi toute seule quand vous quitterez l\u2019appli.
      </p>
      <div className="mt-3 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={later}
          disabled={busy}
          className="rounded-lg px-3 py-1.5 font-medium text-muted-foreground hover:bg-secondary disabled:opacity-50"
        >
          Plus tard
        </button>
        <button
          type="button"
          onClick={() => void apply()}
          disabled={busy}
          className="rounded-lg bg-primary px-3 py-1.5 font-semibold text-primary-foreground disabled:opacity-60"
        >
          {busy ? "Mise à jour…" : "Mettre à jour"}
        </button>
      </div>
    </div>
  );
}
