import { Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowRight, Clock, Footprints, Radio, Ticket } from "lucide-react";
import type { Journey } from "@/lib/journey";
import type { Network } from "@/lib/network";
import { minutesUntilLastDeparture } from "@/lib/schedule";
import { Badge } from "@/components/ui/badge";
import { WalkToStopLink } from "@/components/WalkToStopLink";
import type { LatLng } from "@/lib/gmaps";

export function LineBadge({ network, code }: { network: Network; code: string }) {
  const line = network.lineByCode[code];
  return (
    <span
      className="inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold text-white"
      style={{ backgroundColor: line?.color ?? "#0f766e" }}
    >
      {code}
    </span>
  );
}

export function JourneyCard({
  network,
  journey,
  index,
  userPosition,
}: {
  network: Network;
  journey: Journey;
  index: number;
  userPosition?: LatLng | null;
}) {
  const name = (code: string) => network.stopByCode[code]?.name ?? code;
  const boarding = journey.legs.find((l) => l.type === "bus");
  const boardingStop = boarding ? network.stopByCode[boarding.from] : undefined;

  const lastDepartureWarnings = journey.legs
    .filter((l) => l.type === "bus")
    .map((l) => {
      const line = network.lineByCode[l.lineCode];
      if (!line) return null;
      const remaining = minutesUntilLastDeparture(line);
      if (remaining == null || remaining > 60) return null;
      return { ref: line.ref ?? line.code, remaining, lastDeparture: line.last_departure.slice(0, 5) };
    })
    .filter((w): w is { ref: string; remaining: number; lastDeparture: string } => w !== null);

  return (
    <article className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      {lastDepartureWarnings.length > 0 && (
        <div className="mb-3 flex items-start gap-2 rounded-xl border border-border bg-muted p-2.5 text-xs text-foreground/80">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
          <p>
            {lastDepartureWarnings
              .map((w) =>
                w.remaining < 0
                  ? `Le dernier bus de la ligne ${w.ref} (${w.lastDeparture}) est peut-être déjà passé`
                  : `Dernier bus de la ligne ${w.ref} vers ${w.lastDeparture} — encore ${w.remaining} min`,
              )
              .join(" · ")}
          </p>
        </div>
      )}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-3">
        <div className="flex items-center gap-2">
          <Badge variant={index === 0 ? "default" : "secondary"}>
            {index === 0 ? "Le plus rapide" : "Alternative"}
          </Badge>
          <span className="flex items-center gap-1.5 font-display text-xl font-semibold">
            <Clock className="size-4 text-muted-foreground" />
            {journey.totalMinutes} min
          </span>
        </div>
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <span className="flex items-center gap-1">
            <Ticket className="size-4" />
            {journey.fareFcfa} FCFA
          </span>
          <span>
            {journey.transfers === 0
              ? "Trajet direct, sans changement de bus"
              : `${journey.transfers} changement${journey.transfers > 1 ? "s" : ""} de bus`}
          </span>
        </div>
      </header>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {journey.legs.map((leg, i) => (
          <span key={i} className="flex items-center gap-2">
            {leg.type === "bus" ? (
              <LineBadge network={network} code={leg.lineCode} />
            ) : (
              <span className="inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                <Footprints className="size-3.5" />
                {leg.minutes} min
              </span>
            )}
            {i < journey.legs.length - 1 && (
              <ArrowRight className="size-3.5 text-muted-foreground" />
            )}
          </span>
        ))}
      </div>

      <ol className="mt-4 space-y-3">
        {boardingStop && (
          <li className="flex gap-3">
            <span
              className="mt-1 h-full w-1 shrink-0 rounded-full"
              style={{ backgroundColor: "var(--color-border)" }}
            />
            <div className="text-sm">
              <p className="font-medium">1. Rejoignez votre arrêt de départ</p>
              <p className="text-muted-foreground">{boardingStop.name}</p>
              <WalkToStopLink
                stop={boardingStop}
                origin={userPosition}
                label={`Itinéraire vers ${boardingStop.name}`}
                className="mt-1"
              />
            </div>
          </li>
        )}
        {journey.legs.map((leg, i) => {
          const stepNumber = i + (boardingStop ? 2 : 1);
          const isFinalLeg = i === journey.legs.length - 1;
          const sameDisplayName =
            leg.type === "walk" &&
            name(leg.from ?? "")
              .trim()
              .toLowerCase() === name(leg.to).trim().toLowerCase();

          return (
            <li key={i} className="flex gap-3">
              <span
                className="mt-1 h-full w-1 shrink-0 rounded-full"
                style={{
                  backgroundColor:
                    leg.type === "bus"
                      ? (network.lineByCode[leg.lineCode]?.color ?? "#0f766e")
                      : "var(--color-border)",
                }}
              />
              <div className="text-sm">
                {leg.type === "bus" ? (
                  <Link
                    to="/carte"
                    search={{ line: leg.lineCode, stop: leg.from }}
                    className="group block rounded-lg px-1 py-0.5 transition-colors hover:bg-secondary"
                  >
                    <p className="font-medium">
                      {stepNumber}. Ligne {leg.lineCode} — {network.lineByCode[leg.lineCode]?.name}
                    </p>
                    <p className="text-muted-foreground">
                      Montez à <strong className="text-foreground">{name(leg.from)}</strong>,
                      descendez à <strong className="text-foreground">{name(leg.to)}</strong>
                      <br />
                      {leg.stops.length - 1} arrêts à parcourir · environ {leg.minutes} min de
                      trajet
                    </p>
                    <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary">
                      <Radio className="size-3" /> Suivre ce bus en direct sur la carte
                    </span>
                  </Link>
                ) : (
                  <>
                    <p className="font-medium">
                      {stepNumber}.{" "}
                      {isFinalLeg ? "Marchez jusqu'à votre destination" : "Changez d'arrêt à pied"}
                    </p>
                    <p className="text-muted-foreground">
                      {sameDisplayName ? (
                        <>
                          Un autre arrêt du même nom se trouve à{" "}
                          <strong className="text-foreground">{leg.km.toFixed(1)} km</strong> (
                          {leg.minutes} min de marche)
                        </>
                      ) : (
                        <>
                          De <strong className="text-foreground">{name(leg.from ?? "")}</strong> à{" "}
                          <strong className="text-foreground">{name(leg.to)}</strong> ·{" "}
                          {leg.km.toFixed(1)} km · {leg.minutes} min
                        </>
                      )}
                    </p>
                    {network.stopByCode[leg.to] && (
                      <WalkToStopLink
                        stop={network.stopByCode[leg.to]!}
                        mode="walking"
                        origin={
                          leg.from && network.stopByCode[leg.from]
                            ? network.stopByCode[leg.from]!
                            : userPosition
                        }
                        label={`Itinéraire à pied vers ${name(leg.to)}`}
                        className="mt-1"
                      />
                    )}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </article>
  );
}
