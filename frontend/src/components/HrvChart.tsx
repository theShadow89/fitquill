import { useEffect, useMemo, useRef } from "react";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import { useT } from "../lib/i18n";
import type { Hrv } from "../types/fit";
import { useTheme } from "./theme-provider";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

interface Props {
  hrvs: Hrv[];
  height?: number;
}

// Flatten all HRV samples into a single beat-by-beat RR series in ms.
// Drop sentinel (~65535 ms) defensively even though the parser already strips it.
function flattenRR(hrvs: Hrv[]): number[] {
  const out: number[] = [];
  for (const h of hrvs) {
    for (const v of h.time ?? []) {
      const ms = v * 1000;
      if (Number.isFinite(ms) && ms > 0 && ms < 5000) out.push(ms);
    }
  }
  return out;
}

function rmssd(rr: number[]): number | null {
  if (rr.length < 2) return null;
  let s = 0;
  for (let i = 1; i < rr.length; i++) {
    const d = rr[i] - rr[i - 1];
    s += d * d;
  }
  return Math.sqrt(s / (rr.length - 1));
}

export function HrvChart({ hrvs, height = 220 }: Props) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const { resolved } = useTheme();
  const rr = useMemo(() => flattenRR(hrvs), [hrvs]);
  const stats = useMemo(() => {
    if (rr.length === 0) return null;
    const mean = rr.reduce((a, b) => a + b, 0) / rr.length;
    const hr = mean > 0 ? 60000 / mean : null;
    return {
      count: rr.length,
      meanMs: mean,
      hr,
      rmssd: rmssd(rr),
      min: Math.min(...rr),
      max: Math.max(...rr),
    };
  }, [rr]);

  useEffect(() => {
    if (!ref.current || rr.length === 0) return;
    const xs = rr.map((_, i) => i);
    const isDark = resolved === "dark";
    const stroke = isDark ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.55)";
    const grid = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";
    const color = "#f43f5e";

    const opts: uPlot.Options = {
      width: ref.current.clientWidth,
      height,
      scales: { x: { time: false }, y: { auto: true } },
      axes: [
        { stroke, grid: { stroke: grid }, label: "beat", labelSize: 14, font: "11px ui-sans-serif", size: 30 },
        { stroke, grid: { stroke: grid }, label: "RR (ms)", labelSize: 14, font: "11px ui-sans-serif", size: 50 },
      ],
      series: [
        { label: "beat" },
        {
          label: "RR (ms)",
          stroke: color,
          width: 1,
          fill: `${color}10`,
          spanGaps: true,
          points: { show: false },
        },
      ],
      cursor: { drag: { x: true, y: false, setScale: true, uni: 20 } },
      legend: { show: false },
    };

    const plot = new uPlot(opts, [xs, rr] as uPlot.AlignedData, ref.current);
    const ro = new ResizeObserver(() => {
      if (ref.current) plot.setSize({ width: ref.current.clientWidth, height });
    });
    ro.observe(ref.current);
    return () => {
      ro.disconnect();
      plot.destroy();
    };
  }, [rr, resolved, height]);

  if (rr.length === 0) return null;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0 py-3">
        <CardTitle className="text-sm font-medium">{t("hrv.title")}</CardTitle>
        {stats && (
          <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
            <span>
              <span className="text-foreground">{stats.count}</span> {t("hrv.beats")}
            </span>
            {stats.hr != null && (
              <span>
                {t("hrv.avgHr")} <span className="text-foreground">{stats.hr.toFixed(0)}</span> bpm
              </span>
            )}
            {stats.rmssd != null && (
              <span>
                RMSSD <span className="text-foreground">{stats.rmssd.toFixed(0)}</span> ms
              </span>
            )}
            <span>
              {t("hrv.range")} <span className="text-foreground">{Math.round(stats.min)}</span>–
              <span className="text-foreground">{Math.round(stats.max)}</span> ms
            </span>
          </div>
        )}
      </CardHeader>
      <CardContent className="pt-0">
        <div ref={ref} className="w-full" />
      </CardContent>
    </Card>
  );
}
