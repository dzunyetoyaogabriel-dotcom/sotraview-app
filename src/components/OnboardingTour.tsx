import { useEffect, useState } from "react";
import { Bus, MapPinned, Radio, Star } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const ONBOARDING_SEEN_KEY = "sotraview:onboarding-seen";
const SEEN_KEY = ONBOARDING_SEEN_KEY;

const STEPS = [
  {
    icon: Bus,
    title: "Bienvenue sur SOTRAVIEW",
    text: "Ouagadougou grandit, son réseau de bus aussi — mais savoir quand un bus va vraiment passer reste souvent un pari. SOTRAVIEW vous montre les bus SOTRACO en direct, calcule votre trajet, et vous guide jusqu'à votre arrêt.",
  },
  {
    icon: MapPinned,
    title: "Trouvez votre trajet",
    text: "Dans l'onglet Itinéraire, choisissez votre point de départ et votre destination. L'application calcule le trajet le plus rapide, avec les changements de bus si nécessaire.",
  },
  {
    icon: Radio,
    title: "Suivez votre bus en direct",
    text: "Une fois votre ligne choisie, suivez sa position sur la carte et son temps d'arrivée estimé, directement à votre arrêt.",
  },
  {
    icon: Star,
    title: "Gagnez du temps au quotidien",
    text: "Ajoutez vos arrêts et lignes habituels en favoris pour les retrouver en un coup d'œil. Vous pouvez aussi installer SOTRAVIEW sur l'écran d'accueil de votre téléphone, comme une vraie application.",
  },
];

/**
 * Tutoriel de bienvenue -- affiché une seule fois, à la toute première
 * ouverture de l'application (mémorisé dans le navigateur). Rendu une seule
 * fois, tout en haut de l'arbre (voir __root.tsx), donc visible quelle que
 * soit la page par laquelle la personne arrive.
 */
export function OnboardingTour() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem(SEEN_KEY)) setOpen(true);
    } catch {
      // stockage indisponible -- on ne bloque pas l'usager pour autant,
      // le tutoriel s'affichera simplement à nouveau la prochaine fois.
    }
  }, []);

  const close = () => {
    setOpen(false);
    try {
      window.localStorage.setItem(SEEN_KEY, "1");
    } catch {
      /* ignore */
    }
  };

  const current = STEPS[step]!;
  const Icon = current.icon;
  const isLast = step === STEPS.length - 1;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="max-w-sm rounded-3xl p-6">
        <DialogHeader className="items-center text-center">
          {step === 0 ? (
            <>
              <DialogTitle className="sr-only">{current.title}</DialogTitle>
              <img src="/icon-512.png" alt="" className="size-24" />
              <p className="mt-3 font-display text-2xl font-semibold">SOTRAVIEW</p>
              <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                la SOTRACO sous vos yeux
              </p>
            </>
          ) : (
            <>
              <span className="grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground">
                <Icon className="size-7" />
              </span>
              <DialogTitle className="mt-3 font-display text-xl">{current.title}</DialogTitle>
            </>
          )}
          <DialogDescription className="text-sm leading-relaxed">{current.text}</DialogDescription>
        </DialogHeader>

        <div className="mt-2 flex items-center justify-center gap-1.5">
          {STEPS.map((_, i) => (
            <span
              key={i}
              className={cn(
                "h-1.5 rounded-full transition-all",
                i === step ? "w-5 bg-primary" : "w-1.5 bg-border",
              )}
            />
          ))}
        </div>

        <DialogFooter className="mt-2 flex-row items-center justify-between gap-2 sm:justify-between">
          {isLast ? (
            <span />
          ) : (
            <Button type="button" variant="ghost" size="sm" onClick={close}>
              Passer
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            onClick={() => (isLast ? close() : setStep((s) => s + 1))}
          >
            {isLast ? "Commencer" : "Suivant"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
