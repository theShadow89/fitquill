import { RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "./ui/button";
import { useT } from "../lib/i18n";
import { cn } from "../lib/utils";
import type { Lap } from "../types/fit";

interface Props {
  laps: Lap[];
  firstTs: number | null;
  lastTs: number | null;
  onChange: (laps: Lap[]) => void;
  onReset?: () => void;
  isDirty?: boolean;
}

const COLORS = [
  "#34d399", // emerald
  "#fbbf24", // amber
  "#60a5fa", // blue
  "#f472b6", // pink
  "#a78bfa", // violet
  "#fb7185", // rose
];

export function LapTimeline({ laps, firstTs, lastTs, onChange, onReset, isDirty }: Props) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const totalSpan =
    firstTs != null && lastTs != null ? Math.max(1, lastTs - firstTs) : 1;

  const boundariesMs: number[] = [];
  for (let i = 0; i < laps.length - 1; i++) {
    const end = laps[i].timestamp;
    if (end != null) boundariesMs.push(end);
  }

  const getTsFromX = useCallback(
    (clientX: number): number => {
      const el = ref.current;
      if (!el || firstTs == null) return firstTs ?? 0;
      const rect = el.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return firstTs + frac * totalSpan;
    },
    [firstTs, totalSpan],
  );

  useEffect(() => {
    if (dragIndex == null) return;

    function onMove(e: MouseEvent) {
      if (dragIndex == null) return;
      const newBoundary = getTsFromX(e.clientX);
      // clamp between previous boundary (or firstTs) and next boundary (or lastTs)
      const prev =
        dragIndex === 0 ? (firstTs ?? 0) : (laps[dragIndex - 1].timestamp ?? firstTs ?? 0);
      const next =
        dragIndex >= laps.length - 2
          ? (lastTs ?? newBoundary)
          : (laps[dragIndex + 1].timestamp ?? lastTs ?? newBoundary);
      const minGap = 1_000; // 1s min lap
      const clamped = Math.max(prev + minGap, Math.min(next - minGap, newBoundary));
      const next_laps = laps.slice();
      next_laps[dragIndex] = { ...next_laps[dragIndex], timestamp: clamped };
      next_laps[dragIndex + 1] = { ...next_laps[dragIndex + 1], start_time: clamped };
      // recompute elapsed times
      const startA = next_laps[dragIndex].start_time ?? firstTs ?? 0;
      next_laps[dragIndex].total_elapsed_time = (clamped - startA) / 1000;
      next_laps[dragIndex].total_timer_time = (clamped - startA) / 1000;
      const endB = next_laps[dragIndex + 1].timestamp ?? lastTs ?? clamped;
      next_laps[dragIndex + 1].total_elapsed_time = (endB - clamped) / 1000;
      next_laps[dragIndex + 1].total_timer_time = (endB - clamped) / 1000;
      onChange(next_laps);
    }
    function onUp() {
      setDragIndex(null);
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [dragIndex, laps, onChange, getTsFromX, firstTs, lastTs]);

  if (laps.length === 0 || firstTs == null || lastTs == null || totalSpan <= 0) {
    return (
      <p className="rounded-md border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
        {t("editor.noLaps")}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">{t("lap.timeline.dragHelp")}</p>
        {onReset && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onReset}
            disabled={!isDirty}
            className="h-7"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {t("lap.timeline.reset")}
          </Button>
        )}
      </div>

      <div
        ref={ref}
        className="relative h-14 select-none rounded-md border bg-muted/30"
      >
        {laps.map((lap, i) => {
          const startTs = lap.start_time ?? firstTs;
          const endTs = lap.timestamp ?? lastTs;
          const left = ((startTs - firstTs) / totalSpan) * 100;
          const width = ((endTs - startTs) / totalSpan) * 100;
          const color = COLORS[i % COLORS.length];
          return (
            <div
              key={i}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
              className={cn(
                "absolute top-1 bottom-1 flex items-center justify-center rounded-sm text-[11px] font-medium transition-opacity",
                hoverIdx != null && hoverIdx !== i && "opacity-60",
              )}
              style={{
                left: `${left}%`,
                width: `${width}%`,
                background: `${color}33`,
                border: `1px solid ${color}`,
                color,
              }}
              title={`Lap ${i + 1} · ${fmtDuration(lap.total_elapsed_time)}`}
            >
              <span className="px-1 truncate">{i + 1}</span>
            </div>
          );
        })}

        {boundariesMs.map((ts, i) => {
          const left = ((ts - firstTs) / totalSpan) * 100;
          return (
            <div
              key={`h-${i}`}
              role="slider"
              tabIndex={0}
              aria-valuenow={left}
              aria-label={`Confine lap ${i + 1}/${i + 2}`}
              onMouseDown={() => setDragIndex(i)}
              className={cn(
                "absolute top-0 bottom-0 flex w-4 -translate-x-1/2 cursor-ew-resize items-center justify-center",
                dragIndex === i ? "z-20" : "z-10",
              )}
              style={{ left: `${left}%` }}
            >
              <span
                className={cn(
                  "h-10 w-0.5 rounded bg-foreground/80 shadow",
                  dragIndex === i && "bg-primary w-1",
                )}
              />
              <span
                className={cn(
                  "pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border-2 border-foreground bg-background",
                  dragIndex === i && "border-primary",
                )}
              />
            </div>
          );
        })}
      </div>

      <div className="flex justify-between text-[10px] text-muted-foreground tabular-nums">
        <span>0:00</span>
        <span>{fmtDuration((lastTs - firstTs) / 1000)}</span>
      </div>
    </div>
  );
}

function fmtDuration(s?: number | null): string {
  if (s == null) return "—";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}
