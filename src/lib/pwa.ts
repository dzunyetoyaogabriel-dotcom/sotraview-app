import { useEffect, useState, useSyncExternalStore } from "react";
import { APP_BUILD } from "@/lib/buildInfo";
import { networkCachedAt } from "@/lib/network";
import { allFixedKeys, allNumberKeys, clipUrl, type ClipLang } from "@/lib/voiceClips";

/**
 * Installation, mises à jour et mode hors ligne.
 * Le service worker (public/sw.js) gère les fichiers ; ce module gère ce que
 * seule la page peut faire : le bouton « Installer », la vérification de
 * version, la préparation hors ligne et le nettoyage après une mise à jour.
 */

export const RUNTIME_CACHE = "sotraview-rt"; // doit rester identique à public/sw.js
const LAST_BUILD_KEY = "sotraview:last-build";
const PACK_KEY = "sotraview:offline-pack";
/** Événement envoyé au bandeau de mise à jour quand une nouvelle version est détectée. */
export const UPDATE_EVENT = "sotraview:update-available";
/** En-tête qui demande au service worker de laisser passer la requête (version fraîche du serveur). */
const FRESH = { "x-sotraview-fresh": "1" };

/** Pages à garder pour pouvoir rouvrir l'appli sans connexion. */
export const OFFLINE_PAGES = ["/", "/carte", "/arrets", "/lignes", "/direct", "/parametres", "/a-propos"] as const;

function hasCaches() {
  return typeof window !== "undefined" && "caches" in window;
}

function isAudioType(type: string) {
  return type.startsWith("audio/") || type === "application/octet-stream";
}

async function pool<T>(items: readonly T[], size: number, fn: (item: T) => Promise<void>) {
  let next = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++] as T;
      await fn(item);
    }
  });
  await Promise.all(workers);
}

/* ------------------------------ installation ------------------------------ */

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferredInstall: InstallEvent | null = null;
let installedFlag = false;
let installVersion = 0;
const installListeners = new Set<() => void>();

function bumpInstall() {
  installVersion++;
  installListeners.forEach((l) => l());
}

// Enregistré dès le chargement du module : l'événement peut arriver très tôt.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstall = e as InstallEvent;
    bumpInstall();
  });
  window.addEventListener("appinstalled", () => {
    deferredInstall = null;
    installedFlag = true;
    bumpInstall();
  });
}

function subscribeInstall(cb: () => void) {
  installListeners.add(cb);
  return () => {
    installListeners.delete(cb);
  };
}

export function useInstall() {
  useSyncExternalStore(subscribeInstall, () => installVersion, () => 0);
  const [env, setEnv] = useState({ standalone: false, ios: false });

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const ua = navigator.userAgent;
    const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setEnv({ standalone, ios });
  }, []);

  const promptInstall = async (): Promise<"accepted" | "dismissed" | "unavailable"> => {
    const ev = deferredInstall;
    if (!ev) return "unavailable";
    await ev.prompt();
    const choice = await ev.userChoice;
    deferredInstall = null;
    bumpInstall();
    return choice.outcome;
  };

  return {
    canPrompt: deferredInstall !== null,
    installed: installedFlag || env.standalone,
    ios: env.ios,
    promptInstall,
  };
}

/* --------------------------------- version --------------------------------- */

export async function fetchRemoteBuild(): Promise<string | null> {
  try {
    const res = await fetch("/api/version", { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as { build?: unknown };
    return typeof data.build === "string" ? data.build : null;
  } catch {
    return null;
  }
}

/** Compare la version installée à celle du serveur. Prévient le bandeau si elle diffère. */
export async function checkForNewBuild(): Promise<"available" | "current" | "unknown"> {
  const remote = await fetchRemoteBuild();
  if (remote === null) return "unknown";
  if (APP_BUILD === "dev" || remote === "dev") return "current";
  if (remote === APP_BUILD) return "current";
  window.dispatchEvent(new Event(UPDATE_EVENT));
  return "available";
}

export function formatBuild(build: string = APP_BUILD): string {
  const d = new Date(build);
  if (build === "dev" || Number.isNaN(d.getTime())) return "version de développement";
  return d.toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });
}

/* ---------------------------- mode hors ligne ---------------------------- */

export type PackInfo = {
  at: number;
  build: string;
  clips: number;
  pages: number;
  assets: number;
  networkOk: boolean;
};

export function readPackInfo(): PackInfo | null {
  try {
    const raw = window.localStorage.getItem(PACK_KEY);
    return raw ? (JSON.parse(raw) as PackInfo) : null;
  } catch {
    return null;
  }
}

/**
 * Prépare l'appli pour un usage sans connexion : données du réseau, extraits
 * vocaux (mooré et dioula), pages principales et écrans de l'appli.
 * À lancer avec une bonne connexion.
 */
export async function buildOfflinePack(opts: {
  refreshNetwork: () => Promise<unknown>;
  preloadRoute: (path: string) => Promise<unknown>;
  onStep: (label: string) => void;
}): Promise<PackInfo> {
  if (!hasCaches()) throw new Error("Ce navigateur ne permet pas le mode hors ligne.");
  const started = Date.now();
  const cache = await caches.open(RUNTIME_CACHE);

  opts.onStep("Données des lignes et des arrêts…");
  try {
    await Promise.race([opts.refreshNetwork(), new Promise((resolve) => setTimeout(resolve, 20000))]);
  } catch {
    /* signalé plus bas */
  }
  const stamp = networkCachedAt();
  const networkOk = stamp !== null && stamp >= started;

  opts.onStep("Voix en mooré et en dioula…");
  const langs: ClipLang[] = ["mos", "dyu"];
  const keys = [...allFixedKeys(), ...allNumberKeys()];
  const clipUrls = langs.flatMap((lang) => keys.map((key) => clipUrl(lang, key)));
  let clips = 0;
  await pool(clipUrls, 6, async (url) => {
    try {
      const res = await fetch(url, { headers: FRESH, cache: "reload" });
      if (res.ok && isAudioType(res.headers.get("content-type") ?? "")) {
        await cache.put(new URL(url, window.location.origin).href, res);
        clips++;
      }
    } catch {
      /* clip ignoré */
    }
  });

  opts.onStep("Pages de l'application…");
  let pages = 0;
  await pool(OFFLINE_PAGES, 3, async (path) => {
    try {
      const res = await fetch(path, { headers: { ...FRESH, Accept: "text/html" }, cache: "reload" });
      if (res.ok && (res.headers.get("content-type") ?? "").includes("text/html")) {
        await cache.put(new URL(path, window.location.origin).href, res);
        pages++;
      }
    } catch {
      /* page ignorée */
    }
  });

  opts.onStep("Écrans de l'application…");
  await Promise.allSettled(OFFLINE_PAGES.map((path) => opts.preloadRoute(path)));
  const assetUrls = [
    ...new Set(
      performance
        .getEntriesByType("resource")
        .map((e) => e.name)
        .filter((name) => {
          try {
            const u = new URL(name);
            return u.origin === window.location.origin && u.pathname.startsWith("/assets/");
          } catch {
            return false;
          }
        }),
    ),
  ];
  let assets = 0;
  await pool(assetUrls, 6, async (url) => {
    try {
      if (await cache.match(url)) {
        assets++;
        return;
      }
      const res = await fetch(url);
      if (res.ok) {
        await cache.put(url, res);
        assets++;
      }
    } catch {
      /* fichier ignoré */
    }
  });

  const info: PackInfo = { at: Date.now(), build: APP_BUILD, clips, pages, assets, networkOk };
  try {
    window.localStorage.setItem(PACK_KEY, JSON.stringify(info));
  } catch {
    /* stockage plein : tant pis */
  }
  return info;
}

/**
 * Appelé à chaque ouverture : si l'appli vient d'être mise à jour, on remplace en
 * arrière-plan les copies locales (voix, pages) par les nouvelles et on supprime
 * les anciens fichiers de l'appli. Le mode hors ligne n'est jamais vidé.
 */
export async function runPostUpdateMaintenance(): Promise<void> {
  if (!hasCaches() || APP_BUILD === "dev") return;
  try {
    if (window.localStorage.getItem(LAST_BUILD_KEY) === APP_BUILD) return;
  } catch {
    return;
  }
  if (!navigator.onLine) return; // on réessaiera à la prochaine ouverture

  try {
    const cache = await caches.open(RUNTIME_CACHE);
    const loaded = new Set(
      performance.getEntriesByType("resource").map((e) => {
        try {
          return new URL(e.name).pathname;
        } catch {
          return "";
        }
      }),
    );
    const toRefresh: Request[] = [];
    for (const req of await cache.keys()) {
      const url = new URL(req.url);
      if (url.origin !== window.location.origin) continue;
      if (url.pathname.startsWith("/assets/")) {
        if (!loaded.has(url.pathname)) await cache.delete(req); // ancienne version
      } else {
        toRefresh.push(req);
      }
    }
    await pool(toRefresh, 4, async (req) => {
      try {
        const res = await fetch(req.url, { cache: "reload", headers: FRESH });
        const type = res.headers.get("content-type") ?? "";
        const isVoice = new URL(req.url).pathname.startsWith("/voice/");
        if (res.ok && (isVoice ? isAudioType(type) : true)) await cache.put(req.url, res);
        else if (res.status === 404) await cache.delete(req); // fichier retiré du site
      } catch {
        /* hors ligne : on garde l'ancienne copie */
      }
    });
    window.localStorage.setItem(LAST_BUILD_KEY, APP_BUILD);
  } catch {
    /* entretien facultatif */
  }
}
