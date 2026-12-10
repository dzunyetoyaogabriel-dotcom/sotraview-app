import { Navigation } from "lucide-react";
import { directionsUrl, type LatLng } from "@/lib/gmaps";

/**
 * Ouvre un itinéraire Google Maps vers un arrêt.
 * L'origine est la position de l'utilisateur si elle est connue.
 *
 * `mode="walking"` force un itinéraire piéton -- à réserver aux tronçons de
 * marche réellement courts calculés par le planificateur. Sans `mode`,
 * l'arrêt peut être plus éloigné (le client peut s'y rendre en moto, en
 * voiture...) donc on laisse Google Maps proposer le trajet le plus adapté.
 */
export function WalkToStopLink({
  stop,
  origin,
  label,
  mode,
  className = "",
}: {
  stop: LatLng & { name?: string };
  origin?: LatLng | null | undefined;
  label?: string | undefined;
  mode?: "walking";
  className?: string;
}) {
  return (
    <a
      href={directionsUrl(stop, origin, mode)}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => e.stopPropagation()}
      className={`inline-flex items-center gap-1 rounded-md text-xs font-medium text-primary underline-offset-2 hover:underline ${className}`}
    >
      <Navigation className="size-3.5" />
      {label ?? (mode === "walking" ? "Y aller à pied (Google Maps)" : "Itinéraire (Google Maps)")}
    </a>
  );
}
