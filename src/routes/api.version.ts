import { createFileRoute } from "@tanstack/react-router";
import { APP_BUILD } from "@/lib/buildInfo";

/**
 * Renvoie l'identifiant de la version déployée : https://<appli>/api/version
 * Les applis déjà installées l'interrogent de temps en temps ; si la valeur
 * diffère de celle de leur propre build, elles proposent la mise à jour.
 * Jamais mis en cache (voir aussi public/sw.js).
 */
export const Route = createFileRoute("/api/version")({
  server: {
    handlers: {
      GET: async () =>
        new Response(JSON.stringify({ build: APP_BUILD }), {
          status: 200,
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        }),
    },
  },
});
