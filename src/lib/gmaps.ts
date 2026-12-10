export type LatLng = { lat: number; lng: number };

/**
 * Lien universel Google Maps : ouvre l'application mobile si elle est installée,
 * sinon le site web. Aucune clé API n'est nécessaire.
 *
 * `mode` force un moyen de déplacement (ex. "walking" pour un vrai tronçon de
 * marche calculé par le planificateur, toujours court). Laissé vide pour un
 * arrêt quelconque -- potentiellement loin du client, qui peut tout aussi
 * bien s'y rendre en moto ou en voiture -- Google Maps choisit alors lui-même
 * le mode le plus pertinent.
 */
export function directionsUrl(
  destination: LatLng,
  origin?: LatLng | null,
  mode?: "walking",
): string {
  const params = new URLSearchParams({
    api: "1",
    destination: `${destination.lat},${destination.lng}`,
  });
  if (mode) params.set("travelmode", mode);
  if (origin) params.set("origin", `${origin.lat},${origin.lng}`);
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/** @deprecated utiliser directionsUrl(destination, origin, "walking") */
export function walkingDirectionsUrl(destination: LatLng, origin?: LatLng | null): string {
  return directionsUrl(destination, origin, "walking");
}
