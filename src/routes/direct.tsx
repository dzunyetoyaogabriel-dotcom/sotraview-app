import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Radio, Satellite, Timer } from "lucide-react";
import { networkQueryOptions } from "@/lib/network";
import { AVG_SPEED_KMH, formatAge, formatEta, useLiveBuses } from "@/lib/live";
import { AppShell } from "@/components/AppShell";
import { MapPanel } from "@/components/MapPanel";
import { ErrorState } from "@/components/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/direct")({
  head: () => ({
    meta: [
      { title: "Bus SOTRACO en temps réel à Ouagadougou | SOTRAVIEW" },
      {
        name: "description",
        content:
          "Suivez la position des bus SOTRACO en direct à Ouagadougou : véhicules en circulation, prochain arrêt et temps d'arrivée estimé.",
      },
      { property: "og:title", content: "Bus SOTRACO en temps réel à Ouagadougou" },
      {
        property: "og:description",
        content: "Position des bus en direct, prochain arrêt et ETA sur le réseau SOTRACO.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DirectPage,
});

function DirectPage() {
  const { data: network, isLoading, isError, refetch } = useQuery(networkQueryOptions);
  const [lineFilter, setLineFilter] = useState<string>("");
  const filter = useMemo(() => (lineFilter ? [lineFilter] : undefined), [lineFilter]);
  const buses = useLiveBuses(network, filter);

  const rows = useMemo(() => {
    if (!network) return [];
    return buses
      .map((bus) => {
        const seq = network.stopsByLine[bus.lineCode] ?? [];
        const next = seq.find((ls) => Number(ls.along_km ?? 0) >= bus.alongKm - 0.05);
        const stop = next ? network.stopByCode[next.stop_code] : undefined;
        const remaining = next ? Number(next.along_km ?? 0) - bus.alongKm : 0;
        const speed = bus.speedKmh > 3 ? bus.speedKmh : AVG_SPEED_KMH;
        return {
          bus,
          stop,
          minutes: Math.max(0, Math.round((Math.max(remaining, 0) / speed) * 60)),
          offRoute: bus.offRoute,
        };
      })
      .sort((a, b) => a.bus.lineCode.localeCompare(b.bus.lineCode))
      .slice(0, 40);
  }, [buses, network]);

  const realCount = buses.filter((b) => !b.simulated).length;

  return (
    <AppShell>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-semibold">
            <span className="relative flex size-2.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-75" />
              <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
            </span>
            Bus en direct
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isLoading ? (
              "Chargement…"
            ) : (
              <>
                {buses.length} bus en circulation · {realCount} boîtier(s) GPS embarqué(s), le reste
                simulé à partir des horaires SOTRACO.
              </>
            )}
          </p>
        </div>
        <select
          value={lineFilter}
          onChange={(e) => setLineFilter(e.target.value)}
          className="h-10 rounded-xl border border-border bg-card px-3 text-sm"
        >
          <option value="">Toutes les lignes</option>
          {network?.lines.map((l) => (
            <option key={l.code} value={l.code}>
              Ligne {l.ref ?? l.code} — {l.headsign ?? l.name}
            </option>
          ))}
        </select>
      </div>

      {isError && <ErrorState onRetry={() => refetch()} />}

      {isLoading && (
        <div className="mt-4 grid gap-4 lg:grid-cols-[1.15fr_1fr]">
          <Skeleton className="h-[62vh] w-full rounded-2xl" />
          <div className="space-y-0 overflow-hidden rounded-2xl border border-border">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-3 border-b border-border p-4 last:border-0"
              >
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
                <Skeleton className="h-4 w-10" />
              </div>
            ))}
          </div>
        </div>
      )}

      {network && (
        <div className="mt-4 grid gap-4 lg:grid-cols-[1.15fr_1fr]">
          <div className="overflow-hidden rounded-2xl border border-border">
            <MapPanel
              network={network}
              {...(filter ? { highlightLines: filter } : {})}
              buses={buses}
              height="62vh"
            />
          </div>

          <ul className="max-h-[62vh] divide-y divide-border overflow-auto rounded-2xl border border-border bg-card">
            {rows.map(({ bus, stop, minutes, offRoute }) => {
              const line = network.lineByCode[bus.lineCode];
              return (
                <li key={bus.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="rounded-md px-2 py-0.5 text-xs font-semibold text-white"
                      style={{ backgroundColor: line?.color }}
                    >
                      {line?.ref ?? bus.lineCode}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">
                        {offRoute ? "Hors du tracé de la ligne" : stop ? `→ ${stop.name}` : "Fin de course"}
                      </span>
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        {bus.simulated ? (
                          <Radio className="size-3" />
                        ) : (
                          <Satellite className="size-3 text-primary" />
                        )}
                        {bus.label} · {Math.round(bus.speedKmh)} km/h
                        {!bus.simulated && ` · GPS ${formatAge(bus.recordedAt)}`}
                      </span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-sm font-semibold tabular-nums">
                    {offRoute ? (
                      <span className="text-xs font-normal text-muted-foreground">ETA indisponible</span>
                    ) : (
                      <>
                        <Timer className="size-4 text-muted-foreground" />
                        {formatEta(minutes)}
                      </>
                    )}
                  </span>
                </li>
              );
            })}
            {rows.length === 0 && (
              <li className="px-4 py-6 text-sm text-muted-foreground">
                Aucun bus en circulation actuellement (service de 05h30 à 21h30).
              </li>
            )}
          </ul>
        </div>
      )}

      <p className="mt-4 text-xs text-muted-foreground">
        Les positions proviennent des boîtiers GPS embarqués (ESP32 + module GSM) lorsqu'ils
        émettent, sinon d'une simulation basée sur le tracé réel et la fréquence de la ligne.{" "}
        <Link to="/lignes" className="text-primary underline underline-offset-2">
          Voir les lignes
        </Link>
      </p>
    </AppShell>
  );
}
