import { queryOptions, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { BusLine, Network } from "@/lib/network";
import { OFF_ROUTE_KM, projectOnShape } from "@/lib/geo";

export const AVG_SPEED_KMH = 17;
const LAYOVER_MIN = 6;
const FRESH_MS = 3 * 60 * 1000;

export type Vehicle = {
  id: string;
  device_id: string;
  label: string;
  line_code: string;
  simulated: boolean;
};

export type LiveBus = {
  id: string;
  label: string;
  lineCode: string;
  lat: number;
  lng: number;
  alongKm: number;
  speedKmh: number;
  simulated: boolean;
  recordedAt: string;
  /** Vrai si le GPS est à plus de OFF_ROUTE_KM du tracé : pas d'ETA fiable. */
  offRoute: boolean;
};

type LivePositionRow = {
  vehicle_id: string;
  label: string;
  line_code: string;
  simulated: boolean;
  lat: number;
  lng: number;
  speed_kmh: number | null;
  along_km: number | null;
  recorded_at: string;
};

/* ---------------- geometry helpers ---------------- */

export function shapeCumulative(shape: [number, number][]): number[] {
  const cums = [0];
  for (let i = 1; i < shape.length; i++) {
    cums.push(cums[i - 1]! + segKm(shape[i - 1]!, shape[i]!));
  }
  return cums;
}

function segKm(a: [number, number], b: [number, number]) {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const la1 = (a[0] * Math.PI) / 180;
  const la2 = (b[0] * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.sin(dLng / 2) ** 2 * Math.cos(la1) * Math.cos(la2);
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Point located `km` along the polyline. */
export function pointAtKm(
  shape: [number, number][],
  cums: number[],
  km: number,
): { lat: number; lng: number } {
  const total = cums[cums.length - 1] ?? 0;
  const d = Math.min(Math.max(km, 0), total);
  let i = 1;
  while (i < cums.length && cums[i]! < d) i++;
  const a = shape[i - 1] ?? shape[0]!;
  const b = shape[i] ?? a;
  const span = (cums[i] ?? d) - (cums[i - 1] ?? 0);
  const t = span > 0 ? (d - (cums[i - 1] ?? 0)) / span : 0;
  return { lat: a[0] + (b[0] - a[0]) * t, lng: a[1] + (b[1] - a[1]) * t };
}

/** Closest point of the polyline, returned as distance travelled from start. */
export function projectAlongKm(
  shape: [number, number][],
  cums: number[],
  p: { lat: number; lng: number },
): number {
  return projectOnShape(shape, cums, p).alongKm;
}

/* ---------------- service hours ---------------- */

function minutesOfDay(now: Date) {
  return now.getUTCHours() * 60 + now.getUTCMinutes();
}

function parseHm(hm: string) {
  const [h, m] = hm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function isInService(line: BusLine, now = new Date()) {
  const t = minutesOfDay(now);
  return t >= parseHm(line.first_departure) - 5 && t <= parseHm(line.last_departure) + 60;
}

/* ---------------- simulation ---------------- */

/** Deterministic position of a simulated bus, derived from the clock. */
export function simulatePosition(
  line: BusLine,
  index: number,
  fleetSize: number,
  now: Date,
): { alongKm: number; speedKmh: number } | null {
  const length = Number(line.length_km ?? 0);
  if (!length || !line.shape?.length || !isInService(line, now)) return null;
  const runMin = (length / AVG_SPEED_KMH) * 60;
  const cycleMin = runMin + LAYOVER_MIN;
  const elapsed = (now.getTime() / 60000) % cycleMin;
  const offset = (index * cycleMin) / Math.max(1, fleetSize);
  const phase = (elapsed + offset) % cycleMin;
  if (phase > runMin) return { alongKm: length, speedKmh: 0 };
  // small pseudo-random speed variation so buses do not look robotic
  const wobble = 0.85 + 0.3 * Math.abs(Math.sin(phase / 3 + index));
  return { alongKm: (phase / runMin) * length, speedKmh: AVG_SPEED_KMH * wobble };
}

/* ---------------- queries ---------------- */

async function fetchVehicles(): Promise<Vehicle[]> {
  const { data, error } = await supabase
    .from("bus_vehicles")
    .select("id,device_id,label,line_code,simulated")
    .eq("active", true)
    .order("device_id");
  if (error) throw error;
  return (data ?? []) as Vehicle[];
}

export const vehiclesQueryOptions = queryOptions({
  queryKey: ["sotraco-vehicles"],
  queryFn: fetchVehicles,
  staleTime: 10 * 60 * 1000,
});

async function fetchLivePositions(): Promise<LivePositionRow[]> {
  const since = new Date(Date.now() - FRESH_MS).toISOString();
  const { data, error } = await supabase
    .from("bus_live" as never)
    .select("vehicle_id,label,line_code,simulated,lat,lng,speed_kmh,along_km,recorded_at")
    .gte("recorded_at", since);
  if (error) return [];
  return (data ?? []) as unknown as LivePositionRow[];
}

export const livePositionsQueryOptions = queryOptions({
  queryKey: ["sotraco-live-positions"],
  queryFn: fetchLivePositions,
  refetchInterval: 8000,
  staleTime: 4000,
});

/** Ticking clock, used to animate simulated buses. */
export function useTick(intervalMs = 4000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/**
 * Buses currently running: real GPS boxes first, simulated fleet for every
 * vehicle without a fresh position.
 */
export function useLiveBuses(network: Network | undefined, lineFilter?: string[]): LiveBus[] {
  const { data: vehicles } = useQuery(vehiclesQueryOptions);
  const { data: positions } = useQuery(livePositionsQueryOptions);
  const now = useTick();

  if (!network || !vehicles) return [];
  const realByVehicle = new Map((positions ?? []).map((p) => [p.vehicle_id, p]));
  const filter = lineFilter?.length ? new Set(lineFilter) : null;

  const byLine = new Map<string, Vehicle[]>();
  vehicles.forEach((v) => {
    const arr = byLine.get(v.line_code) ?? [];
    arr.push(v);
    byLine.set(v.line_code, arr);
  });

  const buses: LiveBus[] = [];
  byLine.forEach((fleet, lineCode) => {
    if (filter && !filter.has(lineCode)) return;
    const line = network.lineByCode[lineCode];
    if (!line?.shape?.length) return;
    const shape = line.shape;
    const cums = shapeCumulative(shape);
    fleet.forEach((vehicle, index) => {
      const real = realByVehicle.get(vehicle.id);
      if (real) {
        const proj = projectOnShape(shape, cums, { lat: real.lat, lng: real.lng });
        buses.push({
          id: vehicle.id,
          label: vehicle.label,
          lineCode,
          lat: real.lat,
          lng: real.lng,
          alongKm: real.along_km ?? proj.alongKm,
          speedKmh: Number(real.speed_kmh ?? 0),
          simulated: false,
          recordedAt: real.recorded_at,
          offRoute: real.along_km == null && proj.distKm > OFF_ROUTE_KM,
        });
        return;
      }
      if (!vehicle.simulated) return;
      const sim = simulatePosition(line, index, fleet.length, now);
      if (!sim) return;
      const p = pointAtKm(shape, cums, sim.alongKm);
      buses.push({
        id: vehicle.id,
        label: vehicle.label,
        lineCode,
        lat: p.lat,
        lng: p.lng,
        alongKm: sim.alongKm,
        speedKmh: sim.speedKmh,
        simulated: true,
        recordedAt: now.toISOString(),
        offRoute: false,
      });
    });
  });
  return buses;
}

/* ---------------- ETA ---------------- */

export type Arrival = {
  bus: LiveBus;
  lineCode: string;
  minutes: number;
};

/** Next arrivals at a stop, ordered soonest first. */
export function arrivalsAtStop(
  network: Network,
  buses: LiveBus[],
  stopCode: string,
  max = 4,
): Arrival[] {
  const out: Arrival[] = [];
  buses.forEach((bus) => {
    const line = network.lineByCode[bus.lineCode];
    const seq = network.stopsByLine[bus.lineCode] ?? [];
    const target = seq.find((ls) => ls.stop_code === stopCode);
    if (!line || !target || target.along_km == null || bus.offRoute) return;
    const remaining = Number(target.along_km) - bus.alongKm;
    if (remaining < -0.2) return; // bus already passed this stop on its run
    const speed = bus.speedKmh > 3 ? bus.speedKmh : AVG_SPEED_KMH;
    const minutes = Math.max(0, Math.round((Math.max(remaining, 0) / speed) * 60));
    if (minutes > 75) return;
    out.push({ bus, lineCode: bus.lineCode, minutes });
  });
  out.sort((a, b) => a.minutes - b.minutes);
  return out.slice(0, max);
}

/** Minutes restantes pour CE bus précis avant d'atteindre un arrêt donné de sa ligne (null si non applicable). */
export function etaForBusAtStop(network: Network, bus: LiveBus, stopCode: string): number | null {
  const seq = network.stopsByLine[bus.lineCode] ?? [];
  const target = seq.find((ls) => ls.stop_code === stopCode);
  if (!target || target.along_km == null || bus.offRoute) return null;
  const remaining = Number(target.along_km) - bus.alongKm;
  if (remaining < -0.2) return null; // le bus a déjà dépassé cet arrêt sur son trajet
  const speed = bus.speedKmh > 3 ? bus.speedKmh : AVG_SPEED_KMH;
  return Math.max(0, Math.round((Math.max(remaining, 0) / speed) * 60));
}

export function formatEta(minutes: number) {
  if (minutes <= 0) return "à l'arrêt";
  if (minutes === 1) return "1 min";
  return `${minutes} min`;
}

/** « il y a 12 s », « il y a 3 min » : ancienneté d'une position. */
export function formatAge(iso: string | null, now = new Date()): string {
  if (!iso) return "jamais";
  const sec = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 1000));
  if (sec < 60) return `il y a ${sec} s`;
  const min = Math.round(sec / 60);
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  return h < 24 ? `il y a ${h} h` : `il y a ${Math.floor(h / 24)} j`;
}

/* ---------------- état des boîtiers (page /traceur) ---------------- */

export type DeviceStatus = {
  vehicle: Vehicle;
  lat: number | null;
  lng: number | null;
  speedKmh: number | null;
  recordedAt: string | null;
};

type DeviceLiveRow = {
  vehicle_id: string;
  lat: number;
  lng: number;
  speed_kmh: number | null;
  recorded_at: string;
};

async function fetchDeviceStatus(): Promise<DeviceStatus[]> {
  const { data: vehicles, error } = await supabase
    .from("bus_vehicles")
    .select("id,device_id,label,line_code,simulated")
    .eq("active", true)
    .eq("simulated", false)
    .order("device_id");
  if (error) throw error;
  const { data: live } = await supabase
    .from("bus_live" as never)
    .select("vehicle_id,lat,lng,speed_kmh,recorded_at");
  const byVehicle = new Map(((live ?? []) as unknown as DeviceLiveRow[]).map((r) => [r.vehicle_id, r]));
  return ((vehicles ?? []) as Vehicle[]).map((vehicle) => {
    const r = byVehicle.get(vehicle.id);
    return {
      vehicle,
      lat: r ? r.lat : null,
      lng: r ? r.lng : null,
      speedKmh: r?.speed_kmh != null ? Number(r.speed_kmh) : null,
      recordedAt: r ? r.recorded_at : null,
    };
  });
}

export const deviceStatusQueryOptions = queryOptions({
  queryKey: ["sotraco-device-status"],
  queryFn: fetchDeviceStatus,
  refetchInterval: 5000,
  staleTime: 2000,
});
