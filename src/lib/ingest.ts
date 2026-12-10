/**
 * Lecture "tolérante" d'une position envoyée par un traceur.
 *
 * Accepte plusieurs façons d'envoyer la même information, pour que
 * n'importe quel boîtier fonctionne sans code spécifique :
 *  - notre format JSON : {device_id, token, lat, lng, speed_kmh, heading, timestamp}
 *  - le format "OsmAnd" (application Traccar Client, serveur Traccar qui
 *    retransmet) : ?id=..&lat=..&lon=..&speed=..(nœuds)&bearing=..&timestamp=..
 *  - le jeton peut être dans le corps, dans l'URL (?token=...) ou dans
 *    l'en-tête Authorization: Bearer <jeton>.
 */

export type IngestInput = {
  deviceId: string;
  token: string;
  lat: number;
  lng: number;
  speedKmh: number | null;
  heading: number | null;
  recordedAt: string | null; // ISO 8601
};

export type IngestParse = { ok: true; value: IngestInput } | { ok: false; error: string };

const KNOTS_TO_KMH = 1.852;

function pick(src: Record<string, unknown>, keys: string[]): unknown {
  for (const k of keys) {
    const v = src[k];
    if (v !== undefined && v !== null && v !== "") return v;
  }
  return undefined;
}

function num(v: unknown): number | null {
  if (v === undefined || v === null || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/** Secondes Unix, millisecondes Unix ou date ISO -> ISO (null si illisible). */
export function parseTimestamp(v: unknown): string | null {
  if (v === undefined || v === null || v === "") return null;
  const asNumber = typeof v === "number" ? v : /^\d+(\.\d+)?$/.test(String(v)) ? Number(v) : null;
  const date = asNumber !== null ? new Date(asNumber < 1e11 ? asNumber * 1000 : asNumber) : new Date(String(v));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function parseIngest(
  source: Record<string, unknown>,
  bearerToken?: string | null,
): IngestParse {
  const src: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(source)) src[k.toLowerCase()] = v;

  let deviceId = String(pick(src, ["device_id", "deviceid", "id"]) ?? "").trim();
  let token = String(pick(src, ["token", "key"]) ?? bearerToken ?? "").trim();

  // Secours pour les applis qui n'autorisent qu'un seul champ d'identifiant : "BUS-01~jeton".
  if (!token && deviceId.includes("~")) {
    const [id, ...rest] = deviceId.split("~");
    deviceId = (id ?? "").trim();
    token = rest.join("~").trim();
  }

  if (!deviceId || deviceId.length > 64) return { ok: false, error: "device_id manquant" };
  if (!token || token.length > 200) return { ok: false, error: "jeton manquant" };

  const lat = num(pick(src, ["lat", "latitude"]));
  const lng = num(pick(src, ["lng", "lon", "long", "longitude"]));
  if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return { ok: false, error: "position invalide" };
  }

  // speed_kmh = km/h ; "speed" (OsmAnd/Traccar) = nœuds.
  const kmh = num(pick(src, ["speed_kmh", "speedkmh"]));
  const knots = num(pick(src, ["speed"]));
  const speedKmh = kmh !== null ? kmh : knots !== null ? knots * KNOTS_TO_KMH : null;

  const heading = num(pick(src, ["heading", "bearing", "course"]));
  const recordedAt = parseTimestamp(pick(src, ["timestamp", "time", "fixtime", "recorded_at"]));

  return { ok: true, value: { deviceId, token, lat, lng, speedKmh, heading, recordedAt } };
}
