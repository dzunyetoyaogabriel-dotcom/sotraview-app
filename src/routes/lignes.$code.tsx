import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Clock, Ticket } from "lucide-react";
import { networkQueryOptions } from "@/lib/network";
import { nextDepartures } from "@/lib/journey";
import { useFavorites } from "@/lib/favorites";
import { FavoriteButton } from "@/components/FavoriteButton";
import { ErrorState } from "@/components/ErrorState";
import { DetailHeaderSkeleton } from "@/components/LoadingSkeletons";
import { AppShell } from "@/components/AppShell";
import { MapPanel } from "@/components/MapPanel";
import { ReportIssueButton } from "@/components/ReportIssueButton";
import { RecentReportsBanner } from "@/components/RecentReportsBanner";

export const Route = createFileRoute("/lignes/$code")({
  head: ({ params }) => {
    const title = `Ligne ${params.code} SOTRACO — arrêts et horaires | SOTRAVIEW`;
    const description = `Parcours détaillé, arrêts, fréquence et horaires de la ligne ${params.code} du réseau SOTRACO à Ouagadougou.`;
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
  component: LigneDetail,
});

function LigneDetail() {
  const { code } = useParams({ from: "/lignes/$code" });
  const { data: network, isLoading, isError, refetch } = useQuery(networkQueryOptions);
  const { isLineFavorite, toggleLine } = useFavorites();

  const line = network?.lineByCode[code];
  const seq = network?.stopsByLine[code] ?? [];

  if (isError) {
    return (
      <AppShell>
        <Link to="/lignes" className="text-sm text-muted-foreground hover:text-foreground">
          ← Toutes les lignes
        </Link>
        <ErrorState onRetry={() => refetch()} />
      </AppShell>
    );
  }

  if (isLoading || !network) {
    return (
      <AppShell>
        <Link to="/lignes" className="text-sm text-muted-foreground hover:text-foreground">
          ← Toutes les lignes
        </Link>
        <DetailHeaderSkeleton />
      </AppShell>
    );
  }

  if (!line) {
    return (
      <AppShell>
        <h1 className="font-display text-2xl font-semibold">Ligne introuvable</h1>
        <Link to="/lignes" className="mt-3 inline-block text-sm text-primary underline">
          Retour aux lignes
        </Link>
      </AppShell>
    );
  }

  const departures = nextDepartures(line, new Date(), 4);

  return (
    <AppShell>
      <Link to="/lignes" className="text-sm text-muted-foreground hover:text-foreground">
        ← Toutes les lignes
      </Link>

      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="grid size-12 place-items-center rounded-2xl font-display text-lg font-bold text-white"
            style={{ backgroundColor: line.color }}
          >
            {line.code}
          </span>
          <div>
            <h1 className="font-display text-2xl font-semibold">{line.name}</h1>
            <p className="text-sm text-muted-foreground">{seq.length} arrêts</p>
          </div>
        </div>
        <FavoriteButton
          active={isLineFavorite(line.code)}
          onToggle={() => toggleLine(line.code)}
          label={
            isLineFavorite(line.code)
              ? "Retirer cette ligne des favoris"
              : "Ajouter cette ligne aux favoris"
          }
        />
      </div>

      <ReportIssueButton lineCode={line.code} subject={`Ligne ${line.code} : ${line.name}`} />

      <div className="mt-3">
        <RecentReportsBanner lineCode={line.code} />
      </div>

      <div className="mt-4 flex flex-wrap gap-2 text-xs">
        <span className="flex items-center gap-1 rounded-full bg-secondary px-3 py-1.5">
          <Clock className="size-3.5" /> Toutes les {line.headway_min} min
        </span>
        <span className="rounded-full bg-secondary px-3 py-1.5">
          Service {line.first_departure.slice(0, 5)} – {line.last_departure.slice(0, 5)}
        </span>
        <span className="flex items-center gap-1 rounded-full bg-secondary px-3 py-1.5">
          <Ticket className="size-3.5" /> {line.fare_fcfa} FCFA
        </span>
      </div>

      {departures.length > 0 && (
        <p className="mt-3 text-sm text-muted-foreground">
          Prochains départs du terminus :{" "}
          <strong className="text-foreground">{departures.join(" · ")}</strong>
        </p>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1.1fr]">
        <ol className="rounded-2xl border border-border bg-card p-4">
          {seq.map((ls, i) => {
            const stop = network.stopByCode[ls.stop_code];
            if (!stop) return null;
            return (
              <li key={ls.stop_code} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <span
                    className="mt-1.5 size-3 rounded-full border-2 border-background"
                    style={{ backgroundColor: line.color }}
                  />
                  {i < seq.length - 1 && (
                    <span className="w-0.5 flex-1" style={{ backgroundColor: line.color }} />
                  )}
                </div>
                <Link
                  to="/arrets/$code"
                  params={{ code: stop.code }}
                  className="flex-1 border-b border-border/60 pb-3 pt-0.5 last:border-0"
                >
                  <p className="font-medium hover:text-primary">{stop.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {stop.district} · +{ls.minutes_from_start} min
                  </p>
                </Link>
              </li>
            );
          })}
        </ol>

        <div className="overflow-hidden rounded-2xl border border-border">
          <MapPanel network={network} highlightLines={[line.code]} height="60vh" />
        </div>
      </div>
    </AppShell>
  );
}
