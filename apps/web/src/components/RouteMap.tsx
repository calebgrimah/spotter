import { useEffect, useMemo, useRef } from "react";
import {
  RISK_METADATA,
  type Checkpoint,
  type RoutePlanResponse,
  type WeatherHeatmap,
} from "@repo/shared";
import maplibregl from "maplibre-gl";

import type { HeatmapMetric } from "@/components/ForecastSliderBar";
import type { Theme } from "@/hooks/useTheme";

// OpenFreeMap vector styles: 100% free, open-source, no API key required
const BASEMAP_STYLE_URLS: Record<Theme, string> = {
  light: "https://tiles.openfreemap.org/styles/bright",
  dark: "https://tiles.openfreemap.org/styles/fiord",
};

// Distinct meteorological color ramps so switching Risk / Wind / Rain / Snow is unmistakable
const HEATMAP_COLOR_RAMPS: Record<HeatmapMetric, maplibregl.ExpressionSpecification> = {
  risk: [
    "interpolate",
    ["linear"],
    ["heatmap-density"],
    0,
    "rgba(16, 185, 129, 0)",
    0.18,
    "rgba(16, 185, 129, 0.48)",
    0.42,
    "rgba(245, 158, 11, 0.68)",
    0.64,
    "rgba(249, 115, 22, 0.80)",
    0.84,
    "rgba(239, 68, 68, 0.90)",
    1,
    "rgba(127, 29, 29, 0.96)",
  ],
  wind: [
    "interpolate",
    ["linear"],
    ["heatmap-density"],
    0,
    "rgba(20, 184, 166, 0)",
    0.18,
    "rgba(20, 184, 166, 0.45)",
    0.42,
    "rgba(6, 182, 212, 0.65)",
    0.64,
    "rgba(59, 130, 246, 0.78)",
    0.84,
    "rgba(99, 102, 241, 0.88)",
    1,
    "rgba(76, 29, 149, 0.95)",
  ],
  rain: [
    "interpolate",
    ["linear"],
    ["heatmap-density"],
    0,
    "rgba(56, 189, 248, 0)",
    0.18,
    "rgba(56, 189, 248, 0.48)",
    0.42,
    "rgba(14, 165, 233, 0.68)",
    0.64,
    "rgba(37, 99, 235, 0.82)",
    0.84,
    "rgba(29, 78, 216, 0.90)",
    1,
    "rgba(30, 58, 138, 0.96)",
  ],
  snow: [
    "interpolate",
    ["linear"],
    ["heatmap-density"],
    0,
    "rgba(103, 232, 249, 0)",
    0.18,
    "rgba(103, 232, 249, 0.48)",
    0.42,
    "rgba(129, 140, 248, 0.68)",
    0.64,
    "rgba(168, 85, 247, 0.82)",
    0.84,
    "rgba(126, 34, 206, 0.90)",
    1,
    "rgba(88, 28, 135, 0.96)",
  ],
};

function computeHeatmapWeight(
  cell: WeatherHeatmap["frames"][number]["cells"][number],
  metric: HeatmapMetric,
): number {
  switch (metric) {
    case "wind":
      return Math.max(0.12, Math.min(1, cell.wind_mph / 55));
    case "rain":
      return cell.rain_in_hr > 0 ? Math.max(0.18, Math.min(1, cell.rain_in_hr / 1.0)) : 0;
    case "snow":
      return cell.snow_in_hr > 0 ? Math.max(0.18, Math.min(1, cell.snow_in_hr / 3.0)) : 0;
    case "risk":
    default:
      return Math.max(0.18, cell.risk_score / 4);
  }
}

function buildHeatmapGeoJson(
  heatmap: WeatherHeatmap | undefined,
  hourOffset: number,
  metric: HeatmapMetric,
): GeoJSON.FeatureCollection {
  if (!heatmap || heatmap.frames.length === 0) {
    return { type: "FeatureCollection", features: [] };
  }
  const frame =
    heatmap.frames[Math.min(hourOffset, heatmap.frames.length - 1)] ?? heatmap.frames[0];

  const features: GeoJSON.Feature[] = heatmap.points.map((point, idx) => {
    const cell = frame.cells[idx];
    const weight = cell ? computeHeatmapWeight(cell, metric) : 0;
    return {
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [point.lon, point.lat],
      },
      properties: {
        weight,
        risk_score: cell?.risk_score ?? 0,
      },
    };
  });

  return { type: "FeatureCollection", features };
}

function buildRoutesGeoJson(
  plan: RoutePlanResponse | undefined,
  selectedRouteId: string,
): GeoJSON.FeatureCollection {
  if (!plan) return { type: "FeatureCollection", features: [] };

  // Sort so selected route renders last (on top)
  const ordered = [...plan.routes].sort((a, b) =>
    a.route_id === selectedRouteId ? 1 : b.route_id === selectedRouteId ? -1 : 0,
  );

  return {
    type: "FeatureCollection",
    features: ordered.map((route) => ({
      type: "Feature",
      geometry: route.geometry,
      properties: {
        route_id: route.route_id,
        name: route.name,
        is_selected: route.route_id === selectedRouteId ? 1 : 0,
        is_recommended: route.is_recommended ? 1 : 0,
        color:
          route.route_id === selectedRouteId
            ? "#0b3948"
            : route.is_recommended
              ? "#0f766e"
              : "#64748b",
      },
    })),
  };
}

function buildCheckpointsGeoJson(
  plan: RoutePlanResponse | undefined,
  selectedRouteId: string,
): GeoJSON.FeatureCollection {
  if (!plan) return { type: "FeatureCollection", features: [] };
  const route =
    plan.routes.find((r) => r.route_id === selectedRouteId) ?? plan.routes[0];
  if (!route) return { type: "FeatureCollection", features: [] };

  return {
    type: "FeatureCollection",
    features: route.checkpoints.map((cp) => ({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [cp.lon, cp.lat],
      },
      properties: {
        index: cp.index,
        mile: cp.distance_from_origin_miles,
        eta: cp.eta,
        risk_label: cp.risk.overall_label,
        risk_color: RISK_METADATA[cp.risk.overall].color,
        wind_mph: cp.weather.wind_mph,
        rain_in_hr: cp.weather.rain_in_hr,
        snow_in_hr: cp.weather.snow_in_hr,
        temp_f: cp.weather.temperature_f ?? "",
        load_rule: cp.risk.load_rule_applied ?? "",
        reasons: cp.risk.reasons.join(" • "),
      },
    })),
  };
}

interface TruckMarkerState {
  lon: number;
  lat: number;
  statusLabel: string;
  headingLeft: boolean;
}

function computeTruckMarkerState(
  plan: RoutePlanResponse | undefined,
  selectedRouteId: string,
  hourOffset: number,
): TruckMarkerState | null {
  if (!plan) return null;
  const route =
    plan.routes.find((r) => r.route_id === selectedRouteId) ?? plan.routes[0];
  if (!route || route.checkpoints.length === 0) {
    return null;
  }

  const targetMs = new Date(plan.departure_time).getTime() + hourOffset * 3_600_000;
  const cps = route.checkpoints;
  const first = cps[0];
  const second = cps[1] ?? first;
  const last = cps[cps.length - 1];
  const prevLast = cps[cps.length - 2] ?? last;

  if (targetMs <= new Date(first.eta).getTime()) {
    return {
      lon: first.lon,
      lat: first.lat,
      statusLabel: "Departing",
      headingLeft: second.lon < first.lon,
    };
  }

  if (targetMs >= new Date(last.eta).getTime()) {
    return {
      lon: last.lon,
      lat: last.lat,
      statusLabel: "Arrived",
      headingLeft: last.lon < prevLast.lon,
    };
  }

  for (let i = 0; i < cps.length - 1; i++) {
    const t0 = new Date(cps[i].eta).getTime();
    const t1 = new Date(cps[i + 1].eta).getTime();
    if (targetMs >= t0 && targetMs <= t1) {
      const frac = t1 > t0 ? (targetMs - t0) / (t1 - t0) : 0;
      const lon = cps[i].lon + (cps[i + 1].lon - cps[i].lon) * frac;
      const lat = cps[i].lat + (cps[i + 1].lat - cps[i].lat) * frac;
      const mile =
        cps[i].distance_from_origin_miles +
        (cps[i + 1].distance_from_origin_miles - cps[i].distance_from_origin_miles) * frac;
      return {
        lon,
        lat,
        statusLabel: `+${hourOffset}h · Mi ${Math.round(mile)}`,
        headingLeft: cps[i + 1].lon < cps[i].lon,
      };
    }
  }

  return null;
}

function createTruckMarkerElement(): {
  root: HTMLDivElement;
  pill: HTMLSpanElement;
  svg: SVGSVGElement;
} {
  const root = document.createElement("div");
  root.className = "spotter-truck-marker";
  root.setAttribute("role", "img");
  root.setAttribute("aria-label", "Estimated truck position along route");

  const pill = document.createElement("span");
  pill.className = "spotter-truck-pill";
  pill.textContent = "Departing";

  const pulse = document.createElement("span");
  pulse.className = "spotter-truck-pulse";

  const badge = document.createElement("div");
  badge.className = "spotter-truck-badge";
  badge.innerHTML = `
    <svg class="spotter-truck-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/>
      <path d="M15 18H9"/>
      <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/>
      <circle cx="17" cy="18" r="2"/>
      <circle cx="7" cy="18" r="2"/>
    </svg>
  `;

  root.appendChild(pill);
  root.appendChild(pulse);
  root.appendChild(badge);

  const svg = badge.querySelector("svg") as SVGSVGElement;
  return { root, pill, svg };
}

function formatPopupHtml(props: Record<string, unknown>, isDark: boolean): string {
  const etaStr = new Date(String(props.eta)).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  const rawLabel = String(props.risk_label);
  const pillText = rawLabel === "No Travel" ? rawLabel : `${rawLabel} Risk`;
  const tempVal =
    props.temp_f !== "" && props.temp_f !== undefined ? ` · ${Number(props.temp_f).toFixed(0)}°F` : "";

  const fg = isDark ? "#edf4f8" : "#0f172a";
  const muted = isDark ? "#93aab9" : "#4c6170";
  const boxBg = isDark ? "#1a2f3c" : "#f3f6f8";
  const alertBg = isDark ? "#450a0a" : "#fef2f2";
  const alertFg = isDark ? "#fecaca" : "#991b1b";

  const reasonsHtml = props.reasons
    ? `<div style="margin-top:6px;font-size:11px;color:${muted};">${String(props.reasons)}</div>`
    : "";
  const loadRuleHtml = props.load_rule
    ? `<div style="margin-top:6px;padding:4px 6px;border-radius:6px;background:${alertBg};color:${alertFg};font-size:11px;font-weight:600;">${String(props.load_rule)}</div>`
    : "";

  return `
    <div style="min-width:225px;font-size:12px;color:${fg};">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding-right:22px;margin-bottom:4px;">
        <strong>Mile ${Number(props.mile).toFixed(0)}</strong>
        <span style="padding:2px 8px;border-radius:9999px;font-size:11px;font-weight:700;color:#fff;background:${String(props.risk_color)};white-space:nowrap;">
          ${pillText}
        </span>
      </div>
      <div style="color:${muted};font-size:11px;margin-bottom:6px;">ETA: ${etaStr}${tempVal}</div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center;background:${boxBg};padding:6px;border-radius:8px;">
        <div><div style="font-size:10px;color:${muted};">Wind</div><strong>${Number(props.wind_mph).toFixed(0)} mph</strong></div>
        <div><div style="font-size:10px;color:${muted};">Rain</div><strong>${Number(props.rain_in_hr).toFixed(2)}"/hr</strong></div>
        <div><div style="font-size:10px;color:${muted};">Snow</div><strong>${Number(props.snow_in_hr).toFixed(2)}"/hr</strong></div>
      </div>
      ${reasonsHtml}
      ${loadRuleHtml}
    </div>
  `;
}

export interface RouteMapProps {
  plan?: RoutePlanResponse;
  selectedRouteId: string;
  focusedCheckpoint: Checkpoint | null;
  hourOffset: number;
  showHeatmap: boolean;
  heatmapMetric: HeatmapMetric;
  theme: Theme;
  onSelectRoute: (routeId: string) => void;
}

export function RouteMap({
  plan,
  selectedRouteId,
  focusedCheckpoint,
  hourOffset,
  showHeatmap,
  heatmapMetric,
  theme,
  onSelectRoute,
}: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const mapReadyRef = useRef(false);
  const activeStyleThemeRef = useRef<Theme>(theme);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const truckMarkerRef = useRef<{
    marker: maplibregl.Marker;
    pill: HTMLSpanElement;
    svg: SVGSVGElement;
  } | null>(null);
  const onSelectRouteRef = useRef(onSelectRoute);
  onSelectRouteRef.current = onSelectRoute;

  const themeRef = useRef<Theme>(theme);
  themeRef.current = theme;

  const routesGeoJson = useMemo(
    () => buildRoutesGeoJson(plan, selectedRouteId),
    [plan, selectedRouteId],
  );
  const checkpointsGeoJson = useMemo(
    () => buildCheckpointsGeoJson(plan, selectedRouteId),
    [plan, selectedRouteId],
  );
  const heatmapGeoJson = useMemo(
    () => buildHeatmapGeoJson(plan?.heatmap, hourOffset, heatmapMetric),
    [plan?.heatmap, hourOffset, heatmapMetric],
  );
  const truckState = useMemo(
    () => computeTruckMarkerState(plan, selectedRouteId, hourOffset),
    [plan, selectedRouteId, hourOffset],
  );

  // Refs to re-hydrate overlay layers cleanly whenever MapLibre reloads style (Light <-> Dark)
  const latestDataRef = useRef({
    routesGeoJson,
    checkpointsGeoJson,
    heatmapGeoJson,
    heatmapMetric,
    showHeatmap,
  });
  latestDataRef.current = {
    routesGeoJson,
    checkpointsGeoJson,
    heatmapGeoJson,
    heatmapMetric,
    showHeatmap,
  };

  // Initialize MapLibre GL map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialTheme = themeRef.current;
    activeStyleThemeRef.current = initialTheme;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: BASEMAP_STYLE_URLS[initialTheme],
      center: [-96.5, 40.5],
      zoom: 4.2,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

    const addOverlayLayers = () => {
      const latest = latestDataRef.current;
      mapReadyRef.current = true;

      if (!map.getSource("weather-heatmap")) {
        map.addSource("weather-heatmap", {
          type: "geojson",
          data: latest.heatmapGeoJson,
        });
      }

      if (!map.getLayer("weather-heatmap-layer")) {
        map.addLayer({
          id: "weather-heatmap-layer",
          type: "heatmap",
          source: "weather-heatmap",
          paint: {
            "heatmap-weight": ["get", "weight"],
            "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 3, 1.25, 9, 2.0],
            "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 3, 42, 6, 72, 10, 105],
            "heatmap-opacity": latest.showHeatmap ? 0.72 : 0,
            "heatmap-opacity-transition": { duration: 280, delay: 0 },
            "heatmap-color": HEATMAP_COLOR_RAMPS[latest.heatmapMetric],
          },
        });
      }

      if (!map.getSource("routes")) {
        map.addSource("routes", {
          type: "geojson",
          data: latest.routesGeoJson,
        });
      }

      if (!map.getLayer("routes-casing")) {
        map.addLayer({
          id: "routes-casing",
          type: "line",
          source: "routes",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": themeRef.current === "dark" ? "#0b141a" : "#ffffff",
            "line-width": ["case", ["==", ["get", "is_selected"], 1], 9, 5],
            "line-opacity": 0.9,
          },
        });
      }

      if (!map.getLayer("routes-line")) {
        map.addLayer({
          id: "routes-line",
          type: "line",
          source: "routes",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": [
              "case",
              ["==", ["get", "is_selected"], 1],
              themeRef.current === "dark" ? "#38bdf8" : "#0b3948",
              ["get", "color"],
            ],
            "line-width": ["case", ["==", ["get", "is_selected"], 1], 5.5, 3],
            "line-opacity": ["case", ["==", ["get", "is_selected"], 1], 0.95, 0.65],
          },
        });
      }

      if (!map.getSource("checkpoints")) {
        map.addSource("checkpoints", {
          type: "geojson",
          data: latest.checkpointsGeoJson,
        });
      }

      if (!map.getLayer("checkpoints-circle")) {
        map.addLayer({
          id: "checkpoints-circle",
          type: "circle",
          source: "checkpoints",
          paint: {
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, 5, 9, 7.5],
            "circle-color": ["get", "risk_color"],
            "circle-stroke-color": themeRef.current === "dark" ? "#0b141a" : "#ffffff",
            "circle-stroke-width": 2,
          },
        });
      }
    };

    map.on("style.load", addOverlayLayers);

    map.on("click", "routes-line", (e) => {
      const routeId = e.features?.[0]?.properties?.route_id;
      if (typeof routeId === "string") {
        onSelectRouteRef.current(routeId);
      }
    });

    map.on("click", "checkpoints-circle", (e) => {
      const feature = e.features?.[0];
      if (!feature || feature.geometry.type !== "Point") return;
      const coords = feature.geometry.coordinates as [number, number];
      const props = (feature.properties ?? {}) as Record<string, unknown>;
      popupRef.current?.remove();
      popupRef.current = new maplibregl.Popup({ offset: 12 })
        .setLngLat(coords)
        .setHTML(formatPopupHtml(props, themeRef.current === "dark"))
        .addTo(map);
    });

    map.on("mouseenter", "checkpoints-circle", () => {
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", "checkpoints-circle", () => {
      map.getCanvas().style.cursor = "";
    });
    map.on("mouseenter", "routes-line", () => {
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", "routes-line", () => {
      map.getCanvas().style.cursor = "";
    });

    mapRef.current = map;

    return () => {
      popupRef.current?.remove();
      truckMarkerRef.current?.marker.remove();
      truckMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
      mapReadyRef.current = false;
    };
  }, []);

  // Switch basemap seamlessly when Light / Dark mode toggles
  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeStyleThemeRef.current === theme) return;
    activeStyleThemeRef.current = theme;
    mapReadyRef.current = false;
    popupRef.current?.remove();
    map.setStyle(BASEMAP_STYLE_URLS[theme]);
  }, [theme]);

  // Update routes & checkpoints sources smoothly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReadyRef.current) return;

    const routesSource = map.getSource("routes") as maplibregl.GeoJSONSource | undefined;
    routesSource?.setData(routesGeoJson);

    const cpSource = map.getSource("checkpoints") as maplibregl.GeoJSONSource | undefined;
    cpSource?.setData(checkpointsGeoJson);
  }, [routesGeoJson, checkpointsGeoJson]);

  // Update heatmap GeoJSON, color ramp & smooth opacity crossfade on metric/hour/toggle change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReadyRef.current) return;

    const hmSource = map.getSource("weather-heatmap") as maplibregl.GeoJSONSource | undefined;
    hmSource?.setData(heatmapGeoJson);

    if (map.getLayer("weather-heatmap-layer")) {
      map.setPaintProperty(
        "weather-heatmap-layer",
        "heatmap-color",
        HEATMAP_COLOR_RAMPS[heatmapMetric],
      );
      map.setPaintProperty(
        "weather-heatmap-layer",
        "heatmap-opacity",
        showHeatmap ? 0.72 : 0,
      );
    }
  }, [heatmapGeoJson, heatmapMetric, showHeatmap]);

  // Update animated semi-truck ETA marker along the active route
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!truckState) {
      truckMarkerRef.current?.marker.remove();
      truckMarkerRef.current = null;
      return;
    }

    if (!truckMarkerRef.current) {
      const { root, pill, svg } = createTruckMarkerElement();
      const marker = new maplibregl.Marker({
        element: root,
        anchor: "bottom",
        offset: [0, 17],
      })
        .setLngLat([truckState.lon, truckState.lat])
        .addTo(map);
      truckMarkerRef.current = { marker, pill, svg };
    } else {
      truckMarkerRef.current.marker.setLngLat([truckState.lon, truckState.lat]);
    }

    truckMarkerRef.current.pill.textContent = truckState.statusLabel;
    truckMarkerRef.current.svg.style.transform = truckState.headingLeft
      ? "scaleX(-1)"
      : "scaleX(1)";
  }, [truckState]);

  // Fit bounds when a new route plan arrives
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !plan || plan.routes.length === 0) return;

    const bounds = new maplibregl.LngLatBounds();
    for (const route of plan.routes) {
      for (const [lon, lat] of route.geometry.coordinates) {
        bounds.extend([lon, lat]);
      }
    }
    if (!bounds.isEmpty()) {
      map.fitBounds(bounds, { padding: { top: 60, right: 60, bottom: 160, left: 60 }, duration: 700 });
    }
  }, [plan]);

  // Fly to checkpoint & show popup when user clicks one in sidebar
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusedCheckpoint) return;

    map.flyTo({
      center: [focusedCheckpoint.lon, focusedCheckpoint.lat],
      zoom: Math.max(map.getZoom(), 7.5),
      duration: 500,
    });

    popupRef.current?.remove();
    popupRef.current = new maplibregl.Popup({ offset: 12 })
      .setLngLat([focusedCheckpoint.lon, focusedCheckpoint.lat])
      .setHTML(
        formatPopupHtml(
          {
            mile: focusedCheckpoint.distance_from_origin_miles,
            eta: focusedCheckpoint.eta,
            risk_label: focusedCheckpoint.risk.overall_label,
            risk_color: RISK_METADATA[focusedCheckpoint.risk.overall].color,
            wind_mph: focusedCheckpoint.weather.wind_mph,
            rain_in_hr: focusedCheckpoint.weather.rain_in_hr,
            snow_in_hr: focusedCheckpoint.weather.snow_in_hr,
            temp_f: focusedCheckpoint.weather.temperature_f ?? "",
            reasons: focusedCheckpoint.risk.reasons.join(" • "),
            load_rule: focusedCheckpoint.risk.load_rule_applied ?? "",
          },
          themeRef.current === "dark",
        ),
      )
      .addTo(map);
  }, [focusedCheckpoint]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full"
      aria-label="Interactive weather-aware truck routing map"
    />
  );
}
