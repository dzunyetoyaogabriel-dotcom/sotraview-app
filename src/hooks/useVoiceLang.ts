import { useState } from "react";
import type { VoiceLang } from "@/lib/voice";

const KEY = "sotraview:voice-lang";

function readStored(): VoiceLang {
  if (typeof window === "undefined") return "off";
  try {
    const v = window.localStorage.getItem(KEY);
    if (v === "off" || v === "fr" || v === "mos" || v === "dyu") return v;
  } catch {
    /* ignore */
  }
  return "off";
}

/** Langue de lecture vocale des résultats de trajet, mémorisée sur l'appareil. */
export function useVoiceLang() {
  const [lang, setLangState] = useState<VoiceLang>(() => readStored());

  const setLang = (next: VoiceLang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(KEY, next);
    } catch {
      /* ignore */
    }
  };

  return { lang, setLang };
}
