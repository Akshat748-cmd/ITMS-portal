"use client";

import { useEffect, useState } from "react";
import { Route, Stop, get } from "./api";
import { useLive } from "./live";

export const INDIA_VIEW = { center: [20.5, 79.5] as [number, number], zoom: 3.7 };

/** Routes, stops and map view for the selected region. */
export function useRegionGeo() {
  const { region, regions } = useLive();
  const [routes, setRoutes] = useState<Route[]>([]);
  const [stops, setStops] = useState<Stop[]>([]);
  useEffect(() => {
    const ctrl = new AbortController();
    get<Route[]>(`/api/routes?state=${region}`, ctrl.signal).then(setRoutes).catch(() => {});
    get<Stop[]>(`/api/stops?state=${region}`, ctrl.signal).then(setStops).catch(() => {});
    return () => ctrl.abort();
  }, [region]);
  const r = regions.find((x) => x.code === region);
  const view = r ? { center: r.center, zoom: r.zoom } : INDIA_VIEW;
  return { routes, stops, view };
}
