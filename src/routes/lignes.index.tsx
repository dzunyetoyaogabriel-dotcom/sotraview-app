import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Clock, Ticket } from "lucide-react";
import { networkQueryOptions } from "@/lib/network";
import { AppShell } from "@/components/AppShell";
import { ErrorState } from "@/components/ErrorState";
import { LineCardsSkeleton } from "@/components/LoadingSkeletons";

export const Route = createFileRoute("/lignes/")({
  head: () => ({
    meta: [
      { title: "Lignes de bus SOTRACO à Ouagadougou | SOTRAVIEW" },
      {
        name: "description",
        content:
          "Toutes les lignes de bus SOTRACO de Ouagadougou : parcours, fréquences, horaires de premier et dernier départ et tarifs.",
      },
      { property: "og:title", content: "Lignes de bus SOTRACO à Ouagadougou" },
      {
        property: "og:description",
        content: "Parcours, fréquences et tarifs des lignes SOTRACO de Ouagadougou.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LignesPage,
});

function LignesPage() {
  const { data: network, isLoading, isError, refetch } = useQuery(networkQueryOptions);

  return (
    <AppShell>
      <h1 className="font-display text-2xl font-semibold">Lignes SOTRACO</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {network ? `${network.lines.length} lignes en service à Ouagadougou` : "Chargement…"}
      </p>

      {isError && <ErrorState onRetry={() => refetch()} />}
      {isLoading && <LineCardsSkeleton />}

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {network?.lines.map((line) => {
          const seq = network.stopsByLine[line.code] ?? [];
          return (
            <Link
              key={line.code}
              to="/lignes/$code"
              params={{ code: line.code }}
              className="group rounded-2xl border border-border bg-card p-4 transition-shadow hover:shadow-md"
            >
              <div className="flex items-center gap-3">
                <span
                  className="grid size-10 shrink-0 place-items-center rounded-xl font-display text-sm font-bold text-white"
                  style={{ backgroundColor: line.color }}
                >
                  {line.code}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-medium">{line.name}</p>
                  <p className="text-xs text-muted-foreground">{seq.length} arrêts desservis</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Clock className="size-3.5" /> toutes les {line.headway_min} min
                </span>
                <span>
                  {line.first_departure.slice(0, 5)} – {line.last_departure.slice(0, 5)}
                </span>
                <span className="flex items-center gap-1">
                  <Ticket className="size-3.5" /> {line.fare_fcfa} FCFA
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </AppShell>
  );
}
