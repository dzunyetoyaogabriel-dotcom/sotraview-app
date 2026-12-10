import type { Journey } from "@/lib/journey";
import type { Network } from "@/lib/network";

export type VoiceLang = "off" | "fr" | "mos" | "dyu";

type PhraseKey = "intro" | "walk_to" | "take_line" | "total" | "not_found";

/**
 * Modèles de phrases pour la lecture à voix haute des résultats de trajet.
 * `{ph}` est remplacé par du texte qui n'a pas besoin de traduction (noms
 * d'arrêts, numéros de ligne, chiffres) -- seul le squelette de la phrase
 * est à traduire.
 *
 * mos/dyu à compléter par l'équipe (voir les feuilles de traduction
 * partagées) : tant qu'une phrase n'est pas traduite, on lit la version
 * française plutôt que de rester muet.
 */
const PHRASES: Record<Exclude<VoiceLang, "off">, Record<PhraseKey, string>> = {
  fr: {
    intro: "Voici votre trajet.",
    walk_to: "Marchez {min} minutes jusqu'à {arret}.",
    take_line: "Prenez la ligne {ligne} jusqu'à {arret}, {min} minutes.",
    total: "Trajet total : {min} minutes.",
    not_found: "Aucun trajet en bus trouvé entre ces deux arrêts.",
  },
  mos: {
    intro: "",
    walk_to: "",
    take_line: "",
    total: "",
    not_found: "",
  },
  dyu: {
    intro: "",
    walk_to: "",
    take_line: "",
    total: "",
    not_found: "",
  },
};

function fill(template: string, vars: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ""));
}

function phrase(lang: VoiceLang, key: PhraseKey, vars: Record<string, string | number> = {}) {
  const table = lang === "off" ? PHRASES.fr : PHRASES[lang];
  const template = table[key] || PHRASES.fr[key];
  return fill(template, vars);
}

/** Construit le texte à lire à voix haute pour un trajet (ou son absence). */
export function journeyToSpeech(journey: Journey | null, network: Network, lang: VoiceLang): string {
  if (!journey) return phrase(lang, "not_found");
  const parts = [phrase(lang, "intro")];
  for (const leg of journey.legs) {
    const stopName = network.stopByCode[leg.to]?.name ?? "";
    if (leg.type === "walk") {
      parts.push(phrase(lang, "walk_to", { min: Math.round(leg.minutes), arret: stopName }));
    } else {
      const line = network.lineByCode[leg.lineCode];
      parts.push(
        phrase(lang, "take_line", {
          ligne: line?.ref ?? leg.lineCode,
          arret: stopName,
          min: Math.round(leg.minutes),
        }),
      );
    }
  }
  parts.push(phrase(lang, "total", { min: Math.round(journey.totalMinutes) }));
  return parts.join(" ");
}
