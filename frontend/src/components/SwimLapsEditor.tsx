import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ChevronDown,
  ChevronRight,
  GitFork,
  GripVertical,
  Merge,
  Pencil,
  Plus,
  PlusCircle,
  Shuffle,
  Timer,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { swimStrokeColor, swimStrokeName, swimStrokeShort } from "../lib/fit-enums";
import { useT } from "../lib/i18n";
import { cn } from "../lib/utils";
import type { FitRecord, Lap, Length } from "../types/fit";
import { ImportLapContent } from "./ImportLapContent";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";

export interface SwimRecordInsertion {
  afterOrigIndex: number;
  record: FitRecord;
}

export interface SwimChangePayload {
  laps: Lap[];
  lengths: Length[];
  recordTimestampOverrides?: Map<number, number>;
  recordInsertions?: SwimRecordInsertion[];
}

interface Props {
  laps: Lap[];
  lengths: Length[];
  records: FitRecord[];
  poolLength: number | null;
  poolLengthUnit?: number | null;
  currentFitId?: number;
  onChange: (payload: SwimChangePayload) => void;
}

interface LengthFormValues {
  swim_stroke: number;
  length_type: number;
  total_timer_time: number;
  total_strokes: number | null;
}

interface LapFormValues {
  swim_stroke: number;
  total_distance: number;
  total_elapsed_time: number;
}

type DeleteTarget =
  | { kind: "lap"; lapIdx: number }
  | { kind: "length"; lapIdx: number; lenIdx: number };

function isRestLap(lap: Lap): boolean {
  return (lap.num_lengths ?? 0) === 0 && (lap.total_distance ?? 0) === 0;
}

function fmtTime(seconds?: number | null, precise = false): string {
  if (seconds == null) return "—";
  const total = seconds;
  const m = Math.floor(total / 60);
  const s = Math.floor(total % 60);
  if (precise) {
    const cent = Math.round((total - Math.floor(total)) * 100);
    if (m > 0) return `${m}:${s.toString().padStart(2, "0")}.${cent.toString().padStart(2, "0")}`;
    return `:${s.toString().padStart(2, "0")}.${cent.toString().padStart(2, "0")}`;
  }
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function fmtDistance(m?: number | null): string {
  if (m == null) return "—";
  return m >= 1000 ? `${(m / 1000).toFixed(3)} km` : `${Math.round(m)} m`;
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

function renderDragPreview(
  id: string,
  laps: Lap[],
  lengths: Length[],
  activeCounter: Record<number, number>,
) {
  const lenMatch = id.match(/^lap-(\d+)-len-(\d+)$/);
  if (lenMatch) {
    const lapIdx = Number(lenMatch[1]);
    const lenIdx = Number(lenMatch[2]);
    const lap = laps[lapIdx];
    if (!lap) return null;
    const lapLengths = lengthsInLap(lap, lengths);
    const len = lapLengths[lenIdx];
    if (!len) return null;
    return <LengthDragPreview len={len} lap={lap} displayIdx={lenIdx} />;
  }
  const lapMatch = id.match(/^lap-(\d+)$/);
  if (lapMatch) {
    const lapIdx = Number(lapMatch[1]);
    const lap = laps[lapIdx];
    if (!lap) return null;
    const lapLengths = lengthsInLap(lap, lengths);
    return <LapDragPreview lap={lap} lapLengths={lapLengths} count={activeCounter[lapIdx]} />;
  }
  return null;
}

function LengthDragPreview({
  len,
  lap,
  displayIdx,
}: {
  len: Length;
  lap: Lap;
  displayIdx: number;
}) {
  const isRest = len.length_type === 0;
  const t = len.total_timer_time ?? len.total_elapsed_time;
  const color = isRest ? "#94a3b8" : swimStrokeColor(len.swim_stroke);
  const strokes = len.total_strokes;
  const poolLen =
    lap.total_distance != null && lap.num_lengths
      ? Math.round(lap.total_distance / lap.num_lengths)
      : null;
  return (
    <div
      className="pointer-events-none flex items-center gap-2 rounded-md border bg-card px-3 py-1.5 text-sm shadow-2xl ring-1 ring-primary/40"
      style={{ minWidth: 320 }}
    >
      <GripVertical className="h-3 w-3 text-muted-foreground" />
      <span className="w-6 text-right text-[10px] text-muted-foreground tabular-nums">
        {displayIdx + 1}
      </span>
      <Circle
        number=""
        subLabel={isRest ? "R" : swimStrokeShort(len.swim_stroke)}
        color={color}
        size="sm"
      />
      <div className="flex-1 min-w-0">
        {isRest ? (
          <span className="italic text-xs text-muted-foreground">rest in lap</span>
        ) : (
          <div className="text-xs">
            {poolLen != null ? `${poolLen} m` : "—"}
            {strokes != null && (
              <span className="ml-2 text-muted-foreground">· {strokes} strokes</span>
            )}
          </div>
        )}
      </div>
      <span className="w-20 text-right text-xs tabular-nums">{fmtTime(t, true)}</span>
    </div>
  );
}

function LapDragPreview({
  lap,
  lapLengths,
  count,
}: {
  lap: Lap;
  lapLengths: Length[];
  count: number | undefined;
}) {
  const t = useT();
  if (isRestLap(lap)) {
    return (
      <div
        className="pointer-events-none flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-xs text-muted-foreground shadow-2xl ring-1 ring-primary/40"
        style={{ minWidth: 360 }}
      >
        <GripVertical className="h-3.5 w-3.5" />
        <Circle number="" subLabel="R" color="#94a3b8" size="sm" />
        <span className="flex-1">rest between laps</span>
        <span className="w-28 text-right tabular-nums">
          {fmtTime(lap.total_elapsed_time, true)}
        </span>
      </div>
    );
  }
  const strokeCode = lap.swim_stroke ?? null;
  const color = swimStrokeColor(strokeCode);
  return (
    <div
      className="pointer-events-none flex items-center gap-2 rounded-md border bg-card p-2 text-left shadow-2xl ring-1 ring-primary/40"
      style={{ minWidth: 360 }}
    >
      <GripVertical className="h-4 w-4 text-muted-foreground" />
      <Circle
        number={String(count ?? "")}
        subLabel={swimStrokeShort(strokeCode)}
        color={color}
        size="lg"
      />
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold">{fmtDistance(lap.total_distance)}</div>
        <div className="text-xs text-muted-foreground">
          {fmtTime(lap.total_elapsed_time, true)} · {lapLengths.length} lengths ·{" "}
          {swimStrokeName(t, strokeCode)}
        </div>
      </div>
    </div>
  );
}


export function SwimLapsEditor({
  laps,
  lengths,
  records,
  poolLength,
  poolLengthUnit,
  currentFitId,
  onChange,
}: Props) {
  const t = useT();
  const [selected, setSelected] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [strokeDialog, setStrokeDialog] = useState(false);
  const [splitDialog, setSplitDialog] = useState(false);
  const [adjTimeDialog, setAdjTimeDialog] = useState(false);
  const [addLapDialog, setAddLapDialog] = useState(false);
  const [addLengthDialog, setAddLengthDialog] = useState<number | null>(null);
  const [editLengthDialog, setEditLengthDialog] = useState<{
    lapIdx: number;
    lenIdx: number;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  function toggleExpand(i: number) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  }

  function emitChange(
    nextLaps: Lap[],
    nextLengths: Length[],
    extras?: Partial<
      Pick<SwimChangePayload, "recordTimestampOverrides" | "recordInsertions">
    >,
  ) {
    onChange({ laps: nextLaps, lengths: nextLengths, ...extras });
  }

  function normalizeTimestamps(
    sourceLaps: Lap[],
    sourceLengths: Length[],
  ): {
    laps: Lap[];
    lengths: Length[];
    shifts: Array<{
      oldStart: number | null;
      oldEnd: number | null;
      newStart: number;
      newEnd: number;
    }>;
  } {
    const validStarts = sourceLaps
      .map((l) => l.start_time)
      .filter((x): x is number => x != null);
    if (!validStarts.length) {
      return { laps: sourceLaps, lengths: sourceLengths, shifts: [] };
    }
    const anchor = Math.min(...validStarts);
    const lengthsByLap: Length[][] = sourceLaps.map((l) =>
      lengthsInLap(l, sourceLengths),
    );
    const newLaps: Lap[] = [];
    const newLengthsFlat: Length[] = [];
    const shifts: {
      oldStart: number | null;
      oldEnd: number | null;
      newStart: number;
      newEnd: number;
    }[] = [];
    let cursor = anchor;
    for (let i = 0; i < sourceLaps.length; i++) {
      const lap = sourceLaps[i];
      const lapLens = lengthsByLap[i];
      const durationMs = Math.round((lap.total_elapsed_time ?? 0) * 1000);
      const newStart = cursor;
      const newEnd = cursor + durationMs;
      shifts.push({
        oldStart: lap.start_time ?? null,
        oldEnd: lap.timestamp ?? null,
        newStart,
        newEnd,
      });
      newLaps.push({ ...lap, start_time: newStart, timestamp: newEnd });
      let lenCursor = newStart;
      for (const len of lapLens) {
        const lenDurMs = Math.round(
          ((len.total_timer_time ?? len.total_elapsed_time) ?? 0) * 1000,
        );
        newLengthsFlat.push({
          ...len,
          start_time: lenCursor,
          timestamp: lenCursor + lenDurMs,
        });
        lenCursor += lenDurMs;
      }
      cursor = newEnd;
    }
    const finalLengths = newLengthsFlat.map((l, i) => ({
      ...l,
      message_index: i,
    }));
    return { laps: newLaps, lengths: finalLengths, shifts };
  }

  function recordShiftsFromLapShifts(
    sourceRecords: FitRecord[],
    shifts: {
      oldStart: number | null;
      oldEnd: number | null;
      newStart: number;
      newEnd: number;
    }[],
  ): Map<number, number> {
    const out = new Map<number, number>();
    sourceRecords.forEach((r, idx) => {
      if (r.timestamp == null) return;
      for (const s of shifts) {
        if (
          s.oldStart != null &&
          s.oldEnd != null &&
          r.timestamp >= s.oldStart &&
          r.timestamp <= s.oldEnd
        ) {
          const delta = s.newStart - s.oldStart;
          if (delta !== 0) {
            out.set(idx, r.timestamp + delta);
          }
          break;
        }
      }
    });
    return out;
  }

  const activeCounter = useMemo(() => {
    const map: Record<number, number> = {};
    let n = 0;
    laps.forEach((l, i) => {
      if (!isRestLap(l)) {
        n += 1;
        map[i] = n;
      }
    });
    return map;
  }, [laps]);

  const selLap = selected != null ? laps[selected] : null;
  const selIsActive = selLap ? !isRestLap(selLap) : false;
  const nextActiveIndex = useMemo(() => {
    if (selected == null) return null;
    for (let i = selected + 1; i < laps.length; i++) {
      if (!isRestLap(laps[i])) return i;
    }
    return null;
  }, [selected, laps]);

  function rebuildLengthIndices(newLaps: Lap[]): Lap[] {
    let cursor = 0;
    return newLaps.map((lap) => {
      if (isRestLap(lap)) return lap;
      const next = { ...lap, first_length_index: cursor };
      cursor += lap.num_lengths ?? 0;
      return next;
    });
  }

  function applyChange(
    mut: (laps: Lap[], lengths: Length[]) => { laps: Lap[]; lengths: Length[] },
  ) {
    const { laps: nextLaps, lengths: nextLengths } = mut(laps.slice(), lengths.slice());
    emitChange(rebuildLengthIndices(nextLaps), nextLengths);
  }

  function reorderLaps(fromIdx: number, toIdx: number) {
    const lengthsByLap: Length[][] = laps.map((lap) => lengthsInLap(lap, lengths));
    const newLaps = arrayMove(laps.slice(), fromIdx, toIdx);
    const newLengthsByLap = arrayMove(lengthsByLap, fromIdx, toIdx);
    const flatLengths: Length[] = [];
    let idx = 0;
    for (const group of newLengthsByLap) {
      for (const l of group) {
        flatLengths.push({ ...l, message_index: idx });
        idx += 1;
      }
    }
    const {
      laps: normalizedLaps,
      lengths: normalizedLengths,
      shifts,
    } = normalizeTimestamps(newLaps, flatLengths);
    const recordTimestampOverrides = recordShiftsFromLapShifts(records, shifts);
    emitChange(rebuildLengthIndices(normalizedLaps), normalizedLengths, {
      recordTimestampOverrides,
    });
  }

  function moveLength(
    sourceLapIdx: number,
    sourceLenIdx: number,
    targetLapIdx: number,
    targetLenIdx: number,
  ) {
    if (sourceLapIdx === targetLapIdx && sourceLenIdx === targetLenIdx) return;
    const sourceLap = laps[sourceLapIdx];
    const targetLap = laps[targetLapIdx];
    if (!sourceLap || !targetLap) return;

    const lengthsByLap: Length[][] = laps.map((lap) => lengthsInLap(lap, lengths));
    const sourceLens = lengthsByLap[sourceLapIdx];
    const moved = sourceLens[sourceLenIdx];
    if (!moved) return;

    let newLaps = laps.slice();

    if (sourceLapIdx === targetLapIdx) {
      const reordered = arrayMove(sourceLens, sourceLenIdx, targetLenIdx);
      lengthsByLap[sourceLapIdx] = reordered;
    } else {
      const newSource = sourceLens.filter((_, i) => i !== sourceLenIdx);
      const adjustedTargetIdx = Math.max(
        0,
        Math.min(targetLenIdx, lengthsByLap[targetLapIdx].length),
      );
      const newTarget = [
        ...lengthsByLap[targetLapIdx].slice(0, adjustedTargetIdx),
        moved,
        ...lengthsByLap[targetLapIdx].slice(adjustedTargetIdx),
      ];
      lengthsByLap[sourceLapIdx] = newSource;
      lengthsByLap[targetLapIdx] = newTarget;

      const isActive = moved.length_type !== 0;
      const movedTime = moved.total_timer_time ?? moved.total_elapsed_time ?? 0;
      const movedStrokes = moved.total_strokes ?? 0;
      const poolLen =
        (sourceLap.total_distance != null && sourceLap.num_lengths
          ? sourceLap.total_distance / sourceLap.num_lengths
          : null) ??
        (targetLap.total_distance != null && targetLap.num_lengths
          ? targetLap.total_distance / targetLap.num_lengths
          : null);

      newLaps[sourceLapIdx] = {
        ...sourceLap,
        num_lengths: Math.max(0, (sourceLap.num_lengths ?? 0) - 1),
        num_active_lengths:
          sourceLap.num_active_lengths != null && isActive
            ? Math.max(0, sourceLap.num_active_lengths - 1)
            : sourceLap.num_active_lengths ?? null,
        total_distance:
          poolLen != null && sourceLap.total_distance != null
            ? Math.max(0, Math.round((sourceLap.total_distance - poolLen) * 100) / 100)
            : sourceLap.total_distance,
        total_strokes:
          sourceLap.total_strokes != null
            ? Math.max(0, sourceLap.total_strokes - movedStrokes)
            : sourceLap.total_strokes,
        total_elapsed_time:
          sourceLap.total_elapsed_time != null
            ? Math.max(0, sourceLap.total_elapsed_time - movedTime)
            : sourceLap.total_elapsed_time,
        total_timer_time:
          sourceLap.total_timer_time != null
            ? Math.max(0, sourceLap.total_timer_time - movedTime)
            : sourceLap.total_timer_time,
      };

      newLaps[targetLapIdx] = {
        ...targetLap,
        num_lengths: (targetLap.num_lengths ?? 0) + 1,
        num_active_lengths: isActive
          ? (targetLap.num_active_lengths ?? 0) + 1
          : targetLap.num_active_lengths ?? null,
        total_distance:
          poolLen != null
            ? Math.round(((targetLap.total_distance ?? 0) + poolLen) * 100) / 100
            : targetLap.total_distance,
        total_strokes: (targetLap.total_strokes ?? 0) + movedStrokes,
        total_elapsed_time: (targetLap.total_elapsed_time ?? 0) + movedTime,
        total_timer_time: (targetLap.total_timer_time ?? 0) + movedTime,
      };

      if (targetLap.swim_stroke == null && moved.swim_stroke != null) {
        newLaps[targetLapIdx].swim_stroke = moved.swim_stroke;
      } else if (
        targetLap.swim_stroke != null &&
        moved.swim_stroke != null &&
        targetLap.swim_stroke !== moved.swim_stroke
      ) {
        newLaps[targetLapIdx].swim_stroke = 5;
      }
    }

    const flatLengths: Length[] = [];
    let cursor = 0;
    for (const group of lengthsByLap) {
      for (const l of group) {
        flatLengths.push({ ...l, message_index: cursor });
        cursor += 1;
      }
    }
    newLaps = rebuildLengthIndices(newLaps);
    emitChange(newLaps, flatLengths);
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function parseLengthId(id: string): { lap: number; len: number } | null {
    const m = id.match(/^lap-(\d+)-len-(\d+)$/);
    if (!m) return null;
    return { lap: Number(m[1]), len: Number(m[2]) };
  }

  function parseLapId(id: string): number | null {
    const m = id.match(/^lap-(\d+)$/);
    return m ? Number(m[1]) : null;
  }

  function handleDragStart(e: DragStartEvent) {
    setActiveDragId(String(e.active.id));
  }

  function handleDragEnd(e: DragEndEvent) {
    setActiveDragId(null);
    const { active, over } = e;
    if (!over) return;
    const aId = String(active.id);
    const oId = String(over.id);
    if (aId === oId) return;

    const aLen = parseLengthId(aId);
    if (aLen) {
      const oLen = parseLengthId(oId);
      if (oLen) {
        moveLength(aLen.lap, aLen.len, oLen.lap, oLen.len);
        return;
      }
      const oLap = parseLapId(oId);
      if (oLap != null) {
        const dstLen = lengthsInLap(laps[oLap], lengths).length;
        moveLength(aLen.lap, aLen.len, oLap, dstLen);
      }
      return;
    }

    const aLap = parseLapId(aId);
    const oLap = parseLapId(oId);
    if (aLap != null && oLap != null) {
      reorderLaps(aLap, oLap);
      setSelected(null);
    }
  }

  function handleStrokeChange(stroke: number) {
    if (selected == null) return;
    applyChange((l, ll) => {
      const lap = l[selected];
      if (!lap) return { laps: l, lengths: ll };
      l[selected] = { ...lap, swim_stroke: stroke };
      const start = lap.first_length_index ?? 0;
      const count = lap.num_lengths ?? 0;
      const next = ll.map((len) => {
        const idx = len.message_index;
        if (idx != null && idx >= start && idx < start + count && len.length_type !== 0) {
          return { ...len, swim_stroke: stroke };
        }
        return len;
      });
      return { laps: l, lengths: next };
    });
    setStrokeDialog(false);
  }

  function handleMerge() {
    if (selected == null || nextActiveIndex == null) return;
    applyChange((l, ll) => {
      const a = l[selected];
      const b = l[nextActiveIndex];
      if (!a || !b) return { laps: l, lengths: ll };
      const merged: Lap = {
        ...a,
        timestamp: b.timestamp,
        total_elapsed_time: (a.total_elapsed_time ?? 0) + (b.total_elapsed_time ?? 0),
        total_timer_time: (a.total_timer_time ?? 0) + (b.total_timer_time ?? 0),
        total_distance: (a.total_distance ?? 0) + (b.total_distance ?? 0),
        num_lengths: (a.num_lengths ?? 0) + (b.num_lengths ?? 0),
        num_active_lengths: (a.num_active_lengths ?? 0) + (b.num_active_lengths ?? 0),
        total_strokes: (a.total_strokes ?? 0) + (b.total_strokes ?? 0),
        swim_stroke: a.swim_stroke === b.swim_stroke ? a.swim_stroke : 5,
        avg_heart_rate:
          a.avg_heart_rate != null && b.avg_heart_rate != null
            ? Math.round((a.avg_heart_rate + b.avg_heart_rate) / 2)
            : (a.avg_heart_rate ?? b.avg_heart_rate ?? null),
        max_heart_rate:
          a.max_heart_rate != null && b.max_heart_rate != null
            ? Math.max(a.max_heart_rate, b.max_heart_rate)
            : (a.max_heart_rate ?? b.max_heart_rate ?? null),
      };
      const without = l.filter(
        (_, i) => i !== nextActiveIndex && !(i > selected && i < nextActiveIndex),
      );
      const idxInFiltered = without.indexOf(a);
      const out = without.slice();
      out[idxInFiltered] = merged;
      return { laps: out, lengths: ll };
    });
    setSelected(null);
  }

  function handleSplit(splitAt: number) {
    if (selected == null) return;
    applyChange((l, ll) => {
      const lap = l[selected];
      if (!lap) return { laps: l, lengths: ll };
      const count = lap.num_lengths ?? 0;
      if (splitAt < 1 || splitAt >= count) return { laps: l, lengths: ll };
      const start = lap.first_length_index ?? 0;
      const firstLengths = ll.filter((len) => {
        const idx = len.message_index;
        return idx != null && idx >= start && idx < start + splitAt;
      });
      const secondLengths = ll.filter((len) => {
        const idx = len.message_index;
        return idx != null && idx >= start + splitAt && idx < start + count;
      });
      const ratio = splitAt / count;
      const a: Lap = {
        ...lap,
        num_lengths: splitAt,
        num_active_lengths: firstLengths.filter((x) => x.length_type !== 0).length,
        total_distance: Math.round((lap.total_distance ?? 0) * ratio * 100) / 100,
        total_elapsed_time: Math.round((lap.total_elapsed_time ?? 0) * ratio * 1000) / 1000,
        total_timer_time: Math.round((lap.total_timer_time ?? 0) * ratio * 1000) / 1000,
        total_strokes: firstLengths.reduce((sum, x) => sum + (x.total_strokes ?? 0), 0),
        // End the first lap at its last length so its window is [start, split); without
        // this it keeps the original lap end and the HR recompute (EditorPage) would give
        // it the whole-lap average instead of the first half.
        timestamp: firstLengths[firstLengths.length - 1]?.timestamp ?? lap.timestamp,
      };
      const secRatio = 1 - ratio;
      const b: Lap = {
        ...lap,
        num_lengths: count - splitAt,
        num_active_lengths: secondLengths.filter((x) => x.length_type !== 0).length,
        total_distance: Math.round((lap.total_distance ?? 0) * secRatio * 100) / 100,
        total_elapsed_time: Math.round((lap.total_elapsed_time ?? 0) * secRatio * 1000) / 1000,
        total_timer_time: Math.round((lap.total_timer_time ?? 0) * secRatio * 1000) / 1000,
        total_strokes: secondLengths.reduce((sum, x) => sum + (x.total_strokes ?? 0), 0),
        start_time: firstLengths[firstLengths.length - 1]?.timestamp ?? lap.start_time,
        first_length_index: start + splitAt,
      };
      const out = l.slice();
      out.splice(selected, 1, a, b);
      return { laps: out, lengths: ll };
    });
    setSplitDialog(false);
    setSelected(null);
  }

  function handleAddLap(values: LapFormValues) {
    const stroke = values.swim_stroke;
    const distance = Math.max(0, values.total_distance);
    const time = Math.max(0, values.total_elapsed_time);
    const pool = poolLength && poolLength > 0 ? poolLength : null;
    const numLens = pool ? Math.max(1, Math.round(distance / pool)) : 0;
    const perLenTime = numLens > 0 ? time / numLens : 0;

    const lengthsByLap: Length[][] = laps.map((lap) => lengthsInLap(lap, lengths));
    const newLaps = [...laps];
    const newLapLens: Length[] = [];
    for (let i = 0; i < numLens; i++) {
      newLapLens.push({
        timestamp: null,
        start_time: null,
        total_elapsed_time: perLenTime,
        total_timer_time: perLenTime,
        total_strokes: null,
        total_calories: null,
        avg_speed: null,
        avg_swimming_cadence: null,
        length_type: 1,
        swim_stroke: stroke,
        message_index: null,
        event: null,
        event_type: null,
      });
    }
    const newLap: Lap = {
      timestamp: null,
      start_time: null,
      total_elapsed_time: time,
      total_timer_time: time,
      total_distance: distance,
      num_lengths: numLens,
      num_active_lengths: numLens,
      total_strokes: null,
      swim_stroke: stroke,
      first_length_index: 0,
    };
    newLaps.push(newLap);
    lengthsByLap.push(newLapLens);

    const flat: Length[] = [];
    let cursor = 0;
    for (const group of lengthsByLap) {
      for (const l of group) {
        flat.push({ ...l, message_index: cursor });
        cursor += 1;
      }
    }
    emitChange(rebuildLengthIndices(newLaps), flat);
    setAddLapDialog(false);
  }

  function handleImportLap(
    sourceLap: Lap,
    sourceLens: Length[],
    sourceRecords: FitRecord[] = [],
  ) {
    const lengthsByLap: Length[][] = laps.map((l) => lengthsInLap(l, lengths));

    let cursorMs = 0;
    for (const l of laps) {
      const end = l.timestamp ?? l.start_time ?? 0;
      if (end > cursorMs) cursorMs = end;
    }
    for (const l of lengths) {
      const end = l.timestamp ?? l.start_time ?? 0;
      if (end > cursorMs) cursorMs = end;
    }
    for (const r of records) {
      const ts = r.timestamp ?? 0;
      if (ts > cursorMs) cursorMs = ts;
    }
    if (cursorMs === 0) cursorMs = Date.now();

    const lapStartMs = cursorMs + 1000;
    const lapDurationMs = Math.round((sourceLap.total_elapsed_time ?? 0) * 1000);
    const lapEndMs = lapStartMs + lapDurationMs;

    const importedLap: Lap = {
      ...sourceLap,
      start_time: lapStartMs,
      timestamp: lapEndMs,
      first_length_index: 0,
    };

    let lenCursorMs = lapStartMs;
    const importedLens: Length[] = sourceLens.map((l) => {
      const durMs = Math.round(((l.total_timer_time ?? l.total_elapsed_time) ?? 0) * 1000);
      const startMs = lenCursorMs;
      const endMs = lenCursorMs + durMs;
      lenCursorMs = endMs;
      return {
        ...l,
        start_time: startMs,
        timestamp: endMs,
        message_index: null,
      };
    });

    const newLaps = [...laps, importedLap];
    lengthsByLap.push(importedLens);

    const flat: Length[] = [];
    let cursor = 0;
    for (const group of lengthsByLap) {
      for (const l of group) {
        flat.push({ ...l, message_index: cursor });
        cursor += 1;
      }
    }

    const sourceLapStart = sourceLap.start_time;
    const sourceLapEnd = sourceLap.timestamp;
    let insertionsExtras: SwimRecordInsertion[] = [];
    if (
      sourceLapStart != null &&
      sourceLapEnd != null &&
      sourceRecords.length > 0
    ) {
      const delta = lapStartMs - sourceLapStart;
      const recordsInWindow = sourceRecords.filter(
        (r) =>
          r.timestamp != null &&
          r.timestamp >= sourceLapStart &&
          r.timestamp <= sourceLapEnd,
      );
      const afterIdx = Math.max(0, records.length - 1);
      insertionsExtras = recordsInWindow.map((r) => ({
        afterOrigIndex: afterIdx,
        record: {
          ...r,
          timestamp: (r.timestamp as number) + delta,
        },
      }));
    }

    emitChange(rebuildLengthIndices(newLaps), flat, {
      recordInsertions: insertionsExtras,
    });
    setAddLapDialog(false);
  }

  function handleAddLength(lapIdx: number, values: LengthFormValues) {
    const lap = laps[lapIdx];
    if (!lap) return;
    const pool = poolLength && poolLength > 0 ? poolLength : null;
    const isActive = values.length_type !== 0;

    const lengthsByLap: Length[][] = laps.map((l) => lengthsInLap(l, lengths));
    const newLen: Length = {
      timestamp: null,
      start_time: null,
      total_elapsed_time: values.total_timer_time,
      total_timer_time: values.total_timer_time,
      total_strokes: values.total_strokes,
      total_calories: null,
      avg_speed: null,
      avg_swimming_cadence: null,
      length_type: values.length_type,
      swim_stroke: values.swim_stroke,
      message_index: null,
      event: null,
      event_type: null,
    };
    lengthsByLap[lapIdx] = [...lengthsByLap[lapIdx], newLen];

    const newLaps = laps.slice();
    newLaps[lapIdx] = {
      ...lap,
      num_lengths: (lap.num_lengths ?? 0) + 1,
      num_active_lengths: isActive
        ? (lap.num_active_lengths ?? 0) + 1
        : lap.num_active_lengths ?? null,
      total_distance:
        isActive && pool != null
          ? Math.round(((lap.total_distance ?? 0) + pool) * 100) / 100
          : lap.total_distance,
      total_strokes:
        values.total_strokes != null
          ? (lap.total_strokes ?? 0) + values.total_strokes
          : lap.total_strokes,
      total_elapsed_time: (lap.total_elapsed_time ?? 0) + values.total_timer_time,
      total_timer_time: (lap.total_timer_time ?? 0) + values.total_timer_time,
    };
    if (lap.swim_stroke == null) {
      newLaps[lapIdx].swim_stroke = values.swim_stroke;
    } else if (lap.swim_stroke !== values.swim_stroke && isActive) {
      newLaps[lapIdx].swim_stroke = 5;
    }

    const flat: Length[] = [];
    let cursor = 0;
    for (const group of lengthsByLap) {
      for (const l of group) {
        flat.push({ ...l, message_index: cursor });
        cursor += 1;
      }
    }
    emitChange(rebuildLengthIndices(newLaps), flat);
    setAddLengthDialog(null);
  }

  function handleEditLength(lapIdx: number, lenIdx: number, values: LengthFormValues) {
    const lap = laps[lapIdx];
    if (!lap) return;
    const pool = poolLength && poolLength > 0 ? poolLength : null;
    const lengthsByLap: Length[][] = laps.map((l) => lengthsInLap(l, lengths));
    const lapLens = lengthsByLap[lapIdx];
    const prev = lapLens[lenIdx];
    if (!prev) return;

    const prevActive = prev.length_type !== 0;
    const nextActive = values.length_type !== 0;
    const prevTime = prev.total_timer_time ?? prev.total_elapsed_time ?? 0;
    const prevStrokes = prev.total_strokes ?? 0;
    const nextTime = values.total_timer_time;
    const nextStrokes = values.total_strokes ?? 0;

    lengthsByLap[lapIdx] = lapLens.map((l, i) =>
      i === lenIdx
        ? {
            ...l,
            swim_stroke: values.swim_stroke,
            length_type: values.length_type,
            total_elapsed_time: nextTime,
            total_timer_time: nextTime,
            total_strokes: values.total_strokes,
          }
        : l,
    );

    const newLaps = laps.slice();
    const activeDelta = (nextActive ? 1 : 0) - (prevActive ? 1 : 0);
    const distanceDelta = pool != null ? activeDelta * pool : 0;
    newLaps[lapIdx] = {
      ...lap,
      num_active_lengths:
        lap.num_active_lengths != null
          ? Math.max(0, lap.num_active_lengths + activeDelta)
          : lap.num_active_lengths ?? null,
      total_distance:
        lap.total_distance != null
          ? Math.max(0, Math.round((lap.total_distance + distanceDelta) * 100) / 100)
          : lap.total_distance,
      total_strokes:
        lap.total_strokes != null
          ? Math.max(0, lap.total_strokes - prevStrokes + nextStrokes)
          : lap.total_strokes,
      total_elapsed_time:
        lap.total_elapsed_time != null
          ? Math.max(0, lap.total_elapsed_time - prevTime + nextTime)
          : lap.total_elapsed_time,
      total_timer_time:
        lap.total_timer_time != null
          ? Math.max(0, lap.total_timer_time - prevTime + nextTime)
          : lap.total_timer_time,
    };

    const flat: Length[] = [];
    let cursor = 0;
    for (const group of lengthsByLap) {
      for (const l of group) {
        flat.push({ ...l, message_index: cursor });
        cursor += 1;
      }
    }
    emitChange(rebuildLengthIndices(newLaps), flat);
    setEditLengthDialog(null);
  }

  function handleAdjTime(sec: number) {
    if (selected == null) return;
    applyChange((l, ll) => {
      const lap = l[selected];
      if (!lap) return { laps: l, lengths: ll };
      l[selected] = { ...lap, total_elapsed_time: sec, total_timer_time: sec };
      return { laps: l, lengths: ll };
    });
    setAdjTimeDialog(false);
  }

  function handleDeleteLap(lapIdx: number) {
    const lengthsByLap: Length[][] = laps.map((l) => lengthsInLap(l, lengths));
    lengthsByLap.splice(lapIdx, 1);
    const newLaps = laps.filter((_, i) => i !== lapIdx);
    const flat: Length[] = [];
    let cursor = 0;
    for (const group of lengthsByLap) {
      for (const l of group) {
        flat.push({ ...l, message_index: cursor });
        cursor += 1;
      }
    }
    emitChange(rebuildLengthIndices(newLaps), flat);
    if (selected === lapIdx) setSelected(null);
  }

  function handleDeleteLength(lapIdx: number, lenIdx: number) {
    const lap = laps[lapIdx];
    if (!lap) return;
    const pool = poolLength && poolLength > 0 ? poolLength : null;
    const lengthsByLap: Length[][] = laps.map((l) => lengthsInLap(l, lengths));
    const removed = lengthsByLap[lapIdx][lenIdx];
    if (!removed) return;

    const isActive = removed.length_type !== 0;
    const removedTime = removed.total_timer_time ?? removed.total_elapsed_time ?? 0;
    const removedStrokes = removed.total_strokes ?? 0;

    lengthsByLap[lapIdx] = lengthsByLap[lapIdx].filter((_, i) => i !== lenIdx);

    const newLaps = laps.slice();
    newLaps[lapIdx] = {
      ...lap,
      num_lengths: Math.max(0, (lap.num_lengths ?? 0) - 1),
      num_active_lengths:
        lap.num_active_lengths != null && isActive
          ? Math.max(0, lap.num_active_lengths - 1)
          : lap.num_active_lengths ?? null,
      total_distance:
        isActive && pool != null && lap.total_distance != null
          ? Math.max(0, Math.round((lap.total_distance - pool) * 100) / 100)
          : lap.total_distance,
      total_strokes:
        lap.total_strokes != null
          ? Math.max(0, lap.total_strokes - removedStrokes)
          : lap.total_strokes,
      total_elapsed_time:
        lap.total_elapsed_time != null
          ? Math.max(0, lap.total_elapsed_time - removedTime)
          : lap.total_elapsed_time,
      total_timer_time:
        lap.total_timer_time != null
          ? Math.max(0, lap.total_timer_time - removedTime)
          : lap.total_timer_time,
    };

    const flat: Length[] = [];
    let cursor = 0;
    for (const group of lengthsByLap) {
      for (const l of group) {
        flat.push({ ...l, message_index: cursor });
        cursor += 1;
      }
    }
    emitChange(rebuildLengthIndices(newLaps), flat);
  }

  function handleConfirmDelete() {
    if (!deleteTarget) return;
    if (deleteTarget.kind === "lap") handleDeleteLap(deleteTarget.lapIdx);
    else handleDeleteLength(deleteTarget.lapIdx, deleteTarget.lenIdx);
    setDeleteTarget(null);
  }

  function handleSplitLength(lapIdx: number, lenIdx: number) {
    const lap = laps[lapIdx];
    if (!lap) return;
    const pool = poolLength && poolLength > 0 ? poolLength : null;

    const lengthsByLap: Length[][] = laps.map((l) => lengthsInLap(l, lengths));
    const lapLens = lengthsByLap[lapIdx];
    const orig = lapLens[lenIdx];
    if (!orig) return;

    const origTime = orig.total_timer_time ?? orig.total_elapsed_time ?? 0;
    const halfTime = Math.round((origTime / 2) * 100) / 100;
    const origStrokes = orig.total_strokes;
    const firstHalfStrokes = origStrokes != null ? Math.floor(origStrokes / 2) : null;
    const secondHalfStrokes =
      origStrokes != null && firstHalfStrokes != null
        ? origStrokes - firstHalfStrokes
        : null;
    const isActive = orig.length_type !== 0;

    const a: Length = {
      ...orig,
      total_timer_time: halfTime,
      total_elapsed_time: halfTime,
      total_strokes: firstHalfStrokes,
    };
    const b: Length = {
      ...orig,
      total_timer_time: origTime - halfTime,
      total_elapsed_time: origTime - halfTime,
      total_strokes: secondHalfStrokes,
    };

    lengthsByLap[lapIdx] = [
      ...lapLens.slice(0, lenIdx),
      a,
      b,
      ...lapLens.slice(lenIdx + 1),
    ];

    const newLaps = laps.slice();
    newLaps[lapIdx] = {
      ...lap,
      num_lengths: (lap.num_lengths ?? 0) + 1,
      num_active_lengths: isActive
        ? (lap.num_active_lengths ?? 0) + 1
        : lap.num_active_lengths ?? null,
      total_distance:
        isActive && pool != null && lap.total_distance != null
          ? Math.round((lap.total_distance + pool) * 100) / 100
          : lap.total_distance,
    };

    const flat: Length[] = [];
    let cursor = 0;
    for (const group of lengthsByLap) {
      for (const l of group) {
        flat.push({ ...l, message_index: cursor });
        cursor += 1;
      }
    }
    emitChange(rebuildLengthIndices(newLaps), flat);
  }

  function handleMergeLengthWithNext(lapIdx: number, lenIdx: number) {
    const lap = laps[lapIdx];
    if (!lap) return;
    const pool = poolLength && poolLength > 0 ? poolLength : null;

    const lengthsByLap: Length[][] = laps.map((l) => lengthsInLap(l, lengths));
    const lapLens = lengthsByLap[lapIdx];
    const a = lapLens[lenIdx];
    const b = lapLens[lenIdx + 1];
    if (!a || !b) return;

    const aTime = a.total_timer_time ?? a.total_elapsed_time ?? 0;
    const bTime = b.total_timer_time ?? b.total_elapsed_time ?? 0;
    const sumTime = aTime + bTime;
    const sumStrokes =
      a.total_strokes != null || b.total_strokes != null
        ? (a.total_strokes ?? 0) + (b.total_strokes ?? 0)
        : null;

    const aActive = a.length_type !== 0;
    const bActive = b.length_type !== 0;
    const mergedActive = aActive || bActive;
    const activeLost = (aActive ? 1 : 0) + (bActive ? 1 : 0) - (mergedActive ? 1 : 0);

    const mergedStroke =
      a.swim_stroke != null && b.swim_stroke != null && a.swim_stroke !== b.swim_stroke
        ? 5
        : a.swim_stroke ?? b.swim_stroke;

    const merged: Length = {
      ...a,
      swim_stroke: mergedStroke,
      length_type: mergedActive ? 1 : 0,
      total_timer_time: sumTime,
      total_elapsed_time: sumTime,
      total_strokes: sumStrokes,
    };

    lengthsByLap[lapIdx] = [
      ...lapLens.slice(0, lenIdx),
      merged,
      ...lapLens.slice(lenIdx + 2),
    ];

    const newLaps = laps.slice();
    newLaps[lapIdx] = {
      ...lap,
      num_lengths: Math.max(0, (lap.num_lengths ?? 0) - 1),
      num_active_lengths:
        lap.num_active_lengths != null
          ? Math.max(0, lap.num_active_lengths - activeLost)
          : lap.num_active_lengths ?? null,
      total_distance:
        pool != null && lap.total_distance != null && activeLost > 0
          ? Math.max(0, Math.round((lap.total_distance - pool * activeLost) * 100) / 100)
          : lap.total_distance,
    };

    const flat: Length[] = [];
    let cursor = 0;
    for (const group of lengthsByLap) {
      for (const l of group) {
        flat.push({ ...l, message_index: cursor });
        cursor += 1;
      }
    }
    emitChange(rebuildLengthIndices(newLaps), flat);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 p-2">
        <Button
          size="sm"
          variant="outline"
          disabled={!selIsActive}
          onClick={() => setStrokeDialog(true)}
        >
          <Shuffle className="h-4 w-4" /> {t("swim.editor.changeStroke")}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!selIsActive || (selLap?.num_lengths ?? 0) < 2}
          onClick={() => setSplitDialog(true)}
        >
          <GitFork className="h-4 w-4" /> {t("swim.editor.split")}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!selIsActive || nextActiveIndex == null}
          onClick={handleMerge}
        >
          <Merge className="h-4 w-4" /> {t("swim.editor.merge")}
        </Button>
        <Button size="sm" variant="outline" onClick={() => setAddLapDialog(true)}>
          <PlusCircle className="h-4 w-4" /> {t("swim.editor.addInterval")}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!selIsActive}
          onClick={() => setAdjTimeDialog(true)}
        >
          <Timer className="h-4 w-4" /> {t("swim.editor.adjustTime")}
        </Button>
        <div className="ml-auto text-xs text-muted-foreground">
          {selected != null
            ? selIsActive
              ? t("swim.editor.selectedInterval", { n: activeCounter[selected] })
              : t("swim.editor.selectedRest")
            : t("swim.editor.tapToSelect")}
        </div>
      </div>

      <div className="rounded-md border">
        {laps.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            {t("swim.noIntervals")}
          </p>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={() => setActiveDragId(null)}
          >
            <SortableContext
              items={laps.map((_, i) => `lap-${i}`)}
              strategy={verticalListSortingStrategy}
            >
              <div className="divide-y">
                {laps.map((lap, i) => (
                  <SortableLap
                    key={i}
                    lapIdx={i}
                    lap={lap}
                    lapLengths={lengthsInLap(lap, lengths)}
                    isSelected={selected === i}
                    isExpanded={expanded.has(i)}
                    activeCount={activeCounter[i]}
                    onToggleExpand={() => toggleExpand(i)}
                    onSelect={() => setSelected(i)}
                    onRequestDelete={() => setDeleteTarget({ kind: "lap", lapIdx: i })}
                    onRequestAddLength={() => {
                      setExpanded((prev) => new Set(prev).add(i));
                      setAddLengthDialog(i);
                    }}
                    onRequestEditLength={(lenIdx) =>
                      setEditLengthDialog({ lapIdx: i, lenIdx })
                    }
                    onRequestDeleteLength={(lenIdx) =>
                      setDeleteTarget({ kind: "length", lapIdx: i, lenIdx })
                    }
                    onRequestSplitLength={(lenIdx) => handleSplitLength(i, lenIdx)}
                    onRequestMergeLengthWithNext={(lenIdx) =>
                      handleMergeLengthWithNext(i, lenIdx)
                    }
                  />
                ))}
              </div>
            </SortableContext>
            <DragOverlay dropAnimation={null}>
              {activeDragId
                ? renderDragPreview(activeDragId, laps, lengths, activeCounter)
                : null}
            </DragOverlay>
          </DndContext>
        )}
      </div>

      <Dialog open={strokeDialog} onOpenChange={setStrokeDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("swim.editor.dialog.changeStrokeTitle")}</DialogTitle>
          </DialogHeader>
          <Label className="text-sm">{t("swim.editor.dialog.style")}</Label>
          <Select
            defaultValue={selLap?.swim_stroke != null ? String(selLap.swim_stroke) : "0"}
            onValueChange={(v) => handleStrokeChange(Number(v))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[0, 1, 2, 3, 4, 5, 6].map((s) => (
                <SelectItem key={s} value={String(s)}>
                  {swimStrokeName(t, s)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </DialogContent>
      </Dialog>

      <Dialog open={splitDialog} onOpenChange={setSplitDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Split lap</DialogTitle>
          </DialogHeader>
          <SplitForm
            maxLengths={selLap?.num_lengths ?? 0}
            onConfirm={handleSplit}
            onCancel={() => setSplitDialog(false)}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={adjTimeDialog} onOpenChange={setAdjTimeDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Adjust lap time</DialogTitle>
          </DialogHeader>
          <AdjTimeForm
            defaultSeconds={selLap?.total_elapsed_time ?? 0}
            onConfirm={handleAdjTime}
            onCancel={() => setAdjTimeDialog(false)}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={addLapDialog} onOpenChange={setAddLapDialog}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>New lap</DialogTitle>
          </DialogHeader>
          <Tabs defaultValue="new">
            <TabsList>
              <TabsTrigger value="new">New empty</TabsTrigger>
              <TabsTrigger value="import">Import from another session</TabsTrigger>
            </TabsList>
            <TabsContent value="new" className="mt-4">
              <LapForm
                poolLength={poolLength}
                onConfirm={handleAddLap}
                onCancel={() => setAddLapDialog(false)}
              />
            </TabsContent>
            <TabsContent value="import" className="mt-4">
              <ImportLapContent
                currentFitId={currentFitId}
                sport={5}
                poolLength={poolLength}
                poolLengthUnit={poolLengthUnit ?? null}
                onImport={handleImportLap}
                onCancel={() => setAddLapDialog(false)}
              />
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>

      <Dialog
        open={addLengthDialog != null}
        onOpenChange={(o) => !o && setAddLengthDialog(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              New length
              {addLengthDialog != null && activeCounter[addLengthDialog]
                ? ` · lap ${activeCounter[addLengthDialog]}`
                : ""}
            </DialogTitle>
          </DialogHeader>
          {addLengthDialog != null && (
            <LengthForm
              initial={{
                swim_stroke: laps[addLengthDialog]?.swim_stroke ?? 0,
                length_type: 1,
                total_timer_time: 0,
                total_strokes: null,
              }}
              poolLength={poolLength}
              onConfirm={(v) => handleAddLength(addLengthDialog, v)}
              onCancel={() => setAddLengthDialog(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={editLengthDialog != null}
        onOpenChange={(o) => !o && setEditLengthDialog(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit length</DialogTitle>
          </DialogHeader>
          {editLengthDialog && (() => {
            const lapLens = lengthsInLap(laps[editLengthDialog.lapIdx], lengths);
            const len = lapLens[editLengthDialog.lenIdx];
            if (!len) return null;
            return (
              <LengthForm
                initial={{
                  swim_stroke: len.swim_stroke ?? 0,
                  length_type: len.length_type ?? 1,
                  total_timer_time: len.total_timer_time ?? len.total_elapsed_time ?? 0,
                  total_strokes: len.total_strokes ?? null,
                }}
                poolLength={poolLength}
                onConfirm={(v) =>
                  handleEditLength(editLengthDialog.lapIdx, editLengthDialog.lenIdx, v)
                }
                onCancel={() => setEditLengthDialog(null)}
              />
            );
          })()}
        </DialogContent>
      </Dialog>

      <Dialog open={deleteTarget != null} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm deletion</DialogTitle>
          </DialogHeader>
          {deleteTarget && (
            <p className="text-sm text-muted-foreground">
              {deleteTarget.kind === "lap"
                ? isRestLap(laps[deleteTarget.lapIdx] ?? ({} as Lap))
                  ? "Delete this rest?"
                  : `Delete lap ${activeCounter[deleteTarget.lapIdx] ?? deleteTarget.lapIdx + 1}${
                      laps[deleteTarget.lapIdx]?.total_distance
                        ? ` (${Math.round(laps[deleteTarget.lapIdx].total_distance ?? 0)} m)`
                        : ""
                    }? Its lengths will be removed too.`
                : `Delete length ${deleteTarget.lenIdx + 1} of lap ${
                    activeCounter[deleteTarget.lapIdx] ?? deleteTarget.lapIdx + 1
                  }?`}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleConfirmDelete}>
              <Trash2 className="h-4 w-4" />
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SortableLap({
  lapIdx,
  lap,
  lapLengths,
  isSelected,
  isExpanded,
  activeCount,
  onToggleExpand,
  onSelect,
  onRequestDelete,
  onRequestAddLength,
  onRequestEditLength,
  onRequestDeleteLength,
  onRequestSplitLength,
  onRequestMergeLengthWithNext,
}: {
  lapIdx: number;
  lap: Lap;
  lapLengths: Length[];
  isSelected: boolean;
  isExpanded: boolean;
  activeCount: number | undefined;
  onToggleExpand: () => void;
  onSelect: () => void;
  onRequestDelete: () => void;
  onRequestAddLength: () => void;
  onRequestEditLength: (lenIdx: number) => void;
  onRequestDeleteLength: (lenIdx: number) => void;
  onRequestSplitLength: (lenIdx: number) => void;
  onRequestMergeLengthWithNext: (lenIdx: number) => void;
}) {
  const t = useT();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging, isOver, active } =
    useSortable({ id: `lap-${lapIdx}` });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : undefined,
    opacity: isDragging ? 0.7 : 1,
  };
  const draggingLength = active != null && /^lap-\d+-len-\d+$/.test(String(active.id));
  const lapAppendIndicator = isOver && !isDragging && draggingLength;

  if (isRestLap(lap)) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className={cn(
          "flex w-full items-center gap-2 pl-2 pr-4 py-1.5 text-xs text-muted-foreground transition-colors",
          isSelected ? "bg-accent" : "hover:bg-muted/30",
        )}
      >
        <button
          {...attributes}
          {...listeners}
          className="cursor-grab rounded p-1 text-muted-foreground/60 hover:text-muted-foreground active:cursor-grabbing"
          aria-label={t("common.dragToReorder")}
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>
        <button onClick={onSelect} className="flex flex-1 items-center gap-3 text-left">
          <Circle number="" subLabel="R" color="#94a3b8" size="sm" />
          <div className="flex-1 flex items-center gap-2">
            <span>{t("swim.restBetween")}</span>
            <span className="h-px flex-1 bg-border" />
          </div>
          <span className="w-28 text-right tabular-nums">
            {fmtTime(lap.total_elapsed_time, true)}
          </span>
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onRequestDelete();
          }}
          className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          aria-label={t("swim.editor.deleteRest")}
          title={t("common.delete")}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  const strokeCode = lap.swim_stroke ?? null;
  const color = swimStrokeColor(strokeCode);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "transition-colors",
        isSelected && "bg-accent/30",
        lapAppendIndicator && "border-l-2 border-primary bg-primary/5",
      )}
    >
      <div
        className={cn(
          "flex w-full items-center gap-2 p-2 text-left transition-colors",
          isSelected ? "bg-accent/40" : "hover:bg-muted/30",
        )}
      >
        <button
          {...attributes}
          {...listeners}
          className="cursor-grab rounded p-1 text-muted-foreground/60 hover:text-muted-foreground active:cursor-grabbing"
          aria-label={t("common.dragToReorder")}
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <button
          onClick={onToggleExpand}
          className="rounded p-1 text-muted-foreground hover:bg-accent"
          aria-label={isExpanded ? t("common.collapse") : t("common.expand")}
        >
          {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>
        <button
          onClick={onSelect}
          className="flex flex-1 items-center gap-3 min-w-0 text-left"
        >
          <Circle
            number={String(activeCount ?? "")}
            subLabel={swimStrokeShort(strokeCode)}
            color={color}
            size="lg"
          />
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold">{fmtDistance(lap.total_distance)}</div>
            <div className="text-xs text-muted-foreground">
              {fmtTime(lap.total_elapsed_time, true)} · {lapLengths.length} {t("swim.editor.lengths")} ·{" "}
              {swimStrokeName(t, strokeCode)}
            </div>
          </div>
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onRequestDelete();
          }}
          className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          aria-label={t("swim.editor.deleteLap")}
          title={t("swim.editor.deleteLap")}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      {isExpanded && (
        <SortableContext
          items={lapLengths.map((_, j) => `lap-${lapIdx}-len-${j}`)}
          strategy={verticalListSortingStrategy}
        >
          <div
            className={cn(
              "transition-colors",
              isOver && !isDragging && "bg-primary/5",
            )}
          >
            {lapLengths.length === 0 ? (
              <div className="border-t border-dashed border-border/40 py-2 pl-10 text-[11px] text-muted-foreground">
                {t("swim.editor.dropHere")}
              </div>
            ) : (
              lapLengths.map((len, j) => (
                <SortableLength
                  key={j}
                  id={`lap-${lapIdx}-len-${j}`}
                  len={len}
                  lap={lap}
                  displayIdx={j}
                  hasNext={j < lapLengths.length - 1}
                  onEdit={() => onRequestEditLength(j)}
                  onDelete={() => onRequestDeleteLength(j)}
                  onSplit={() => onRequestSplitLength(j)}
                  onMergeNext={() => onRequestMergeLengthWithNext(j)}
                />
              ))
            )}
            <div className="border-t border-dashed border-border/40 py-1.5 pl-8 pr-3">
              <button
                onClick={onRequestAddLength}
                className="flex items-center gap-1 text-xs text-primary hover:underline"
              >
                <Plus className="h-3 w-3" />
                {t("swim.editor.addLength")}
              </button>
            </div>
          </div>
        </SortableContext>
      )}
    </div>
  );
}

function SortableLength({
  id,
  len,
  lap,
  displayIdx,
  hasNext,
  onEdit,
  onDelete,
  onSplit,
  onMergeNext,
}: {
  id: string;
  len: Length;
  lap: Lap;
  displayIdx: number;
  hasNext: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onSplit: () => void;
  onMergeNext: () => void;
}) {
  const tt = useT();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging, isOver, active } =
    useSortable({ id });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : undefined,
    opacity: isDragging ? 0.7 : 1,
  };
  const showDropIndicator = isOver && active != null && String(active.id) !== id;

  const rest = len.length_type === 0;
  const tm = len.total_timer_time ?? len.total_elapsed_time;
  const strokes = len.total_strokes;

  if (rest) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className={cn(
          "relative flex items-center gap-2 pl-8 py-1 text-xs text-muted-foreground border-t border-border/40",
          showDropIndicator && "before:absolute before:inset-x-0 before:-top-px before:h-0.5 before:bg-primary before:shadow-[0_0_8px_hsl(var(--primary))]",
        )}
      >
        <button
          {...attributes}
          {...listeners}
          className="cursor-grab rounded p-0.5 text-muted-foreground/40 hover:text-muted-foreground active:cursor-grabbing"
          aria-label={tt("swim.editor.dragLength")}
        >
          <GripVertical className="h-3 w-3" />
        </button>
        <Circle number="" subLabel="R" color="#94a3b8" size="sm" />
        <span className="flex-1 italic">{tt("swim.editor.restInLap")}</span>
        <span className="w-20 text-right tabular-nums">{fmtTime(tm, true)}</span>
        <button
          onClick={onSplit}
          className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          aria-label={tt("common.split")}
          title={tt("common.split")}
        >
          <GitFork className="h-3 w-3" />
        </button>
        <button
          onClick={onMergeNext}
          disabled={!hasNext}
          className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent"
          aria-label={tt("common.merge")}
          title={tt("common.merge")}
        >
          <Merge className="h-3 w-3" />
        </button>
        <button
          onClick={onEdit}
          className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          aria-label={tt("common.edit")}
          title={tt("common.edit")}
        >
          <Pencil className="h-3 w-3" />
        </button>
        <button
          onClick={onDelete}
          className="rounded p-0.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          aria-label={tt("common.delete")}
          title={tt("common.delete")}
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>
    );
  }

  const lc = swimStrokeColor(len.swim_stroke);
  const poolLen =
    lap.total_distance != null && lap.num_lengths
      ? Math.round(lap.total_distance / lap.num_lengths)
      : null;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "relative flex items-center gap-2 pl-8 py-1 text-sm border-t border-border/40",
        showDropIndicator && "before:absolute before:inset-x-0 before:-top-px before:h-0.5 before:bg-primary before:shadow-[0_0_8px_hsl(var(--primary))]",
      )}
    >
      <button
        {...attributes}
        {...listeners}
        className="cursor-grab rounded p-0.5 text-muted-foreground/40 hover:text-muted-foreground active:cursor-grabbing"
        aria-label={tt("swim.editor.dragLength")}
      >
        <GripVertical className="h-3 w-3" />
      </button>
      <span className="w-6 text-right text-[10px] text-muted-foreground tabular-nums">
        {displayIdx + 1}
      </span>
      <Circle number="" subLabel={swimStrokeShort(len.swim_stroke)} color={lc} size="sm" />
      <div className="flex-1 min-w-0">
        <div className="text-xs">
          {poolLen != null ? `${poolLen} m` : "—"}
          {strokes != null && (
            <span className="ml-2 text-muted-foreground">· {strokes} {tt("swim.editor.strokes")}</span>
          )}
        </div>
      </div>
      <span className="w-20 text-right text-xs tabular-nums">{fmtTime(tm, true)}</span>
      <button
        onClick={onSplit}
        className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
        aria-label={tt("common.split")}
        title={tt("common.split")}
      >
        <GitFork className="h-3 w-3" />
      </button>
      <button
        onClick={onMergeNext}
        disabled={!hasNext}
        className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent"
        aria-label={tt("common.merge")}
        title={tt("common.merge")}
      >
        <Merge className="h-3 w-3" />
      </button>
      <button
        onClick={onEdit}
        className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
        aria-label={tt("common.edit")}
        title={tt("common.edit")}
      >
        <Pencil className="h-3 w-3" />
      </button>
      <button
        onClick={onDelete}
        className="rounded p-0.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        aria-label={tt("common.delete")}
        title={tt("common.delete")}
      >
        <Trash2 className="h-3 w-3" />
      </button>
    </div>
  );
}

function Circle({
  number,
  subLabel,
  color,
  size,
}: {
  number: string;
  subLabel: string;
  color: string;
  size: "sm" | "md" | "lg";
}) {
  const cls = size === "lg" ? "h-10 w-10 text-sm" : size === "sm" ? "h-7 w-7 text-[10px]" : "h-8 w-8 text-xs";
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white",
        cls,
      )}
      style={{ background: color }}
    >
      {number}
      {subLabel && (
        <span
          className={cn(
            "absolute left-1/2 -translate-x-1/2 rounded-sm bg-background px-1 text-[9px] font-bold shadow-sm",
            size === "lg" ? "-bottom-1" : "-bottom-0.5",
          )}
          style={{ color }}
        >
          {subLabel}
        </span>
      )}
    </span>
  );
}

function SplitForm({
  maxLengths,
  onConfirm,
  onCancel,
}: {
  maxLengths: number;
  onConfirm: (splitAt: number) => void;
  onCancel: () => void;
}) {
  const [at, setAt] = useState(Math.floor(maxLengths / 2));
  return (
    <>
      <p className="text-sm text-muted-foreground">
        Split after length number (the lap contains {maxLengths}):
      </p>
      <Input
        type="number"
        min={1}
        max={maxLengths - 1}
        value={at}
        onChange={(e) => setAt(Math.max(1, Math.min(maxLengths - 1, Number(e.target.value))))}
      />
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>Cancel</Button>
        <Button onClick={() => onConfirm(at)}>Confirm split</Button>
      </DialogFooter>
    </>
  );
}

function AdjTimeForm({
  defaultSeconds,
  onConfirm,
  onCancel,
}: {
  defaultSeconds: number;
  onConfirm: (sec: number) => void;
  onCancel: () => void;
}) {
  const [m, setM] = useState(Math.floor(defaultSeconds / 60));
  const [s, setS] = useState(Math.floor(defaultSeconds % 60));
  const [ms, setMs] = useState(Math.round((defaultSeconds - Math.floor(defaultSeconds)) * 100));
  return (
    <>
      <p className="text-sm text-muted-foreground">
        New lap time (min : sec . cent):
      </p>
      <div className="grid grid-cols-3 gap-2">
        <div>
          <Label className="text-xs">Min</Label>
          <Input type="number" min={0} value={m} onChange={(e) => setM(Number(e.target.value))} />
        </div>
        <div>
          <Label className="text-xs">Sec</Label>
          <Input type="number" min={0} max={59} value={s} onChange={(e) => setS(Number(e.target.value))} />
        </div>
        <div>
          <Label className="text-xs">Cent.</Label>
          <Input type="number" min={0} max={99} value={ms} onChange={(e) => setMs(Number(e.target.value))} />
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>Cancel</Button>
        <Button onClick={() => onConfirm(m * 60 + s + ms / 100)}>Confirm</Button>
      </DialogFooter>
    </>
  );
}

function TimeFields({
  defaultSeconds,
  onChange,
}: {
  defaultSeconds: number;
  onChange: (seconds: number) => void;
}) {
  const [min, setMin] = useState(Math.floor(defaultSeconds / 60));
  const [sec, setSec] = useState(Math.floor(defaultSeconds % 60));
  const [cent, setCent] = useState(Math.round((defaultSeconds - Math.floor(defaultSeconds)) * 100));

  function update(nextMin: number, nextSec: number, nextCent: number) {
    setMin(nextMin);
    setSec(nextSec);
    setCent(nextCent);
    onChange(nextMin * 60 + nextSec + nextCent / 100);
  }

  return (
    <div className="grid grid-cols-3 gap-2">
      <div>
        <Label className="text-xs">Min</Label>
        <Input
          type="number"
          min={0}
          value={min}
          onChange={(e) => update(Math.max(0, Number(e.target.value)), sec, cent)}
        />
      </div>
      <div>
        <Label className="text-xs">Sec</Label>
        <Input
          type="number"
          min={0}
          max={59}
          value={sec}
          onChange={(e) =>
            update(min, Math.max(0, Math.min(59, Number(e.target.value))), cent)
          }
        />
      </div>
      <div>
        <Label className="text-xs">Cent.</Label>
        <Input
          type="number"
          min={0}
          max={99}
          value={cent}
          onChange={(e) =>
            update(min, sec, Math.max(0, Math.min(99, Number(e.target.value))))
          }
        />
      </div>
    </div>
  );
}

function LapForm({
  poolLength,
  onConfirm,
  onCancel,
}: {
  poolLength: number | null;
  onConfirm: (v: LapFormValues) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const [stroke, setStroke] = useState<number>(0);
  const [distance, setDistance] = useState<number>(poolLength ?? 100);
  const [time, setTime] = useState<number>(0);

  const numLens =
    poolLength && poolLength > 0 ? Math.max(1, Math.round(distance / poolLength)) : 0;

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label className="text-sm">Style</Label>
        <Select value={String(stroke)} onValueChange={(v) => setStroke(Number(v))}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[0, 1, 2, 3, 4, 5, 6].map((s) => (
              <SelectItem key={s} value={String(s)}>
                {swimStrokeName(t, s)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label className="text-sm">Distance (m)</Label>
        <Input
          type="number"
          min={0}
          step={poolLength ?? 5}
          value={distance}
          onChange={(e) => setDistance(Math.max(0, Number(e.target.value)))}
        />
        {poolLength && poolLength > 0 && (
          <p className="text-[11px] text-muted-foreground">
            {poolLength}m pool · {numLens} lengths will be created in the lap.
          </p>
        )}
      </div>
      <div className="space-y-1.5">
        <Label className="text-sm">Total duration</Label>
        <TimeFields defaultSeconds={0} onChange={setTime} />
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          onClick={() =>
            onConfirm({
              swim_stroke: stroke,
              total_distance: distance,
              total_elapsed_time: time,
            })
          }
        >
          Create lap
        </Button>
      </DialogFooter>
    </div>
  );
}

function LengthForm({
  initial,
  poolLength,
  onConfirm,
  onCancel,
}: {
  initial: LengthFormValues;
  poolLength: number | null;
  onConfirm: (v: LengthFormValues) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const [stroke, setStroke] = useState<number>(initial.swim_stroke);
  const [lengthType, setLengthType] = useState<number>(initial.length_type);
  const [time, setTime] = useState<number>(initial.total_timer_time);
  const [strokesStr, setStrokesStr] = useState<string>(
    initial.total_strokes != null ? String(initial.total_strokes) : "",
  );

  const isActive = lengthType !== 0;

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label className="text-sm">Type</Label>
        <Select value={String(lengthType)} onValueChange={(v) => setLengthType(Number(v))}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="1">Active</SelectItem>
            <SelectItem value="0">Rest (idle)</SelectItem>
          </SelectContent>
        </Select>
        {poolLength && isActive && (
          <p className="text-[11px] text-muted-foreground">
            Implied distance: {poolLength}m (from the session).
          </p>
        )}
      </div>
      {isActive && (
        <div className="space-y-1.5">
          <Label className="text-sm">{t("swim.editor.dialog.style")}</Label>
          <Select value={String(stroke)} onValueChange={(v) => setStroke(Number(v))}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[0, 1, 2, 3, 4, 5, 6].map((s) => (
                <SelectItem key={s} value={String(s)}>
                  {swimStrokeName(t, s)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      <div className="space-y-1.5">
        <Label className="text-sm">Duration</Label>
        <TimeFields defaultSeconds={initial.total_timer_time} onChange={setTime} />
      </div>
      {isActive && (
        <div className="space-y-1.5">
          <Label className="text-sm">Strokes (optional)</Label>
          <Input
            type="number"
            min={0}
            value={strokesStr}
            onChange={(e) => setStrokesStr(e.target.value)}
            placeholder="—"
          />
        </div>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          onClick={() =>
            onConfirm({
              swim_stroke: stroke,
              length_type: lengthType,
              total_timer_time: time,
              total_strokes:
                isActive && strokesStr.trim() !== "" ? Math.max(0, Number(strokesStr)) : null,
            })
          }
        >
          Confirm
        </Button>
      </DialogFooter>
    </div>
  );
}

