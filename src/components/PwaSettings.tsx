import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { Check, CloudOff, Download, RefreshCw, Share } from "lucide-react";
import { Button } from "@/components/ui/button";
import { APP_BUILD } from "@/lib/buildInfo";
import { networkCachedAt, networkQueryOptions } from "@/lib/network";
import {
  buildOfflinePack,
  checkForNewBuild,
  formatBuild,
  readPackInfo,
  useInstall,
  type PackInfo,
} from "@/lib/pwa";

function PwaSection({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <h2 className="font-display text-base font-semibold">{title}</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
      <div className="mt-4">{children}</div>
    </section>
  );
}

const dateFr = (ms: number) => new Date(ms).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });

/** Installer SOTRAVIEW sur l'écran d'accueil du téléphone ou de l'ordinateur. */
export function InstallSection() {
  const { canPrompt, installed, ios, promptInstall } = useInstall();
  const [note, setNote] = useState<string | null>(null);

  return (
    <PwaSection
      title="Installer l'application"
      description="Ouvrez SOTRAVIEW comme une vraie application, directement depuis votre écran d'accueil."
    >
      {installed ? (
        <p className="flex items-center gap-2 text-sm font-medium text-primary">
          <Check className="size-4" />
          L'application est installée sur cet appareil.
        </p>
      ) : canPrompt ? (
        <Button
          type="button"
          onClick={async () => {
            const outcome = await promptInstall();
            setNote(outcome === "accepted" ? "Installation en cours…" : null);
          }}
        >
          <Download className="size-4" />
          Installer SOTRAVIEW
        </Button>
      ) : ios ? (
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Share className="mt-0.5 size-4 shrink-0" />
          <span>
            Dans Safari, touchez le bouton <strong>Partager</strong>, puis{" "}
            <strong>« Sur l'écran d'accueil »</strong>.
          </span>
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          Dans le menu de votre navigateur, choisissez <strong>« Installer l'application »</strong> ou{" "}
          <strong>« Ajouter à l'écran d'accueil »</strong>.
        </p>
      )}
      {note && <p className="mt-2 text-xs text-muted-foreground">{note}</p>}
    </PwaSection>
  );
}

/** Préparer l'appli pour l'utiliser sans connexion. */
export function OfflineSection() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [pack, setPack] = useState<PackInfo | null>(null);
  const [cachedAt, setCachedAt] = useState<number | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [swActive, setSwActive] = useState(true);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    setPack(readPackInfo());
    setCachedAt(networkCachedAt());
    setSwActive("serviceWorker" in navigator && Boolean(navigator.serviceWorker.controller));
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  const outdated = pack !== null && pack.build !== APP_BUILD;

  const prepare = async () => {
    setError(null);
    setStep("Préparation…");
    try {
      const info = await buildOfflinePack({
        refreshNetwork: () =>
          queryClient.invalidateQueries({ queryKey: networkQueryOptions.queryKey, refetchType: "all" }),
        preloadRoute: (path) => router.preloadRoute({ to: path as never }),
        onStep: setStep,
      });
      setPack(info);
      setCachedAt(networkCachedAt());
      if (!info.networkOk) {
        setError(
          "Les données des lignes n'ont pas pu être enregistrées (connexion ou espace de stockage insuffisant). Réessayez avec une meilleure connexion.",
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "La préparation a échoué. Réessayez avec une meilleure connexion.");
    } finally {
      setStep(null);
    }
  };

  return (
    <PwaSection
      title="Mode hors ligne"
      description="Gardez l'essentiel sur votre appareil pour l'utiliser même sans connexion."
    >
      <div className="grid gap-3 text-sm sm:grid-cols-2">
        <div className="rounded-xl bg-secondary/50 p-3">
          <p className="font-medium">Disponible sans connexion</p>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
            <li>Lignes, arrêts et horaires</li>
            <li>Recherche d'itinéraire</li>
            <li>Vos favoris et trajets récents</li>
            <li>Assistance vocale en mooré et dioula</li>
            <li>Fonds de carte déjà consultés</li>
          </ul>
        </div>
        <div className="rounded-xl bg-secondary/50 p-3">
          <p className="font-medium">Nécessite une connexion</p>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
            <li>Position en direct des bus équipés d'un boîtier GPS</li>
            <li>Envoi d'un signalement</li>
            <li>Fonds de carte jamais consultés</li>
          </ul>
        </div>
      </div>

      <p className="mt-3 text-xs text-muted-foreground">
        Données des lignes enregistrées : {cachedAt ? dateFr(cachedAt) : "pas encore"}.
        {pack && ` Préparation hors ligne : ${dateFr(pack.at)} (${pack.clips} extraits vocaux, ${pack.pages} pages).`}
      </p>
      {outdated && (
        <p className="mt-1 text-xs font-medium text-foreground">
          L'application a été mise à jour : relancez la préparation pour actualiser le mode hors ligne.
        </p>
      )}
      {!swActive && (
        <p className="mt-1 text-xs text-muted-foreground">
          Fermez puis rouvrez l'application une fois pour activer le mode hors ligne.
        </p>
      )}
      {error && <p className="mt-2 text-xs font-medium text-destructive">{error}</p>}

      <div className="mt-3">
        <Button type="button" variant="outline" size="sm" onClick={() => void prepare()} disabled={step !== null || !online}>
          <CloudOff className="size-4" />
          {step ?? (pack ? "Actualiser le mode hors ligne" : "Préparer le mode hors ligne")}
        </Button>
        {!online && <p className="mt-1.5 text-xs text-muted-foreground">Connexion nécessaire pour la préparation.</p>}
      </div>
    </PwaSection>
  );
}

/** Version installée et recherche manuelle d'une mise à jour. */
export function UpdateSection() {
  const [state, setState] = useState<"idle" | "checking" | "current" | "available" | "unknown">("idle");

  const check = async () => {
    setState("checking");
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      await reg?.update();
    } catch {
      /* ignoré */
    }
    setState(await checkForNewBuild());
  };

  return (
    <PwaSection title="Mises à jour" description="L'application vous propose automatiquement les nouvelles versions.">
      <p className="text-xs text-muted-foreground">Version installée : {formatBuild()}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="sm" onClick={() => void check()} disabled={state === "checking"}>
          <RefreshCw className={`size-4 ${state === "checking" ? "animate-spin" : ""}`} />
          Rechercher une mise à jour
        </Button>
        {state === "current" && <span className="text-xs font-medium text-primary">Vous avez la dernière version.</span>}
        {state === "available" && (
          <span className="text-xs font-medium text-primary">
            Nouvelle version disponible : suivez le message en bas de l'écran.
          </span>
        )}
        {state === "unknown" && (
          <span className="text-xs text-muted-foreground">Impossible de vérifier (connexion indisponible ?).</span>
        )}
      </div>
    </PwaSection>
  );
}
