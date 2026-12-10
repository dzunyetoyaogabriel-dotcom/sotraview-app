import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Satellite } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ErrorState } from "@/components/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { deviceStatusQueryOptions, formatAge, useTick } from "@/lib/live";

export const Route = createFileRoute("/traceur")({
  head: () => ({
    meta: [
      { title: "État des boîtiers GPS | SOTRAVIEW" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: TraceurPage,
});

type Level = "online" | "stale" | "offline" | "never";

function levelOf(recordedAt: string | null, now: Date): Level {
  if (!recordedAt) return "never";
  const sec = (now.getTime() - new Date(recordedAt).getTime()) / 1000;
  if (sec < 60) return "online";
  if (sec < 180) return "stale";
  return "offline";
}

const LEVELS: Record<Level, { label: string; dot: string }> = {
  online: { label: "En ligne", dot: "bg-emerald-500" },
  stale: { label: "Signal ancien", dot: "bg-amber-500" },
  offline: { label: "Hors ligne", dot: "bg-red-500" },
  never: { label: "Aucune position reçue", dot: "bg-muted-foreground" },
};

function TraceurPage() {
  const { data, isLoading, isError, refetch } = useQuery(deviceStatusQueryOptions);
  const now = useTick(2000);

  return (
    <AppShell>
      <h1 className="flex items-center gap-2 font-display text-2xl font-semibold">
        <Satellite className="size-6 text-primary" />
        État des boîtiers GPS
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Page de contrôle : vérifiez ici qu'un boîtier envoie bien ses positions (mise à jour toutes
        les 5 secondes). Un boîtier est « en ligne » s'il a envoyé une position il y a moins d'une
        minute.
      </p>

      {isError && (
        <div className="mt-4">
          <ErrorState onRetry={() => refetch()} />
        </div>
      )}

      {isLoading && <Skeleton className="mt-4 h-28 w-full rounded-2xl" />}

      {data && (
        <ul className="mt-4 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {data.map(({ vehicle, lat, lng, speedKmh, recordedAt }) => {
            const level = levelOf(recordedAt, now);
            const info = LEVELS[level];
            return (
              <li key={vehicle.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <span className={`inline-block size-2.5 rounded-full ${info.dot}`} />
                    {vehicle.label}
                    <span className="text-xs font-normal text-muted-foreground">
                      {vehicle.device_id} · ligne {vehicle.line_code}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {info.label}
                    {recordedAt && ` · dernière position ${formatAge(recordedAt, now)}`}
                  </span>
                </span>
                {lat !== null && lng !== null && (
                  <span className="text-right text-xs tabular-nums text-muted-foreground">
                    <a
                      href={`https://www.google.com/maps?q=${lat},${lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline underline-offset-2"
                    >
                      {lat.toFixed(5)}, {lng.toFixed(5)}
                    </a>
                    <br />
                    {speedKmh !== null ? `${Math.round(speedKmh)} km/h` : "vitesse inconnue"}
                  </span>
                )}
              </li>
            );
          })}
          {data.length === 0 && (
            <li className="px-4 py-6 text-sm text-muted-foreground">
              Aucun boîtier déclaré. Créez-en un avec <code>create_bus_device</code> (voir
              tools/TRACEUR_CHECKLIST.md).
            </li>
          )}
        </ul>
      )}
    </AppShell>
  );
}
