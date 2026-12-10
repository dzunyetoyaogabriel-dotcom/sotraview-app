import { AlertTriangle, ExternalLink, LocateFixed, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { useGeolocation } from "@/hooks/useGeolocation";

type Geo = ReturnType<typeof useGeolocation>;

export function LocationPrompt({ geo, compact = false }: { geo: Geo; compact?: boolean }) {
  const { status, position, message, errorKind, embedded, locate } = geo;

  return (
    <div className={compact ? "space-y-2" : "space-y-3"}>
      <Button
        type="button"
        variant={status === "ok" ? "outline" : "default"}
        size={compact ? "sm" : "default"}
        onClick={locate}
        disabled={status === "locating"}
        className="gap-1.5"
      >
        {status === "locating" ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <LocateFixed className="size-4" />
        )}
        {status === "locating"
          ? "Localisation…"
          : status === "ok"
            ? "Actualiser ma position"
            : "Me localiser"}
      </Button>

      {status === "ok" && position && (
        <p className="text-xs text-muted-foreground">
          Position obtenue · précision ± {Math.round(position.accuracy)} m
        </p>
      )}

      {status === "error" && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs text-foreground">
          <p className="flex items-start gap-2 font-medium">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
            {message}
          </p>
          {embedded && (errorKind === "denied" || errorKind === "unavailable") && (
            <p className="mt-2 pl-6 text-muted-foreground">
              L'application est affichée dans un cadre intégré qui bloque souvent la localisation.
              Ouvrez-la dans un onglet complet puis réessayez.
            </p>
          )}
          {embedded && (
            <a
              href={typeof window !== "undefined" ? window.location.href : "#"}
              target="_blank"
              rel="noreferrer"
              className="mt-2 ml-6 inline-flex items-center gap-1 font-medium text-primary underline underline-offset-4"
            >
              <ExternalLink className="size-3.5" /> Ouvrir dans un nouvel onglet
            </a>
          )}
          <p className="mt-2 pl-6 text-muted-foreground">
            Vous pouvez aussi choisir votre arrêt de départ manuellement ci-dessus.
          </p>
        </div>
      )}
    </div>
  );
}
