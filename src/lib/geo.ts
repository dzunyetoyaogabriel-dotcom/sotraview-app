/**
 * Géométrie du tracé d'une ligne : placer un point GPS réel sur le tracé.
 *
 * Fonctions pures (aucune dépendance) pour pouvoir les tester facilement.
 * shape = liste de [lat, lng] ; cums = distance cumulée en km à chaque point.
 */

export type LatLngTuple = [number, number];

/** Au-delà de cette distance au tracé, un bus est considéré « hors tracé » (km). */
export const OFF_ROUTE_KM = 0.25;

const KM_PER_DEG_LAT = 110.574;
const KM_PER_DEG_LNG_EQUATOR = 111.32;
const rad = (d: number) => (d * Math.PI) / 180;

/**
 * Projette un point sur le tracé (vraie projection sur le segment le plus proche,
 * pas seulement sur le sommet le plus proche).
 *
 * Retourne la distance parcourue depuis le départ de la ligne (alongKm) et la
 * distance entre le point GPS et le tracé (distKm).
 */
export function projectOnShape(
  shape: LatLngTuple[],
  cums: number[],
  p: { lat: number; lng: number },
): { alongKm: number; distKm: number } {
  if (shape.length === 0) return { alongKm: 0, distKm: Infinity };
  let bestDist = Infinity;
  let bestAlong = 0;

  if (shape.length === 1) {
    const a = shape[0]!;
    const dx = (p.lng - a[1]) * KM_PER_DEG_LNG_EQUATOR * Math.cos(rad(a[0]));
    const dy = (p.lat - a[0]) * KM_PER_DEG_LAT;
    return { alongKm: 0, distKm: Math.hypot(dx, dy) };
  }

  for (let i = 1; i < shape.length; i++) {
    const a = shape[i - 1]!;
    const b = shape[i]!;
    // Repère local en km, centré sur le début du segment.
    const kx = KM_PER_DEG_LNG_EQUATOR * Math.cos(rad(a[0]));
    const bx = (b[1] - a[1]) * kx;
    const by = (b[0] - a[0]) * KM_PER_DEG_LAT;
    const px = (p.lng - a[1]) * kx;
    const py = (p.lat - a[0]) * KM_PER_DEG_LAT;
    const len2 = bx * bx + by * by;
    const t = len2 > 0 ? Math.min(1, Math.max(0, (px * bx + py * by) / len2)) : 0;
    const d = Math.hypot(px - t * bx, py - t * by);
    if (d < bestDist) {
      bestDist = d;
      const start = cums[i - 1] ?? 0;
      const end = cums[i] ?? start;
      bestAlong = start + t * (end - start);
    }
  }
  return { alongKm: bestAlong, distKm: bestDist };
}
