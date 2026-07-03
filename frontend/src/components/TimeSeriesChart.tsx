import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import { useHover } from "./hover-context";
import { useTheme } from "./theme-provider";
import type { FitRecord } from "../types/fit";

export type SeriesKey =
  | "heart_rate"
  | "power"
  | "cadence"
  | "altitude"
  | "speed"
  | "distance"
  | "temperature"
  | "grade"
  | "vertical_oscillation"
  | "vertical_ratio"
  | "stance_time"
  | "step_length"
  | "left_right_balance";

interface Props {
  records: FitRecord[];
  series: SeriesKey[];
  height?: number;
  smooth?: boolean;
}

export const SERIES_LABELS: Record<SeriesKey, string> = {
  heart_rate: "HR",
  power: "Power",
  cadence: "Cadence",
  altitude: "Altitude",
  speed: "Speed",
  distance: "Distance",
  temperature: "Temp",
  grade: "Grade",
  vertical_oscillation: "Vert. osc.",
  vertical_ratio: "Vert. ratio",
  stance_time: "Stance time",
  step_length: "Step length",
  left_right_balance: "L/R balance",
};

export const SERIES_UNITS: Record<SeriesKey, string> = {
  heart_rate: "bpm",
  power: "W",
  cadence: "rpm",
  altitude: "m",
  speed: "m/s",
  distance: "m",
  temperature: "°C",
  grade: "%",
  vertical_oscillation: "mm",
  vertical_ratio: "%",
  stance_time: "ms",
  step_length: "mm",
  left_right_balance: "% L",
};

export const SERIES_COLORS: Record<SeriesKey, string> = {
  heart_rate: "#f43f5e",
  power: "#f59e0b",
  cadence: "#10b981",
  altitude: "#6366f1",
  speed: "#a855f7",
  distance: "#38bdf8",
  temperature: "#fb923c",
  grade: "#94a3b8",
  vertical_oscillation: "#0ea5e9",
  vertical_ratio: "#14b8a6",
  stance_time: "#ec4899",
  step_length: "#8b5cf6",
  left_right_balance: "#eab308",
};

// Sane ranges per series. Values outside these are treated as FIT invalid
// sentinels (e.g. uint32 max / 100 = 42949672.95 for distance) and dropped.
const VALID_RANGE: Record<SeriesKey, [number, number]> = {
  heart_rate: [20, 250],
  power: [0, 3000],
  cadence: [0, 300],
  altitude: [-500, 9500],
  speed: [0, 50],
  distance: [0, 1_000_000],
  temperature: [-60, 80],
  grade: [-100, 100],
  vertical_oscillation: [10, 250], // mm
  vertical_ratio: [1, 25], // %
  stance_time: [80, 600], // ms
  step_length: [200, 2500], // mm
  left_right_balance: [20, 80], // %
};

function getValue(r: FitRecord, k: SeriesKey): number | null {
  let v = r[k] as number | null | undefined;
  if (v == null) {
    if (k === "speed" && r.enhanced_speed != null) v = r.enhanced_speed;
    else if (k === "altitude" && r.enhanced_altitude != null) v = r.enhanced_altitude;
  }
  if (v == null) return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  const [lo, hi] = VALID_RANGE[k];
  if (n < lo || n > hi) return null;
  return n;
}

function fmtAxisValue(k: SeriesKey, v: number): string {
  if (k === "distance") {
    if (v >= 1000) return `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)} km`;
    return `${Math.round(v)} m`;
  }
  if (Math.abs(v) >= 1000) return v.toLocaleString(undefined, { maximumFractionDigits: 0 });
  if (Number.isInteger(v)) return String(v);
  return v.toFixed(1);
}

/** Format a series value for the live legend, with unit and a `--` for null. */
function fmtLegendValue(k: SeriesKey, v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v as number)) return "--";
  const n = Number(v);
  if (k === "distance") {
    if (n >= 1000) return `${(n / 1000).toFixed(2)} km`;
    return `${Math.round(n)} m`;
  }
  if (k === "speed") {
    // Show both m/s and km/h for the active sport's primary unit.
    const kmh = n * 3.6;
    return `${n.toFixed(2)} m/s · ${kmh.toFixed(1)} km/h`;
  }
  if (k === "heart_rate" || k === "cadence" || k === "power") {
    return `${Math.round(n)} ${SERIES_UNITS[k]}`;
  }
  if (k === "altitude") {
    return `${Math.round(n)} ${SERIES_UNITS[k]}`;
  }
  if (Number.isInteger(n)) return `${n} ${SERIES_UNITS[k]}`;
  return `${n.toFixed(1)} ${SERIES_UNITS[k]}`;
}

export function TimeSeriesChart({ records, series, height = 240, smooth = true }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const plotRef = useRef<uPlot | null>(null);
  const xRangeRef = useRef<{ min: number; max: number } | null>(null);
  const heightRef = useRef(height);
  heightRef.current = height;
  const { resolved } = useTheme();
  const { index: hoverIndex, setIndex: setHoverIndex } = useHover();
  const [zoomed, setZoomed] = useState(false);
  // True while the pointer is physically over this chart. Used so we don't
  // fight the user's own mouse with the synced setCursor coming from
  // HoverProvider.
  const localHoverRef = useRef(false);

  useEffect(() => {
    if (!ref.current || series.length === 0) return;

    const xs: number[] = [];
    const ys: (number | null)[][] = series.map(() => []);
    let t0: number | null = null;
    for (const r of records) {
      if (r.timestamp == null) continue;
      if (t0 == null) t0 = r.timestamp;
      xs.push((r.timestamp - t0) / 1000);
      series.forEach((k, i) => {
        ys[i].push(getValue(r, k));
      });
    }

    if (xs.length === 0) return;

    xRangeRef.current = { min: xs[0], max: xs[xs.length - 1] };

    const isDark = resolved === "dark";
    const stroke = isDark ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.55)";
    const grid = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";

    const data: uPlot.AlignedData = [xs, ...ys] as uPlot.AlignedData;
    const width = ref.current.clientWidth;
    const scaleKeys = series.map((k) => `y_${k}`);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const splinePath = smooth && (uPlot as any).paths?.spline
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ? (uPlot as any).paths.spline()
      : undefined;

    const opts: uPlot.Options = {
      width,
      height,
      scales: {
        x: { time: false },
        ...Object.fromEntries(scaleKeys.map((key) => [key, { auto: true as const }])),
      },
      axes: [
        {
          stroke,
          grid: { stroke: grid },
          label: "sec",
          labelSize: 14,
          font: "11px ui-sans-serif",
          size: 30,
        },
        {
          scale: scaleKeys[0],
          stroke: SERIES_COLORS[series[0]],
          grid: { stroke: grid },
          label: `${SERIES_LABELS[series[0]]} (${SERIES_UNITS[series[0]]})`,
          labelSize: 14,
          font: "11px ui-sans-serif",
          size: 56,
          values: (_u, splits) => splits.map((v) => fmtAxisValue(series[0], v)),
        },
        ...series.slice(1, 3).map((k, i) => ({
          scale: `y_${k}`,
          side: 1 as const,
          stroke: SERIES_COLORS[k],
          grid: { show: false },
          label: `${SERIES_LABELS[k]} (${SERIES_UNITS[k]})`,
          labelSize: 14,
          labelGap: i * 40,
          font: "11px ui-sans-serif",
          size: 56,
          values: (_u: uPlot, splits: number[]) => splits.map((v) => fmtAxisValue(k, v)),
        })),
      ],
      series: [
        {
          label: "t",
          value: (_u, v) => (v != null && Number.isFinite(v) ? `${Math.round(Number(v))} s` : "--"),
        },
        ...series.map((k, idx) => ({
          label: SERIES_LABELS[k],
          stroke: SERIES_COLORS[k],
          width: 1.6,
          // only fill the first (left-axis) series to avoid stacking fills
          fill: idx === 0 ? `${SERIES_COLORS[k]}0f` : undefined,
          scale: `y_${k}`,
          spanGaps: true,
          points: { show: false },
          value: (_u: uPlot, v: number | null | undefined) => fmtLegendValue(k, v),
          ...(splinePath ? { paths: splinePath } : {}),
        })),
      ],
      legend: { show: true, live: true },
      select: {
        show: true,
        over: true,
        left: 0,
        top: 0,
        width: 0,
        height: 0,
      },
      cursor: {
        drag: { x: true, y: false, setScale: true, uni: 20 },
        focus: { prox: 16 },
        points: {
          size: 7,
          width: 2,
          stroke: (_u, i) => SERIES_COLORS[series[i - 1]] ?? "#fff",
          fill: "#fff",
        },
      },
      hooks: {
        setCursor: [
          (u) => {
            const idx = u.cursor.idx;
            if (typeof idx === "number") setHoverIndex(idx);
            else if (idx === null || idx === undefined) setHoverIndex(null);
          },
        ],
        setScale: [
          (u, scaleKey) => {
            if (scaleKey !== "x") return;
            const full = xRangeRef.current;
            if (!full) return;
            const s = u.scales.x;
            const eps = (full.max - full.min) * 0.001;
            const isFull =
              s.min != null &&
              s.max != null &&
              Math.abs(s.min - full.min) <= eps &&
              Math.abs(s.max - full.max) <= eps;
            setZoomed(!isFull);
          },
        ],
      },
    };

    const plot = new uPlot(opts, data, ref.current);
    plotRef.current = plot;

    const ro = new ResizeObserver(() => {
      if (ref.current) plot.setSize({ width: ref.current.clientWidth, height: heightRef.current });
    });
    ro.observe(ref.current);

    return () => {
      ro.disconnect();
      plot.destroy();
      plotRef.current = null;
    };
  }, [records, series, resolved, setHoverIndex, smooth]);

  useEffect(() => {
    const plot = plotRef.current;
    if (!plot || !ref.current) return;
    plot.setSize({ width: ref.current.clientWidth, height });
  }, [height]);

  useEffect(() => {
    const u = plotRef.current;
    if (!u) return;
    // If the cursor is being driven by this chart's own pointer, skip the
    // remote setCursor — we'd otherwise overwrite the user's actual mouse Y
    // with our synthetic top: 10 every frame and produce flicker.
    if (localHoverRef.current) return;
    if (hoverIndex == null) {
      // External hover ended → clear the cursor on this chart.
      u.setCursor({ left: -10, top: -10 }, false);
      return;
    }
    const xVal = u.data[0][hoverIndex];
    if (typeof xVal !== "number") return;
    const leftPx = u.valToPos(xVal, "x");
    if (!Number.isFinite(leftPx)) return;
    u.setCursor({ left: leftPx, top: 10 }, false);
  }, [hoverIndex]);

  function handleReset() {
    const plot = plotRef.current;
    const full = xRangeRef.current;
    if (!plot || !full) return;
    plot.setScale("x", { min: full.min, max: full.max });
  }

  return (
    <div
      className="relative w-full"
      onPointerEnter={() => {
        localHoverRef.current = true;
      }}
      onPointerLeave={() => {
        localHoverRef.current = false;
        // Clear shared hover state so the map / other charts also reset.
        setHoverIndex(null);
      }}
    >
      <div ref={ref} className="w-full" />
      {zoomed && (
        <button
          type="button"
          onClick={handleReset}
          className="absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded-md border bg-background/90 px-2 py-1 text-[11px] font-medium shadow-sm hover:bg-accent"
          aria-label="Reset zoom"
          title="Reset zoom"
        >
          <RotateCcw className="h-3 w-3" />
          Reset
        </button>
      )}
    </div>
  );
}
