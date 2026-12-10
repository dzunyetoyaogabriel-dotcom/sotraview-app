// SOTRAVIEW -- service worker (v3)
//
// Ecrit a la main (pas de vite-plugin-pwa : il suppose un dossier "dist/"
// incompatible avec la sortie Nitro/Cloudflare du projet). Place dans public/,
// donc copie tel quel au deploiement.
//
// Regles :
//   - Le service worker ne prend JAMAIS le controle tout seul : une nouvelle
//     version attend l'accord de la personne, ou la fin d'une consultation
//     (voir PwaUpdatePrompt).
//   - On ne met JAMAIS en cache /api/* ni les fonctions serveur (/_serverFn).
//   - Les donnees Supabase sont gerees par l'appli (copie locale du reseau),
//     pas par ce fichier.
//
// Caches :
//   PRECACHE : socle minimal (page hors ligne, icones). Change avec VERSION.
//   RUNTIME  : pages visitees, JS/CSS, extraits vocaux. Vide a chaque mise a
//              jour acceptee, pour ne jamais melanger deux versions.
//   TILES    : fonds de carte deja vus. Conserve entre les mises a jour.

const VERSION = "v4";
const PRECACHE = "sotraview-pre-" + VERSION;
const RUNTIME = "sotraview-rt";
const TILES = "sotraview-tiles";
const KEEP = [PRECACHE, RUNTIME, TILES];

const OFFLINE_URL = "/offline.html";
const NAV_TIMEOUT_MS = 4000; // reseau lent (2G/EDGE) : on bascule sur la copie locale
const TILES_MAX = 300;

const PRECACHE_URLS = [
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
  "/apple-touch-icon.png",
  "/favicon.ico",
];

self.addEventListener("install", (event) => {
  // Pas de skipWaiting() ici : on attend l'accord de la personne.
  event.waitUntil(
    caches
      .open(PRECACHE)
      .then(async (cache) => {
        // Chaque fichier est copie "propre" : voir cleanResponse (redirection Cloudflare).
        await Promise.all(
          PRECACHE_URLS.map(async (u) => {
            const res = await fetch(u, { cache: "reload" });
            if (!res.ok) throw new Error("precache " + u);
            await cache.put(u, await cleanResponse(res));
          }),
        );
      })
      .then(() => precachePages()),
  );
});

// Cloudflare repond a /offline.html par une redirection vers /offline. Un
// navigateur refuse d'afficher une reponse "redirigee" servie par un service
// worker : la page hors ligne ne s'affichait jamais (erreur du navigateur).
// On en refait donc une reponse ordinaire.
async function cleanResponse(res) {
  if (!res || !res.redirected) return res;
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers });
}

// Pages principales et fichiers (JS/CSS) dont elles ont besoin, gardes des
// l'installation : l'appli s'ouvre et se parcourt hors ligne meme si la
// personne n'a jamais touche a "Preparer le mode hors ligne" (qui ajoute les
// voix). Au mieux : un echec ne bloque pas l'installation.
const PAGES = ["/", "/lignes", "/arrets", "/carte", "/direct", "/parametres", "/a-propos"];

async function precachePages() {
  try {
    const cache = await caches.open(RUNTIME);
    const assets = new Set();
    await Promise.all(
      PAGES.map(async (path) => {
        try {
          const res = await fetch(path, { cache: "reload", headers: { Accept: "text/html" } });
          if (!res.ok || !(res.headers.get("content-type") || "").includes("text/html")) return;
          const html = await res.clone().text();
          await cache.put(new URL(path, self.location.origin).href, await cleanResponse(res));
          const re = /(?:href|src)="(\/assets\/[^"#]+)"/g;
          let m;
          while ((m = re.exec(html))) assets.add(m[1]);
        } catch (e) {
          /* page ignoree */
        }
      }),
    );
    await Promise.all(
      [...assets].map(async (a) => {
        try {
          if (await cache.match(a)) return;
          const res = await fetch(a);
          if (res.ok) await cache.put(a, res);
        } catch (e) {
          /* fichier ignore */
        }
      }),
    );
  } catch (e) {
    /* facultatif */
  }
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => !KEEP.includes(n)).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

// Message envoye par PwaUpdatePrompt quand la personne accepte la mise a jour.
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

/* ---------------------------- utilitaires ---------------------------- */

async function trimCache(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  if (keys.length <= max) return;
  await Promise.all(keys.slice(0, keys.length - max).map((k) => cache.delete(k)));
}

// Page : reseau d'abord, mais si le reseau met plus de NAV_TIMEOUT_MS et qu'une
// copie existe, on l'affiche. Sans copie, on attend le reseau.
async function handleNavigation(event, request) {
  const networkPromise = fetch(request).then((response) => {
    if (response && response.ok) {
      const copy = response.clone();
      event.waitUntil(
        caches
          .open(RUNTIME)
          .then((cache) => cache.put(request, copy))
          .catch(() => {}),
      );
    }
    return response;
  });
  networkPromise.catch(() => {}); // evite un "unhandled rejection" si on repond avant

  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), NAV_TIMEOUT_MS));
  try {
    const first = await Promise.race([networkPromise, timeout]);
    if (first) return first;
    const cached = await caches.match(request, { ignoreVary: true });
    if (cached) return cleanResponse(cached);
    return await networkPromise;
  } catch (err) {
    const cached = await caches.match(request, { ignoreVary: true });
    if (cached) return cleanResponse(cached);
    const offline = await caches.match(OFFLINE_URL);
    return offline ? cleanResponse(offline) : Response.error();
  }
}

// Fichiers a nom unique (/assets/xxx-HASH.js) : jamais modifies, donc cache d'abord.
async function cacheFirst(event, request) {
  const cache = await caches.open(RUNTIME);
  const cached = await cache.match(request, { ignoreVary: true });
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response && response.ok) event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
    return response;
  } catch (err) {
    return Response.error();
  }
}

// Autres fichiers de l'appli (icones, manifeste...) : copie locale tout de suite,
// mise a jour discrete en arriere-plan.
async function staleWhileRevalidate(event, request) {
  const cache = await caches.open(RUNTIME);
  const cached = await cache.match(request, { ignoreVary: true });
  const network = fetch(request).then((response) => {
    if (response && response.ok) cache.put(request, response.clone()).catch(() => {});
    return response;
  });
  if (cached) {
    event.waitUntil(network.catch(() => {}));
    return cached;
  }
  try {
    return await network;
  } catch (err) {
    return Response.error();
  }
}

// Extraits vocaux. L'appli les teste avec une requete HEAD puis les lit avec
// <audio> (requetes "Range", obligatoires sur iPhone) : on gere les deux
// depuis la copie locale.
async function handleAudio(event, request) {
  const url = new URL(request.url).href;
  const cache = await caches.open(RUNTIME);
  let res = await cache.match(url);

  if (!res) {
    try {
      const net = await fetch(url); // le fichier entier, pas la requete Range
      // Certains hebergeurs repondent 200 + une page HTML pour un fichier absent :
      // on ne garde que de vrais fichiers audio.
      const type = net.headers.get("content-type") || "";
      if (!net.ok || !(type.startsWith("audio/") || type === "application/octet-stream")) return net;
      event.waitUntil(cache.put(url, net.clone()).catch(() => {}));
      res = net;
    } catch (err) {
      return Response.error();
    }
  }

  if (request.method === "HEAD") {
    return new Response(null, { status: 200, headers: res.headers });
  }

  const range = request.headers.get("range");
  if (!range) return res;

  const buf = await res.arrayBuffer();
  const total = buf.byteLength;
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  let start = 0;
  let end = total - 1;
  if (m) {
    if (m[1]) {
      start = parseInt(m[1], 10);
      if (m[2]) end = Math.min(parseInt(m[2], 10), total - 1);
    } else if (m[2]) {
      start = Math.max(0, total - parseInt(m[2], 10)); // "les N derniers octets"
    }
  }
  if (start > end || start >= total) {
    return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + total } });
  }
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: {
      "Content-Type": res.headers.get("Content-Type") || "audio/mpeg",
      "Content-Length": String(end - start + 1),
      "Content-Range": "bytes " + start + "-" + end + "/" + total,
      "Accept-Ranges": "bytes",
    },
  });
}

// Fonds de carte OpenStreetMap deja vus : cache d'abord, quantite limitee.
async function handleTile(event, request) {
  const cache = await caches.open(TILES);
  const cached = await cache.match(request.url);
  if (cached) return cached;
  try {
    const response = await fetch(request.url, { mode: "cors", credentials: "omit" });
    if (response.ok) {
      event.waitUntil(
        cache
          .put(request.url, response.clone())
          .then(() => trimCache(TILES, TILES_MAX))
          .catch(() => {}),
      );
    }
    return response;
  } catch (err) {
    return Response.error();
  }
}

/* ------------------------------- fetch ------------------------------- */

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;

  // Requetes de l'appli qui veulent la version fraiche du serveur (preparation
  // du mode hors ligne, maintenance apres mise a jour) : on ne s'en mele pas.
  if (request.headers.has("x-sotraview-fresh")) return;

  // Extraits vocaux : GET, HEAD et Range, uniquement chez nous.
  if (sameOrigin && url.pathname.startsWith("/voice/") && (request.method === "GET" || request.method === "HEAD")) {
    event.respondWith(handleAudio(event, request));
    return;
  }

  // On ne touche qu'aux GET : jamais aux mutations ni aux appels Supabase.
  if (request.method !== "GET") return;

  // Jamais de cache pour les endpoints dynamiques (reception GPS, version, signalements...).
  if (sameOrigin && (url.pathname.startsWith("/api/") || url.pathname.startsWith("/_serverFn"))) return;
  if (url.pathname === "/sw.js") return;

  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(event, request));
    return;
  }

  // Polices Google : elles ne changent jamais.
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    event.respondWith(cacheFirst(event, request));
    return;
  }

  // Fonds de carte OpenStreetMap.
  if (url.hostname.endsWith("tile.openstreetmap.org") || url.hostname === "server.arcgisonline.com") {
    event.respondWith(handleTile(event, request));
    return;
  }

  if (sameOrigin) {
    if (url.pathname.startsWith("/assets/")) {
      event.respondWith(cacheFirst(event, request));
    } else {
      event.respondWith(staleWhileRevalidate(event, request));
    }
  }
});
