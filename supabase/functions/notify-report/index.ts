// Supabase Edge Function : envoie un email à l'équipe SOTRAVIEW à chaque
// nouveau signalement (table `reports`). Déclenchée par un Database Webhook
// (Dashboard → Database → Webhooks) sur INSERT dans `reports`.
//
// Variables d'environnement requises (Dashboard → Edge Functions → Secrets) :
//   RESEND_API_KEY   — clé API Resend (https://resend.com, gratuit pour ce volume)
//   NOTIFY_EMAIL_TO  — adresse email du compte commun de l'équipe
//   NOTIFY_EMAIL_FROM — adresse d'envoi (ex. "SOTRAVIEW <onboarding@resend.dev>"
//                       tant que votre domaine n'est pas vérifié sur Resend)

Deno.serve(async (req) => {
  try {
    const payload = await req.json();
    const report = payload.record ?? payload.new ?? payload;

    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
    const NOTIFY_EMAIL_TO = Deno.env.get("NOTIFY_EMAIL_TO");
    const NOTIFY_EMAIL_FROM = Deno.env.get("NOTIFY_EMAIL_FROM") ?? "SOTRAVIEW <onboarding@resend.dev>";

    if (!RESEND_API_KEY || !NOTIFY_EMAIL_TO) {
      console.error("RESEND_API_KEY ou NOTIFY_EMAIL_TO manquant");
      return new Response(JSON.stringify({ error: "Configuration manquante" }), { status: 500 });
    }

    const lines = [
      report.message,
      "",
      report.stop_code ? `Arrêt concerné : ${report.stop_code}` : null,
      report.line_code ? `Ligne concernée : ${report.line_code}` : null,
      report.contact ? `Contact indiqué : ${report.contact}` : null,
      report.created_at ? `Reçu le : ${new Date(report.created_at).toLocaleString("fr-FR")}` : null,
    ].filter(Boolean);

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: NOTIFY_EMAIL_FROM,
        to: [NOTIFY_EMAIL_TO],
        subject: "Nouveau signalement SOTRAVIEW",
        text: lines.join("\n"),
      }),
    });

    if (!res.ok) {
      const detail = await res.text();
      console.error("Échec envoi Resend:", detail);
      return new Response(JSON.stringify({ error: "Échec de l'envoi" }), { status: 502 });
    }

    return new Response(JSON.stringify({ ok: true }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error(err);
    return new Response(JSON.stringify({ error: "Erreur inattendue" }), { status: 500 });
  }
});
