import { haversineKm, walkMinutes, type Network, type Stop } from "./network";

export type BusLeg = {
  type: "bus";
  lineCode: string;
  from: string;
  to: string;
  stops: string[];
  minutes: number;
};

export type WalkLeg = {
  type: "walk";
  from: string | null;
  to: string;
  minutes: number;
  km: number;
};

export type Leg = BusLeg | WalkLeg;

export type Journey = {
  legs: Leg[];
  totalMinutes: number;
  transfers: number;
  fareFcfa: number;
};

const TRANSFER_PENALTY = 6;
const MAX_WALK_KM = 1.1;
const BOARDING_WAIT_DIVIDER = 2;

type Edge = {
  to: string;
  minutes: number;
  lineCode: string | null; // null = à pied
  km?: number;
};

function buildEdges(net: Network): Record<string, Edge[]> {
  const edges: Record<string, Edge[]> = {};
  const push = (from: string, e: Edge) => {
    (edges[from] ??= []).push(e);
  };

  Object.entries(net.stopsByLine).forEach(([lineCode, seq]) => {
    for (let i = 0; i < seq.length - 1; i++) {
      const a = seq[i]!;
      const b = seq[i + 1]!;
      const minutes = Math.max(1, b.minutes_from_start - a.minutes_from_start);
      push(a.stop_code, { to: b.stop_code, minutes, lineCode });
      push(b.stop_code, { to: a.stop_code, minutes, lineCode });
    }
  });

  for (let i = 0; i < net.stops.length; i++) {
    for (let j = i + 1; j < net.stops.length; j++) {
      const a = net.stops[i]!;
      const b = net.stops[j]!;
      const km = haversineKm(a, b);
      if (km <= MAX_WALK_KM) {
        const minutes = walkMinutes(km);
        push(a.code, { to: b.code, minutes, lineCode: null, km });
        push(b.code, { to: a.code, minutes, lineCode: null, km });
      }
    }
  }

  return edges;
}

type State = { stop: string; line: string | null };
const key = (s: State) => `${s.stop}|${s.line ?? "WALK"}`;

export function planJourney(
  net: Network,
  fromCode: string,
  toCode: string,
  bannedLine?: string,
): Journey | null {
  if (fromCode === toCode) return null;
  const edges = buildEdges(net);

  const dist = new Map<string, number>();
  const prev = new Map<string, { state: State; edge: Edge }>();
  const start: State = { stop: fromCode, line: null };
  dist.set(key(start), 0);

  const queue: Array<{ state: State; cost: number }> = [{ state: start, cost: 0 }];
  let best: State | null = null;

  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const current = queue.shift()!;
    const currentKey = key(current.state);
    if (current.cost > (dist.get(currentKey) ?? Infinity)) continue;
    if (current.state.stop === toCode) {
      best = current.state;
      break;
    }
    for (const edge of edges[current.state.stop] ?? []) {
      if (edge.lineCode && bannedLine && edge.lineCode === bannedLine) continue;
      let cost = current.cost + edge.minutes;
      if (edge.lineCode && edge.lineCode !== current.state.line) {
        const headway = net.lineByCode[edge.lineCode]?.headway_min ?? 15;
        cost += Math.round(headway / BOARDING_WAIT_DIVIDER);
        if (current.state.line) cost += TRANSFER_PENALTY;
      }
      const next: State = { stop: edge.to, line: edge.lineCode };
      const nextKey = key(next);
      if (cost < (dist.get(nextKey) ?? Infinity)) {
        dist.set(nextKey, cost);
        prev.set(nextKey, { state: current.state, edge });
        queue.push({ state: next, cost });
      }
    }
  }

  if (!best) return null;

  // Reconstruction
  const raw: Array<{ from: string; edge: Edge }> = [];
  let cursor: State | null = best;
  while (cursor && key(cursor) !== key(start)) {
    const step = prev.get(key(cursor));
    if (!step) break;
    raw.unshift({ from: step.state.stop, edge: step.edge });
    cursor = step.state;
  }
  if (!raw.length) return null;

  const legs: Leg[] = [];
  for (const { from, edge } of raw) {
    const last = legs[legs.length - 1];
    if (edge.lineCode) {
      if (last && last.type === "bus" && last.lineCode === edge.lineCode) {
        last.to = edge.to;
        last.stops.push(edge.to);
        last.minutes += edge.minutes;
      } else {
        legs.push({
          type: "bus",
          lineCode: edge.lineCode,
          from,
          to: edge.to,
          stops: [from, edge.to],
          minutes: edge.minutes,
        });
      }
    } else if (last && last.type === "walk" && last.to === from) {
      last.to = edge.to;
      last.minutes += edge.minutes;
      last.km += edge.km ?? 0;
    } else {
      legs.push({ type: "walk", from, to: edge.to, minutes: edge.minutes, km: edge.km ?? 0 });
    }
  }

  const busLegs = legs.filter((l): l is BusLeg => l.type === "bus");
  const waiting = busLegs.reduce(
    (sum, l) => sum + Math.round((net.lineByCode[l.lineCode]?.headway_min ?? 15) / 2),
    0,
  );
  const totalMinutes = legs.reduce((sum, l) => sum + l.minutes, 0) + waiting;
  const fareFcfa = busLegs.reduce(
    (sum, l) => sum + (net.lineByCode[l.lineCode]?.fare_fcfa ?? 200),
    0,
  );

  return {
    legs,
    totalMinutes,
    transfers: Math.max(0, busLegs.length - 1),
    fareFcfa,
  };
}

export function planAlternatives(net: Network, fromCode: string, toCode: string): Journey[] {
  const first = planJourney(net, fromCode, toCode);
  if (!first) return [];
  const results = [first];
  const firstBus = first.legs.find((l): l is BusLeg => l.type === "bus");
  if (firstBus) {
    const alt = planJourney(net, fromCode, toCode, firstBus.lineCode);
    if (alt && alt.totalMinutes <= first.totalMinutes + 35) results.push(alt);
  }
  return results;
}

export function nearbyStops(stops: Stop[], point: { lat: number; lng: number }, limit = 6) {
  return stops
    .map((stop) => {
      const km = haversineKm(point, stop);
      return { stop, km, walk: walkMinutes(km) };
    })
    .sort((a, b) => a.km - b.km)
    .slice(0, limit);
}

export function nextDepartures(
  line: { first_departure: string; last_departure: string; headway_min: number },
  now = new Date(),
  count = 3,
) {
  const toMin = (t: string) => {
    const [h, m] = t.split(":");
    return Number(h) * 60 + Number(m);
  };
  const first = toMin(line.first_departure);
  const last = toMin(line.last_departure);
  // Ouagadougou est en UTC+0 toute l'annee -- on lit l'heure en UTC plutot
  // qu'en heure locale de l'appareil, sinon les horaires sont faux pour
  // quiconque n'est pas physiquement dans le meme fuseau (voir isInService
  // dans lib/live.ts, qui applique deja la meme regle).
  const nowMin = now.getUTCHours() * 60 + now.getUTCMinutes();
  const times: string[] = [];
  let t = first;
  while (t <= last && times.length < count) {
    if (t >= nowMin) {
      times.push(
        `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`,
      );
    }
    t += line.headway_min;
  }
  return times;
}
