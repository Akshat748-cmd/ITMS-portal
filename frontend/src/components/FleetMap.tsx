"use client";

import { useEffect, useRef } from "react";
import { Map as MlMap, NavigationControl, setWorkerUrl, type GeoJSONSource, type ExpressionSpecification } from "maplibre-gl";
import { ADH_COLOR, Alert, BusLite, Route, Stop, ThemeMode } from "@/lib/api";
import { useLive } from "@/lib/live";

if (typeof window !== "undefined") setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

const STYLES: Record<ThemeMode, string> = {
  light: "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json",
  dark: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
};

type Props = {
  buses: BusLite[];
  routes?: Route[];
  stops?: Stop[];
  alerts?: Alert[];
  selected?: string | null;
  onSelect?: (id: string) => void;
  center: [number, number]; // [lat, lng]
  zoom: number;
  focus?: [number, number] | null;
  className?: string;
  markers?: { id: string; lat: number; lng: number; label: string; color: string; size?: number }[];
  onMarker?: (id: string) => void;
  zones?: { id: string; name: string; severity: string; coords: [number, number][] }[];
  heatmap?: { lat: number; lng: number; weight: number }[];
  theme?: ThemeMode;
};

function arrowImage() {
  const s = 42;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.beginPath();
  g.arc(s / 2, s / 2 + 3, 11, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(s / 2, 2);
  g.lineTo(s / 2 + 8, 14);
  g.lineTo(s / 2 - 8, 14);
  g.closePath();
  g.fill();
  return g.getImageData(0, 0, s, s);
}

const adhExpr = ["match", ["get", "adh"], ...Object.entries(ADH_COLOR).flat(), "#64748b"] as unknown as ExpressionSpecification;

function attachLayers(m: MlMap, mode: ThemeMode) {
  const isDark = mode === "dark";
  const halo = isDark ? "#0f172a" : "#ffffff";
  const labelMain = isDark ? "#f1f5f9" : "#0f172a";
  const labelSub = isDark ? "#cbd5e1" : "#475569";
  const busLabel = isDark ? "#e2e8f0" : "#1e293b";
  const routeColor = isDark ? "#38bdf8" : "#2563eb";
  const routeGlow = isDark ? "#0ea5e9" : "#3b82f6";

  if (!m.hasImage("bus-arrow")) m.addImage("bus-arrow", arrowImage(), { sdf: true, pixelRatio: 2 });
  const empty = { type: "FeatureCollection", features: [] } as GeoJSON.FeatureCollection;
  for (const id of ["zones", "heatmap", "routes", "stops", "buses", "alerts", "markers"]) {
    if (!m.getSource(id)) m.addSource(id, { type: "geojson", data: empty });
  }

  m.addLayer({ id: "zones-fill", type: "fill", source: "zones", paint: { "fill-color": ["case", ["==", ["get", "severity"], "High"], "#ef4444", "#f59e0b"], "fill-opacity": 0.16 } });
  m.addLayer({ id: "zones-line", type: "line", source: "zones", paint: { "line-color": ["case", ["==", ["get", "severity"], "High"], "#dc2626", "#d97706"], "line-width": 2, "line-dasharray": [2, 2] } });
  m.addLayer({ id: "heatmap", type: "heatmap", source: "heatmap", paint: {
    "heatmap-weight": ["interpolate", ["linear"], ["get", "weight"], 0, 0, 1, 1],
    "heatmap-intensity": 1.2, "heatmap-radius": 28, "heatmap-opacity": 0.72,
    "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(37,99,235,0)", 0.25, "#38bdf8", 0.5, "#10b981", 0.75, "#f59e0b", 1, "#ef4444"],
  } });

  m.addLayer({ id: "routes-glow", type: "line", source: "routes", paint: { "line-color": routeGlow, "line-width": 7, "line-opacity": isDark ? 0.22 : 0.14 } });
  m.addLayer({ id: "routes", type: "line", source: "routes", paint: { "line-color": routeColor, "line-width": 2.2, "line-opacity": isDark ? 0.78 : 0.68 } });

  m.addLayer({ id: "stops", type: "circle", source: "stops", paint: { "circle-radius": 3.5, "circle-color": halo, "circle-stroke-color": routeColor, "circle-stroke-width": 1.6 } });
  m.addLayer({ id: "stop-labels", type: "symbol", source: "stops", minzoom: 6.5,
    layout: { "text-field": ["get", "name"], "text-size": 11, "text-offset": [0, 1.1], "text-anchor": "top", "text-font": ["Open Sans Regular"] },
    paint: { "text-color": labelSub, "text-halo-color": halo, "text-halo-width": 1.6 } });

  m.addLayer({ id: "alerts", type: "circle", source: "alerts", paint: { "circle-radius": 18, "circle-color": "#ef4444", "circle-opacity": 0.2, "circle-stroke-color": "#dc2626", "circle-stroke-width": 1.6 } });
  m.addLayer({ id: "markers", type: "circle", source: "markers", paint: { "circle-radius": ["get", "size"], "circle-color": ["get", "color"], "circle-opacity": 0.9, "circle-stroke-color": halo, "circle-stroke-width": 2.5 } });
  m.addLayer({ id: "marker-labels", type: "symbol", source: "markers",
    layout: { "text-field": ["get", "label"], "text-size": 12, "text-offset": [0, 1.6], "text-anchor": "top", "text-font": ["Open Sans Bold"] },
    paint: { "text-color": labelMain, "text-halo-color": halo, "text-halo-width": 2 } });

  m.addLayer({ id: "bus-selected", type: "circle", source: "buses", filter: ["==", ["get", "sel"], 1],
    paint: { "circle-radius": 18, "circle-color": routeColor, "circle-opacity": 0.2, "circle-stroke-color": routeColor, "circle-stroke-width": 2.2 } });
  m.addLayer({ id: "buses", type: "symbol", source: "buses",
    layout: { "icon-image": "bus-arrow", "icon-size": ["interpolate", ["linear"], ["zoom"], 5, 0.58, 10, 0.92],
      "icon-rotate": ["get", "h"], "icon-rotation-alignment": "map", "icon-allow-overlap": true },
    paint: { "icon-color": adhExpr, "icon-halo-color": halo, "icon-halo-width": 2 } });
  m.addLayer({ id: "bus-labels", type: "symbol", source: "buses", minzoom: 8.5,
    layout: { "text-field": ["get", "id"], "text-size": 10, "text-offset": [0, 1.5], "text-anchor": "top", "text-font": ["Open Sans Regular"] },
    paint: { "text-color": busLabel, "text-halo-color": halo, "text-halo-width": 1.6 } });
}

export default function FleetMap(p: Props) {
  const { theme: liveTheme } = useLive();
  const activeTheme = p.theme ?? liveTheme;
  const ref = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const ready = useRef(false);
  const loadedTheme = useRef<ThemeMode>(activeTheme);
  const latest = useRef(p);
  latest.current = p;

  useEffect(() => {
    if (!ref.current) return;
    const initTheme = activeTheme;
    loadedTheme.current = initTheme;
    const m = new MlMap({
      container: ref.current, style: STYLES[initTheme], center: [p.center[1], p.center[0]], zoom: p.zoom,
      scrollZoom: false,
      attributionControl: { compact: true },
    });
    map.current = m;
    m.addControl(new NavigationControl({ showCompass: false }), "top-right");
    m.on("load", () => {
      attachLayers(m, loadedTheme.current);
      for (const layer of ["buses", "markers"]) {
        m.on("mouseenter", layer, () => (m.getCanvas().style.cursor = "pointer"));
        m.on("mouseleave", layer, () => (m.getCanvas().style.cursor = ""));
      }
      m.on("click", "buses", (e) => {
        const id = e.features?.[0]?.properties?.id;
        if (id) latest.current.onSelect?.(id);
      });
      m.on("click", "markers", (e) => {
        const id = e.features?.[0]?.properties?.id;
        if (id) latest.current.onMarker?.(id);
      });
      ready.current = true;
      sync();
    });
    return () => {
      ready.current = false;
      m.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || loadedTheme.current === activeTheme) return;
    loadedTheme.current = activeTheme;
    ready.current = false;
    m.once("style.load", () => {
      attachLayers(m, activeTheme);
      ready.current = true;
      sync();
    });
    m.setStyle(STYLES[activeTheme]);
  }, [activeTheme]);

  function sync() {
    const m = map.current;
    if (!m || !ready.current) return;
    const q = latest.current;
    const fc = (features: GeoJSON.Feature[]) => ({ type: "FeatureCollection", features }) as GeoJSON.FeatureCollection;
    (m.getSource("buses") as GeoJSONSource)?.setData(fc(q.buses.map((b) => ({
      type: "Feature", geometry: { type: "Point", coordinates: [b.lng, b.lat] },
      properties: { id: b.id, h: b.h, adh: b.adh, sel: b.id === q.selected ? 1 : 0 },
    }))));
    (m.getSource("routes") as GeoJSONSource)?.setData(fc((q.routes ?? []).map((r) => ({
      type: "Feature", geometry: { type: "LineString", coordinates: r.path.map(([la, ln]) => [ln, la]) }, properties: { code: r.code },
    }))));
    (m.getSource("stops") as GeoJSONSource)?.setData(fc((q.stops ?? []).map((s) => ({
      type: "Feature", geometry: { type: "Point", coordinates: [s.lng, s.lat] }, properties: { name: s.name },
    }))));
    (m.getSource("alerts") as GeoJSONSource)?.setData(fc((q.alerts ?? []).map((a) => ({
      type: "Feature", geometry: { type: "Point", coordinates: [a.lng, a.lat] }, properties: { id: a.id },
    }))));
    (m.getSource("markers") as GeoJSONSource)?.setData(fc((q.markers ?? []).map((k) => ({
      type: "Feature", geometry: { type: "Point", coordinates: [k.lng, k.lat] },
      properties: { id: k.id, label: k.label, color: k.color, size: k.size ?? 9 },
    }))));
    (m.getSource("zones") as GeoJSONSource)?.setData(fc((q.zones ?? []).map((z) => ({
      type: "Feature", geometry: { type: "Polygon", coordinates: [z.coords.map(([la, ln]) => [ln, la])] },
      properties: { id: z.id, name: z.name, severity: z.severity },
    }))));
    const maxW = Math.max(1, ...(q.heatmap ?? []).map((h) => h.weight));
    (m.getSource("heatmap") as GeoJSONSource)?.setData(fc((q.heatmap ?? []).map((h) => ({
      type: "Feature", geometry: { type: "Point", coordinates: [h.lng, h.lat] },
      properties: { weight: h.weight / maxW },
    }))));
  }

  useEffect(sync, [p.buses, p.routes, p.stops, p.alerts, p.selected, p.markers, p.zones, p.heatmap]);

  useEffect(() => {
    map.current?.flyTo({ center: [p.center[1], p.center[0]], zoom: p.zoom, duration: 1200 });
  }, [p.center[0], p.center[1], p.zoom]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (p.focus) map.current?.flyTo({ center: [p.focus[1], p.focus[0]], zoom: Math.max(map.current.getZoom(), 9), duration: 900 });
  }, [p.focus?.[0], p.focus?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={p.className ?? "h-full w-full"}>
      <div ref={ref} style={{ width: "100%", height: "100%" }} />
    </div>
  );
}
