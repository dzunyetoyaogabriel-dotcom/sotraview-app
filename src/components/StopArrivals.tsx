import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bell, BellRing, Clock, Radio } from "lucide-react";
import { networkQueryOptions, type Network } from "@/lib/network";
import { nextDepartures } from "@/lib/journey";
import { arrivalsAtStop, formatEta, useLiveBuses } from "@/lib/live";
import { useArrivalAlert } from "@/hooks/useArrivalAlert";
import { cn } from "@/lib/utils";

const hhmm = (h: number, m: number) => {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/**
 * Theoretical passing times at a stop for one line. When the service is over
 * for today, returns tomorrow's first passage prefixed with "demain".
 */
export function theoreticalTimes(network: Network, lineCode: string, stopCode: string, count = 3) {
  const line = network.lineByCode[lineCode];
  if (!line) return [];
  const offset =
    (network.stopsByLine[lineCode] ?? []).find((ls) => ls.stop_code === stopCode)
      ?.minutes_from_start ?? 0;
  const base = new Date();
  base.setMinutes(base.getMinutes() - offset);
  const times = nextDepartures(line, base, count).map((t) => {
    const [h, m] = t.split(":").map(Number);
    return hhmm(h ?? 0, (m ?? 0) + offset);
  });
  if (times.length) return times;
  const [fh, fm] = line.first_departure.split(":").map(Number);
  return [`demain ${hhmm(fh ?? 5, (fm ?? 0) + offset)}`];
}

function NotifyBell({ minutes, label }: { minutes: number; label: string }) {
  const alert = useArrivalAlert(minutes, label);
  if (alert.permission === "unsupported" || alert.permission === "denied") return null;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        alert.watching ? alert.disable() : alert.enable();
      }}
      title={alert.watching ? "Ne plus me prévenir" : "Me prévenir quand le bus approche"}
      aria-pressed={alert.watching}
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-full transition-colors",
        alert.watching
          ? "bg-primary/15 text-primary"
          : "text-muted-foreground hover:bg-secondary hover:text-foreground",
      )}
    >
      {alert.watching ? <BellRing className="size-3.5" /> : <Bell className="size-3.5" />}
    </button>
  );
}

type Props = {
  stopCode: string;
  /** Limit the number of lines shown (compact mode on the home screen). */
  maxLines?: number;
  compact?: boolean;
};

/**
 * Next passages at a stop: live ETA when a bus is running on the line,
 * timetable times otherwise.
 */
export function StopArrivals({ stopCode, maxLines, compact = false }: Props) {
  const { data: network } = useQuery(networkQueryOptions);
  const lineCodes = network ? (network.linesByStop[stopCode] ?? []) : [];
  const buses = useLiveBuses(network, lineCodes);

  if (!network) return null;
  if (lineCodes.length === 0) {
    return <p className="text-sm text-muted-foreground">Aucune ligne ne dessert cet arrêt.</p>;
  }

  const arrivals = arrivalsAtStop(network, buses, stopCode, 30);
  const liveByLine = new Map<string, number[]>();
  arrivals.forEach((a) => {
    const list = liveByLine.get(a.lineCode) ?? [];
    if (list.length < 2) list.push(a.minutes);
    liveByLine.set(a.lineCode, list);
  });

  const ordered = [...lineCodes].sort((a, b) => {
    const la = liveByLine.get(a)?.[0] ?? 999;
    const lb = liveByLine.get(b)?.[0] ?? 999;
    return la - lb;
  });
  const shown = maxLines ? ordered.slice(0, maxLines) : ordered;

  return (
    <ul className={compact ? "space-y-1.5" : "space-y-2.5"}>
      {shown.map((lineCode) => {
        const line = network.lineByCode[lineCode]!;
        const live = liveByLine.get(lineCode) ?? [];
        const times = live.length ? [] : theoreticalTimes(network, lineCode, stopCode, 2);
        return (
          <li
            key={lineCode}
            className="flex items-center justify-between gap-3 rounded-xl bg-secondary/40 px-2.5 py-2"
          >
            <Link
              to="/lignes/$code"
              params={{ code: lineCode }}
              className="flex min-w-0 items-center gap-2"
            >
              <span
                className="rounded-md px-2 py-0.5 text-xs font-semibold text-white"
                style={{ backgroundColor: line.color }}
              >
                {line.ref ?? lineCode}
              </span>
              <span className="truncate text-sm">{line.headsign ?? line.name}</span>
            </Link>

            {live.length > 0 ? (
              <span className="flex shrink-0 items-center gap-1.5">
                <span className="flex items-center gap-1.5 text-sm font-semibold tabular-nums text-primary">
                  <Radio className="size-3.5 animate-pulse" />
                  {live.map((m) => formatEta(m)).join(" · ")}
                </span>
                {!compact && (
                  <NotifyBell
                    minutes={live[0]!}
                    label={`${line.ref ?? lineCode} · ${network.stopByCode[stopCode]?.name ?? stopCode}`}
                  />
                )}
              </span>
            ) : (
              <span className="flex shrink-0 items-center gap-1.5 text-sm tabular-nums text-muted-foreground">
                <Clock className="size-3.5" />
                {times.length ? times.join(" · ") : "Service terminé"}
              </span>
            )}
          </li>
        );
      })}
      {maxLines && ordered.length > maxLines && (
        <li className="px-1 text-xs text-muted-foreground">
          +{ordered.length - maxLines} autres lignes
        </li>
      )}
    </ul>
  );
}
