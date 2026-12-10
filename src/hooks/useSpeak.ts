import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Journey } from "@/lib/journey";
import type { Network } from "@/lib/network";
import type { VoiceLang } from "@/lib/voice";
import { journeyToSpeech } from "@/lib/voice";
import {
  buildJourneySegments,
  clipUrl,
  segmentsAvailable,
  resolveSegments,
  stopClipExists,
  stopClipUrl,
  type ClipLang,
  type Segment,
} from "@/lib/voiceClips";

/**
 * Une "lecture" en cours. `cancelled` passe à vrai quand l'utilisateur appuie
 * sur Arrêter ; `stopCurrent` interrompt immédiatement l'extrait qui joue.
 */
type Run = { cancelled: boolean; stopCurrent: (() => void) | null };

function playClip(url: string, run: Run) {
  return new Promise<void>((resolve, reject) => {
    const audio = new Audio(url);
    run.stopCurrent = () => {
      audio.pause();
      resolve();
    };
    audio.onended = () => resolve();
    audio.onerror = () => reject(new Error("clip playback failed"));
    audio.play().catch(reject);
  });
}

/**
 * Précharge un clip (le navigateur télécharge et décode le fichier) sans le
 * jouer, pour que la lecture démarre instantanément une fois son tour venu
 * -- sinon chaque transition entre deux extraits attend le chargement
 * réseau, ce qui se ressent comme un "saut" ou une coupure.
 */
function preloadClip(url: string): Promise<HTMLAudioElement> {
  return new Promise((resolve) => {
    const audio = new Audio();
    const settle = () => {
      audio.removeEventListener("canplaythrough", settle);
      audio.removeEventListener("error", settle);
      resolve(audio);
    };
    audio.addEventListener("canplaythrough", settle, { once: true });
    audio.addEventListener("error", settle, { once: true });
    audio.preload = "auto";
    audio.src = url;
    audio.load();
  });
}

function playPreloaded(audio: HTMLAudioElement, run: Run, overlapMs = 0) {
  return new Promise<void>((resolve, reject) => {
    audio.currentTime = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const done = () => {
      if (timer) clearTimeout(timer);
      resolve();
    };
    run.stopCurrent = () => {
      audio.pause();
      done();
    };
    audio.onended = done;
    audio.onerror = () => reject(new Error("clip playback failed"));
    audio
      .play()
      .then(() => {
        // Enchaînement serré : on passe au clip suivant un peu avant la fin de
        // celui-ci, pour effacer le petit délai de démarrage du lecteur audio.
        const ms = audio.duration * 1000;
        if (overlapMs > 0 && Number.isFinite(ms) && ms > overlapMs * 4) {
          timer = setTimeout(done, ms - overlapMs);
        }
      })
      .catch(reject);
  });
}

let synthWarmed = false;
/**
 * Le moteur de synthèse vocale du navigateur a un temps de démarrage
 * perceptible à son tout premier appel. On le "réveille" en silence dès le
 * début de la lecture pour qu'il soit déjà prêt quand on a besoin de dire
 * un nom d'arrêt en français au milieu d'une phrase en Mooré/Dioula.
 */
function warmUpSynth() {
  // Les voix se chargent de façon asynchrone : on les réclame tôt.
  try {
    window.speechSynthesis?.getVoices();
  } catch {
    // ignoré
  }
  if (synthWarmed || typeof window === "undefined" || !("speechSynthesis" in window)) return;
  synthWarmed = true;
  try {
    const utter = new SpeechSynthesisUtterance(" ");
    utter.volume = 0;
    window.speechSynthesis.speak(utter);
  } catch {
    // Pas grave : juste une optimisation, la lecture se fera normalement sinon.
  }
}

/**
 * Choisit la meilleure voix française disponible sur l'appareil : les voix
 * "naturelles"/neuronales (Edge, Google) sonnent bien plus proches d'une voix
 * humaine que les voix robotiques de base, ce qui adoucit la transition avec
 * les extraits enregistrés.
 */
function pickFrenchVoice(): SpeechSynthesisVoice | undefined {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return undefined;
  const fr = window.speechSynthesis.getVoices().filter((v) => v.lang?.toLowerCase().startsWith("fr"));
  if (fr.length === 0) return undefined;
  const score = (v: SpeechSynthesisVoice) => {
    let sc = 0;
    if (/natural|neural|online/i.test(v.name)) sc += 100;
    if (/google/i.test(v.name)) sc += 60;
    if (/thomas|amelie|amélie|audrey|denise|henri|vivienne|remy|rémy/i.test(v.name)) sc += 30;
    if (v.lang.replace("_", "-").toLowerCase() === "fr-fr") sc += 10;
    if (v.localService === false) sc += 5;
    return sc;
  };
  return [...fr].sort((x, y) => score(y) - score(x))[0];
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function speakBrowser(text: string, opts: { rate?: number } = {}) {
  return new Promise<void>((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window) || !text) {
      resolve();
      return;
    }
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "fr-FR";
    const voice = pickFrenchVoice();
    if (voice) utter.voice = voice;
    if (opts.rate) utter.rate = opts.rate;
    utter.onend = () => resolve();
    utter.onerror = () => resolve();
    window.speechSynthesis.speak(utter);
  });
}

async function playSegments(segments: Segment[], lang: ClipLang, run: Run) {
  // Précharge tous les extraits nécessaires en parallèle avant de commencer,
  // pour enchaîner les segments sans coupure due au chargement réseau.
  const preloaded = new Map<string, HTMLAudioElement>();
  const load = async (url: string) => {
    if (!preloaded.has(url)) preloaded.set(url, await preloadClip(url));
  };

  // Noms d'arrêts : extrait enregistré si disponible, sinon synthèse française.
  const recordedStops = new Set<string>();
  await Promise.all(
    segments.map(async (seg) => {
      if (seg.type === "clip") {
        await load(clipUrl(lang, seg.key));
      } else if (seg.type === "stop" && (await stopClipExists(lang, seg.name))) {
        recordedStops.add(seg.name);
        await load(stopClipUrl(lang, seg.name));
      }
    }),
  );
  if (run.cancelled) return;
  warmUpSynth();

  // Mooré : enchaînement plus serré (les clips ont été coupés au plus près).
  const OVERLAP = lang === "mos" ? 40 : 0;
  const play = async (url: string, nextUrl?: string) => {
    const audio = preloaded.get(url);
    if (audio) await playPreloaded(audio, run, nextUrl && nextUrl !== url ? OVERLAP : 0);
    else await playClip(url, run);
  };

  // Petites pauses régulières : entre deux extraits (rythme naturel) et autour
  // d'un mot dit par la synthèse (la transition de voix paraît voulue, pas
  // brutale). Le débit de la synthèse est légèrement ralenti, comme une annonce.
  const CLIP_GAP = lang === "mos" ? 0 : 15;
  const SYNTH_GAP = 90;
  let prev: "clip" | "synth" | null = null;
  const urlOf = (g?: Segment) =>
    !g
      ? undefined
      : g.type === "clip"
        ? clipUrl(lang, g.key)
        : g.type === "stop" && recordedStops.has(g.name)
          ? stopClipUrl(lang, g.name)
          : undefined;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (!seg) continue;
    if (run.cancelled) return;
    const useSynth = seg.type === "fr" || (seg.type === "stop" && !recordedStops.has(seg.name));
    if (prev) await sleep(useSynth || prev === "synth" ? SYNTH_GAP : CLIP_GAP);
    if (run.cancelled) return;
    // Recouvrement seulement si le segment suivant est aussi un extrait enregistré.
    const nextUrl = urlOf(segments[i + 1]);
    if (seg.type === "clip") {
      await play(clipUrl(lang, seg.key), nextUrl);
    } else if (seg.type === "stop") {
      if (recordedStops.has(seg.name)) await play(stopClipUrl(lang, seg.name), nextUrl);
      else await speakBrowser(seg.name, { rate: 0.92 });
    } else if (seg.type === "fr") {
      await speakBrowser(seg.text, { rate: 0.92 });
    }
    prev = useSynth ? "synth" : "clip";
  }
}

async function speakRemote(text: string, lang: ClipLang, run: Run) {
  const { data, error } = await supabase.functions.invoke("tts", { body: { text, lang } });
  if (error) throw error;
  if (run.cancelled) return;
  const blob = data instanceof Blob ? data : new Blob([data as BlobPart]);
  const url = URL.createObjectURL(blob);
  try {
    await new Promise<void>((resolve, reject) => {
      const audio = new Audio(url);
      run.stopCurrent = () => {
        audio.pause();
        resolve();
      };
      audio.onended = () => resolve();
      audio.onerror = () => reject(new Error("La lecture audio a échoué."));
      audio.play().catch(reject);
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Lit un trajet à voix haute.
 * - Français : synthèse du navigateur (fiable, aucune dépendance externe).
 * - Mooré/Dioula : tente d'abord les extraits enregistrés par l'équipe
 *   (voix naturelle) ; si un extrait manque encore, se rabat automatiquement
 *   sur la synthèse vocale distante (Hugging Face via la fonction `tts`).
 */
export function useSpeak() {
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const runRef = useRef<Run | null>(null);

  /** Arrête tout de suite la lecture (extraits enregistrés ou voix du navigateur). */
  const stop = useCallback(() => {
    const run = runRef.current;
    if (run) {
      run.cancelled = true;
      run.stopCurrent?.();
    }
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignoré
    }
    runRef.current = null;
    setPlaying(false);
  }, []);

  // Quitter la page (ou démonter le bouton) coupe la voix.
  useEffect(() => stop, [stop]);

  const speakJourney = async (journey: Journey | null, network: Network, lang: VoiceLang) => {
    if (lang === "off") return;
    stop(); // une seule lecture à la fois
    const run: Run = { cancelled: false, stopCurrent: null };
    runRef.current = run;
    setError(null);
    setPlaying(true);
    try {
      if (lang === "fr") {
        await speakBrowser(journeyToSpeech(journey, network, "fr"));
        return;
      }

      const segments = await resolveSegments(buildJourneySegments(journey, network, lang), lang);
      const canUseRecordedVoice = await segmentsAvailable(segments, lang);
      if (run.cancelled) return;
      if (canUseRecordedVoice) {
        await playSegments(segments, lang, run);
      } else {
        await speakRemote(journeyToSpeech(journey, network, lang), lang, run);
      }
    } catch {
      if (!run.cancelled) setError("La lecture audio a échoué. Réessayez dans un instant.");
    } finally {
      // Ne touche à l'état que si cette lecture est toujours la courante
      // (sinon on couperait l'indicateur d'une lecture plus récente).
      if (runRef.current === run) {
        runRef.current = null;
        setPlaying(false);
      }
    }
  };

  return { speakJourney, stop, playing, error };
}
