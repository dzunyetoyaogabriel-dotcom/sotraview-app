import { createFileRoute, Link } from "@tanstack/react-router";
import { Info, Laptop, Moon, RotateCcw, Star, Sun, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useTheme, type Theme } from "@/hooks/useTheme";
import { useGeolocation } from "@/hooks/useGeolocation";
import { useFavorites } from "@/lib/favorites";
import { useVoiceLang } from "@/hooks/useVoiceLang";
import type { VoiceLang } from "@/lib/voice";
import { ONBOARDING_SEEN_KEY } from "@/components/OnboardingTour";
import { ReportIssueButton } from "@/components/ReportIssueButton";
import { InstallSection, OfflineSection, UpdateSection } from "@/components/PwaSettings";

export const Route = createFileRoute("/parametres")({
  head: () => ({
    meta: [
      { title: "Paramètres | SOTRAVIEW" },
      {
        name: "description",
        content: "Personnalisez l'apparence et les préférences de SOTRAVIEW.",
      },
    ],
  }),
  component: ParametresPage,
});

const THEME_OPTIONS: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Clair", icon: Sun },
  { value: "dark", label: "Sombre", icon: Moon },
  { value: "system", label: "Système", icon: Laptop },
];

const VOICE_OPTIONS: { value: VoiceLang; label: string }[] = [
  { value: "off", label: "Désactivée" },
  { value: "fr", label: "Français" },
  { value: "mos", label: "Mooré" },
  { value: "dyu", label: "Dioula" },
];

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <h2 className="font-display text-base font-semibold">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function ParametresPage() {
  const { theme, setTheme } = useTheme();
  const { lang: voiceLang, setLang: setVoiceLang } = useVoiceLang();
  const geo = useGeolocation();
  const { favoriteStops, favoriteLines, clearAll } = useFavorites();

  const geoEnabled = geo.watching || geo.status === "ok" || geo.status === "locating";
  const hasFavorites = favoriteStops.length > 0 || favoriteLines.length > 0;

  const resetOnboarding = () => {
    try {
      window.localStorage.removeItem(ONBOARDING_SEEN_KEY);
    } catch {
      /* ignore */
    }
    window.location.reload();
  };

  const resetFavorites = () => {
    if (!hasFavorites) return;
    if (window.confirm("Retirer tous vos arrêts et lignes favoris ?")) {
      clearAll();
    }
  };

  return (
    <AppShell>
      <h1 className="font-display text-2xl font-semibold">Paramètres</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Ces réglages sont mémorisés uniquement sur cet appareil.
      </p>

      <div className="mt-5 flex flex-col gap-4">
        <Section title="Apparence" description="Choisissez comment SOTRAVIEW s'affiche.">
          <div className="grid grid-cols-3 gap-2">
            {THEME_OPTIONS.map((option) => {
              const Icon = option.icon;
              const active = theme === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setTheme(option.value)}
                  className={`flex flex-col items-center gap-1.5 rounded-xl border px-3 py-3 text-xs font-medium transition-colors ${
                    active
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border text-muted-foreground hover:bg-secondary"
                  }`}
                >
                  <Icon className="size-5" />
                  {option.label}
                </button>
              );
            })}
          </div>
        </Section>

        <Section
          title="Localisation automatique"
          description="Utilise votre position pour proposer l'arrêt le plus proche et centrer la carte."
        >
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium">
                {geoEnabled ? "Activée" : "Désactivée"}
              </p>
              {geo.message && <p className="mt-0.5 text-xs text-muted-foreground">{geo.message}</p>}
            </div>
            <Switch
              checked={geoEnabled}
              onCheckedChange={(checked) => (checked ? geo.locate() : geo.disable())}
              aria-label="Activer la localisation automatique"
            />
          </div>
        </Section>

        <Section title="Mes favoris" description="Arrêts et lignes enregistrés pour un accès rapide.">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Star className="size-4" />
              {favoriteStops.length} arrêt{favoriteStops.length > 1 ? "s" : ""} ·{" "}
              {favoriteLines.length} ligne{favoriteLines.length > 1 ? "s" : ""}
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!hasFavorites}
              onClick={resetFavorites}
            >
              <Trash2 className="size-4" />
              Réinitialiser
            </Button>
          </div>
        </Section>

        <Section
          title="Assistance vocale"
          description="Lit à voix haute le trajet trouvé, dans la langue choisie."
        >
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {VOICE_OPTIONS.map((option) => {
              const active = voiceLang === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setVoiceLang(option.value)}
                  className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border text-muted-foreground hover:bg-secondary"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Le Mooré et le Dioula sont en cours de finalisation par l'équipe — le français sera lu
            en attendant si une phrase manque.
          </p>
        </Section>

        <InstallSection />
        <OfflineSection />
        <UpdateSection />

        <Section
          title="Nous écrire"
          description="Un arrêt mal placé, un horaire faux, une idée d'amélioration ? Écrivez-nous directement."
        >
          <ReportIssueButton subject="Remarque générale" triggerLabel="Écrire à l'équipe" triggerVariant="default" />
        </Section>

        <Section title="Aide" description="Revoir la présentation de l'application.">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={resetOnboarding}>
              <RotateCcw className="size-4" />
              Revoir la visite guidée
            </Button>
            <Button type="button" variant="outline" size="sm" asChild>
              <Link to="/a-propos">
                <Info className="size-4" />
                À propos de SOTRAVIEW
              </Link>
            </Button>
          </div>
        </Section>

        <p className="px-1 text-center text-xs text-muted-foreground">
          SOTRAVIEW · la SOTRACO sous vos yeux — Ouagadougou
        </p>
      </div>
    </AppShell>
  );
}
