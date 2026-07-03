import { Droplet, LineChart, Sparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import type { FitRecord } from "../types/fit";
import type { RecordOverrides } from "./RecordsEditor";

type Series = "heart_rate" | "power" | "cadence" | "speed" | "altitude" | "temperature";

const SERIES_OPTS: { key: Series; label: string }[] = [
  { key: "heart_rate", label: "Heart rate" },
  { key: "power", label: "Power" },
  { key: "cadence", label: "Cadence" },
  { key: "speed", label: "Speed" },
  { key: "altitude", label: "Altitude" },
  { key: "temperature", label: "Temperature" },
];

interface Props {
  baseRecords: FitRecord[];
  overrides: RecordOverrides;
  onChangeOverrides: (next: RecordOverrides) => void;
}

function effective(baseRecords: FitRecord[], overrides: RecordOverrides, i: number): FitRecord {
  return { ...baseRecords[i], ...overrides.get(i) };
}

function applyOverrideBatch(
  prev: RecordOverrides,
  updates: Map<number, Partial<FitRecord>>,
): RecordOverrides {
  const next = new Map(prev);
  for (const [i, patch] of updates) {
    const existing = next.get(i) ?? {};
    next.set(i, { ...existing, ...patch });
  }
  return next;
}

export function RecordsOpsBar({ baseRecords, overrides, onChangeOverrides }: Props) {
  const [fillOpen, setFillOpen] = useState(false);
  const [smoothOpen, setSmoothOpen] = useState(false);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" onClick={() => setFillOpen(true)}>
        <Droplet className="h-4 w-4" />
        Fill gaps
      </Button>
      <Button variant="outline" size="sm" onClick={() => setSmoothOpen(true)}>
        <LineChart className="h-4 w-4" />
        Smooth series
      </Button>

      {fillOpen && (
        <FillDialog
          baseRecords={baseRecords}
          overrides={overrides}
          onChangeOverrides={onChangeOverrides}
          onClose={() => setFillOpen(false)}
        />
      )}
      {smoothOpen && (
        <SmoothDialog
          baseRecords={baseRecords}
          overrides={overrides}
          onChangeOverrides={onChangeOverrides}
          onClose={() => setSmoothOpen(false)}
        />
      )}
    </div>
  );
}

function FillDialog({
  baseRecords,
  overrides,
  onChangeOverrides,
  onClose,
}: {
  baseRecords: FitRecord[];
  overrides: RecordOverrides;
  onChangeOverrides: (n: RecordOverrides) => void;
  onClose: () => void;
}) {
  const [series, setSeries] = useState<Series>("heart_rate");
  const [fillZero, setFillZero] = useState(true);

  function run() {
    // Find runs of bad values (null or 0 when fillZero) bounded by good values, linearly interpolate.
    const N = baseRecords.length;
    const eff = (i: number) => effective(baseRecords, overrides, i)[series] as number | null | undefined;
    const isBad = (v: number | null | undefined) =>
      v == null || v === undefined || (fillZero && v === 0);

    const updates = new Map<number, Partial<FitRecord>>();
    let i = 0;
    while (i < N) {
      if (!isBad(eff(i))) {
        i++;
        continue;
      }
      let j = i;
      while (j < N && isBad(eff(j))) j++;
      const prevGoodIdx = i - 1;
      const nextGoodIdx = j;
      if (prevGoodIdx >= 0 && nextGoodIdx < N) {
        const a = eff(prevGoodIdx) as number;
        const b = eff(nextGoodIdx) as number;
        const span = nextGoodIdx - prevGoodIdx;
        for (let k = i; k < j; k++) {
          const t = (k - prevGoodIdx) / span;
          const v = Math.round(a + (b - a) * t);
          updates.set(k, { [series]: v });
        }
      } else if (prevGoodIdx >= 0) {
        const a = eff(prevGoodIdx) as number;
        for (let k = i; k < j; k++) updates.set(k, { [series]: a });
      } else if (nextGoodIdx < N) {
        const b = eff(nextGoodIdx) as number;
        for (let k = i; k < j; k++) updates.set(k, { [series]: b });
      }
      i = j;
    }

    if (updates.size === 0) {
      toast.info("No gaps to fill", { description: `${SERIES_OPTS.find((o) => o.key === series)!.label} is already complete.` });
    } else {
      onChangeOverrides(applyOverrideBatch(overrides, updates));
      toast.success(`${updates.size} values interpolated`, {
        description: `Series: ${SERIES_OPTS.find((o) => o.key === series)!.label}`,
      });
    }
    onClose();
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Fill gaps by interpolation</DialogTitle>
          <DialogDescription>
            Finds null values (or zero, if selected) bounded by valid values and interpolates them
            linearly.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label className="text-sm">Series</Label>
            <Select value={series} onValueChange={(v) => setSeries(v as Series)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SERIES_OPTS.map((o) => (
                  <SelectItem key={o.key} value={o.key}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={fillZero}
              onChange={(e) => setFillZero(e.target.checked)}
            />
            Treat zero as a gap too (useful for HR dropping to 0)
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={run}>
            <Sparkles className="h-4 w-4" />
            Interpolate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SmoothDialog({
  baseRecords,
  overrides,
  onChangeOverrides,
  onClose,
}: {
  baseRecords: FitRecord[];
  overrides: RecordOverrides;
  onChangeOverrides: (n: RecordOverrides) => void;
  onClose: () => void;
}) {
  const [series, setSeries] = useState<Series>("heart_rate");
  const [window, setWindow] = useState<number>(5);

  function run() {
    const N = baseRecords.length;
    const eff = (i: number) => effective(baseRecords, overrides, i)[series] as number | null | undefined;
    const half = Math.max(1, Math.floor(window / 2));
    const updates = new Map<number, Partial<FitRecord>>();
    for (let i = 0; i < N; i++) {
      const v = eff(i);
      if (v == null) continue;
      let sum = 0;
      let cnt = 0;
      for (let k = i - half; k <= i + half; k++) {
        if (k < 0 || k >= N) continue;
        const w = eff(k);
        if (w == null) continue;
        sum += w;
        cnt++;
      }
      if (cnt > 0) {
        const avg = Math.round((sum / cnt) * 100) / 100;
        const rounded = series === "speed" || series === "altitude" || series === "temperature"
          ? avg
          : Math.round(avg);
        if (rounded !== v) updates.set(i, { [series]: rounded });
      }
    }
    if (updates.size === 0) {
      toast.info("No changes", { description: "The series is already stable for the chosen window." });
    } else {
      onChangeOverrides(applyOverrideBatch(overrides, updates));
      toast.success(`${updates.size} values smoothed`, {
        description: `Window ${window} records`,
      });
    }
    onClose();
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Smooth series (moving average)</DialogTitle>
          <DialogDescription>
            Applies a moving average to the series to dampen spikes/noise. The average is computed
            over non-null neighbors in the window centered on the record.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label className="text-sm">Series</Label>
            <Select value={series} onValueChange={(v) => setSeries(v as Series)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SERIES_OPTS.map((o) => (
                  <SelectItem key={o.key} value={o.key}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-sm">Window (record count, odd recommended)</Label>
            <Input
              type="number"
              min={3}
              max={99}
              value={window}
              onChange={(e) => setWindow(Math.max(3, Math.min(99, Number(e.target.value))))}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={run}>
            <Sparkles className="h-4 w-4" />
            Apply smooth
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
