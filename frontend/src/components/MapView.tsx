import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useMemo, useRef } from "react";
import { useHover } from "./hover-context";
import { useTheme } from "./theme-provider";
import type { ClimbPro, FitRecord } from "../types/fit";

interface Props {
  records: FitRecord[];
  climbPros?: ClimbPro[];
  height?: number;
}

// Climb category 0 = highest (HC), 5 = easiest. Garmin convention.
function climbBadge(category: number | null | undefined): string {
  if (category == null || category < 0 || category > 5) return "C?";
  return ["HC", "1", "2", "3", "4", "5"][category];
}

// CARTO basemaps — free for non-commercial use, no API key, decent rendering
// in both light and dark. Voyager is a softer alternative to OSM raster;
// Dark Matter is a properly designed dark style (no overlay hack needed).
// Attribution required, kept on the map.
const TILE_LIGHT = [
  "https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png",
  "https://b.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png",
  "https://c.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png",
  "https://d.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png",
];
const TILE_DARK = [
  "https://a.basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png",
  "https://b.basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png",
  "https://c.basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png",
  "https://d.basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png",
];
const ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · © <a href="https://carto.com/attributions">CARTO</a>';

function makeMarkerEl(html: string, css: string): HTMLDivElement {
  const el = document.createElement("div");
  el.style.cssText = css;
  el.innerHTML = html;
  return el;
}

export function MapView({ records, climbPros = [], height = 420 }: Props) {
  const { resolved } = useTheme();
  const { index: hoverIndex, setIndex: setHoverIndex } = useHover();
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const hoverMarkerRef = useRef<maplibregl.Marker | null>(null);
  const tooltipRef = useRef<maplibregl.Popup | null>(null);

  const gpsIndices = useMemo(() => {
    const out: number[] = [];
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      if (r.position_lat != null && r.position_long != null) out.push(i);
    }
    return out;
  }, [records]);

  useEffect(() => {
    if (!container.current || gpsIndices.length === 0) return;

    const coords: [number, number][] = gpsIndices.map((i) => [
      records[i].position_long as number,
      records[i].position_lat as number,
    ]);

    const bounds = coords.reduce(
      (b, c) => b.extend(c as [number, number]),
      new maplibregl.LngLatBounds(coords[0], coords[0]),
    );

    const dark = resolved === "dark";
    const tiles = dark ? TILE_DARK : TILE_LIGHT;
    // Track and shadow colors tuned for each theme so the GPS line is the most
    // visible element on the map.
    const trackColor = dark ? "#22d3ee" : "#0284c7";
    const shadowColor = dark ? "rgba(0,0,0,0.85)" : "rgba(255,255,255,0.85)";

    const map = new maplibregl.Map({
      container: container.current,
      style: {
        version: 8,
        sources: {
          base: {
            type: "raster",
            tiles,
            tileSize: 256,
            attribution: ATTRIBUTION,
          },
        },
        layers: [{ id: "base", type: "raster", source: "base" }],
      },
      bounds,
      fitBoundsOptions: { padding: 40 },
      attributionControl: { compact: true },
    });
    mapRef.current = map;

    // Built-in controls: zoom + compass, scale bar, fullscreen.
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), "top-right");
    map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-left");
    map.addControl(new maplibregl.FullscreenControl({ container: container.current }), "top-right");

    map.on("load", () => {
      map.addSource("track", {
        type: "geojson",
        data: {
          type: "Feature",
          geometry: { type: "LineString", coordinates: coords },
          properties: {},
        },
      });
      // Halo: wider line in the contrasting "shadow" color, slightly transparent
      // so the underlying map stays legible.
      map.addLayer({
        id: "track-halo",
        type: "line",
        source: "track",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": shadowColor, "line-width": 7 },
      });
      // Main track on top.
      map.addLayer({
        id: "track",
        type: "line",
        source: "track",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": trackColor, "line-width": 4 },
      });

      // Start: green flag-like dot. End: red checker-like dot. Distinct shapes
      // so the user can tell direction at a glance.
      const startEl = makeMarkerEl(
        "",
        `width: 14px; height: 14px; border-radius: 9999px;
         background: #16a34a;
         border: 3px solid #fff;
         box-shadow: 0 0 0 2px rgba(0,0,0,0.55);`,
      );
      const endEl = makeMarkerEl(
        "",
        `width: 14px; height: 14px;
         background: #f43f5e;
         border: 3px solid #fff;
         box-shadow: 0 0 0 2px rgba(0,0,0,0.55);
         transform: rotate(45deg);`,
      );
      new maplibregl.Marker({ element: startEl, anchor: "center" })
        .setLngLat(coords[0])
        .addTo(map);
      new maplibregl.Marker({ element: endEl, anchor: "center" })
        .setLngLat(coords[coords.length - 1])
        .addTo(map);

      // ClimbPro markers — render only START events (climb_pro_event=1).
      for (const cp of climbPros) {
        if (cp.position_lat == null || cp.position_long == null) continue;
        if (cp.climb_pro_event !== 1) continue;
        const climbEl = makeMarkerEl(
          climbBadge(cp.climb_category),
          `display: flex; align-items: center; justify-content: center;
           width: 26px; height: 26px; border-radius: 6px;
           background: ${dark ? "#fbbf24" : "#b45309"};
           color: ${dark ? "#111827" : "#fff"};
           font: 600 11px/1 ui-sans-serif, system-ui;
           border: 2px solid white; box-shadow: 0 0 0 1px rgba(0,0,0,0.4);`,
        );
        climbEl.title = `Climb #${cp.climb_number ?? "?"} · cat ${climbBadge(cp.climb_category)}`;
        new maplibregl.Marker({ element: climbEl, anchor: "center" })
          .setLngLat([cp.position_long, cp.position_lat])
          .addTo(map);
      }

      // Hover marker — hidden until first hover.
      const hoverEl = makeMarkerEl(
        "",
        `width: 14px; height: 14px; border-radius: 9999px;
         background: ${dark ? "#fbbf24" : "#d97706"};
         border: 2px solid white;
         box-shadow: 0 0 0 2px rgba(0,0,0,0.35);
         cursor: crosshair;`,
      );
      const marker = new maplibregl.Marker({ element: hoverEl, anchor: "center" });
      hoverMarkerRef.current = marker;

      // Popup with anchor:auto so it flips to the side of the marker that
      // keeps the bubble inside the viewport — fixes the clipping at edges.
      const popup = new maplibregl.Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 14,
        anchor: undefined, // let MapLibre choose; equivalent to "auto"
        className: "fit-quill-popup",
      });
      tooltipRef.current = popup;

      // Map hover → nearest GPS record (screen-space KNN over the GPS subset).
      map.on("mousemove", (ev) => {
        let best: { dist: number; idx: number } | null = null;
        for (const i of gpsIndices) {
          const r = records[i];
          const lng = r.position_long as number;
          const lat = r.position_lat as number;
          const d = Math.hypot(lng - ev.lngLat.lng, lat - ev.lngLat.lat);
          if (!best || d < best.dist) best = { dist: d, idx: i };
        }
        if (best) setHoverIndex(best.idx);
      });
      map.on("mouseleave", () => setHoverIndex(null));
    });

    return () => {
      map.remove();
      mapRef.current = null;
      hoverMarkerRef.current = null;
      tooltipRef.current?.remove();
      tooltipRef.current = null;
    };
  }, [records, climbPros, resolved, gpsIndices, setHoverIndex]);

  // Reflect hoverIndex → marker position + popup.
  useEffect(() => {
    const map = mapRef.current;
    const marker = hoverMarkerRef.current;
    const popup = tooltipRef.current;
    if (!map || !marker || !popup) return;

    if (hoverIndex == null) {
      marker.remove();
      popup.remove();
      return;
    }
    const r = records[hoverIndex];
    if (!r || r.position_lat == null || r.position_long == null) {
      marker.remove();
      popup.remove();
      return;
    }
    const lngLat: [number, number] = [r.position_long, r.position_lat];
    marker.setLngLat(lngLat).addTo(map);

    const rows: string[] = [];
    if (r.heart_rate != null) rows.push(`<strong>${r.heart_rate}</strong> bpm`);
    if (r.power != null) rows.push(`${r.power} W`);
    if (r.speed != null) rows.push(`${(r.speed * 3.6).toFixed(1)} km/h`);
    if (r.altitude != null) rows.push(`${r.altitude.toFixed(0)} m`);
    if (r.cadence != null) rows.push(`${r.cadence} rpm`);
    const html = rows.length
      ? `<div style="font-size:12px;line-height:1.35">${rows.join("<br/>")}</div>`
      : "";
    if (html) popup.setLngLat(lngLat).setHTML(html).addTo(map);
    else popup.remove();
  }, [hoverIndex, records]);

  if (gpsIndices.length === 0) {
    return (
      <div
        style={{ height }}
        className="flex items-center justify-center rounded-md border border-dashed text-sm text-muted-foreground"
      >
        No GPS data in this file
      </div>
    );
  }

  return (
    <div
      ref={container}
      style={{ height }}
      className="relative overflow-hidden rounded-md border bg-muted/20"
    />
  );
}
