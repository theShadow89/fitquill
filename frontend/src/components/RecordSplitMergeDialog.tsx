import { useEffect, useState } from "react";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import type { FitRecord } from "../types/fit";

const FIELDS: { key: keyof FitRecord; label: string; decimals: number }[] = [
  { key: "timestamp", label: "Timestamp (ms)", decimals: 0 },
  { key: "heart_rate", label: "HR (bpm)", decimals: 0 },
  { key: "cadence", label: "Cadence", decimals: 0 },
  { key: "speed", label: "Speed (m/s)", decimals: 2 },
  { key: "power", label: "Power (W)", decimals: 0 },
  { key: "altitude", label: "Altitude (m)", decimals: 1 },
  { key: "distance", label: "Distance (m)", decimals: 1 },
  { key: "position_lat", label: "Lat (°)", decimals: 6 },
  { key: "position_long", label: "Lon (°)", decimals: 6 },
  { key: "temperature", label: "Temp (°C)", decimals: 0 },
  { key: "grade", label: "Grade (%)", decimals: 1 },
];

function interpolate(a: FitRecord | undefined, b: FitRecord | undefined): FitRecord {
  const out: FitRecord = {};
  for (const { key } of FIELDS) {
    const va = a?.[key] as number | null | undefined;
    const vb = b?.[key] as number | null | undefined;
    if (va == null && vb == null) continue;
    if (va == null) (out as Record<string, number>)[key] = vb as number;
    else if (vb == null) (out as Record<string, number>)[key] = va as number;
    else (out as Record<string, number>)[key] = (va + vb) / 2;
  }
  return out;
}

function average(a: FitRecord, b: FitRecord): FitRecord {
  const out: FitRecord = {};
  for (const { key } of FIELDS) {
    const va = a[key] as number | null | undefined;
    const vb = b[key] as number | null | undefined;
    if (va == null && vb == null) continue;
    if (va == null) (out as Record<string, number>)[key] = vb as number;
    else if (vb == null) (out as Record<string, number>)[key] = va as number;
    else (out as Record<string, number>)[key] = (va + vb) / 2;
  }
  return out;
}

export type SplitMergeMode = "split" | "merge";

interface Props {
  open: boolean;
  mode: SplitMergeMode;
  a: FitRecord;
  b: FitRecord | undefined;
  onCancel: () => void;
  onConfirm: (record: FitRecord) => void;
}

export function RecordSplitMergeDialog({ open, mode, a, b, onCancel, onConfirm }: Props) {
  const [draft, setDraft] = useState<Record<string, string>>({});

  useEffect(() => {
    const initial = mode === "split" ? interpolate(a, b) : b ? average(a, b) : a;
    const next: Record<string, string> = {};
    for (const { key } of FIELDS) {
      const v = (initial as Record<string, number | null | undefined>)[key];
      next[key] = v == null ? "" : String(v);
    }
    setDraft(next);
  }, [open, mode, a, b]);

  function update(key: string, val: string) {
    setDraft((d) => ({ ...d, [key]: val }));
  }

  function suggest(kind: "from_a" | "from_b" | "avg" | "interp") {
    const next: Record<string, string> = {};
    for (const { key } of FIELDS) {
      let v: number | null | undefined;
      if (kind === "from_a") v = a[key] as number | null | undefined;
      else if (kind === "from_b") v = b?.[key] as number | null | undefined;
      else if (kind === "avg" && b) {
        const va = a[key] as number | null | undefined;
        const vb = b[key] as number | null | undefined;
        v = va != null && vb != null ? (va + vb) / 2 : (va ?? vb);
      } else if (kind === "interp") {
        const va = a[key] as number | null | undefined;
        const vb = b?.[key] as number | null | undefined;
        v = va != null && vb != null ? (va + vb) / 2 : (va ?? vb);
      }
      next[key] = v == null ? "" : String(v);
    }
    setDraft(next);
  }

  function confirm() {
    const out: FitRecord = {};
    for (const { key } of FIELDS) {
      const s = draft[key];
      if (s === "" || s == null) continue;
      const n = Number(s);
      if (!Number.isNaN(n)) (out as Record<string, number>)[key] = n;
    }
    onConfirm(out);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "split" ? "Split record" : "Merge records"}
          </DialogTitle>
          <DialogDescription>
            {mode === "split"
              ? "Creates a new record between the two existing ones. Values default to interpolated; edit the ones you want."
              : "Merges two consecutive records into one. Values default to averaged; edit the ones you want."}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2 text-xs">
          <Button variant="outline" size="sm" onClick={() => suggest("from_a")}>
            Use A values
          </Button>
          {b && (
            <>
              <Button variant="outline" size="sm" onClick={() => suggest("from_b")}>
                Use B values
              </Button>
              <Button variant="outline" size="sm" onClick={() => suggest("avg")}>
                {mode === "split" ? "Interpolate" : "Average"}
              </Button>
            </>
          )}
        </div>

        <div className="grid max-h-[50vh] gap-3 overflow-y-auto pr-1 md:grid-cols-3">
          {FIELDS.map(({ key, label, decimals }) => {
            const va = a[key] as number | null | undefined;
            const vb = b?.[key] as number | null | undefined;
            return (
              <div key={key} className="space-y-1">
                <Label className="text-xs">{label}</Label>
                <Input
                  type="number"
                  step={decimals > 0 ? 1 / 10 ** decimals : 1}
                  value={draft[key] ?? ""}
                  onChange={(e) => update(key, e.target.value)}
                />
                <div className="flex justify-between text-[10px] text-muted-foreground tabular-nums">
                  <span>A: {va == null ? "—" : va.toFixed(decimals)}</span>
                  {b && <span>B: {vb == null ? "—" : vb.toFixed(decimals)}</span>}
                </div>
              </div>
            );
          })}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={confirm}>
            {mode === "split" ? "Create record" : "Merge"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
