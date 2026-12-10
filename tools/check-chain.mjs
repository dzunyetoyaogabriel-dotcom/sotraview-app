#!/usr/bin/env node
/**
 * Vérifie TOUTE la chaîne de réception en une commande, sans matériel :
 *   appli en ligne -> réception /api/ingest -> base de données -> bus_live.
 *
 * Utilisation (Node 18+) :
 *   node tools/check-chain.mjs --device BUS-02 --token LE_JETON
 *
 * Options :
 *   --url           adresse de l'appli (défaut : l'appli déployée)
 *   --supabase-url  adresse de la base   --supabase-key  clé publique
 *   --lat --lng     position à envoyer (défaut : centre de Ouagadougou)
 *
 * Chaque contrôle affiche OK ou ÉCHEC, avec quoi faire en cas d'échec.
 * Attention : il envoie UNE vraie position au bus indiqué (à nettoyer avec
 * select purge_old_positions(0); avant la démo).
 */
const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : true]);
    return acc;
  }, []),
);
const APP = (args.url || "https://tanstack-start-ts.dzunyetoyaogabriel.workers.dev").replace(/\/$/, "");
const SB = (args["supabase-url"] || "https://iggrqzpsurokhbpbwptt.supabase.co").replace(/\/$/, "");
const KEY = args["supabase-key"] || "sb_publishable_4_x_qKPsf5V_xX1BRDepyA_Ch9z-p12";
const device = args.device;
const token = args.token;
const lat = Number(args.lat ?? 12.3714);
const lng = Number(args.lng ?? -1.5197);

if (!device || !token) {
  console.error("Utilisation : node tools/check-chain.mjs --device BUS-02 --token LE_JETON");
  process.exit(2);
}

let failed = 0;
const ok = (msg) => console.log("  OK     " + msg);
const bad = (msg, hint) => {
  failed++;
  console.log("  ÉCHEC  " + msg);
  if (hint) console.log("         -> " + hint);
};

async function req(url, opts = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

console.log(`\nAppli : ${APP}\nBase  : ${SB}\nBus   : ${device}\n`);

// 1. L'appli répond
console.log("1. L'appli est en ligne");
try {
  const r = await req(APP + "/api/version");
  if (r.ok) ok("version déployée : " + JSON.stringify(await r.json()));
  else bad("/api/version répond " + r.status, "Redéployer l'appli (npm run build puis npx wrangler deploy).");
} catch (e) {
  bad("l'appli ne répond pas (" + e.message + ")", "Vérifier l'adresse, la connexion Internet, puis le déploiement Cloudflare.");
}

// 2. Un faux jeton est refusé
console.log("2. Un faux jeton est refusé");
try {
  const r = await req(APP + "/api/ingest", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ device_id: device, token: "FAUX", lat, lng }),
  });
  if (r.status === 401) ok("refus 401, comme prévu");
  else if (r.status === 502) bad("502 : la base ne répond pas", "Lovable Cloud est peut-être en pause : « Wake up », puis vérifier les crédits.");
  else bad("réponse " + r.status + " au lieu de 401", "La fonction ingest_position est-elle installée ? (voir le guide, étape 1.1)");
} catch (e) {
  bad("requête impossible (" + e.message + ")");
}

// 3. Le vrai jeton est accepté
console.log("3. Le vrai jeton est accepté");
const sentAt = Date.now();
try {
  const r = await req(APP + "/api/ingest", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ device_id: device, token, lat, lng, speed_kmh: 0, heading: 0 }),
  });
  const body = await r.text();
  if (r.status === 200 && body.includes('"ok":true')) {
    ok("position acceptée : " + body.trim() + (body.includes("too frequent") ? "  (envoi trop rapproché d'un précédent : normal)" : ""));
  } else if (r.status === 401) {
    bad("401 : identifiant ou jeton faux", "Vérifier l'identifiant (" + device + ") et le jeton. Perdu ? relancer create_bus_device pour ce bus : nouveau jeton.");
  } else if (r.status === 422) {
    bad("422 : position refusée (hors zone)", "Vérifier --lat et --lng : Ouagadougou est vers 12.37, -1.52.");
  } else {
    bad("réponse " + r.status + " : " + body.slice(0, 120));
  }
} catch (e) {
  bad("requête impossible (" + e.message + ")");
}

// 4. La position est dans la base
console.log("4. La position est dans bus_live (base de données)");
try {
  const r = await req(`${SB}/rest/v1/bus_live?device_id=eq.${encodeURIComponent(device)}&select=device_id,line_code,lat,lng,recorded_at,simulated`, {
    headers: { apikey: KEY, Authorization: "Bearer " + KEY },
  });
  if (!r.ok) {
    bad("lecture de la base : " + r.status, "Vérifier l'adresse de la base et la clé, ou que Lovable Cloud n'est pas en pause.");
  } else {
    const rows = await r.json();
    if (!rows.length) bad("aucune position pour " + device, "Le bus existe-t-il ? (create_bus_device) ; son champ active est-il vrai ?");
    else {
      const row = rows[0];
      const age = Math.round((Date.now() - new Date(row.recorded_at).getTime()) / 1000);
      if (age < 120) ok(`dernière position il y a ${age} s, ligne ${row.line_code}, simulé = ${row.simulated}`);
      else bad(`dernière position il y a ${age} s (trop ancienne)`, "L'envoi n'a pas été enregistré ; relancer le test et regarder l'étape 3.");
      if (row.simulated) console.log("         remarque : ce bus est marqué « simulé » ; pour le vrai boîtier, il doit être créé avec false.");
    }
  }
} catch (e) {
  bad("requête impossible (" + e.message + ")");
}

console.log("");
if (failed === 0) {
  console.log("TOUT EST BON : la chaîne appli -> réception -> base fonctionne.");
  console.log("Ouvre maintenant " + APP + "/traceur et la carte « Direct » pour voir le bus.\n");
} else {
  console.log(failed + " contrôle(s) en échec. Corrige le premier, puis relance la commande.\n");
  process.exit(1);
}
