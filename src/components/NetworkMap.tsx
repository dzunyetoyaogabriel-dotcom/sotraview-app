import { useEffect, useRef, useState } from "react";
import type LType from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Network } from "@/lib/network";
import { OUAGA_CENTER } from "@/lib/network";
import { POI_KINDS } from "@/lib/poiIcons";
import type { LiveBus } from "@/lib/live";
import { etaForBusAtStop, formatEta } from "@/lib/live";


const OVERPASS_URLS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];
async function queryOverpass(q: string, cacheKey: string) {
  try {
    const hit = localStorage.getItem("poi:" + cacheKey);
    if (hit) {
      const { t, d } = JSON.parse(hit) as { t: number; d: unknown };
      if (Date.now() - t < 7 * 24 * 3600 * 1000) return d;
    }
  } catch {
    // stockage indisponible : on continue sans cache
  }
  // Les serveurs sont interrogés en parallèle : le premier qui répond gagne.
  const ctls: AbortController[] = [];
  const data = await Promise.any(
    OVERPASS_URLS.map(async (url) => {
      const ctl = new AbortController();
      ctls.push(ctl);
      const to = setTimeout(() => ctl.abort(), 25000);
      try {
        const r = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: "data=" + encodeURIComponent(q),
          signal: ctl.signal,
        });
        if (!r.ok) throw new Error(`overpass ${r.status}`);
        return await r.json();
      } finally {
        clearTimeout(to);
      }
    }),
  );
  ctls.forEach((c) => c.abort());
  try {
    localStorage.setItem("poi:" + cacheKey, JSON.stringify({ t: Date.now(), d: data }));
  } catch {
    // quota dépassé : sans importance
  }
  return data;
}

type L = typeof LType;

type Props = {
  network: Network;
  highlightLines?: string[];
  focusStops?: string[];
  userPosition?: { lat: number; lng: number } | null;
  walkPath?: Array<{ lat: number; lng: number }> | null;
  buses?: LiveBus[];
  height?: string;
  onSelectStop?: (code: string) => void;
};

export default function NetworkMap({
  network,
  highlightLines,
  focusStops,
  userPosition,
  walkPath,
  buses,
  height = "70vh",
  onSelectStop,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const layerRef = useRef<LType.LayerGroup | null>(null);
  const busLayerRef = useRef<LType.LayerGroup | null>(null);
  const leafletRef = useRef<L | null>(null);
  const [status] = useState("");
  const [ready, setReady] = useState(false);
  const poiRef = useRef<{ L: L; school: LType.LayerGroup; infra: LType.LayerGroup } | null>(null);
  const fitKeyRef = useRef<string | null>(null);
  const busMarkersRef = useRef<Map<string, LType.Marker>>(new Map());

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let cancelled = false;
    let map: LType.Map | null = null;

    import("leaflet").then((mod) => {
      const L = (mod.default ?? mod) as unknown as L;
      if (cancelled || !containerRef.current) return;
      leafletRef.current = L;
      map = L.map(containerRef.current, {
        zoomControl: true,
        preferCanvas: true,
      }).setView([OUAGA_CENTER.lat, OUAGA_CENTER.lng], 12);
      const osm = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
        subdomains: "abc",
      });
      const esriStreet = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
        { attribution: "Plan &copy; Esri, HERE, Garmin, OpenStreetMap contributors", maxZoom: 19 },
      );
      const osmFr = L.tileLayer("https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap France | &copy; OpenStreetMap contributors",
        maxZoom: 20,
        subdomains: "abc",
      });
      const sat = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        { attribution: "Imagerie &copy; Esri, Maxar, Earthstar Geographics", maxZoom: 19 },
      );
      const satLabels = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 19 },
      );
      const satHybrid = L.layerGroup([sat, satLabels]);
      esriStreet.addTo(map);
      const layersCtl = L.control
        .layers({ "Plan détaillé (Esri)": esriStreet, "Plan OSM France": osmFr, "Plan OSM standard": osm, "Satellite + noms": satHybrid }, undefined, {
          position: "topright",
        })
        .addTo(map);
      // Les noms d'arrêts apparaissent quand on zoome.
      const syncLabels = () => {
        const el = containerRef.current;
        if (el) {
          const z = map!.getZoom();
          el.classList.toggle("hide-stop-labels", z < 16);
          el.classList.toggle("hide-poi-labels", z < 17);
          el.classList.toggle("hide-poi", z < 14);
        }
      };
      map.on("zoomend", syncLabels);
      syncLabels();

      // Écoles et grandes infrastructures (données OpenStreetMap, chargées selon la zone visible).
      const schoolLayer = L.layerGroup().addTo(map);
      const infraLayer = L.layerGroup().addTo(map);
      layersCtl.addOverlay(infraLayer, "🏛️ Grandes infrastructures");
      layersCtl.addOverlay(schoolLayer, "🎓 Écoles et universités");
      poiRef.current = { L, school: schoolLayer, infra: infraLayer };
      const seen = new Set<string>();
      const lastKeys = new Set<string>();
      const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
      const infraKind = (t: Record<string, string>): string | null => {
        if (t["aeroway"] === "aerodrome") return "airport";
        if (t["amenity"] === "hospital") return "hospital";
        if (t["amenity"] === "marketplace") return "market";
        if (t["amenity"] === "bus_station") return "bus";
        if (t["amenity"] === "townhall") return "gov";
        if (t["amenity"] === "courthouse") return "court";
        if (t["leisure"] === "stadium") return "stadium";
        if (t["railway"] === "station") return "train";
        if (t["office"] === "government") return "gov";
        return null;
      };
      type OsmEl = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };
      const draw = (data: unknown) => {
        for (const el of (data as { elements?: OsmEl[] }).elements ?? []) {
          const id = `${el.type}${el.id}`;
          if (seen.has(id)) continue;
          const t = el.tags ?? {};
          const lat = el.lat ?? el.center?.lat;
          const lon = el.lon ?? el.center?.lon;
          if (lat == null || lon == null) continue;
          const isSchool = t["amenity"] === "school" || t["amenity"] === "university" || t["amenity"] === "college";
          const kindKey = isSchool ? (t["amenity"] === "school" ? "school" : "univ") : infraKind(t);
          const kind = kindKey ? POI_KINDS[kindKey] : undefined;
          if (!kind) continue;
          if (!isSchool && !t["name"] && kindKey !== "hospital" && kindKey !== "market") continue;
          seen.add(id);
          const name = t["name"] ?? kind.label;
          const icon = L.divIcon({
            className: "poi-icon",
            html: `<span style="background:${kind.color}"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${kind.svg}</svg></span>`,
            iconSize: [20, 20],
            iconAnchor: [10, 10],
          });
          L.marker([lat, lon], { icon, keyboard: false })
            .bindPopup(`<strong>${esc(name)}</strong><br/><span style="color:#666">${kind.label}</span>`)
            .bindTooltip(esc(name), { permanent: true, direction: "right", offset: [9, 0], className: "poi-label" })
            .addTo(isSchool ? schoolLayer : infraLayer);
        }
      };
      let timer: ReturnType<typeof setTimeout> | undefined;
      const loadPois = () => {
        const z = map!.getZoom();
        if (z < 12) return;
        // Zone alignée sur une grille de ~3 km : les mêmes requêtes reviennent souvent, donc le cache sert.
        const b = map!.getBounds();
        const G = 0.03;
        const f = (v: number) => (Math.floor(v / G) * G).toFixed(2);
        const c = (v: number) => (Math.ceil(v / G) * G).toFixed(2);
        const bb = `${f(b.getSouth())},${f(b.getWest())},${c(b.getNorth())},${c(b.getEast())}`;
        const wantSchools = z >= 13;
        const key = `${bb}|${wantSchools}`;
        if (lastKeys.has(key)) return;
        lastKeys.add(key);
        const infraQ = `[out:json][timeout:25];(nwr["aeroway"="aerodrome"](${bb});nwr["amenity"~"^(hospital|marketplace|bus_station|townhall|courthouse)$"](${bb});nwr["leisure"="stadium"](${bb});nwr["railway"="station"](${bb});nwr["office"="government"]["name"](${bb}););out center tags 200;`;
        const schoolQ = `[out:json][timeout:25];nwr["amenity"~"^(school|university|college)$"]["name"](${bb});out center tags 300;`;
        const jobs = [queryOverpass(infraQ, "i" + bb).then(draw)];
        if (wantSchools) jobs.push(queryOverpass(schoolQ, "s" + bb).then(draw));
        Promise.allSettled(jobs).then((r) => {
          if (r.every((x) => x.status === "rejected")) {
            lastKeys.delete(key);
          }
        });
      };
      map.on("moveend", () => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(loadPois, 700);
      });
      loadPois();
      layerRef.current = L.layerGroup().addTo(map);
      busLayerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      setReady(true);
    });

    return () => {
      cancelled = true;
      if (map) map.remove();
      mapRef.current = null;
      layerRef.current = null;
      busLayerRef.current = null;
      busMarkersRef.current.clear();
      poiRef.current = null;
    };
  }, []);

  // Lieux importants déduits des noms d'arrêts SOTRACO : positions exactes, aucun réseau requis.
  useEffect(() => {
    const poi = poiRef.current;
    if (!ready || !poi) return;
    const { L, school, infra } = poi;
    school.clearLayers();
    infra.clearLayers();
    const norm = (t: string) =>
      t
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
    const kindOf = (name: string): { key: string; school: boolean } | null => {
      const n = norm(name);
      if (/\b(cite universitaire|universite|univ|jkz|ujkz|institut|2ie|ensp|iut)\b/.test(n)) return { key: "univ", school: true };
      if (/\b(lycee|college|ecole|groupe scolaire|cem|cegep)\b/.test(n)) return { key: "school", school: true };
      if (/\b(chu|chr|cma|csps|hopital|clinique|dispensaire|maternite|pediatrie|polyclinique)\b/.test(n)) return { key: "hospital", school: false };
      if (/\b(aeroport)\b/.test(n)) return { key: "airport", school: false };
      if (/\b(stade)\b/.test(n)) return { key: "stadium", school: false };
      if (/\b(marche|rood woko|grand marche)\b/.test(n)) return { key: "market", school: false };
      if (/\b(gare|terminus)\b/.test(n)) return { key: "bus", school: false };
      if (/\b(mairie|ministere|assemblee|presidence|palais|tribunal|prefecture|direction|action sociale|maison du peuple|conference|fespaco|camp|commissariat|gendarmerie)\b/.test(n)) return { key: "gov", school: false };
      return null;
    };
    const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
    const done = new Set<string>();
    for (const stop of network.stops) {
      const k = kindOf(stop.name);
      const kind = k ? POI_KINDS[k.key] : undefined;
      if (!k || !kind) continue;
      const id = `${norm(stop.name)}|${stop.lat.toFixed(3)}|${stop.lng.toFixed(3)}`;
      if (done.has(id)) continue;
      done.add(id);
      const icon = L.divIcon({
        className: "poi-icon",
        html: `<span style="background:${kind.color}"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${kind.svg}</svg></span>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });
      L.marker([stop.lat, stop.lng], { icon, keyboard: false, zIndexOffset: 0 })
        .bindPopup(`<strong>${esc(stop.name)}</strong><br/><span style="color:#666">${kind.label} · arrêt SOTRACO</span>`)
        .bindTooltip(esc(stop.name), { permanent: true, direction: "right", offset: [9, 0], className: "poi-label" })
        .addTo(k.school ? school : infra);
    }
  }, [network, ready]);

  // network layer
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    let cancelled = false;
    import("leaflet").then((mod) => {
      const L = (mod.default ?? mod) as unknown as L;
      if (cancelled || !map || !layer) return;
      layer.clearLayers();

      const filtered = Boolean(highlightLines?.length);
      const linesToDraw = filtered ? highlightLines! : network.lines.map((l) => l.code);
      const bounds: LType.LatLngExpression[] = [];

      linesToDraw.forEach((lineCode) => {
        const line = network.lineByCode[lineCode];
        if (!line) return;
        const seq = network.stopsByLine[lineCode] ?? [];
        const latlngs: LType.LatLngExpression[] = line.shape?.length
          ? line.shape.map((p) => [p[0], p[1]] as LType.LatLngExpression)
          : seq
              .map((ls) => network.stopByCode[ls.stop_code])
              .filter(Boolean)
              .map((s) => [s!.lat, s!.lng] as LType.LatLngExpression);
        if (latlngs.length < 2) return;
        L.polyline(latlngs, {
          color: line.color,
          weight: filtered ? 5 : 2.5,
          opacity: filtered ? 0.95 : 0.5,
        })
          .bindTooltip(`${line.code} · ${line.name}`)
          .addTo(layer);
        if (filtered) bounds.push(...latlngs);
      });

      const highlighted = new Set(highlightLines ?? []);
      // Seuls les arrêts de la ligne suivie (plus l'arrêt du client) sont tracés.
      // Les autres arrêts du réseau ne sont visibles que comme lieux importants (voir plus haut).
      const stopsToDraw = filtered
        ? [
            ...network.stops.filter((s) =>
              (network.linesByStop[s.code] ?? []).some((c) => highlighted.has(c)),
            ),
            ...(focusStops ?? [])
              .map((c) => network.stopByCode[c])
              .filter((s): s is NonNullable<typeof s> => Boolean(s) && !(network.linesByStop[s!.code] ?? []).some((c) => highlighted.has(c))),
          ]
        : (focusStops ?? []).map((c) => network.stopByCode[c]).filter(Boolean);

      stopsToDraw.forEach((stop) => {
        if (!stop) return;
        const isFocused = Boolean(focusStops?.includes(stop.code));
        const marker = L.circleMarker([stop.lat, stop.lng], {
          radius: isFocused ? 8 : 5,
          color: "#ffffff",
          weight: isFocused ? 2 : 1,
          fillColor: isFocused ? "#c2410c" : "#0f766e",
          fillOpacity: 1,
        }).addTo(layer);
        const lines = (network.linesByStop[stop.code] ?? []).slice(0, 12).join(", ");
        marker.bindTooltip(stop.name, {
          permanent: true,
          direction: "right",
          offset: [6, 0],
          className: "stop-label",
        });
        marker.bindPopup(
          `<strong>${stop.name}</strong><br/><span style="color:#666">${stop.district}</span><br/>Lignes : ${lines || "—"}`,
        );
        if (onSelectStop) marker.on("click", () => onSelectStop(stop.code));
        if (isFocused) bounds.push([stop.lat, stop.lng]);
      });

      if (userPosition) {
        L.circleMarker([userPosition.lat, userPosition.lng], {
          radius: 9,
          color: "#ffffff",
          weight: 3,
          fillColor: "#1d4ed8",
          fillOpacity: 1,
        })
          .bindPopup("Votre position")
          .addTo(layer);
        bounds.push([userPosition.lat, userPosition.lng]);
      }

      if (walkPath && walkPath.length > 1) {
        const pts = walkPath.map((p) => [p.lat, p.lng] as LType.LatLngExpression);
        L.polyline(pts, {
          color: "#1d4ed8",
          weight: 4,
          opacity: 0.9,
          dashArray: "6 8",
        })
          .bindTooltip("Trajet à pied jusqu'à l'arrêt")
          .addTo(layer);
        bounds.push(...pts);
      }

      if (
        bounds.length > 1 &&
        (filtered || focusStops?.length || userPosition || walkPath?.length)
      ) {
        // On ne recadre que si le contenu demandé a changé : un simple rafraîchissement
        // (nouvelle position de bus, etc.) ne doit pas annuler le zoom de l'utilisateur.
        const fitKey = JSON.stringify([
          highlightLines ?? [],
          focusStops ?? [],
          userPosition ? [userPosition.lat.toFixed(3), userPosition.lng.toFixed(3)] : null,
          walkPath?.length ?? 0,
        ]);
        if (fitKeyRef.current !== fitKey) {
          fitKeyRef.current = fitKey;
          map.fitBounds(L.latLngBounds(bounds).pad(0.2));
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [network, highlightLines, focusStops, userPosition, walkPath, onSelectStop]);

  // live buses layer
  useEffect(() => {
    const L = leafletRef.current;
    const layer = busLayerRef.current;
    if (!L || !layer || !buses) return;
    // Mise à jour sur place : les marqueurs glissent d'une position à l'autre et
    // une fenêtre d'info ouverte ne se referme plus à chaque rafraîchissement.
    const clientStopCode = focusStops?.[0];
    const markers = busMarkersRef.current;
    const alive = new Set<string>();
    buses.forEach((bus) => {
      alive.add(bus.id);
      const line = network.lineByCode[bus.lineCode];
      const color = line?.color ?? "#111827";
      // Style Google Maps : pastille arrondie à la couleur de la ligne, pictogramme de bus
      // et numéro, avec une pointe qui indique la position exacte du bus.
      const ref = String(line?.ref ?? bus.lineCode);
      const shortRef = ref.length > 7 ? ref.slice(0, 6) + "…" : ref;
      const icon = L.divIcon({
        className: "bus-pin",
        iconSize: [0, 0],
        iconAnchor: [0, 0],
        html: `<div class="b" style="background:${color};--c:${color}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${POI_KINDS["bus"]?.svg ?? ""}</svg><span>${shortRef.replace(/[&<>"]/g, "")}</span></div>`,
      });
      const clientEta = clientStopCode ? etaForBusAtStop(network, bus, clientStopCode) : null;
      const etaLine =
        clientEta != null ? `<br/>À votre arrêt : <strong>${formatEta(clientEta)}</strong>` : "";
      const html = `<strong>${bus.label}</strong><br/>Ligne ${line?.ref ?? bus.lineCode}<br/>${Math.round(
        bus.speedKmh,
      )} km/h · ${bus.simulated ? "position simulée" : "GPS embarqué"}${etaLine}`;
      const existing = markers.get(bus.id);
      if (existing) {
        existing.setLatLng([bus.lat, bus.lng]);
        existing.setIcon(icon);
        existing.setPopupContent(html);
      } else {
        const m = L.marker([bus.lat, bus.lng], { icon, zIndexOffset: 1000 })
          .bindPopup(html)
          .addTo(layer);
        markers.set(bus.id, m);
      }
    });
    markers.forEach((m, id) => {
      if (!alive.has(id)) {
        layer.removeLayer(m);
        markers.delete(id);
      }
    });
  }, [buses, network, focusStops]);

  return (
    <div className="relative">
      <div ref={containerRef} style={{ height }} className="w-full rounded-2xl" />
      {status && (
        <div className="pointer-events-none absolute bottom-7 left-2 z-[1000] max-w-[80%] rounded-lg bg-black/75 px-3 py-1.5 text-xs text-white">
          {status}
        </div>
      )}
    </div>
  );
}
