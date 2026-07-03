import { ChevronDown, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { poolLengthUnitName, swimStrokeColor, swimStrokeShort } from "../lib/fit-enums";
import { useT } from "../lib/i18n";
import { cn } from "../lib/utils";
import type { FitDocument, Lap, Length } from "../types/fit";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Tabs, TabsList, TabsTrigger } from "./ui/tabs";

type Metric = "distance" | "time" | "pace" | "swolf" | "strokes";

interface Props {
  doc: FitDocument;
}

interface ActiveInterval {
  kind: "active";
  index: number;
  lapIndex: number;
  lap: Lap;
  lengths: Length[];
  dominantStroke: number | null;
}
interface RestInterval {
  kind: "rest";
  lapIndex: number;
  lap: Lap;
}
type Interval = ActiveInterval | RestInterval;

function isRestLap(lap: Lap): boolean {
  return (lap.num_lengths ?? 0) === 0 && (lap.total_distance ?? 0) === 0;
}

function fmtTime(seconds?: number | null, withCent = false): string {
  if (seconds == null) return "—";
  const total = seconds;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = Math.floor(total % 60);
  if (withCent) {
    const cent = Math.round((total - Math.floor(total)) * 100);
    if (m > 0 || h > 0) {
      return h > 0
        ? `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}.${cent.toString().padStart(2, "0")}`
        : `${m}:${s.toString().padStart(2, "0")}.${cent.toString().padStart(2, "0")}`;
    }
    return `:${s.toString().padStart(2, "0")}.${cent.toString().padStart(2, "0")}`;
  }
  if (h > 0) return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  if (m > 0) return `${m}:${s.toString().padStart(2, "0")}`;
  return `:${s.toString().padStart(2, "0")}`;
}

function fmtDistance(m?: number | null): string {
  if (m == null) return "—";
  return m >= 1000 ? `${(m / 1000).toFixed(3)} km` : `${Math.round(m)} m`;
}

function pacePer100(distM: number | null | undefined, sec: number | null | undefined): number | null {
  if (!distM || !sec) return null;
  return (sec / distM) * 100;
}

function fmtPace(secPer100: number | null): string {
  if (secPer100 == null) return "—";
  const m = Math.floor(secPer100 / 60);
  const s = Math.floor(secPer100 % 60);
  return `${m}:${s.toString().padStart(2, "0")}/100m`;
}

function swolfOfLap(lengths: Length[]): number | null {
  if (!lengths.length) return null;
  const vals: number[] = [];
  for (const l of lengths) {
    if (l.length_type === 0) continue;
    const t = l.total_timer_time ?? l.total_elapsed_time;
    const s = l.total_strokes;
    if (t != null && s != null) vals.push(t + s);
  }
  if (!vals.length) return null;
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
}

function strokesOfLap(lap: Lap, lengths: Length[]): number | null {
  if (lap.total_strokes != null) return lap.total_strokes;
  const vals = lengths
    .filter((l) => l.length_type !== 0 && l.total_strokes != null)
    .map((l) => l.total_strokes as number);
  if (!vals.length) return null;
  return vals.reduce((a, b) => a + b, 0);
}

function dominantStroke(lengths: Length[]): number | null {
  if (!lengths.length) return null;
  const counts: Record<number, number> = {};
  for (const l of lengths) {
    if (l.swim_stroke == null) continue;
    counts[l.swim_stroke] = (counts[l.swim_stroke] ?? 0) + 1;
  }
  let best: [number, number] | null = null;
  for (const [k, v] of Object.entries(counts)) {
    if (!best || v > best[1]) best = [Number(k), v];
  }
  return best ? best[0] : null;
}

export function SwimPanel({ doc }: Props) {
  const t = useT();
  const session = doc.sessions?.[0];
  const laps = doc.laps ?? [];
  const lengths = doc.lengths ?? [];
  const poolLen = session?.pool_length ?? null;
  const unit = poolLengthUnitName(t, session?.pool_length_unit);

  const [metric, setMetric] = useState<Metric>("distance");
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  const intervals: Interval[] = useMemo(() => {
    const out: Interval[] = [];
    let counter = 0;
    laps.forEach((lap, idx) => {
      if (isRestLap(lap)) {
        out.push({ kind: "rest", lap, lapIndex: idx });
        return;
      }
      counter += 1;
      const start = lap.first_length_index ?? 0;
      const count = lap.num_lengths ?? 0;
      const lapLengths = lengths
        .filter((l) => {
          const li = l.message_index;
          return li != null && li >= start && li < start + count;
        })
        .sort((a, b) => (a.message_index ?? 0) - (b.message_index ?? 0));
      out.push({
        kind: "active",
        index: counter,
        lapIndex: idx,
        lap,
        lengths: lapLengths,
        dominantStroke: lap.swim_stroke ?? dominantStroke(lapLengths),
      });
    });
    return out;
  }, [laps, lengths]);

  const maxIntervalValue = useMemo(() => {
    let m = 0;
    for (const iv of intervals) {
      if (iv.kind !== "active") continue;
      const v = metricForInterval(iv, metric);
      if (v != null && v > m) m = v;
    }
    return m || 1;
  }, [intervals, metric]);

  const maxLengthValue = useMemo(() => {
    let m = 0;
    for (const iv of intervals) {
      if (iv.kind !== "active") continue;
      for (const len of iv.lengths) {
        if (len.length_type === 0) continue;
        const v = metricForLength(iv.lap, len, metric);
        if (v != null && v > m) m = v;
      }
    }
    return m || 1;
  }, [intervals, metric]);

  function toggleExpand(lapIndex: number) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(lapIndex)) next.delete(lapIndex);
      else next.add(lapIndex);
      return next;
    });
  }

  const activeCount = intervals.filter((i) => i.kind === "active").length;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle className="text-base">{t("swim.intervals")}</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {poolLen != null && `${t("swim.pool")} ${poolLen}${unit === "metri" ? "m" : "y"} · `}
            {activeCount} {t("swim.active")}
          </p>
        </div>
        <Tabs value={metric} onValueChange={(v) => setMetric(v as Metric)}>
          <TabsList>
            <TabsTrigger value="distance">{t("swim.metric.distance")}</TabsTrigger>
            <TabsTrigger value="time">{t("swim.metric.time")}</TabsTrigger>
            <TabsTrigger value="pace">{t("swim.metric.pace")}</TabsTrigger>
            <TabsTrigger value="swolf">{t("swim.metric.swolf")}</TabsTrigger>
            <TabsTrigger value="strokes">{t("swim.metric.strokes")}</TabsTrigger>
          </TabsList>
        </Tabs>
      </CardHeader>
      <CardContent className="divide-y">
        {intervals.length === 0 ? (
          <p className="rounded-md border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
            {t("swim.noIntervals")}
          </p>
        ) : (
          intervals.map((iv) => {
            if (iv.kind === "rest") {
              return (
                <RestRow
                  key={`r-${iv.lapIndex}`}
                  seconds={iv.lap.total_elapsed_time ?? iv.lap.total_timer_time}
                />
              );
            }
            return (
              <IntervalBlock
                key={`a-${iv.lapIndex}`}
                iv={iv}
                metric={metric}
                maxIntervalValue={maxIntervalValue}
                maxLengthValue={maxLengthValue}
                expanded={expanded.has(iv.lapIndex)}
                onToggle={() => toggleExpand(iv.lapIndex)}
                poolLen={poolLen}
              />
            );
          })
        )}
      </CardContent>
    </Card>
  );
}

function IntervalBlock({
  iv,
  metric,
  maxIntervalValue,
  maxLengthValue,
  expanded,
  onToggle,
  poolLen,
}: {
  iv: ActiveInterval;
  metric: Metric;
  maxIntervalValue: number;
  maxLengthValue: number;
  expanded: boolean;
  onToggle: () => void;
  poolLen: number | null;
}) {
  const color = swimStrokeColor(iv.dominantStroke);
  const parentValue = metricForInterval(iv, metric);
  const parentLabel = labelForInterval(iv, metric);
  const parentBar = parentValue != null ? Math.max(3, (parentValue / maxIntervalValue) * 100) : 0;

  return (
    <div className="py-1">
      <button
        onClick={onToggle}
        className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left hover:bg-muted/40"
      >
        {expanded ? (
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        )}
        <Circle
          number={String(iv.index)}
          subLabel={swimStrokeShort(iv.dominantStroke)}
          color={color}
          big
        />
        <div className="min-w-0 flex-1">
          <div className="relative h-5 rounded-sm">
            <div
              className="absolute left-0 top-0 h-full rounded-sm"
              style={{ width: `${parentBar}%`, background: color, opacity: 0.55 }}
            />
          </div>
        </div>
        <span className="w-28 text-right text-sm font-semibold tabular-nums">
          {parentLabel}
        </span>
      </button>

      {expanded &&
        iv.lengths.map((len, j) => {
          const isRest = len.length_type === 0;
          if (isRest) {
            const t = len.total_timer_time ?? len.total_elapsed_time;
            return (
              <div
                key={j}
                className="flex items-center gap-3 pl-10 py-1 text-muted-foreground"
              >
                <Circle number="" subLabel="R" color="#94a3b8" small />
                <div className="flex-1" />
                <span className="w-28 text-right text-xs tabular-nums">{fmtTime(t, true)}</span>
              </div>
            );
          }
          const lengthColor = swimStrokeColor(len.swim_stroke);
          const val = metricForLength(iv.lap, len, metric);
          const label = labelForLength(iv.lap, len, metric, poolLen);
          const bar = val != null ? Math.max(3, (val / maxLengthValue) * 100) : 0;
          return (
            <div
              key={j}
              className="flex items-center gap-3 pl-10 py-0.5 text-sm"
            >
              <span className="w-5 text-right text-[10px] text-muted-foreground tabular-nums">
                {(len.message_index ?? j) - (iv.lap.first_length_index ?? 0) + 1}
              </span>
              <Circle number="" subLabel={swimStrokeShort(len.swim_stroke)} color={lengthColor} small />
              <div className="min-w-0 flex-1">
                <div className="relative h-3 rounded-sm">
                  <div
                    className="absolute left-0 top-0 h-full rounded-sm"
                    style={{ width: `${bar}%`, background: lengthColor, opacity: 0.55 }}
                  />
                </div>
              </div>
              <span className="w-28 text-right text-xs tabular-nums">{label}</span>
            </div>
          );
        })}
    </div>
  );
}

function RestRow({ seconds }: { seconds: number | null | undefined }) {
  const t = useT();
  return (
    <div className="flex items-center gap-3 pl-10 py-1.5 text-muted-foreground">
      <Circle number="" subLabel="R" color="#94a3b8" small />
      <div className="flex-1 flex items-center gap-2">
        <span className="text-xs">{t("swim.restBetween")}</span>
        <span className="h-px flex-1 bg-border" />
      </div>
      <span className="w-28 text-right text-xs tabular-nums">{fmtTime(seconds, true)}</span>
    </div>
  );
}

function Circle({
  number,
  subLabel,
  color,
  big = false,
  small = false,
}: {
  number: string;
  subLabel: string;
  color: string;
  big?: boolean;
  small?: boolean;
}) {
  const size = big ? "h-10 w-10 text-sm" : small ? "h-7 w-7 text-[10px]" : "h-8 w-8 text-xs";
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white",
        size,
      )}
      style={{ background: color }}
    >
      {number}
      {subLabel && (
        <span
          className={cn(
            "absolute left-1/2 -translate-x-1/2 rounded-sm bg-background px-1 text-[9px] font-bold shadow-sm",
            big ? "-bottom-1" : "-bottom-0.5",
          )}
          style={{ color }}
        >
          {subLabel}
        </span>
      )}
    </span>
  );
}

function metricForInterval(iv: ActiveInterval, metric: Metric): number | null {
  const lap = iv.lap;
  switch (metric) {
    case "distance":
      return lap.total_distance ?? null;
    case "time":
      return lap.total_elapsed_time ?? lap.total_timer_time ?? null;
    case "pace":
      return pacePer100(lap.total_distance, lap.total_elapsed_time ?? lap.total_timer_time);
    case "swolf":
      return swolfOfLap(iv.lengths);
    case "strokes":
      return strokesOfLap(lap, iv.lengths);
  }
}

function labelForInterval(iv: ActiveInterval, metric: Metric): string {
  const v = metricForInterval(iv, metric);
  switch (metric) {
    case "distance":
      return fmtDistance(iv.lap.total_distance);
    case "time":
      return fmtTime(iv.lap.total_elapsed_time ?? iv.lap.total_timer_time, true);
    case "pace":
      return fmtPace(v);
    case "swolf":
      return v != null ? String(v) : "—";
    case "strokes":
      return v != null ? `${v} SPL` : "—";
  }
}

function metricForLength(_lap: Lap, len: Length, metric: Metric): number | null {
  const t = len.total_timer_time ?? len.total_elapsed_time;
  const strokes = len.total_strokes;
  switch (metric) {
    case "distance":
      return 1;
    case "time":
      return t ?? null;
    case "pace":
      return t ?? null;
    case "swolf":
      return t != null && strokes != null ? Math.round(t + strokes) : null;
    case "strokes":
      return strokes ?? null;
  }
}

function labelForLength(
  lap: Lap,
  len: Length,
  metric: Metric,
  sessionPoolLen: number | null,
): string {
  const t = len.total_timer_time ?? len.total_elapsed_time;
  const strokes = len.total_strokes;
  const poolLen =
    sessionPoolLen ??
    (lap.total_distance != null && lap.num_lengths
      ? lap.total_distance / lap.num_lengths
      : null);
  switch (metric) {
    case "distance":
      return poolLen != null ? `${Math.round(poolLen)} m` : "—";
    case "time":
      return fmtTime(t, true);
    case "pace":
      return poolLen != null ? fmtPace(pacePer100(poolLen, t)) : "—";
    case "swolf": {
      if (t != null && strokes != null) return String(Math.round(t + strokes));
      return "—";
    }
    case "strokes":
      return strokes != null ? `${strokes} SPL` : "—";
  }
}
