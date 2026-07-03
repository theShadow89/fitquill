import {
  Activity,
  BarChart,
  Bike,
  Clock,
  Droplets,
  Flame,
  Footprints,
  Gauge,
  HeartPulse,
  Mountain,
  Plus,
  Route,
  Ruler,
  Settings2,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Waves,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { isSwimming, poolLengthUnitSuffix, sportName } from "../lib/fit-enums";
import { useT, type T } from "../lib/i18n";
import type { FitDocument } from "../types/fit";
import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

type StatKey =
  | "sport"
  | "distance"
  | "duration"
  | "pace"
  | "avgHr"
  | "maxHr"
  | "calories"
  | "recordCount"
  | "avgSpeed"
  | "maxSpeed"
  | "poolLength"
  | "numLengths"
  | "totalStrokes"
  | "avgStrokeDistance"
  | "avgSwolf"
  | "ascent"
  | "descent"
  | "avgPower"
  | "maxPower"
  | "normalizedPower"
  | "intensityFactor"
  | "tss"
  | "trainingEffect"
  | "avgCadence";

interface StatDef {
  key: StatKey;
  icon: React.ComponentType<{ className?: string }>;
  labelKey: string;
  compute: (doc: FitDocument, t: T) => string | null;
  accent?: boolean;
}

function fmtDistance(m?: number | null): string {
  return m != null ? `${(m / 1000).toFixed(2)} km` : "—";
}

function fmtDuration(s?: number | null): string {
  if (s == null) return "—";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return h > 0 ? `${h}h ${m}m ${sec}s` : `${m}m ${sec}s`;
}

function fmtPace(speedMs?: number | null): string {
  if (!speedMs || speedMs <= 0) return "—";
  const secPerKm = 1000 / speedMs;
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60);
  return `${m}:${s.toString().padStart(2, "0")}/km`;
}

function fmtSpeed(speedMs?: number | null): string {
  if (!speedMs) return "—";
  return `${(speedMs * 3.6).toFixed(1)} km/h`;
}

function avgSwolf(doc: FitDocument): number | null {
  const lens = doc.lengths ?? [];
  const vals: number[] = [];
  for (const l of lens) {
    if (l.length_type === 0) continue;
    const t = l.total_timer_time ?? l.total_elapsed_time;
    const s = l.total_strokes;
    if (t != null && s != null) vals.push(t + s);
  }
  if (!vals.length) return null;
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
}

const STATS: Record<StatKey, StatDef> = {
  sport: {
    key: "sport",
    icon: Activity,
    labelKey: "summary.stat.sport",
    accent: true,
    compute: (d, t) => sportName(t, d.sessions?.[0]?.sport, d.sport?.sport_name),
  },
  distance: {
    key: "distance",
    icon: Route,
    labelKey: "summary.stat.distance",
    compute: (d) => fmtDistance(d.sessions?.[0]?.total_distance),
  },
  duration: {
    key: "duration",
    icon: Clock,
    labelKey: "summary.stat.duration",
    compute: (d) => fmtDuration(d.sessions?.[0]?.total_elapsed_time),
  },
  pace: {
    key: "pace",
    icon: Gauge,
    labelKey: "summary.stat.pace",
    compute: (d) => fmtPace(d.sessions?.[0]?.avg_speed),
  },
  avgSpeed: {
    key: "avgSpeed",
    icon: Gauge,
    labelKey: "summary.stat.avgSpeed",
    compute: (d) => fmtSpeed(d.sessions?.[0]?.avg_speed),
  },
  maxSpeed: {
    key: "maxSpeed",
    icon: Zap,
    labelKey: "summary.stat.maxSpeed",
    compute: (d) => fmtSpeed(d.sessions?.[0]?.max_speed),
  },
  avgHr: {
    key: "avgHr",
    icon: HeartPulse,
    labelKey: "summary.stat.avgHr",
    compute: (d) => {
      const v = d.sessions?.[0]?.avg_heart_rate;
      return v != null ? `${v} bpm` : "—";
    },
  },
  maxHr: {
    key: "maxHr",
    icon: HeartPulse,
    labelKey: "summary.stat.maxHr",
    compute: (d) => {
      const v = d.sessions?.[0]?.max_heart_rate;
      return v != null ? `${v} bpm` : "—";
    },
  },
  calories: {
    key: "calories",
    icon: Flame,
    labelKey: "summary.stat.calories",
    compute: (d) => {
      const v = d.sessions?.[0]?.total_calories;
      return v != null ? `${v} kcal` : "—";
    },
  },
  recordCount: {
    key: "recordCount",
    icon: BarChart,
    labelKey: "summary.stat.recordCount",
    compute: (d) => `${d.records?.length ?? 0}`,
  },
  poolLength: {
    key: "poolLength",
    icon: Ruler,
    labelKey: "summary.stat.poolLength",
    compute: (d) => {
      const s = d.sessions?.[0];
      const p = s?.pool_length;
      if (p == null) return "—";
      return `${p}${poolLengthUnitSuffix(s?.pool_length_unit)}`;
    },
  },
  numLengths: {
    key: "numLengths",
    icon: Waves,
    labelKey: "summary.stat.numLengths",
    compute: (d) => {
      const lens = d.lengths ?? [];
      const active = lens.filter((l) => l.length_type !== 0).length;
      return active ? String(active) : `${d.sessions?.[0]?.num_active_lengths ?? 0}`;
    },
  },
  totalStrokes: {
    key: "totalStrokes",
    icon: Droplets,
    labelKey: "summary.stat.totalStrokes",
    compute: (d) => {
      const v = d.sessions?.[0]?.total_strokes;
      return v != null ? String(v) : "—";
    },
  },
  avgStrokeDistance: {
    key: "avgStrokeDistance",
    icon: Target,
    labelKey: "summary.stat.avgStrokeDistance",
    compute: (d) => {
      const v = d.sessions?.[0]?.avg_stroke_distance;
      return v != null ? `${v.toFixed(2)} m` : "—";
    },
  },
  avgSwolf: {
    key: "avgSwolf",
    icon: BarChart,
    labelKey: "summary.stat.avgSwolf",
    compute: (d) => {
      const v = avgSwolf(d);
      return v != null ? String(v) : "—";
    },
  },
  ascent: {
    key: "ascent",
    icon: TrendingUp,
    labelKey: "summary.stat.ascent",
    compute: (d) => {
      const v = d.sessions?.[0]?.total_ascent;
      return v != null ? `${v} m` : "—";
    },
  },
  descent: {
    key: "descent",
    icon: TrendingDown,
    labelKey: "summary.stat.descent",
    compute: (d) => {
      const v = d.sessions?.[0]?.total_descent;
      return v != null ? `${v} m` : "—";
    },
  },
  avgPower: {
    key: "avgPower",
    icon: Bike,
    labelKey: "summary.stat.avgPower",
    compute: (d) => {
      const v = d.sessions?.[0]?.avg_power;
      return v != null ? `${v} W` : "—";
    },
  },
  maxPower: {
    key: "maxPower",
    icon: Zap,
    labelKey: "summary.stat.maxPower",
    compute: (d) => {
      const v = d.sessions?.[0]?.max_power;
      return v != null ? `${v} W` : "—";
    },
  },
  normalizedPower: {
    key: "normalizedPower",
    icon: Sparkles,
    labelKey: "summary.stat.normalizedPower",
    compute: (d) => {
      const v = d.sessions?.[0]?.normalized_power;
      return v != null ? `${v} W` : "—";
    },
  },
  intensityFactor: {
    key: "intensityFactor",
    icon: Target,
    labelKey: "summary.stat.intensityFactor",
    compute: (d) => {
      const v = d.sessions?.[0]?.intensity_factor;
      return v != null ? v.toFixed(2) : "—";
    },
  },
  tss: {
    key: "tss",
    icon: Mountain,
    labelKey: "summary.stat.tss",
    compute: (d) => {
      const v = d.sessions?.[0]?.training_stress_score;
      return v != null ? v.toFixed(0) : "—";
    },
  },
  trainingEffect: {
    key: "trainingEffect",
    icon: Sparkles,
    labelKey: "summary.stat.trainingEffect",
    compute: (d) => {
      const v = d.sessions?.[0]?.total_training_effect;
      return v != null ? v.toFixed(1) : "—";
    },
  },
  avgCadence: {
    key: "avgCadence",
    icon: Footprints,
    labelKey: "summary.stat.avgCadence",
    compute: (d) => {
      const v = d.sessions?.[0]?.avg_cadence;
      return v != null ? `${v} rpm` : "—";
    },
  },
};

function statLabel(t: T, key: StatKey): string {
  return t(STATS[key].labelKey);
}

const DEFAULTS_BY_SPORT: Record<string, StatKey[]> = {
  "5": [
    // swim
    "sport",
    "distance",
    "duration",
    "poolLength",
    "numLengths",
    "totalStrokes",
    "avgSwolf",
    "avgHr",
  ],
  "1": [
    // running
    "sport",
    "distance",
    "duration",
    "pace",
    "avgHr",
    "ascent",
    "calories",
    "trainingEffect",
  ],
  "2": [
    // cycling
    "sport",
    "distance",
    "duration",
    "avgSpeed",
    "avgPower",
    "normalizedPower",
    "ascent",
    "tss",
  ],
  default: ["sport", "distance", "duration", "pace", "avgHr", "ascent", "calories", "recordCount"],
};

function storageKey(sport: number | null | undefined): string {
  return `fit-quill-summary-sport-${sport ?? "none"}-v1`;
}

export function SessionSummary({ doc }: { doc: FitDocument }) {
  const t = useT();
  const sport = doc.sessions?.[0]?.sport;
  const swim = isSwimming(sport);

  const [selected, setSelected] = useState<StatKey[]>(() => {
    const stored = localStorage.getItem(storageKey(sport));
    if (stored) {
      try {
        const parsed = JSON.parse(stored) as StatKey[];
        return parsed.filter((k): k is StatKey => k in STATS);
      } catch {
        // ignore
      }
    }
    return DEFAULTS_BY_SPORT[String(sport)] ?? DEFAULTS_BY_SPORT.default;
  });

  useEffect(() => {
    localStorage.setItem(storageKey(sport), JSON.stringify(selected));
  }, [selected, sport]);

  const availableKeys: StatKey[] = useMemo(() => {
    const base: StatKey[] = [
      "sport",
      "distance",
      "duration",
      "pace",
      "avgSpeed",
      "maxSpeed",
      "avgHr",
      "maxHr",
      "calories",
      "recordCount",
      "ascent",
      "descent",
      "avgPower",
      "maxPower",
      "normalizedPower",
      "intensityFactor",
      "tss",
      "trainingEffect",
      "avgCadence",
    ];
    if (swim) {
      return [
        "sport",
        "distance",
        "duration",
        "poolLength",
        "numLengths",
        "totalStrokes",
        "avgStrokeDistance",
        "avgSwolf",
        "avgHr",
        "maxHr",
        "calories",
      ];
    }
    return base;
  }, [swim]);

  // Empty stats produce visual noise. We hide them from the visible cards AND
  // from the "+ add" dropdown, but keep them in `selected` so once the user
  // opens a file that does have the data the card reappears automatically.
  const hasValue = (def: StatDef): boolean => {
    const v = def.compute(doc, t);
    return v != null && v !== "" && v !== "—";
  };

  const stats = useMemo(
    () =>
      selected
        .map((k) => STATS[k])
        .filter((s): s is StatDef => Boolean(s))
        .filter(hasValue)
        .map((def) => ({
          key: def.key,
          icon: def.icon,
          label: statLabel(t, def.key),
          value: def.compute(doc, t) ?? "—",
          accent: def.accent,
        })),
    // hasValue depends on doc; eslint-react-hooks doesn't see it because it's
    // a closure. Listing doc explicitly is enough.
    [selected, doc, t],
  );

  const addable = availableKeys.filter(
    (k) => !selected.includes(k) && hasValue(STATS[k]),
  );

  function addStat(k: StatKey) {
    setSelected((prev) => [...prev, k]);
  }
  function removeStat(k: StatKey) {
    setSelected((prev) => prev.filter((x) => x !== k));
  }

  // If the file truly has no aggregatable session data, render nothing.
  if (stats.length === 0 && addable.length === 0) return null;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t("summary.title")}
        </h2>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs">
              <Settings2 className="h-3.5 w-3.5" />
              {t("summary.customize")}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-h-80 overflow-y-auto">
            {addable.length === 0 ? (
              <div className="px-2 py-1.5 text-xs text-muted-foreground">
                {t("summary.allActive")}
              </div>
            ) : (
              addable.map((k) => {
                const Icon = STATS[k].icon;
                return (
                  <DropdownMenuItem key={k} onClick={() => addStat(k)}>
                    <Icon className="h-4 w-4" />
                    {statLabel(t, k)}
                    <Plus className="ml-auto h-3.5 w-3.5 opacity-60" />
                  </DropdownMenuItem>
                );
              })
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map((st) => {
          const Icon = st.icon;
          return (
            <Card key={st.key} className={st.accent ? "group relative border-primary/30" : "group relative"}>
              <CardContent className="flex items-center gap-3 p-3">
                <span
                  className={
                    st.accent
                      ? "inline-flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-primary [&_svg]:h-4 [&_svg]:w-4"
                      : "inline-flex h-8 w-8 items-center justify-center rounded-md bg-muted text-muted-foreground [&_svg]:h-4 [&_svg]:w-4"
                  }
                >
                  <Icon />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    {st.label}
                  </div>
                  <div className="truncate text-sm font-medium">{st.value}</div>
                </div>
                <button
                  onClick={() => removeStat(st.key)}
                  className="absolute right-1 top-1 hidden rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground group-hover:inline-flex"
                  aria-label={`${t("common.remove")} ${st.label}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

export { Zap };
