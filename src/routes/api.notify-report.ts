import { createFileRoute } from "@tanstack/react-router";

/**
 * Envoie un email à l'équipe à chaque nouveau signalement.
 * Tourne sur le même serveur que l'appli (Cloudflare), sans dépendre de
 * Lovable ni de Supabase. Variables à définir (secrets Cloudflare) :
 *   RESEND_API_KEY   -- clé API Resend
 *   NOTIFY_EMAIL_TO  -- adresse email commune de l'équipe
 *   NOTIFY_EMAIL_FROM (optionnel) -- par défaut "SOTRAVIEW <onboarding@resend.dev>"
 */
const clip = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export const Route = createFileRoute("/api/notify-report")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const json = (body: unknown, status = 200) =>
          new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

        // Refuse les appels venant d'un autre site.
        const origin = request.headers.get("origin");
        if (origin && origin !== new URL(request.url).origin) return json({ error: "forbidden" }, 403);

        const RESEND_API_KEY = process.env["RESEND_API_KEY"];
        const TO = process.env["NOTIFY_EMAIL_TO"];
        const FROM = process.env["NOTIFY_EMAIL_FROM"] || "SOTRAVIEW <onboarding@resend.dev>";
        if (!RESEND_API_KEY || !TO) return json({ error: "not configured" }, 500);

        let body: Record<string, unknown>;
        try {
          body = (await request.json()) as Record<string, unknown>;
        } catch {
          return json({ error: "bad request" }, 400);
        }
        const message = clip(body["message"], 2000);
        if (!message) return json({ error: "message required" }, 400);

        const text = [
          message,
          "",
          clip(body["stopCode"], 40) && `Arrêt concerné : ${clip(body["stopCode"], 40)}`,
          clip(body["lineCode"], 40) && `Ligne concernée : ${clip(body["lineCode"], 40)}`,
          clip(body["contact"], 200) && `Contact indiqué : ${clip(body["contact"], 200)}`,
          `Reçu le : ${new Date().toLocaleString("fr-FR", { timeZone: "Africa/Ouagadougou" })}`,
        ]
          .filter((l, i) => i === 1 || Boolean(l))
          .join("\n");

        try {
          const res = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
            body: JSON.stringify({ from: FROM, to: [TO], subject: "Nouveau signalement SOTRAVIEW", text }),
          });
          if (!res.ok) {
            console.error("Resend:", await res.text());
            return json({ error: "send failed" }, 502);
          }
          return json({ ok: true });
        } catch (err) {
          console.error("Resend injoignable:", err);
          return json({ error: "send failed" }, 502);
        }
      },
    },
  },
});
