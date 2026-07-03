import { ArrowLeft, ArrowRight, Check, GripVertical, X } from "lucide-react";
import { useMemo } from "react";
import { isSwimming, swimStrokeColor, swimStrokeShort } from "../lib/fit-enums";
import { useT, type T } from "../lib/i18n";
import { cn } from "../lib/utils";
import type { FitDocument, Lap, Length } from "../types/fit";

export type Source = "a" | "b";

export interface LapSelection {
  source: Source;
  lapIndex: number;
}

interface Props {
  docA: FitDocument;
  docB: FitDocument;
  selected: LapSelection[];
  onChange: (next: LapSelection[]) => void;
}

export function MergeLapEditor({ docA, docB, selected, onChange }: Props) {
  const t = useT();
  const sport =
    docA.sessions?.[0]?.sport ?? docB.sessions?.[0]?.sport ?? null;

  const aLaps = docA.laps ?? [];
  const bLaps = docB.laps ?? [];
  const aLengths = docA.lengths ?? [];
  const bLengths = docB.lengths ?? [];

  const aIncluded = useMemo(
    () => new Set(selected.filter((s) => s.source === "a").map((s) => s.lapIndex)),
    [selected],
  );
  const bIncluded = useMemo(
    () => new Set(selected.filter((s) => s.source === "b").map((s) => s.lapIndex)),
    [selected],
  );

  const sortedSelection = useMemo(() => {
    const items = selected.map((s) => {
      const lap = s.source === "a" ? aLaps[s.lapIndex] : bLaps[s.lapIndex];
      return { sel: s, lap };
    });
    return items
      .filter((x) => x.lap != null)
      .sort((x, y) => {
        const tx = x.lap!.start_time ?? x.lap!.timestamp ?? 0;
        const ty = y.lap!.start_time ?? y.lap!.timestamp ?? 0;
        return tx - ty;
      });
  }, [selected, aLaps, bLaps]);

  function toggle(source: Source, lapIndex: number) {
    const exists = selected.some(
      (s) => s.source === source && s.lapIndex === lapIndex,
    );
    if (exists) {
      onChange(
        selected.filter(
          (s) => !(s.source === source && s.lapIndex === lapIndex),
        ),
      );
    } else {
      onChange([...selected, { source, lapIndex }]);
    }
  }

  function setAll(source: Source, included: boolean) {
    const laps = source === "a" ? aLaps : bLaps;
    if (included) {
      const others = selected.filter((s) => s.source !== source);
      const all = laps.map((_, i) => ({ source, lapIndex: i }));
      onChange([...others, ...all]);
    } else {
      onChange(selected.filter((s) => s.source !== source));
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">{t("merge.lap.help")}</p>
      <div className="grid gap-3 lg:grid-cols-[1fr_1.1fr_1fr]">
        <SourceColumn
          label={`A · ${t("merge.lap.fromA")}`}
          accent="from-sky-400/20"
          source="a"
          laps={aLaps}
          lengths={aLengths}
          sport={sport}
          included={aIncluded}
          onToggle={(i) => toggle("a", i)}
          onAcceptAll={() => setAll("a", true)}
          onRejectAll={() => setAll("a", false)}
          tFn={t}
        />
        <ResultColumn
          items={sortedSelection}
          aLengths={aLengths}
          bLengths={bLengths}
          sport={sport}
          onRemove={(s, i) => toggle(s, i)}
          tFn={t}
        />
        <SourceColumn
          label={`B · ${t("merge.lap.fromB")}`}
          accent="from-violet-400/20"
          source="b"
          laps={bLaps}
          lengths={bLengths}
          sport={sport}
          included={bIncluded}
          onToggle={(i) => toggle("b", i)}
          onAcceptAll={() => setAll("b", true)}
          onRejectAll={() => setAll("b", false)}
          tFn={t}
          flipArrows
        />
      </div>
    </div>
  );
}

function SourceColumn({
  label,
  accent,
  source,
  laps,
  lengths,
  sport,
  included,
  onToggle,
  onAcceptAll,
  onRejectAll,
  tFn,
  flipArrows = false,
}: {
  label: string;
  accent: string;
  source: Source;
  laps: Lap[];
  lengths: Length[];
  sport: number | null;
  included: Set<number>;
  onToggle: (i: number) => void;
  onAcceptAll: () => void;
  onRejectAll: () => void;
  tFn: T;
  flipArrows?: boolean;
}) {
  const allOn = laps.length > 0 && included.size === laps.length;
  const noneOn = included.size === 0;
  return (
    <div className="flex flex-col rounded-md border bg-card">
      <div
        className={cn(
          "flex items-center justify-between gap-2 border-b bg-gradient-to-b to-transparent px-3 py-2",
          accent,
        )}
      >
        <span className="truncate text-xs font-semibold uppercase tracking-wide">
          {label}
        </span>
        <span className="text-[10px] text-muted-foreground">
          {included.size}/{laps.length}
        </span>
      </div>
      <div className="flex items-center gap-1 border-b bg-muted/20 px-2 py-1">
        <button
          type="button"
          onClick={onAcceptAll}
          disabled={allOn}
          className="rounded px-2 py-0.5 text-[10px] hover:bg-accent disabled:opacity-40 disabled:hover:bg-transparent"
        >
          {tFn("merge.lap.acceptAll")}
        </button>
        <button
          type="button"
          onClick={onRejectAll}
          disabled={noneOn}
          className="rounded px-2 py-0.5 text-[10px] hover:bg-accent disabled:opacity-40 disabled:hover:bg-transparent"
        >
          {tFn("merge.lap.rejectAll")}
        </button>
      </div>
      <ul className="max-h-[420px] divide-y overflow-y-auto">
        {laps.length === 0 ? (
          <li className="px-3 py-6 text-center text-xs text-muted-foreground">
            {tFn("merge.lap.noLaps")}
          </li>
        ) : (
          laps.map((lap, i) => (
            <li key={i}>
              <LapRow
                index={i + 1}
                source={source}
                lap={lap}
                lengths={lengths}
                sport={sport}
                state={included.has(i) ? "included" : "excluded"}
                onClick={() => onToggle(i)}
                flipArrows={flipArrows}
                tFn={tFn}
              />
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

function ResultColumn({
  items,
  aLengths,
  bLengths,
  sport,
  onRemove,
  tFn,
}: {
  items: { sel: LapSelection; lap: Lap }[];
  aLengths: Length[];
  bLengths: Length[];
  sport: number | null;
  onRemove: (source: Source, lapIndex: number) => void;
  tFn: T;
}) {
  const totalDistance = items.reduce((acc, x) => acc + (x.lap.total_distance ?? 0), 0);
  const totalTime = items.reduce(
    (acc, x) => acc + (x.lap.total_elapsed_time ?? x.lap.total_timer_time ?? 0),
    0,
  );
  const aCount = items.filter((x) => x.sel.source === "a").length;
  const bCount = items.filter((x) => x.sel.source === "b").length;
  return (
    <div className="flex flex-col rounded-md border bg-card ring-1 ring-primary/20">
      <div className="flex items-center justify-between gap-2 border-b bg-gradient-to-b from-primary/15 to-transparent px-3 py-2">
        <span className="truncate text-xs font-semibold uppercase tracking-wide">
          ★ {tFn("merge.lap.result")}
        </span>
        <span className="text-[10px] text-muted-foreground tabular-nums">
          {items.length} · A {aCount} · B {bCount}
        </span>
      </div>
      <div className="border-b bg-muted/20 px-3 py-1.5 text-[11px] tabular-nums text-muted-foreground">
        {fmtDistance(totalDistance)} · {fmtDuration(totalTime)}
      </div>
      <ul className="max-h-[420px] divide-y overflow-y-auto">
        {items.length === 0 ? (
          <li className="px-3 py-6 text-center text-xs text-muted-foreground">
            {tFn("merge.lap.empty")}
          </li>
        ) : (
          items.map((item, idx) => {
            const lengths = item.sel.source === "a" ? aLengths : bLengths;
            return (
              <li key={`${item.sel.source}-${item.sel.lapIndex}`}>
                <ResultRow
                  index={idx + 1}
                  source={item.sel.source}
                  lap={item.lap}
                  lengths={lengths}
                  sport={sport}
                  onRemove={() => onRemove(item.sel.source, item.sel.lapIndex)}
                  tFn={tFn}
                />
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}

function LapRow({
  index,
  source,
  lap,
  lengths,
  sport,
  state,
  onClick,
  flipArrows,
  tFn,
}: {
  index: number;
  source: Source;
  lap: Lap;
  lengths: Length[];
  sport: number | null;
  state: "included" | "excluded";
  onClick: () => void;
  flipArrows: boolean;
  tFn: T;
}) {
  const included = state === "included";
  const Icon = included ? X : Check;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group flex w-full items-center gap-2 px-2 py-2 text-left transition-colors",
        included ? "hover:bg-muted/40" : "bg-muted/20 hover:bg-muted/30",
      )}
      title={included ? tFn("merge.lap.reject") : tFn("merge.lap.accept")}
    >
      <span
        className={cn(
          "flex h-6 w-6 shrink-0 items-center justify-center rounded text-[10px] font-bold",
          source === "a"
            ? "bg-sky-500/20 text-sky-500"
            : "bg-violet-500/20 text-violet-500",
          !included && "opacity-40",
        )}
      >
        {source === "a" ? "A" : "B"}
        {index}
      </span>
      <div className={cn("min-w-0 flex-1", !included && "opacity-50 line-through decoration-dotted")}>
        <LapMetrics lap={lap} lengths={lengths} sport={sport} tFn={tFn} />
      </div>
      <span
        className={cn(
          "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors",
          included
            ? "border-destructive/40 text-destructive group-hover:bg-destructive group-hover:text-destructive-foreground"
            : "border-emerald-500/40 text-emerald-500 group-hover:bg-emerald-500 group-hover:text-emerald-50",
        )}
      >
        <Icon className="h-3.5 w-3.5" />
      </span>
      {included && (
        <span className="hidden text-muted-foreground group-hover:block">
          {flipArrows ? <ArrowLeft className="h-3 w-3" /> : <ArrowRight className="h-3 w-3" />}
        </span>
      )}
    </button>
  );
}

function ResultRow({
  index,
  source,
  lap,
  lengths,
  sport,
  onRemove,
  tFn,
}: {
  index: number;
  source: Source;
  lap: Lap;
  lengths: Length[];
  sport: number | null;
  onRemove: () => void;
  tFn: T;
}) {
  return (
    <div className="flex items-center gap-2 px-2 py-2">
      <GripVertical className="h-3.5 w-3.5 shrink-0 text-muted-foreground/40" />
      <span className="w-6 shrink-0 text-right text-[10px] tabular-nums text-muted-foreground">
        {index}
      </span>
      <span
        className={cn(
          "flex h-5 w-5 shrink-0 items-center justify-center rounded text-[9px] font-bold",
          source === "a"
            ? "bg-sky-500/20 text-sky-500"
            : "bg-violet-500/20 text-violet-500",
        )}
        title={source === "a" ? tFn("merge.lap.fromA") : tFn("merge.lap.fromB")}
      >
        {source.toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <LapMetrics lap={lap} lengths={lengths} sport={sport} tFn={tFn} />
      </div>
      <button
        type="button"
        onClick={onRemove}
        className="rounded-md p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        aria-label={tFn("merge.lap.reject")}
        title={tFn("merge.lap.reject")}
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function LapMetrics({
  lap,
  lengths,
  sport,
  tFn,
}: {
  lap: Lap;
  lengths: Length[];
  sport: number | null;
  tFn: T;
}) {
  const swim = isSwimming(sport);
  const dist = lap.total_distance != null ? sanitizeDistance(lap.total_distance) : null;
  const time = lap.total_elapsed_time ?? lap.total_timer_time ?? null;

  if (swim) {
    const lapLengths = lengthsInLap(lap, lengths);
    const swolf = avgSwolf(lapLengths);
    const stroke = lap.swim_stroke ?? dominantStroke(lapLengths);
    const numLengths = lap.num_lengths ?? lapLengths.length;
    return (
      <div className="space-y-0.5">
        <div className="flex items-center gap-2 text-sm font-medium tabular-nums">
          {dist != null ? fmtDistance(dist) : "—"}
          <span className="text-muted-foreground">· {fmtDuration(time)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground tabular-nums">
          <span
            className="inline-flex items-center gap-1 rounded-sm px-1 py-px font-mono uppercase"
            style={{
              background: `${swimStrokeColor(stroke)}22`,
              color: swimStrokeColor(stroke),
            }}
          >
            {swimStrokeShort(stroke)}
          </span>
          <span>
            {numLengths} {tFn("merge.lap.metric.lengths")}
          </span>
          {swolf != null && <span>SWOLF {swolf}</span>}
          {lap.total_strokes != null && (
            <span>
              {lap.total_strokes} {tFn("merge.lap.metric.strokes")}
            </span>
          )}
        </div>
      </div>
    );
  }

  // Running
  if (sport === 1) {
    const pace = paceLabel(lap.total_distance, time);
    return (
      <div className="space-y-0.5">
        <div className="flex items-center gap-2 text-sm font-medium tabular-nums">
          {dist != null ? fmtDistance(dist) : "—"}
          <span className="text-muted-foreground">· {fmtDuration(time)}</span>
        </div>
        <div className="flex flex-wrap gap-2 text-[10px] text-muted-foreground tabular-nums">
          <span>{tFn("merge.lap.metric.pace")} {pace}</span>
          {lap.avg_heart_rate != null && (
            <span>
              {tFn("merge.lap.metric.hr")} {lap.avg_heart_rate}
            </span>
          )}
        </div>
      </div>
    );
  }

  // Cycling
  if (sport === 2) {
    const speed = lap.avg_speed != null ? `${(lap.avg_speed * 3.6).toFixed(1)} km/h` : "—";
    return (
      <div className="space-y-0.5">
        <div className="flex items-center gap-2 text-sm font-medium tabular-nums">
          {dist != null ? fmtDistance(dist) : "—"}
          <span className="text-muted-foreground">· {fmtDuration(time)}</span>
        </div>
        <div className="flex flex-wrap gap-2 text-[10px] text-muted-foreground tabular-nums">
          <span>{tFn("merge.lap.metric.speed")} {speed}</span>
          {lap.avg_heart_rate != null && (
            <span>
              {tFn("merge.lap.metric.hr")} {lap.avg_heart_rate}
            </span>
          )}
        </div>
      </div>
    );
  }

  // Generic
  return (
    <div className="space-y-0.5">
      <div className="flex items-center gap-2 text-sm font-medium tabular-nums">
        {dist != null ? fmtDistance(dist) : "—"}
        <span className="text-muted-foreground">· {fmtDuration(time)}</span>
      </div>
      <div className="flex flex-wrap gap-2 text-[10px] text-muted-foreground tabular-nums">
        {lap.avg_heart_rate != null && (
          <span>
            {tFn("merge.lap.metric.hr")} {lap.avg_heart_rate}
          </span>
        )}
      </div>
    </div>
  );
}

// ---- helpers ----

function lengthsInLap(lap: Lap, all: Length[]): Length[] {
  const start = lap.first_length_index ?? 0;
  const count = lap.num_lengths ?? 0;
  return all.filter((l) => {
    const idx = l.message_index;
    return idx != null && idx >= start && idx < start + count;
  });
}

function avgSwolf(lengths: Length[]): number | null {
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

function dominantStroke(lengths: Length[]): number | null {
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

function sanitizeDistance(d: number): number | null {
  if (!Number.isFinite(d)) return null;
  if (d < 0 || d > 1_000_000) return null;
  return d;
}

function fmtDistance(m: number): string {
  if (m >= 1000) return `${(m / 1000).toFixed(2)} km`;
  return `${Math.round(m)} m`;
}

function fmtDuration(s: number | null): string {
  if (s == null || !Number.isFinite(s) || s < 0) return "—";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

function paceLabel(distM: number | null | undefined, sec: number | null | undefined): string {
  if (!distM || !sec || distM <= 0) return "—";
  const secPerKm = sec / (distM / 1000);
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60);
  return `${m}:${s.toString().padStart(2, "0")}/km`;
}

export function buildSelectedDoc(
  docA: FitDocument,
  docB: FitDocument,
  selection: LapSelection[],
  startTimeOverride: number | null,
): FitDocument {
  // Order by chronological start
  const items = selection
    .map((s) => {
      const sourceDoc = s.source === "a" ? docA : docB;
      const lap = sourceDoc.laps?.[s.lapIndex];
      return lap ? { source: s.source, lap, sourceDoc } : null;
    })
    .filter((x): x is { source: Source; lap: Lap; sourceDoc: FitDocument } => x != null)
    .sort(
      (x, y) =>
        (x.lap.start_time ?? x.lap.timestamp ?? 0) -
        (y.lap.start_time ?? y.lap.timestamp ?? 0),
    );

  const records: FitDocument["records"] = [];
  const laps: Lap[] = [];
  for (const it of items) {
    const start = it.lap.start_time ?? it.lap.timestamp ?? null;
    const end = it.lap.timestamp ?? null;
    if (start == null || end == null) continue;
    const lo = Math.min(start, end);
    const hi = Math.max(start, end);
    for (const r of it.sourceDoc.records) {
      if (r.timestamp != null && r.timestamp >= lo && r.timestamp <= hi) {
        records.push(r);
      }
    }
    laps.push(it.lap);
  }

  // Dedupe records by timestamp
  const seen = new Set<number>();
  const dedupedSorted = records
    .sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0))
    .filter((r) => {
      if (r.timestamp == null) return true;
      if (seen.has(r.timestamp)) return false;
      seen.add(r.timestamp);
      return true;
    });

  // Apply startTimeOverride shift
  let outRecords = dedupedSorted;
  let outLaps = laps;
  let outFileId = docA.file_id;
  if (
    startTimeOverride != null &&
    dedupedSorted.length > 0 &&
    dedupedSorted[0].timestamp != null
  ) {
    const origStart = dedupedSorted[0].timestamp;
    const delta = startTimeOverride - origStart;
    if (delta !== 0) {
      outRecords = dedupedSorted.map((r) => ({
        ...r,
        timestamp: r.timestamp != null ? r.timestamp + delta : r.timestamp,
      }));
      outLaps = laps.map((l) => ({
        ...l,
        timestamp: l.timestamp != null ? l.timestamp + delta : l.timestamp,
        start_time: l.start_time != null ? l.start_time + delta : l.start_time,
      }));
      if (outFileId.time_created != null) {
        outFileId = { ...outFileId, time_created: outFileId.time_created + delta };
      }
    }
  }

  // Recompute session aggregating from selected laps
  const totalDistance = outLaps.reduce(
    (acc, l) => acc + (sanitizeDistance(l.total_distance ?? 0) ?? 0),
    0,
  );
  const totalElapsed = outLaps.reduce(
    (acc, l) => acc + (l.total_elapsed_time ?? l.total_timer_time ?? 0),
    0,
  );
  const totalCalories = outLaps.reduce(
    (acc, l) => acc + (l.total_calories ?? 0),
    0,
  );
  const hrs = outRecords
    .map((r) => r.heart_rate)
    .filter((v): v is number => v != null);
  const speeds = outRecords
    .map((r) => r.speed)
    .filter((v): v is number => v != null);
  const baseSession = docA.sessions?.[0] ?? docB.sessions?.[0] ?? null;
  const firstTs = outRecords.find((r) => r.timestamp != null)?.timestamp ?? null;
  const lastTs = outRecords
    .slice()
    .reverse()
    .find((r) => r.timestamp != null)?.timestamp ?? null;

  const session = {
    ...(baseSession ?? {}),
    timestamp: lastTs,
    start_time: firstTs,
    total_elapsed_time: totalElapsed,
    total_timer_time: totalElapsed,
    total_distance: totalDistance > 0 ? totalDistance : null,
    total_calories: totalCalories > 0 ? totalCalories : baseSession?.total_calories ?? null,
    avg_heart_rate: hrs.length
      ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length)
      : null,
    max_heart_rate: hrs.length ? Math.max(...hrs) : null,
    avg_speed: speeds.length
      ? speeds.reduce((a, b) => a + b, 0) / speeds.length
      : null,
    max_speed: speeds.length ? Math.max(...speeds) : null,
  };

  return {
    file_id: outFileId,
    device_infos: dedupeDevices([
      ...(docA.device_infos ?? []),
      ...(docB.device_infos ?? []),
    ]),
    events: [...(docA.events ?? []), ...(docB.events ?? [])].sort(
      (a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0),
    ),
    records: outRecords,
    laps: outLaps,
    sessions: [session],
    lengths: [...(docA.lengths ?? []), ...(docB.lengths ?? [])],
    sport: docA.sport ?? docB.sport ?? null,
    activity: docA.activity ?? docB.activity ?? null,
    hrvs: [...(docA.hrvs ?? []), ...(docB.hrvs ?? [])],
    climb_pros: [...(docA.climb_pros ?? []), ...(docB.climb_pros ?? [])],
    course_points: [...(docA.course_points ?? []), ...(docB.course_points ?? [])],
    course: docA.course ?? docB.course ?? null,
  };
}

function dedupeDevices<D extends { device_index?: number | null; serial_number?: number | null }>(
  list: D[],
): D[] {
  const seen = new Set<string>();
  const out: D[] = [];
  for (const d of list) {
    const k = `${d.device_index ?? ""}-${d.serial_number ?? ""}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(d);
  }
  return out;
}

export function defaultSelection(docA: FitDocument, docB: FitDocument): LapSelection[] {
  const a = (docA.laps ?? []).map((_, i) => ({ source: "a" as const, lapIndex: i }));
  const b = (docB.laps ?? []).map((_, i) => ({ source: "b" as const, lapIndex: i }));
  return [...a, ...b];
}
