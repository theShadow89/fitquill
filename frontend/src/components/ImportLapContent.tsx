import { useLiveQuery } from "dexie-react-hooks";
import { ArrowRight, Check, FileText, Waves } from "lucide-react";
import { useMemo, useState } from "react";
import { listFits, type StoredFit } from "../db/library";
import {
  poolLengthUnitSuffix,
  sportName,
  swimStrokeColor,
  swimStrokeName,
  swimStrokeShort,
} from "../lib/fit-enums";
import { useT } from "../lib/i18n";
import { cn } from "../lib/utils";
import type { FitRecord, Lap, Length } from "../types/fit";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { DialogFooter } from "./ui/dialog";
import { ScrollArea } from "./ui/scroll-area";

interface Props {
  currentFitId: number | undefined;
  sport: number | null | undefined;
  poolLength?: number | null;
  poolLengthUnit?: number | null;
  onImport: (lap: Lap, lengths: Length[], records: FitRecord[]) => void;
  onCancel: () => void;
}

function lengthsInLap(lap: Lap, allLengths: Length[]): Length[] {
  const start = lap.first_length_index ?? 0;
  const count = lap.num_lengths ?? 0;
  return allLengths
    .filter((l) => {
      const idx = l.message_index;
      return idx != null && idx >= start && idx < start + count;
    })
    .sort((a, b) => (a.message_index ?? 0) - (b.message_index ?? 0));
}

function isSwim(sport: number | null | undefined): boolean {
  return sport === 5;
}

function isRestLap(lap: Lap, sport: number | null | undefined): boolean {
  if (isSwim(sport)) {
    return (lap.num_lengths ?? 0) === 0 && (lap.total_distance ?? 0) === 0;
  }
  return (lap.total_distance ?? 0) === 0 && (lap.total_elapsed_time ?? 0) < 1;
}

function fmtTime(seconds?: number | null, precise = false): string {
  if (seconds == null) return "—";
  const total = seconds;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = Math.floor(total % 60);
  if (precise && total < 3600) {
    const cent = Math.round((total - Math.floor(total)) * 100);
    if (m > 0) return `${m}:${s.toString().padStart(2, "0")}.${cent.toString().padStart(2, "0")}`;
    return `:${s.toString().padStart(2, "0")}.${cent.toString().padStart(2, "0")}`;
  }
  if (h > 0) return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function fmtDistance(m?: number | null): string {
  if (m == null) return "—";
  return m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`;
}

function fmtSpeed(speedMs?: number | null, isSwimSport = false): string {
  if (!speedMs || speedMs <= 0) return "—";
  if (isSwimSport) return `${speedMs.toFixed(2)} m/s`;
  return `${(speedMs * 3.6).toFixed(1)} km/h`;
}

function fmtDate(ms?: number | null): string {
  if (ms == null) return "—";
  try {
    return new Date(ms).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "2-digit",
    });
  } catch {
    return "—";
  }
}

export function ImportLapContent({
  currentFitId,
  sport,
  poolLength,
  poolLengthUnit,
  onImport,
  onCancel,
}: Props) {
  const t = useT();
  const allFits = useLiveQuery(() => listFits(), []) ?? [];
  const [selectedFitId, setSelectedFitId] = useState<number | null>(null);
  const [selectedLapIdx, setSelectedLapIdx] = useState<number | null>(null);

  const swim = isSwim(sport);

  const compatibleFits = useMemo(() => {
    return allFits.filter((f) => {
      if (f.id === currentFitId) return false;
      const s = f.doc.sessions?.[0];
      if (!s) return false;
      if (sport != null && s.sport !== sport) return false;
      if (swim) {
        if (poolLength != null && s.pool_length != null && s.pool_length !== poolLength) {
          return false;
        }
        if (
          poolLengthUnit != null &&
          s.pool_length_unit != null &&
          s.pool_length_unit !== poolLengthUnit
        ) {
          return false;
        }
      }
      const laps = f.doc.laps ?? [];
      return laps.some((l) => !isRestLap(l, sport));
    });
  }, [allFits, currentFitId, sport, swim, poolLength, poolLengthUnit]);

  const selectedFit: StoredFit | null = useMemo(
    () => compatibleFits.find((f) => f.id === selectedFitId) ?? null,
    [compatibleFits, selectedFitId],
  );

  const selectedLap: Lap | null = useMemo(() => {
    if (!selectedFit || selectedLapIdx == null) return null;
    return selectedFit.doc.laps?.[selectedLapIdx] ?? null;
  }, [selectedFit, selectedLapIdx]);

  const selectedLapLengths: Length[] = useMemo(() => {
    if (!selectedFit || !selectedLap || !swim) return [];
    return lengthsInLap(selectedLap, selectedFit.doc.lengths ?? []);
  }, [selectedFit, selectedLap, swim]);

  const selectedLapRecords: FitRecord[] = useMemo(() => {
    if (!selectedFit || !selectedLap) return [];
    const start = selectedLap.start_time;
    const end = selectedLap.timestamp;
    if (start == null || end == null) return [];
    return (selectedFit.doc.records ?? []).filter(
      (r) => r.timestamp != null && r.timestamp >= start && r.timestamp <= end,
    );
  }, [selectedFit, selectedLap]);

  function handleImport() {
    if (!selectedLap) return;
    onImport(selectedLap, selectedLapLengths, selectedLapRecords);
  }

  if (compatibleFits.length === 0) {
    return (
      <div className="space-y-3">
        <div className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          No other compatible session found.
          <br />
          <span className="text-xs">
            Requires: {sport != null ? sportName(t, sport) : "same sport"}
            {swim && poolLength != null && ` · pool ${poolLength}${poolLengthUnit === 1 ? "y" : "m"}`}
          </span>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        </DialogFooter>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="text-xs text-muted-foreground">
        {swim
          ? "Shows only compatible sessions (same sport and pool length)."
          : `Shows only sessions of the same sport (${sport != null ? sportName(t, sport) : "—"}).`}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="space-y-1.5">
          <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            1. Source session
          </div>
          <ScrollArea className="h-64 rounded-md border">
            <div className="divide-y">
              {compatibleFits.map((f) => {
                const s = f.doc.sessions?.[0];
                const laps = f.doc.laps ?? [];
                const activeLaps = laps.filter((l) => !isRestLap(l, sport)).length;
                const isSel = selectedFitId === f.id;
                return (
                  <button
                    key={f.id}
                    onClick={() => {
                      setSelectedFitId(f.id!);
                      setSelectedLapIdx(null);
                    }}
                    className={cn(
                      "flex w-full items-start gap-2 p-2 text-left transition-colors",
                      isSel ? "bg-accent" : "hover:bg-muted/40",
                    )}
                  >
                    <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{f.name}</div>
                      <div className="mt-0.5 flex flex-wrap gap-1 text-[10px] text-muted-foreground">
                        <span>{fmtDate(s?.start_time ?? s?.timestamp)}</span>
                        <span>·</span>
                        <span>{activeLaps} laps</span>
                        <span>·</span>
                        <span>{fmtDistance(s?.total_distance)}</span>
                      </div>
                    </div>
                    {isSel && <Check className="mt-0.5 h-4 w-4 text-primary" />}
                  </button>
                );
              })}
            </div>
          </ScrollArea>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            2. Lap to import
          </div>
          <ScrollArea className="h-64 rounded-md border">
            {!selectedFit ? (
              <div className="px-3 py-6 text-center text-xs text-muted-foreground">
                Select a session on the left first.
              </div>
            ) : (
              <div className="divide-y">
                {(selectedFit.doc.laps ?? [])
                  .map((lap, idx) => ({ lap, idx }))
                  .filter(({ lap }) => !isRestLap(lap, sport))
                  .map(({ lap, idx }) => {
                    const isSel = selectedLapIdx === idx;
                    return (
                      <button
                        key={idx}
                        onClick={() => setSelectedLapIdx(idx)}
                        className={cn(
                          "flex w-full items-center gap-2 p-2 text-left transition-colors",
                          isSel ? "bg-accent" : "hover:bg-muted/40",
                        )}
                      >
                        {swim ? (
                          <span
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                            style={{ background: swimStrokeColor(lap.swim_stroke ?? null) }}
                          >
                            {swimStrokeShort(lap.swim_stroke ?? null)}
                          </span>
                        ) : (
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold">
                            {idx + 1}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium">
                            {fmtDistance(lap.total_distance)}
                            {swim && ` · ${swimStrokeName(t, lap.swim_stroke ?? null)}`}
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            {fmtTime(lap.total_elapsed_time, swim)}
                            {swim && lap.num_lengths != null && ` · ${lap.num_lengths} lengths`}
                            {lap.avg_heart_rate != null && ` · ${lap.avg_heart_rate} bpm`}
                            {!swim && lap.avg_speed != null && ` · ${fmtSpeed(lap.avg_speed, false)}`}
                          </div>
                        </div>
                        {isSel && <Check className="h-4 w-4 text-primary" />}
                      </button>
                    );
                  })}
              </div>
            )}
          </ScrollArea>
        </div>
      </div>

      {selectedLap && (
        <div className="rounded-md border bg-muted/30 p-3">
          <div className="mb-1.5 flex items-center gap-2 text-xs text-muted-foreground">
            <Waves className="h-3.5 w-3.5" />
            Import preview
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {swim && (
              <Badge
                variant="outline"
                className="font-mono"
                style={{
                  borderColor: swimStrokeColor(selectedLap.swim_stroke ?? null),
                  color: swimStrokeColor(selectedLap.swim_stroke ?? null),
                }}
              >
                {swimStrokeName(t, selectedLap.swim_stroke ?? null)}
              </Badge>
            )}
            <span className="font-medium">{fmtDistance(selectedLap.total_distance)}</span>
            <span className="text-muted-foreground">·</span>
            <span className="tabular-nums">
              {fmtTime(selectedLap.total_elapsed_time, swim)}
            </span>
            {swim && selectedLap.num_lengths != null && (
              <>
                <span className="text-muted-foreground">·</span>
                <span className="tabular-nums">
                  {selectedLap.num_lengths} lengths
                  {poolLengthUnit != null &&
                    ` of ${poolLength ?? "?"} ${poolLengthUnitSuffix(poolLengthUnit)}`}
                </span>
              </>
            )}
            {!swim && selectedLap.avg_speed != null && (
              <>
                <span className="text-muted-foreground">·</span>
                <span className="tabular-nums">{fmtSpeed(selectedLap.avg_speed, false)}</span>
              </>
            )}
            {selectedLap.avg_heart_rate != null && (
              <>
                <span className="text-muted-foreground">·</span>
                <span className="tabular-nums">HR {selectedLap.avg_heart_rate}</span>
              </>
            )}
            {swim && selectedLap.total_strokes != null && (
              <>
                <span className="text-muted-foreground">·</span>
                <span className="tabular-nums">{selectedLap.total_strokes} strokes</span>
              </>
            )}
          </div>
          <div className="mt-2 text-[11px] text-muted-foreground">
            The lap will be appended to the end of the list. Timestamps and indices are recomputed.
          </div>
        </div>
      )}

      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button onClick={handleImport} disabled={!selectedLap}>
          <ArrowRight className="h-4 w-4" />
          Import lap
        </Button>
      </DialogFooter>
    </div>
  );
}
