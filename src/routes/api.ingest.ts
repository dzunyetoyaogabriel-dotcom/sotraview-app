import { createFileRoute } from "@tanstack/react-router";
import { parseIngest } from "@/lib/ingest";

/**
 * Point d'entrée des traceurs GPS :  https://<votre-appli>/api/ingest
 *
 * Les boîtiers (ou l'appli Traccar Client, ou un serveur Traccar) y envoient
 * leur position ; elle est enregistrée via la fonction SQL ingest_position(),
 * qui vérifie le jeton secret du bus. Aucun secret n'est nécessaire côté
 * Cloudflare : seule la clé publique de l'appli est utilisée.
 *
 * Exemples :
 *   POST /api/ingest   {"device_id":"BUS-01","token":"…","lat":12.37,"lng":-1.52,"speed_kmh":24,"heading":90}
 *   GET  /api/ingest?id=BUS-01&token=…&lat=12.37&lon=-1.52&speed=12&bearing=90   (format OsmAnd / Traccar)
 */

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

async function readSource(request: Request): Promise<Record<string, unknown>> {
  const source: Record<string, unknown> = {};
  new URL(request.url).searchParams.forEach((v, k) => {
    source[k] = v;
  });
  if (request.method === "POST") {
    const text = await request.text();
    if (text.trim()) {
      try {
        const body = JSON.parse(text) as unknown;
        if (body && typeof body === "object" && !Array.isArray(body)) Object.assign(source, body);
      } catch {
        new URLSearchParams(text).forEach((v, k) => {
          source[k] = v;
        });
      }
    }
  }
  return source;
}

async function handle(request: Request) {
  const supabaseUrl = import.meta.env["VITE_SUPABASE_URL"] || process.env["SUPABASE_URL"];
  const supabaseKey =
    import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] || process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!supabaseUrl || !supabaseKey) return json({ ok: false, error: "not configured" }, 500);

  let source: Record<string, unknown>;
  try {
    source = await readSource(request);
  } catch {
    return json({ ok: false, error: "bad request" }, 400);
  }

  const auth = request.headers.get("authorization");
  const bearer = auth?.toLowerCase().startsWith("bearer ")
    ? auth.slice(7)
    : request.headers.get("x-device-token");

  const parsed = parseIngest(source, bearer);
  if (!parsed.ok) return json({ ok: false, error: parsed.error }, 400);
  const p = parsed.value;

  let result: unknown;
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/rpc/ingest_position`, {
      method: "POST",
      headers: { apikey: supabaseKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        p_device_id: p.deviceId,
        p_token: p.token,
        p_lat: p.lat,
        p_lng: p.lng,
        p_speed_kmh: p.speedKmh,
        p_heading: p.heading,
        p_recorded_at: p.recordedAt,
      }),
    });
    if (!res.ok) {
      console.error("ingest_position:", res.status, await res.text());
      return json({ ok: false, error: "storage failed" }, 502);
    }
    result = await res.json();
  } catch (err) {
    console.error("Supabase injoignable:", err);
    return json({ ok: false, error: "storage failed" }, 502);
  }

  switch (result) {
    case "ok":
      return json({ ok: true, stored: true });
    case "throttled":
      // Réponse 200 : un boîtier qui reçoit une erreur réessaie en boucle.
      return json({ ok: true, stored: false, reason: "too frequent" });
    case "bad_position":
      return json({ ok: false, error: "position hors zone" }, 422);
    default:
      return json({ ok: false, error: "unauthorized" }, 401);
  }
}

export const Route = createFileRoute("/api/ingest")({
  server: {
    handlers: {
      GET: ({ request }) => handle(request),
      POST: ({ request }) => handle(request),
    },
  },
});
