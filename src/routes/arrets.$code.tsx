import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { MapPin } from "lucide-react";
import { networkQueryOptions } from "@/lib/network";
import { nearbyStops } from "@/lib/journey";
import { useFavorites } from "@/lib/favorites";
import { FavoriteButton } from "@/components/FavoriteButton";
import { ErrorState } from "@/components/ErrorState";
import { DetailHeaderSkeleton } from "@/components/LoadingSkeletons";
import { AppShell } from "@/components/AppShell";
import { MapPanel } from "@/components/MapPanel";
import { StopArrivals } from "@/components/StopArrivals";
import { WalkToStopLink } from "@/components/WalkToStopLink";
import { ReportIssueButton } from "@/components/ReportIssueButton";
import { useGeolocation } from "@/hooks/useGeolocation";
import { LocationPrompt } from "@/components/LocationPrompt";

export const Route = createFileRoute("/arrets/$code")({
  head: ({ params }) => {
    const title = `Arrêt ${params.code} — lignes et horaires | SOTRAVIEW`;
    const description = `Lignes SOTRACO desservant cet arrêt de Ouagadougou, prochains passages et arrêts voisins.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  component: ArretDetail,
});

function ArretDetail() {
  const { code } = useParams({ from: "/arrets/$code" });
  const { data: network, isLoading, isError, refetch } = useQuery(networkQueryOptions);
  const geo = useGeolocation();
  const { isStopFavorite, toggleStop } = useFavorites();

  if (isError) {
    return (
      <AppShell>
        <Link to="/arrets" className="text-sm text-muted-foreground hover:text-foreground">
          ← Tous les arrêts
        </Link>
        <ErrorState onRetry={() => refetch()} />
      </AppShell>
    );
  }

  if (isLoading || !network) {
    return (
      <AppShell>
        <Link to="/arrets" className="text-sm text-muted-foreground hover:text-foreground">
          ← Tous les arrêts
        </Link>
        <DetailHeaderSkeleton />
      </AppShell>
    );
  }

  const stop = network.stopByCode[code];
  if (!stop) {
    return (
      <AppShell>
        <h1 className="font-display text-2xl font-semibold">Arrêt introuvable</h1>
        <Link to="/arrets" className="mt-3 inline-block text-sm text-primary underline">
          Retour aux arrêts
        </Link>
      </AppShell>
    );
  }

  const lines = network.linesByStop[stop.code] ?? [];
  const neighbours = nearbyStops(
    network.stops.filter((s) => s.code !== stop.code),
    stop,
    5,
  );

  return (
    <AppShell>
      <Link to="/arrets" className="text-sm text-muted-foreground hover:text-foreground">
        ← Tous les arrêts
      </Link>

      <div className="mt-3 flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">{stop.name}</h1>
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin className="size-4" /> {stop.district} · {stop.lat.toFixed(4)},{" "}
            {stop.lng.toFixed(4)}
          </p>
        </div>
        <FavoriteButton
          active={isStopFavorite(stop.code)}
          onToggle={() => toggleStop(stop.code)}
          label={
            isStopFavorite(stop.code)
              ? "Retirer cet arrêt des favoris"
              : "Ajouter cet arrêt aux favoris"
          }
          className="mt-1"
        />
      </div>

      <ReportIssueButton stopCode={stop.code} subject={`Arrêt : ${stop.name}`} />

      <section className="mt-4 rounded-2xl border border-border bg-card p-4">
        <h2 className="font-display text-base font-semibold">Se rendre à cet arrêt</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Google Maps vous guide à pied depuis votre position jusqu'à l'arrêt.
        </p>
        <div className="mt-3 space-y-2">
          {geo.status !== "ok" && <LocationPrompt geo={geo} compact />}
          <WalkToStopLink
            stop={stop}
            origin={geo.position}
            label={
              geo.position
                ? "Itinéraire depuis ma position"
                : "Ouvrir l'itinéraire dans Google Maps"
            }
          />
        </div>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1fr]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold">Prochains passages</h2>
              <span className="text-xs uppercase tracking-wider text-muted-foreground">
                temps réel + horaires
              </span>
            </div>
            <div className="mt-3">
              <StopArrivals stopCode={stop.code} />
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card p-4">
            <h2 className="font-display text-lg font-semibold">Arrêts à proximité</h2>
            <ul className="mt-3 space-y-2">
              {neighbours.map(({ stop: near, km, walk }) => (
                <li key={near.code}>
                  <Link
                    to="/arrets/$code"
                    params={{ code: near.code }}
                    className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 hover:bg-secondary/60"
                  >
                    <span className="truncate text-sm">{near.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {km.toFixed(1)} km · {walk} min à pied
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="overflow-hidden rounded-2xl border border-border">
          <MapPanel
            network={network}
            highlightLines={lines}
            focusStops={[stop.code]}
            height="60vh"
          />
        </div>
      </div>
    </AppShell>
  );
}
