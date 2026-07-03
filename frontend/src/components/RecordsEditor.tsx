import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ClipboardCopy,
  ClipboardPaste,
  Eraser,
  GitFork,
  Merge,
  MoreVertical,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { cn } from "../lib/utils";
import type { FitRecord } from "../types/fit";

export type RecordOverrides = Map<number, Partial<FitRecord>>;
export type InsertionEntry = { afterOrigIndex: number; record: FitRecord };

type EditableKey =
  | "heart_rate"
  | "cadence"
  | "speed"
  | "power"
  | "altitude"
  | "temperature"
  | "grade";

const EDITABLE: { key: EditableKey; label: string; decimals: number; step: number }[] = [
  { key: "heart_rate", label: "HR", decimals: 0, step: 1 },
  { key: "cadence", label: "Cad", decimals: 0, step: 1 },
  { key: "speed", label: "Spd m/s", decimals: 2, step: 0.1 },
  { key: "power", label: "W", decimals: 0, step: 1 },
  { key: "altitude", label: "Alt m", decimals: 1, step: 0.5 },
  { key: "temperature", label: "°C", decimals: 0, step: 1 },
  { key: "grade", label: "Grade %", decimals: 1, step: 0.1 },
];

type ClipboardEntry = Partial<Pick<FitRecord, EditableKey>>;

type Row =
  | { kind: "orig"; origIndex: number; record: FitRecord }
  | { kind: "inserted"; insertionIndex: number; afterOrigIndex: number; record: FitRecord };

interface Props {
  baseRecords: FitRecord[];
  overrides: RecordOverrides;
  deleted: Set<number>;
  insertions: InsertionEntry[];
  mergedPartners: Set<number>;
  onChangeOverrides: (next: RecordOverrides) => void;
  onChangeDeleted: (next: Set<number>) => void;
  onChangeInsertions: (next: InsertionEntry[]) => void;
  onSplit: (origIndex: number) => void;
  onMergeNext: (origIndex: number) => void;
}

export function RecordsEditor({
  baseRecords,
  overrides,
  deleted,
  insertions,
  mergedPartners,
  onChangeOverrides,
  onChangeDeleted,
  onChangeInsertions,
  onSplit,
  onMergeNext,
}: Props) {
  const firstTs = baseRecords[0]?.timestamp ?? null;
  const totalMinutes = useMemo(() => {
    if (firstTs == null) return 0;
    const last = baseRecords[baseRecords.length - 1]?.timestamp;
    return last != null ? (last - firstTs) / 60000 : 0;
  }, [baseRecords, firstTs]);

  const [fromMin, setFromMin] = useState<string>("");
  const [toMin, setToMin] = useState<string>("");
  const [onlyAnomalies, setOnlyAnomalies] = useState(false);
  const [pageSize, setPageSize] = useState<number>(50);
  const [page, setPage] = useState<number>(0);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [anchorIdx, setAnchorIdx] = useState<number | null>(null);
  const [clipboard, setClipboard] = useState<ClipboardEntry[] | null>(null);

  const filtered = useMemo<Row[]>(() => {
    const from = fromMin === "" ? 0 : Number(fromMin);
    const to = toMin === "" ? Infinity : Number(toMin);
    const startMs = firstTs != null ? firstTs + from * 60000 : 0;
    const endMs = firstTs != null ? firstTs + to * 60000 : Number.MAX_SAFE_INTEGER;
    const rows: Row[] = [];
    const byAfter = new Map<number, { ins: InsertionEntry; idx: number }[]>();
    insertions.forEach((ins, i) => {
      const arr = byAfter.get(ins.afterOrigIndex) ?? [];
      arr.push({ ins, idx: i });
      byAfter.set(ins.afterOrigIndex, arr);
    });
    for (let i = 0; i < baseRecords.length; i++) {
      const r = baseRecords[i];
      if (mergedPartners.has(i)) continue;
      const effective = { ...r, ...overrides.get(i) };
      const include =
        r.timestamp == null ||
        (r.timestamp >= startMs && r.timestamp <= endMs);
      if (include) {
        if (onlyAnomalies) {
          const movingNoHR = effective.heart_rate === 0 && (effective.speed ?? 0) > 1;
          const missingKey =
            effective.heart_rate == null &&
            effective.power == null &&
            effective.cadence == null;
          if (movingNoHR || missingKey) rows.push({ kind: "orig", origIndex: i, record: effective });
        } else {
          rows.push({ kind: "orig", origIndex: i, record: effective });
        }
      }
      const ins = byAfter.get(i);
      if (ins) {
        for (const { ins: entry, idx } of ins) {
          if (
            entry.record.timestamp == null ||
            (entry.record.timestamp >= startMs && entry.record.timestamp <= endMs)
          ) {
            if (!onlyAnomalies) {
              rows.push({
                kind: "inserted",
                insertionIndex: idx,
                afterOrigIndex: i,
                record: entry.record,
              });
            }
          }
        }
      }
    }
    return rows;
  }, [
    baseRecords,
    overrides,
    fromMin,
    toMin,
    onlyAnomalies,
    firstTs,
    insertions,
    mergedPartners,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages - 1);
  const slice = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize);

  function setField(origIndex: number, key: EditableKey, value: number | null) {
    const next = new Map(overrides);
    const existing = next.get(origIndex) ?? {};
    next.set(origIndex, { ...existing, [key]: value });
    onChangeOverrides(next);
  }

  function setInsertedField(insertionIndex: number, key: EditableKey, value: number | null) {
    const next = insertions.slice();
    const e = next[insertionIndex];
    if (!e) return;
    next[insertionIndex] = {
      ...e,
      record: { ...e.record, [key]: value },
    };
    onChangeInsertions(next);
  }

  function resetOverride(origIndex: number) {
    const next = new Map(overrides);
    next.delete(origIndex);
    onChangeOverrides(next);
  }

  function toggleDeleted(origIndex: number) {
    const next = new Set(deleted);
    if (next.has(origIndex)) next.delete(origIndex);
    else next.add(origIndex);
    onChangeDeleted(next);
  }

  function removeInsertion(insertionIndex: number) {
    onChangeInsertions(insertions.filter((_, i) => i !== insertionIndex));
  }

  function bulkClearField(key: EditableKey) {
    const next = new Map(overrides);
    for (const row of filtered) {
      if (row.kind !== "orig") continue;
      const existing = next.get(row.origIndex) ?? {};
      next.set(row.origIndex, { ...existing, [key]: null });
    }
    onChangeOverrides(next);
  }

  function toggleRowSelection(origIndex: number, shiftKey: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (shiftKey && anchorIdx != null) {
        const lo = Math.min(anchorIdx, origIndex);
        const hi = Math.max(anchorIdx, origIndex);
        for (let i = lo; i <= hi; i++) next.add(i);
      } else {
        if (next.has(origIndex)) next.delete(origIndex);
        else next.add(origIndex);
      }
      return next;
    });
    setAnchorIdx(origIndex);
  }

  function clearSelection() {
    setSelected(new Set());
    setAnchorIdx(null);
  }

  function copySelection() {
    if (!selected.size) return;
    const indices = [...selected].sort((a, b) => a - b);
    const entries: ClipboardEntry[] = indices.map((i) => {
      const base = baseRecords[i];
      const ov = overrides.get(i) ?? {};
      const merged = { ...base, ...ov };
      const e: ClipboardEntry = {};
      for (const col of EDITABLE) {
        const v = merged[col.key] as number | null | undefined;
        if (v !== undefined) e[col.key] = v;
      }
      return e;
    });
    setClipboard(entries);
  }

  function pasteAt(origIndex: number) {
    if (!clipboard || !clipboard.length) return;
    const next = new Map(overrides);
    for (let i = 0; i < clipboard.length; i++) {
      const target = origIndex + i;
      if (target >= baseRecords.length) break;
      const existing = next.get(target) ?? {};
      next.set(target, { ...existing, ...clipboard[i] });
    }
    onChangeOverrides(next);
  }

  function deleteSelection() {
    if (!selected.size) return;
    const next = new Set(deleted);
    for (const i of selected) next.add(i);
    onChangeDeleted(next);
    clearSelection();
  }

  const overrideCount = overrides.size;
  const deletedCount = deleted.size;
  const insertedCount = insertions.length;
  const mergedCount = mergedPartners.size;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-[1fr_1fr_1fr_auto]">
        <div className="space-y-1.5">
          <Label className="text-xs">From (min from start)</Label>
          <Input
            type="number"
            placeholder="0"
            value={fromMin}
            onChange={(e) => {
              setFromMin(e.target.value);
              setPage(0);
            }}
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">To (min from start)</Label>
          <Input
            type="number"
            placeholder={totalMinutes.toFixed(1)}
            value={toMin}
            onChange={(e) => {
              setToMin(e.target.value);
              setPage(0);
            }}
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Rows per page</Label>
          <Select
            value={String(pageSize)}
            onValueChange={(v) => {
              setPageSize(Number(v));
              setPage(0);
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[25, 50, 100, 250].map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {n}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-end">
          <Button
            variant={onlyAnomalies ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setOnlyAnomalies((v) => !v);
              setPage(0);
            }}
          >
            {onlyAnomalies ? "Anomalies only ✓" : "Anomalies only"}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span>
          {filtered.length.toLocaleString()} visible of{" "}
          {baseRecords.length.toLocaleString()}
        </span>
        {overrideCount > 0 && <Badge variant="warning">{overrideCount} edited</Badge>}
        {deletedCount > 0 && <Badge variant="destructive">{deletedCount} deleted</Badge>}
        {insertedCount > 0 && <Badge variant="success">{insertedCount} inserted</Badge>}
        {mergedCount > 0 && <Badge variant="outline">{mergedCount} merged</Badge>}
      </div>

      {(selected.size > 0 || clipboard) && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-md border bg-background/95 p-2 shadow-sm backdrop-blur">
          {selected.size > 0 && (
            <>
              <Badge variant="secondary" className="px-2 py-0.5">
                {selected.size} selected
              </Badge>
              <Button size="sm" variant="outline" onClick={copySelection}>
                <ClipboardCopy className="h-4 w-4" />
                Copy
              </Button>
              <Button size="sm" variant="outline" onClick={deleteSelection} className="text-destructive hover:text-destructive">
                <Trash2 className="h-4 w-4" />
                Delete
              </Button>
              <Button size="sm" variant="ghost" onClick={clearSelection}>
                <X className="h-4 w-4" />
                Deselect
              </Button>
            </>
          )}
          {clipboard && (
            <>
              <Badge variant="outline" className="ml-auto px-2 py-0.5">
                <ClipboardCopy className="mr-1 h-3 w-3" />
                {clipboard.length} in clipboard
              </Badge>
              <Button size="sm" variant="ghost" onClick={() => setClipboard(null)}>
                <X className="h-4 w-4" />
                Clear clipboard
              </Button>
            </>
          )}
          {selected.size > 0 && !clipboard && (
            <span className="ml-auto text-xs text-muted-foreground">
              Use Shift+click to extend the selection
            </span>
          )}
          {clipboard && (
            <span className="w-full text-xs text-muted-foreground">
              Click <ClipboardPaste className="inline h-3 w-3" /> on a row to overwrite fields starting from there.
            </span>
          )}
        </div>
      )}

      <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-2 py-2 text-left font-medium w-8"></th>
              <th className="px-2 py-2 text-left font-medium w-12">#</th>
              <th className="px-2 py-2 text-left font-medium">t (mm:ss)</th>
              {EDITABLE.map((c) => (
                <th key={c.key} className="px-2 py-2 text-right font-medium">
                  <div className="flex items-center justify-end gap-1">
                    <span>{c.label}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-5 w-5"
                      title={`Clear in ${filtered.length} records`}
                      onClick={() => bulkClearField(c.key)}
                    >
                      <Eraser className="h-3 w-3" />
                    </Button>
                  </div>
                </th>
              ))}
              <th className="px-2 py-2 text-right font-medium w-20">Actions</th>
            </tr>
          </thead>
          <tbody>
            {slice.length === 0 ? (
              <tr>
                <td colSpan={EDITABLE.length + 4} className="px-4 py-8 text-center text-muted-foreground">
                  No record matches the filter
                </td>
              </tr>
            ) : (
              slice.map((row) => {
                if (row.kind === "inserted") {
                  const r = row.record;
                  const ts = r.timestamp;
                  const tLabel =
                    ts != null && firstTs != null
                      ? fmtMs((ts - firstTs) / 1000)
                      : "+";
                  return (
                    <tr
                      key={`ins-${row.insertionIndex}`}
                      className="border-t bg-emerald-500/5"
                    >
                      <td className="px-2 py-1"></td>
                      <td className="px-2 py-1 text-xs text-emerald-500 tabular-nums">
                        +{row.insertionIndex}
                      </td>
                      <td className="px-2 py-1 tabular-nums">{tLabel}</td>
                      {EDITABLE.map((col) => (
                        <EditableCell
                          key={col.key}
                          value={r[col.key] as number | null | undefined}
                          decimals={col.decimals}
                          step={col.step}
                          onCommit={(v) => setInsertedField(row.insertionIndex, col.key, v)}
                        />
                      ))}
                      <td className="px-2 py-1 text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive"
                          title="Remove inserted record"
                          onClick={() => removeInsertion(row.insertionIndex)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  );
                }
                const { origIndex, record } = row;
                const isDeleted = deleted.has(origIndex);
                const isEdited = overrides.has(origIndex);
                const isSelected = selected.has(origIndex);
                const ts = record.timestamp;
                const tLabel =
                  ts != null && firstTs != null ? fmtMs((ts - firstTs) / 1000) : "—";
                return (
                  <tr
                    key={origIndex}
                    className={cn(
                      "border-t transition-colors",
                      isDeleted && "line-through opacity-50 bg-destructive/5",
                      !isDeleted && isEdited && "bg-amber-500/5",
                      isSelected && !isDeleted && "bg-primary/10",
                    )}
                  >
                    <td className="px-2 py-1 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleRowSelection(origIndex, e.shiftKey);
                        }}
                        className="h-4 w-4 cursor-pointer rounded border-input accent-primary"
                        aria-label={`Select record ${origIndex}`}
                      />
                    </td>
                    <td className="px-2 py-1 text-xs text-muted-foreground tabular-nums">
                      {origIndex}
                    </td>
                    <td className="px-2 py-1 tabular-nums">{tLabel}</td>
                    {EDITABLE.map((col) => {
                      const v = record[col.key] as number | null | undefined;
                      return (
                        <EditableCell
                          key={col.key}
                          value={v}
                          decimals={col.decimals}
                          step={col.step}
                          disabled={isDeleted}
                          onCommit={(val) => setField(origIndex, col.key, val)}
                        />
                      );
                    })}
                    <td className="px-2 py-1 text-right">
                      <div className="flex justify-end gap-1">
                        {clipboard && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-primary"
                            title={`Paste ${clipboard.length} records starting here`}
                            onClick={() => pasteAt(origIndex)}
                          >
                            <ClipboardPaste className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-7 w-7">
                              <MoreVertical className="h-3.5 w-3.5" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              disabled={origIndex >= baseRecords.length - 1}
                              onClick={() => onSplit(origIndex)}
                            >
                              <GitFork />
                              Split with next
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              disabled={origIndex >= baseRecords.length - 1}
                              onClick={() => onMergeNext(origIndex)}
                            >
                              <Merge />
                              Merge with next
                            </DropdownMenuItem>
                            {isEdited && (
                              <DropdownMenuItem onClick={() => resetOverride(origIndex)}>
                                <RotateCcw />
                                Undo edits
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem
                              onClick={() => toggleDeleted(origIndex)}
                              className={isDeleted ? "" : "text-destructive focus:text-destructive"}
                            >
                              {isDeleted ? (
                                <>
                                  <RotateCcw />
                                  Restore
                                </>
                              ) : (
                                <>
                                  <Trash2 />
                                  Delete
                                </>
                              )}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">
          Page {currentPage + 1} / {totalPages}
        </span>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            disabled={currentPage === 0}
            onClick={() => setPage(0)}
            aria-label="First page"
          >
            <ChevronsLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            disabled={currentPage === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            disabled={currentPage >= totalPages - 1}
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            disabled={currentPage >= totalPages - 1}
            onClick={() => setPage(totalPages - 1)}
            aria-label="Last page"
          >
            <ChevronsRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

function EditableCell({
  value,
  decimals,
  step,
  disabled,
  onCommit,
}: {
  value: number | null | undefined;
  decimals: number;
  step: number;
  disabled?: boolean;
  onCommit: (v: number | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string>("");

  function startEdit() {
    if (disabled) return;
    setDraft(value == null ? "" : String(value));
    setEditing(true);
  }

  function commit() {
    if (draft.trim() === "") {
      onCommit(null);
    } else {
      const n = Number(draft);
      if (!Number.isNaN(n)) onCommit(n);
    }
    setEditing(false);
  }

  if (editing) {
    return (
      <td className="px-1 py-0.5 text-right">
        <input
          autoFocus
          type="number"
          step={step}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            else if (e.key === "Escape") setEditing(false);
          }}
          className="w-20 rounded border border-input bg-background px-1.5 py-0.5 text-right text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </td>
    );
  }

  return (
    <td
      onClick={startEdit}
      className={cn(
        "px-2 py-1 text-right tabular-nums transition-colors",
        !disabled && "cursor-pointer hover:bg-muted",
      )}
    >
      {value == null ? (
        <span className="italic text-muted-foreground">—</span>
      ) : (
        value.toFixed(decimals)
      )}
    </td>
  );
}

function fmtMs(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}
