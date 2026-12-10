import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Radio, Timer } from "lucide-react";
import { networkQueryOptions } from "@/lib/network";
import { arrivalsAtStop, formatEta, useLiveBuses } from "@/lib/live";
import { AppShell } from "@/components/AppShell";
import { MapPanel } from "@/components/MapPanel";

export const Route = createFileRoute("/carte")({
  validateSearch: (search: Record<string, unknown>) => ({
    line: typeof search["line"] === "string" ? (search["line"] as string) : undefined,
    stop: typeof search["stop"] === "string" ? (search["stop"] as string) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Carte du réseau SOTRACO à Ouagadougou | SOTRAVIEW" },
      {
        name: "description",
        content:
          "Visualisez toutes les lignes et tous les arrêts de bus SOTRACO de Ouagadougou sur une carte interactive.",
      },
      { property: "og:title", content: "Carte du réseau SOTRACO à Ouagadougou" },
      {
        property: "og:description",
        content: "Lignes et arrêts de bus SOTRACO sur une carte interactive de Ouagadougou.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CartePage,
});

function CartePage() {
  const { data: network } = useQuery(networkQueryOptions);
  const { line: lineParam, stop: stopParam } = Route.useSearch();
  const [selected, setSelected] = useState<string[]>(lineParam ? [lineParam] : []);

  // Une ligne passée en paramètre (depuis un itinéraire) est isolée automatiquement.
  useEffect(() => {
    if (lineParam) setSelected([lineParam]);
  }, [lineParam]);
  const buses = useLiveBuses(network, selected.length ? selected : undefined);

  const stop = stopParam && network ? network.stopByCode[stopParam] : undefined;
  const nextArrival = stop && network ? arrivalsAtStop(network, buses, stop.code, 1)[0] : undefined;

  return (
    <AppShell>
      <h1 className="font-display text-2xl font-semibold">Carte du réseau</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Touchez une ligne pour l'isoler, puis un arrêt pour voir ses dessertes. Les bus affichés se
        déplacent en temps réel.
      </p>

      {stop && (
        <div className="mt-3 flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4">
          <span className="relative flex size-2.5 shrink-0">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-75" />
            <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">Votre arrêt : {stop.name}</p>
            <p className="text-xs text-muted-foreground">{stop.district}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 font-display text-lg font-semibold text-primary">
            <Timer className="size-4" />
            {nextArrival ? formatEta(nextArrival.minutes) : "—"}
          </div>
        </div>
      )}

      <p className="mt-3 text-xs font-medium text-primary">{buses.length} bus suivis à l'écran</p>

      {network && (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              onClick={() => setSelected([])}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
                selected.length === 0
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card"
              }`}
            >
              Toutes
            </button>
            {network.lines.map((line) => {
              const active = selected.includes(line.code);
              return (
                <button
                  key={line.code}
                  onClick={() =>
                    setSelected((prev) =>
                      prev.includes(line.code)
                        ? prev.filter((c) => c !== line.code)
                        : [...prev, line.code],
                    )
                  }
                  className="rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors"
                  style={
                    active
                      ? { backgroundColor: line.color, borderColor: line.color, color: "#fff" }
                      : { borderColor: line.color, color: line.color }
                  }
                >
                  {line.code}
                </button>
              );
            })}
          </div>

          <div className="mt-4 overflow-hidden rounded-2xl border border-border">
            <MapPanel
              network={network}
              highlightLines={selected}
              buses={buses}
              {...(stop ? { focusStops: [stop.code] } : {})}
              height="68vh"
            />
          </div>
        </>
      )}
    </AppShell>
  );
}
