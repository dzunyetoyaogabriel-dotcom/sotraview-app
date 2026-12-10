// Supabase Edge Function : synthèse vocale (texte → audio) en Mooré et en
// Dioula, via les modèles MMS-TTS de Meta hébergés sur Hugging Face.
// Le français n'a pas besoin de cette fonction : le navigateur sait déjà
// faire de la synthèse vocale en français nativement.
//
// Secret requis (Dashboard → Edge Functions → tts → Secrets) :
//   HF_API_TOKEN — jeton Hugging Face (gratuit sur huggingface.co/settings/tokens)

const MODEL_BY_LANG: Record<string, string> = {
  mos: "facebook/mms-tts-mos",
  dyu: "facebook/mms-tts-dyu",
};

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: CORS_HEADERS });
  }

  try {
    const { text, lang } = await req.json();
    const model = MODEL_BY_LANG[lang];
    if (!model || typeof text !== "string" || !text.trim()) {
      return new Response(JSON.stringify({ error: "Paramètres invalides (text, lang requis)" }), {
        status: 400,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    const HF_API_TOKEN = Deno.env.get("HF_API_TOKEN");
    if (!HF_API_TOKEN) {
      console.error("HF_API_TOKEN manquant");
      return new Response(JSON.stringify({ error: "Configuration manquante" }), {
        status: 500,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    const hfRes = await fetch(`https://api-inference.huggingface.co/models/${model}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${HF_API_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ inputs: text }),
    });

    if (!hfRes.ok) {
      const detail = await hfRes.text();
      console.error("Échec Hugging Face:", hfRes.status, detail);
      // 503 typique : le modèle se "réveille" (premier appel après inactivité) -- réessayer sous peu.
      return new Response(
        JSON.stringify({
          error:
            hfRes.status === 503
              ? "Le modèle vocal démarre, réessayez dans quelques secondes."
              : "Synthèse vocale indisponible.",
        }),
        { status: 502, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } },
      );
    }

    const audio = await hfRes.arrayBuffer();
    return new Response(audio, {
      headers: {
        ...CORS_HEADERS,
        "Content-Type": hfRes.headers.get("content-type") ?? "audio/flac",
      },
    });
  } catch (err) {
    console.error(err);
    return new Response(JSON.stringify({ error: "Erreur inattendue" }), {
      status: 500,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }
});
