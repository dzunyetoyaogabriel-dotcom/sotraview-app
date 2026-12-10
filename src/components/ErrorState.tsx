import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Affiché quand la requête réseau (données SOTRACO) échoue -- panne
 * temporaire du service, coupure internet, etc. Toujours accompagné d'un
 * bouton pour retenter, plutôt que de laisser un écran vide ou un
 * "Chargement…" qui ne se termine jamais.
 */
export function ErrorState({
  message = "Impossible de charger les données du réseau SOTRACO.",
  onRetry,
}: {
  message?: string;
  onRetry: () => void;
}) {
  return (
    <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center">
      <AlertTriangle className="size-6 text-destructive" />
      <p className="text-sm text-foreground">{message}</p>
      <p className="text-xs text-muted-foreground">
        Vérifiez votre connexion internet, puis réessayez.
      </p>
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        Réessayer
      </Button>
    </div>
  );
}
