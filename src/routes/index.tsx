import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpDown,
  Bell,
  BellRing,
  Bus,
  Check,
  CloudRain,
  Footprints,
  History,
  X,
  Home,
  Briefcase,
  LocateFixed,
  Radio,
  Repeat,
  Search,
  Share2,
  Square,
  Star,
  Volume2,
} from "lucide-react";
import { networkQueryOptions, OUAGA_CENTER, type Network } from "@/lib/network";
import { nearbyStops, planAlternatives, type Journey } from "@/lib/journey";
import { useFavorites } from "@/lib/favorites";
import { useQuickPlaces } from "@/lib/quickPlaces";
import { useArrivalAlert } from "@/hooks/useArrivalAlert";
import { useVoiceLang } from "@/hooks/useVoiceLang";
import { useSpeak } from "@/hooks/useSpeak";
import { useRainWarning } from "@/hooks/useRainWarning";
import { useRecentJourneys } from "@/hooks/useRecentJourneys";
import { cn } from "@/lib/utils";
import { FavoriteButton } from "@/components/FavoriteButton";
import { AppShell } from "@/components/AppShell";
import { StopSelect } from "@/components/StopSelect";
import { JourneyCard, LineBadge } from "@/components/JourneyCard";
import { MapPanel } from "@/components/MapPanel";
import { StopArrivals } from "@/components/StopArrivals";
import { ErrorState } from "@/components/ErrorState";
import { StopArrivalCardsSkeleton } from "@/components/LoadingSkeletons";
import { Button } from "@/components/ui/button";
import { arrivalsAtStop, formatEta, useLiveBuses } from "@/lib/live";
import { useGeolocation } from "@/hooks/useGeolocation";
import { LocationPrompt } from "@/components/LocationPrompt";

const JOURNEY_STORAGE_KEY = "sotraview:current-journey";

type StoredJourney = {
  from: string | null;
  to: string | null;
  submitted: { from: string; to: string } | null;
};

function readStoredJourney(): StoredJourney {
  if (typeof window === "undefined") return { from: null, to: null, submitted: null };
  try {
    const raw = window.sessionStorage.getItem(JOURNEY_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as StoredJourney;
  } catch {
    /* ignore */
  }
  return { from: null, to: null, submitted: null };
}

function writeStoredJourney(value: StoredJourney) {
  try {
    window.sessionStorage.setItem(JOURNEY_STORAGE_KEY, JSON.stringify(value));
  } catch {
    /* ignore, ex. mode navigation privée */
  }
}

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>) => ({
    from: typeof search["from"] === "string" ? (search["from"] as string) : undefined,
    to: typeof search["to"] === "string" ? (search["to"] as string) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "SOTRAVIEW — itinéraires bus SOTRACO à Ouagadougou" },
      {
        name: "description",
        content:
          "Calculez votre trajet en bus SOTRACO à Ouagadougou : itinéraires avec correspondances, arrêts à proximité, prochains passages en temps réel et carte du réseau.",
      },
      { property: "og:title", content: "SOTRAVIEW — itinéraires bus SOTRACO à Ouagadougou" },
      {
        property: "og:description",
        content:
          "Itinéraires, arrêts proches, prochains passages en temps réel et carte interactive du réseau SOTRACO de Ouagadougou.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Accueil,
});

function Accueil() {
  const searchParams = Route.useSearch();
  const { data: network, isLoading, isError, refetch } = useQuery(networkQueryOptions);
  const [from, setFrom] = useState<string | null>(
    () => searchParams.from ?? readStoredJourney().from,
  );
  const [to, setTo] = useState<string | null>(() => searchParams.to ?? readStoredJourney().to);
  const [submitted, setSubmitted] = useState<{ from: string; to: string } | null>(() => {
    if (searchParams.from && searchParams.to) {
      return { from: searchParams.from, to: searchParams.to };
    }
    return readStoredJourney().submitted;
  });

  // Garde le trajet en cours (départ, arrivée, résultat) le temps de la
  // session : changer d'onglet puis revenir sur "Itinéraire" ne doit rien
  // effacer. Repart à zéro seulement si le client change lui-même de
  // destination, ou ferme l'onglet/navigateur (sessionStorage).
  useEffect(() => {
    writeStoredJourney({ from, to, submitted });
  }, [from, to, submitted]);

  const geo = useGeolocation();
  const position = geo.position;
  const liveBuses = useLiveBuses(network);
  const {
    favoriteStops,
    favoriteLines,
    hydrated,
    isStopFavorite,
    toggleStop,
    isLineFavorite,
    toggleLine,
  } = useFavorites();
  const quickPlaces = useQuickPlaces();
  const { recent, record: recordRecent, remove: removeRecent, clear: clearRecent } = useRecentJourneys();

  const journeys = useMemo(() => {
    if (!network || !submitted) return [];
    return planAlternatives(network, submitted.from, submitted.to);
  }, [network, submitted]);

  const hasWalkingLeg = journeys.some((j) => j.legs.some((l) => l.type === "walk"));
  const rain = useRainWarning();

  const around = useMemo(() => {
    if (!network) return [];
    return nearbyStops(network.stops, position ?? OUAGA_CENTER, 6);
  }, [network, position]);

  const closest = around[0];

  // Bus circulant sur les lignes de l'itinéraire proposé
  const journeyLines = useMemo(
    () =>
      journeys[0] ? journeys[0].legs.flatMap((l) => (l.type === "bus" ? [l.lineCode] : [])) : [],
    [journeys],
  );
  const journeyBuses = useLiveBuses(network, journeyLines.length ? journeyLines : undefined);

  // ETA en direct du prochain bus a l'arret de montee du premier itineraire propose
  const boardingStopCode = journeys[0]?.legs.find((l) => l.type === "bus")?.from;
  const boardingArrival =
    network && boardingStopCode
      ? arrivalsAtStop(network, journeyBuses, boardingStopCode, 1)[0]
      : undefined;
  const boardingStop = boardingStopCode ? network?.stopByCode[boardingStopCode] : undefined;

  // Trajet à pied depuis la position de l'utilisateur jusqu'à l'arrêt de départ choisi
  const walkPath = useMemo(() => {
    if (!network || !position) return null;
    const target = network.stopByCode[from ?? ""];
    if (!target) return null;
    return [position, { lat: target.lat, lng: target.lng }];
  }, [network, position, from]);

  // Quand la position arrive et qu'aucun départ n'est choisi, on pré-remplit l'arrêt le plus proche.
  useEffect(() => {
    if (geo.status === "ok" && closest && !from) setFrom(closest.stop.code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo.status, closest?.stop.code]);

  return (
    <AppShell>
      <section className="hero-block rounded-3xl p-6 text-[var(--hero-fg)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs uppercase tracking-[0.22em] opacity-80">Ouagadougou · SOTRACO</p>
          <span className="flex items-center gap-1.5 rounded-full bg-[var(--hero-fg)]/15 px-2.5 py-1 text-xs font-medium">
            <Radio className="size-3 animate-pulse" />
            {isLoading ? "Chargement…" : `${liveBuses.length} bus en circulation`}
          </span>
        </div>
        <h1 className="mt-2 font-display text-3xl font-semibold leading-tight">
          Où allez-vous aujourd'hui ?
        </h1>
        <p className="mt-2 max-w-lg text-sm opacity-90">
          {geo.status === "ok" && closest
            ? `Vous êtes près de « ${closest.stop.name} » — ${closest.walk} min à pied.`
            : "Trouvez le bon bus, les correspondances et le temps de marche, arrêt par arrêt."}
        </p>

        <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
          <StopSelect
            stops={network?.stops ?? []}
            value={quickPlaces.home}
            onChange={(code) => {
              quickPlaces.setHome(code);
              setFrom(code);
            }}
            placeholder="Domicile"
            variant="chip"
            icon={<Home className="size-3.5 shrink-0" />}
          />
          <StopSelect
            stops={network?.stops ?? []}
            value={quickPlaces.work}
            onChange={(code) => {
              quickPlaces.setWork(code);
              setFrom(code);
            }}
            placeholder="Travail"
            variant="chip"
            icon={<Briefcase className="size-3.5 shrink-0" />}
          />
          {favoriteStops
            .filter((code) => code !== quickPlaces.home && code !== quickPlaces.work)
            .slice(0, 4)
            .map((code) => {
              const stop = network?.stopByCode[code];
              if (!stop) return null;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => setFrom(code)}
                  className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-card px-3.5 text-sm hover:bg-secondary"
                >
                  <Star className="size-3.5 shrink-0 fill-current text-primary" />
                  {stop.name}
                </button>
              );
            })}
        </div>

        {recent.length > 0 && (
          <div className="mt-2 flex items-center gap-2 overflow-x-auto pb-1">
            <History className="size-3.5 shrink-0 text-[var(--hero-fg)]/70" />
            {recent.map((j) => {
              const fromName = network?.stopByCode[j.from]?.name ?? j.from;
              const toName = network?.stopByCode[j.to]?.name ?? j.to;
              return (
                <span
                  key={`${j.from}-${j.to}`}
                  className="flex h-8 shrink-0 items-center rounded-full bg-[var(--hero-fg)]/10 text-xs text-[var(--hero-fg)]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setFrom(j.from);
                      setTo(j.to);
                      setSubmitted({ from: j.from, to: j.to });
                    }}
                    className="h-8 whitespace-nowrap rounded-l-full pl-3 pr-1.5 hover:bg-[var(--hero-fg)]/15"
                  >
                    {fromName} → {toName}
                  </button>
                  <button
                    type="button"
                    aria-label={`Supprimer le trajet ${fromName} vers ${toName}`}
                    onClick={() => removeRecent(j)}
                    className="flex h-8 w-7 items-center justify-center rounded-r-full hover:bg-[var(--hero-fg)]/15"
                  >
                    <X className="size-3.5" />
                  </button>
                </span>
              );
            })}
            <button
              type="button"
              onClick={clearRecent}
              className="h-8 shrink-0 whitespace-nowrap rounded-full px-3 text-xs underline underline-offset-2 opacity-80 hover:opacity-100"
            >
              Tout effacer
            </button>
          </div>
        )}

        <div className="mt-5 space-y-3 rounded-2xl bg-card p-4 text-card-foreground">
          <StopSelect
            stops={network?.stops ?? []}
            value={from}
            onChange={setFrom}
            placeholder="Départ"
          />
          {geo.status !== "ok" ? (
            <LocationPrompt geo={geo} compact />
          ) : (
            closest &&
            closest.stop.code !== from && (
              <button
                type="button"
                onClick={() => setFrom(closest.stop.code)}
                className="flex items-center gap-1.5 text-xs font-medium text-primary"
              >
                <LocateFixed className="size-3.5" /> Partir de « {closest.stop.name} »
              </button>
            )
          )}

          <div className="flex justify-center">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setFrom(to);
                setTo(from);
              }}
              className="gap-1.5 text-muted-foreground"
            >
              <ArrowUpDown className="size-4" /> Inverser
            </Button>
          </div>
          <StopSelect
            stops={network?.stops ?? []}
            value={to}
            onChange={setTo}
            placeholder="Arrivée"
          />
          <Button
            className="h-12 w-full gap-2 rounded-xl text-base"
            disabled={!from || !to || from === to}
            onClick={() => {
              if (!from || !to) return;
              setSubmitted({ from, to });
              recordRecent({ from, to });
            }}
          >
            <Search className="size-4" /> Rechercher un itinéraire
          </Button>
        </div>
      </section>

      {isError && <ErrorState onRetry={() => refetch()} />}
      {isLoading && <p className="mt-6 text-sm text-muted-foreground">Chargement du réseau…</p>}

      {network && hydrated && (favoriteStops.length > 0 || favoriteLines.length > 0) && (
        <section className="mt-6">
          <h2 className="flex items-center gap-2 font-display text-xl font-semibold">
            <Star className="size-4 fill-current text-primary" /> Mes favoris
          </h2>
          <div className="mt-3 space-y-3">
            {favoriteStops.map((code) => {
              const stop = network.stopByCode[code];
              if (!stop) return null;
              return (
                <article key={code} className="rounded-2xl border border-border bg-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      to="/arrets/$code"
                      params={{ code: stop.code }}
                      className="min-w-0 hover:underline"
                    >
                      <span className="block truncate font-display font-semibold">{stop.name}</span>
                      <span className="text-xs text-muted-foreground">{stop.district}</span>
                    </Link>
                    <FavoriteButton
                      active
                      onToggle={() => toggleStop(code)}
                      label="Retirer cet arrêt des favoris"
                    />
                  </div>
                  <div className="mt-3">
                    <StopArrivals stopCode={stop.code} maxLines={3} compact />
                  </div>
                </article>
              );
            })}

            {favoriteLines.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {favoriteLines.map((code) => {
                  const line = network.lineByCode[code];
                  if (!line) return null;
                  return (
                    <Link
                      key={code}
                      to="/lignes/$code"
                      params={{ code }}
                      className="flex items-center gap-2 rounded-full border border-border bg-card py-1.5 pl-1.5 pr-3 text-sm hover:bg-secondary/60"
                    >
                      <LineBadge network={network} code={code} />
                      <span className="max-w-[10rem] truncate">{line.name}</span>
                      <FavoriteButton
                        active
                        onToggle={() => toggleLine(code)}
                        label="Retirer cette ligne des favoris"
                        className="size-6"
                      />
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {submitted && network && (
        <section className="mt-6">
          {hasWalkingLeg && (rain?.raining || rain?.soonRaining) && (
            <div className="mb-3 flex items-center gap-2 rounded-xl border border-border bg-muted p-2.5 text-xs text-foreground/80">
              <CloudRain className="size-3.5 shrink-0" />
              {rain.raining
                ? "Il pleut actuellement à Ouagadougou — prévoyez un peu plus de temps pour les portions à pied."
                : "Pluie probable dans l'heure à Ouagadougou — prévoyez un peu plus de temps pour les portions à pied."}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold">Itinéraires proposés</h2>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => {
                  const reversed = { from: submitted.to, to: submitted.from };
                  setFrom(reversed.from);
                  setTo(reversed.to);
                  setSubmitted(reversed);
                  recordRecent(reversed);
                }}
              >
                <Repeat className="size-3.5" /> Trajet retour
              </Button>
              <SpeakTripButton journey={journeys[0] ?? null} network={network} />
              <ShareTripButton from={submitted.from} to={submitted.to} />
            </div>
          </div>
          {journeys.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Aucun trajet en bus trouvé entre ces deux arrêts.
            </p>
          ) : (
            <div className="mt-3 space-y-4">
              {journeys.map((journey, i) => (
                <JourneyCard
                  key={i}
                  network={network}
                  journey={journey}
                  index={i}
                  userPosition={position}
                />
              ))}

              {boardingStop && (
                <div className="flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4">
                  <span className="relative flex size-2.5 shrink-0">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-75" />
                    <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      Prochain bus à {boardingStop.name}
                    </p>
                    <p className="text-xs text-muted-foreground">Suivi en direct ci-dessous</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <div className="flex items-center gap-1.5 font-display text-lg font-semibold text-primary">
                      <Radio className="size-4" />
                      {boardingArrival ? formatEta(boardingArrival.minutes) : "—"}
                    </div>
                    {boardingArrival && (
                      <BoardingNotifyBell minutes={boardingArrival.minutes} stopName={boardingStop.name} />
                    )}
                  </div>
                </div>
              )}

              <div className="overflow-hidden rounded-2xl border border-border">
                <MapPanel
                  network={network}
                  highlightLines={journeyLines}
                  focusStops={[submitted.from, submitted.to]}
                  userPosition={position}
                  walkPath={walkPath}
                  buses={journeyBuses}
                  height="45vh"
                />
              </div>
            </div>
          )}
        </section>
      )}

      <section className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold">Autour de vous</h2>
          <LocationPrompt geo={geo} compact />
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {geo.status === "ok"
            ? "Arrêts et prochains passages autour de votre position"
            : geo.status === "locating"
              ? "Recherche de votre position…"
              : "Position non partagée — affichage depuis la Place de la Nation"}
        </p>

        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <div className="space-y-3">
            {isLoading ? (
              <StopArrivalCardsSkeleton />
            ) : (
              around.slice(0, 3).map(({ stop, km, walk }) => (
                <article
                  key={stop.code}
                  className={`rounded-2xl border p-4 transition-colors ${
                    from === stop.code ? "border-primary/40 bg-primary/5" : "border-border bg-card"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      to="/arrets/$code"
                      params={{ code: stop.code }}
                      className="min-w-0 hover:underline"
                    >
                      <span className="block truncate font-display font-semibold">{stop.name}</span>
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Footprints className="size-3" /> {walk} min · {km.toFixed(1)} km ·{" "}
                        {stop.district}
                      </span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => setFrom(stop.code)}
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium ${
                        from === stop.code
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {from === stop.code ? "Sur la carte" : "Voir le trajet"}
                    </button>
                  </div>
                  <div className="mt-3">
                    <StopArrivals stopCode={stop.code} maxLines={3} compact />
                  </div>
                </article>
              ))
            )}

            {around.length > 3 && (
              <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
                {around.slice(3).map(({ stop, km, walk }) => (
                  <li key={stop.code}>
                    <Link
                      to="/arrets/$code"
                      params={{ code: stop.code }}
                      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-secondary/60"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{stop.name}</span>
                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                          <Footprints className="size-3" /> {walk} min · {km.toFixed(1)} km
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-wrap justify-end gap-1">
                        {network &&
                          (network.linesByStop[stop.code] ?? []).map((code) => (
                            <LineBadge key={code} network={network} code={code} />
                          ))}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {network && (
            <div className="overflow-hidden rounded-2xl border border-border lg:sticky lg:top-20 lg:self-start">
              <MapPanel
                network={network}
                focusStops={around.map((a) => a.stop.code)}
                userPosition={position}
                walkPath={walkPath}
                height="52vh"
              />
            </div>
          )}
        </div>
      </section>

      <section className="mt-8 rounded-2xl border border-border bg-sand p-5">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
          <Bus className="size-5 text-primary" /> Le réseau en un coup d'œil
        </h2>
        <div className="mt-3 grid grid-cols-3 gap-3 text-center">
          <Stat value={network?.lines.length ?? 0} label="Lignes" />
          <Stat value={network?.stops.length ?? 0} label="Arrêts" />
          <Stat value={liveBuses.length} label="Bus suivis" />
        </div>
        <Link
          to="/lignes"
          className="mt-4 inline-block text-sm font-medium text-primary underline underline-offset-4"
        >
          Voir toutes les lignes SOTRACO
        </Link>
      </section>
    </AppShell>
  );
}

function SpeakTripButton({ journey, network }: { journey: Journey | null; network: Network }) {
  const { lang: voiceLang } = useVoiceLang();
  const { speakJourney, stop, playing, error } = useSpeak();

  // Si l'utilisateur coupe l'assistance vocale pendant une lecture, on s'arrête.
  useEffect(() => {
    if (voiceLang === "off") stop();
  }, [voiceLang, stop]);

  // Un nouvel itinéraire remplace l'ancien : on ne continue pas à lire l'ancien trajet.
  useEffect(() => {
    stop();
  }, [journey, stop]);

  if (voiceLang === "off") return null;

  return (
    <div className="flex flex-col items-end gap-1">
      {playing ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={stop}
          aria-label="Arrêter la lecture vocale"
          className="gap-1.5 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          <Square className="size-3.5 fill-current" />
          Arrêter
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => speakJourney(journey, network, voiceLang)}
          className="gap-1.5"
        >
          <Volume2 className="size-3.5" />
          Écouter
        </Button>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

function ShareTripButton({ from, to }: { from: string; to: string }) {
  const [copied, setCopied] = useState(false);

  const buildUrl = () => {
    const url = new URL(window.location.href);
    url.search = "";
    url.searchParams.set("from", from);
    url.searchParams.set("to", to);
    return url.toString();
  };

  const handleShare = async () => {
    const url = buildUrl();
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: "Mon trajet SOTRAVIEW", url });
        return;
      } catch {
        // Partage annulé ou indisponible : on retombe sur la copie du lien.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  };

  return (
    <Button type="button" variant="outline" size="sm" onClick={handleShare} className="shrink-0 gap-1.5">
      {copied ? <Check className="size-3.5" /> : <Share2 className="size-3.5" />}
      {copied ? "Lien copié" : "Partager"}
    </Button>
  );
}

function BoardingNotifyBell({ minutes, stopName }: { minutes: number; stopName: string }) {
  const alert = useArrivalAlert(minutes, `Arrêt ${stopName}`);
  if (alert.permission === "unsupported" || alert.permission === "denied") return null;
  return (
    <button
      type="button"
      onClick={() => (alert.watching ? alert.disable() : alert.enable())}
      title={alert.watching ? "Ne plus me prévenir" : "Me prévenir quand le bus approche"}
      aria-pressed={alert.watching}
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-full border transition-colors",
        alert.watching
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border text-muted-foreground hover:text-foreground",
      )}
    >
      {alert.watching ? <BellRing className="size-4" /> : <Bell className="size-4" />}
    </button>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-xl bg-card px-3 py-4">
      <p className="font-display text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}
