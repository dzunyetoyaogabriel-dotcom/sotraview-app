import type { Journey } from "@/lib/journey";
import type { Network } from "@/lib/network";

/**
 * Voix "naturelle" en Mooré/Dioula : au lieu de tout synthétiser (accent
 * incertain), on recolle de courts extraits audio enregistrés par des
 * locuteurs de l'équipe -- quelques phrases fixes + les nombres 0 à 60.
 * Les noms d'arrêts restent dits en français (choix de l'équipe), via la
 * synthèse vocale du navigateur.
 *
 * Fichiers attendus, un dossier par langue :
 *   /public/voice/mos/intro.mp3
 *   /public/voice/mos/walk_prefix.mp3      ("Marchez")
 *   /public/voice/mos/walk_suffix.mp3      ("jusqu'à")
 *   /public/voice/mos/take_line_prefix.mp3 ("Prenez la ligne")
 *   /public/voice/mos/minutes_word.mp3     ("minutes")
 *   /public/voice/mos/total_prefix.mp3     ("Trajet total :")
 *   /public/voice/mos/not_found.mp3
 *   /public/voice/mos/n0.mp3 … n60.mp3     (les nombres, un fichier chacun)
 * … et pareil sous /public/voice/dyu/.
 *
 * Tant que ces fichiers ne sont pas tous là, l'appli utilise automatiquement
 * le secours (synthèse vocale complète via la fonction Supabase `tts`) --
 * voir useSpeak.ts.
 */

export type ClipLang = "mos" | "dyu";

export type Segment =
  | { type: "clip"; key: string; optional?: boolean; fallback?: string }
  // Choix : si tous les extraits de `need` existent -> `yes`, sinon `no`.
  | { type: "choice"; need: string[]; yes: Segment[]; no: Segment[] }
  | { type: "fr"; text: string }
  // Nom d'arrêt : joué avec l'extrait enregistré /voice/<lang>/stops/<nom-sans-accents>.mp3
  // s'il existe, sinon dit en français par la synthèse du navigateur.
  | { type: "stop"; code: string; name: string };

const FIXED_KEYS = [
  "intro",
  "walk_prefix",
  "walk_suffix",
  "take_line_prefix",
  "minutes_word",
  "total_prefix",
  "not_found",
] as const;

/**
 * Mots de liaison (facultatifs) : s'ils ne sont pas enregistrés, ils sont
 * simplement sautés (le trajet se dit comme avant) -- rien ne casse.
 *   first_word  "D'abord"         (début du trajet)
 *   then_word   "Ensuite"         (étapes suivantes)
 *   get_off     "Descendez à"     (bus : arrêt de descente ; sinon "jusqu'à")
 *   after_word  "après"           (bus : durée du trajet en bus)
 *   arrived     "Vous êtes arrivé."
 *   you_word    "Vous" (seul, devant le verbe) ; en dioula : « Aw ka », dit d'un seul souffle
 *   line_word   "ligne" (seul)      take_word  "prenez" (seul)
 *               -> utilisés ensemble ("ligne N vous prenez") ; sinon take_line_prefix
 *   stop_ma     petit mot dioula dit APRÈS le nom de l'arrêt, après « jusqu'à » (« fo ka se … ma »)
 *   stop_la     petit mot dioula dit APRÈS le nom de l'arrêt, après « descendez » (« jigin … la »)
 *               (dioula seulement ; à enregistrer seulement si le locuteur confirme qu'ils sont nécessaires)
 */
const OPTIONAL_KEYS = ["first_word", "then_word", "get_off", "after_word", "arrived", "you_word", "line_word", "take_word", "stop_ma", "stop_la"] as const;

const MAX_NUMBER = 60;

/**
 * ORDRE DES PHRASES, par langue. Jetons : un nom d'extrait (ex. "walk_prefix"),
 * ou {lead} (D'abord/Ensuite), {min}, {line}, {stop}, {total}.
 * Le mooré et le dioula n'ont pas le même ordre des mots que le français :
 * une fois les phrases validées par les locuteurs, on ne change QUE ces listes.
 */
type Order = { walk: string[]; bus: string[]; end: string[] };
// Dioula, nouvelle version (novembre 2026) : l'unité vient AVANT le nombre ("miniti 5"),
// "Aw ka" (vous) avant chaque verbe, un petit mot après le nom de l'arrêt (facultatif).
//   à pied : « Fɔlɔ, aw ka taama miniti 5, fo ka se [arrêt] ma. »
//   en bus : « O kɔ, ligne 3, aw ka ta. Miniti 12 kɔ, aw ka jigin [arrêt] la. »
//   fin    : « Aw sera. Taama bɛɛ : miniti 17. »
const LOCAL_ORDER: Order = {
  walk: ["{lead}", "you_word", "walk_prefix", "minutes_word", "{min}", "walk_suffix", "{stop}", "stop_ma"],
  bus: ["{lead}", "{takeline}", "minutes_word", "{min}", "after_word", "you_word", "get_off|walk_suffix", "{stop}", "stop_la"],
  end: ["arrived", "total_prefix", "minutes_word", "{total}"],
};
// Mooré : ordre d'origine (celui du français), inchangé.
const MOS_ORDER: Order = {
  walk: ["you_word", "walk_prefix", "{min}", "minutes_word", "walk_suffix", "{stop}"],
  bus: ["you_word", "take_line_prefix", "{line}", "get_off|walk_suffix", "{stop}", "after_word", "{min}", "minutes_word"],
  end: ["arrived", "total_prefix", "{total}", "minutes_word"],
};
const ORDER: Record<ClipLang, Order> = { mos: MOS_ORDER, dyu: LOCAL_ORDER };

export function clipUrl(lang: ClipLang, key: string) {
  return `/voice/${lang}/${key}.mp3`;
}

function numberKey(n: number) {
  return `n${n}`;
}

/**
 * Segment pour un nombre dynamique (durée, numéro de ligne...). Utilise le
 * clip enregistré quand il existe (0-60) ; sinon, on le dit en français
 * (fiable, aucune dépendance à un service externe) plutôt que de faire
 * échouer toute la lecture -- même logique que pour les noms d'arrêts.
 */
function numberSegment(n: number): Segment {
  if (Number.isFinite(n) && n >= 0 && n <= MAX_NUMBER) {
    return { type: "clip", key: numberKey(n) };
  }
  return { type: "fr", text: String(n) };
}

/** Construit la séquence de segments à jouer pour un trajet donné (ou son absence). */
export function buildJourneySegments(
  journey: Journey | null,
  network: Network,
  lang: ClipLang = "mos",
): Segment[] {
  if (!journey) return [{ type: "clip", key: "not_found" }];

  const segments: Segment[] = [{ type: "clip", key: "intro" }];
  const order = ORDER[lang];

  const emit = (tokens: string[], v: { lead: string; min: number; line: number; stop: Segment }) => {
    for (const t of tokens) {
      if (t === "{lead}") segments.push({ type: "clip", key: v.lead, optional: true });
      else if (t === "{min}" || t === "{total}") segments.push(numberSegment(v.min));
      else if (t === "{line}") segments.push(numberSegment(v.line));
      else if (t === "{stop}") segments.push(v.stop);
      else if (t === "{takeline}")
        segments.push({
          type: "choice",
          need: ["line_word", "take_word"],
          yes: [
            { type: "clip", key: "line_word" },
            numberSegment(v.line),
            { type: "clip", key: "you_word", optional: true },
            { type: "clip", key: "take_word" },
          ],
          no: [
            { type: "clip", key: "you_word", optional: true },
            { type: "clip", key: "take_line_prefix" },
            numberSegment(v.line),
          ],
        });
      else {
        const [key = "", fallback] = t.split("|");
        const optional = (OPTIONAL_KEYS as readonly string[]).includes(key);
        segments.push(fallback ? { type: "clip", key, optional, fallback } : { type: "clip", key, optional });
      }
    }
  };

  journey.legs.forEach((leg, i) => {
    const stopName = network.stopByCode[leg.to]?.name ?? "";
    const stop: Segment = { type: "stop", code: leg.to, name: stopName };
    const lead = i === 0 ? "first_word" : "then_word";
    const min = Math.round(leg.minutes);
    if (leg.type === "walk") {
      emit(order.walk, { lead, min, line: 0, stop });
    } else {
      const line = network.lineByCode[leg.lineCode];
      const refNumber = parseInt((line?.ref ?? leg.lineCode).replace(/\D/g, ""), 10);
      emit(order.bus, { lead, min, line: refNumber, stop });
    }
  });

  emit(order.end, { lead: "", min: Math.round(journey.totalMinutes), line: 0, stop: { type: "fr", text: "" } });

  return segments;
}

/** Nom de fichier d'un arrêt : minuscules, sans accents, tirets (les arrêts de même nom partagent le même extrait). */
export function stopKey(name: string) {
  return name
    .replace(/[’´]/g, "'")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function stopClipUrl(lang: ClipLang, name: string) {
  return `/voice/${lang}/stops/${stopKey(name)}.mp3`;
}

const availabilityCache = new Map<string, boolean>();

/** Vrai seulement si l'URL renvoie bien un fichier audio (et pas une page d'erreur déguisée en 200). */
async function audioExists(url: string): Promise<boolean> {
  const cached = availabilityCache.get(url);
  if (cached !== undefined) return cached;
  try {
    const res = await fetch(url, { method: "HEAD" });
    const type = res.headers.get("content-type") ?? "";
    const ok = res.ok && (type.startsWith("audio/") || type === "application/octet-stream");
    availabilityCache.set(url, ok);
    return ok;
  } catch {
    availabilityCache.set(url, false);
    return false;
  }
}

function clipExists(lang: ClipLang, key: string): Promise<boolean> {
  return audioExists(clipUrl(lang, key));
}

/** L'extrait enregistré pour cet arrêt existe-t-il ? (optionnel : sinon synthèse française) */
export function stopClipExists(lang: ClipLang, name: string): Promise<boolean> {
  return audioExists(stopClipUrl(lang, name));
}

/**
 * Retire les mots de liaison non enregistrés (ou les remplace par leur
 * extrait de secours, ex. get_off -> walk_suffix) ; garde le reste intact.
 */
export async function resolveSegments(segments: Segment[], lang: ClipLang): Promise<Segment[]> {
  const out: Segment[] = [];
  for (const seg of segments) {
    if (seg.type === "choice") {
      const ok = (await Promise.all(seg.need.map((k) => clipExists(lang, k)))).every(Boolean);
      out.push(...(await resolveSegments(ok ? seg.yes : seg.no, lang)));
      continue;
    }
    if (seg.type !== "clip" || !seg.optional) {
      if (seg.type === "clip" && seg.fallback && !(await clipExists(lang, seg.key))) {
        out.push({ type: "clip", key: seg.fallback });
      } else if (seg.type === "stop" && !seg.name) {
        /* arrêt inconnu : ignoré */
      } else if (!(seg.type === "fr" && !seg.text)) {
        out.push(seg);
      }
      continue;
    }
    if (await clipExists(lang, seg.key)) out.push({ type: "clip", key: seg.key });
    else if (seg.fallback && (await clipExists(lang, seg.fallback))) out.push({ type: "clip", key: seg.fallback });
  }
  return out;
}

/** Vrai seulement si TOUS les extraits nécessaires à cette séquence existent pour cette langue. */
export async function segmentsAvailable(segments: Segment[], lang: ClipLang): Promise<boolean> {
  const keys = new Set(segments.filter((s): s is { type: "clip"; key: string } => s.type === "clip").map((s) => s.key));
  if (keys.has("__missing__")) return false;
  const results = await Promise.all([...keys].map((key) => clipExists(lang, key)));
  return results.every(Boolean);
}

export function allFixedKeys(): readonly string[] {
  return [...FIXED_KEYS, ...OPTIONAL_KEYS];
}

export function allNumberKeys(): string[] {
  return Array.from({ length: MAX_NUMBER + 1 }, (_, n) => numberKey(n));
}
