import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Plus, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { SERIES_COLORS, SERIES_LABELS, TimeSeriesChart, type SeriesKey } from "./TimeSeriesChart";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { useT } from "../lib/i18n";
import type { FitRecord } from "../types/fit";

const ALL_KEYS: SeriesKey[] = [
  "heart_rate",
  "power",
  "cadence",
  "speed",
  "altitude",
  "distance",
  "temperature",
  "grade",
  "vertical_oscillation",
  "vertical_ratio",
  "stance_time",
  "step_length",
  "left_right_balance",
];

type ChartCard = { id: string; series: SeriesKey[]; height?: number };

const MIN_HEIGHT = 160;
const MAX_HEIGHT = 720;
const DEFAULT_HEIGHT = 260;

/**
 * Build a sensible default layout per **available** series. Avoid piling series
 * with different scales onto one card — three independent Y axes produce an
 * unreadable plot. Co-locate only series that share a meaningful unit/scale
 * (power+cadence, altitude+grade). Everything else gets its own card.
 */
function buildDefaultCards(sport: number | null | undefined, available: SeriesKey[]): ChartCard[] {
  const has = (k: SeriesKey) => available.includes(k);
  const cards: ChartCard[] = [];

  if (sport === 2) {
    // cycling
    if (has("heart_rate")) cards.push({ id: "hr", series: ["heart_rate"] });
    if (has("power") || has("cadence")) {
      const s: SeriesKey[] = [];
      if (has("power")) s.push("power");
      if (has("cadence")) s.push("cadence");
      cards.push({ id: "power-cad", series: s });
    }
    if (has("speed")) cards.push({ id: "speed", series: ["speed"] });
    if (has("altitude")) {
      const s: SeriesKey[] = ["altitude"];
      if (has("grade")) s.push("grade");
      cards.push({ id: "alt", series: s });
    }
    if (has("distance") && cards.length < 2) cards.push({ id: "dist", series: ["distance"] });
  } else if (sport === 1) {
    // running
    if (has("heart_rate")) cards.push({ id: "hr", series: ["heart_rate"] });
    if (has("speed")) cards.push({ id: "pace", series: ["speed"] });
    if (has("cadence")) cards.push({ id: "cad", series: ["cadence"] });
    if (has("altitude")) {
      const s: SeriesKey[] = ["altitude"];
      if (has("grade")) s.push("grade");
      cards.push({ id: "alt", series: s });
    }
    if (has("vertical_oscillation")) cards.push({ id: "vosc", series: ["vertical_oscillation"] });
    if (has("stance_time")) cards.push({ id: "stance", series: ["stance_time"] });
  } else {
    if (has("heart_rate")) cards.push({ id: "hr", series: ["heart_rate"] });
    if (has("speed")) cards.push({ id: "speed", series: ["speed"] });
    if (has("altitude")) cards.push({ id: "alt", series: ["altitude"] });
  }

  // Last-resort: if nothing matched, give one card per available series.
  if (cards.length === 0) {
    for (const k of available.slice(0, 4)) cards.push({ id: k, series: [k] });
  }
  return cards;
}

function storageKey(sport: number | null | undefined) {
  return `fit-quill-charts-sport-${sport ?? "none"}-v4`;
}

interface Props {
  records: FitRecord[];
  sport: number | null | undefined;
}

export function ChartPanel({ records, sport }: Props) {
  const t = useT();
  const available = useMemo<SeriesKey[]>(() => {
    return ALL_KEYS.filter((k) =>
      records.some((r) => {
        if (r[k] != null) return true;
        if (k === "speed" && r.enhanced_speed != null) return true;
        if (k === "altitude" && r.enhanced_altitude != null) return true;
        return false;
      }),
    );
  }, [records]);

  const [cards, setCards] = useState<ChartCard[]>(() => {
    const stored = localStorage.getItem(storageKey(sport));
    if (stored) {
      try {
        const arr = JSON.parse(stored) as ChartCard[];
        const restored = arr
          .map((c) => ({ ...c, series: c.series.filter((k) => available.includes(k)) }))
          .filter((c) => c.series.length > 0);
        if (restored.length > 0) return restored;
      } catch {
        // ignore
      }
    }
    return buildDefaultCards(sport, available);
  });

  useEffect(() => {
    localStorage.setItem(storageKey(sport), JSON.stringify(cards));
  }, [cards, sport]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    setCards((items) => {
      const from = items.findIndex((c) => c.id === active.id);
      const to = items.findIndex((c) => c.id === over.id);
      if (from < 0 || to < 0) return items;
      return arrayMove(items, from, to);
    });
  }

  function addNewCard(key: SeriesKey) {
    setCards((c) => [...c, { id: `${key}-${Date.now()}`, series: [key] }]);
  }

  function removeCard(id: string) {
    setCards((c) => c.filter((x) => x.id !== id));
  }

  function addSeriesToCard(cardId: string, key: SeriesKey) {
    setCards((c) =>
      c.map((card) =>
        card.id === cardId && !card.series.includes(key)
          ? { ...card, series: [...card.series, key] }
          : card,
      ),
    );
  }

  function removeSeriesFromCard(cardId: string, key: SeriesKey) {
    setCards((c) =>
      c.map((card) =>
        card.id === cardId ? { ...card, series: card.series.filter((k) => k !== key) } : card,
      ),
    );
  }

  function setCardHeight(cardId: string, h: number) {
    setCards((c) => c.map((card) => (card.id === cardId ? { ...card, height: h } : card)));
  }

  if (available.length === 0) {
    return (
      <p className="rounded-md border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
        {t("charts.noSeries")}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">{t("charts.title")}</h2>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm">
              <Plus className="h-4 w-4" />
              {t("charts.new")}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {available.map((k) => (
              <DropdownMenuItem key={k} onClick={() => addNewCard(k)}>
                {SERIES_LABELS[k]}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {cards.length === 0 ? (
        <p className="rounded-md border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          {t("charts.none")}
        </p>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
            <div className="grid gap-3 md:grid-cols-2">
              {cards.map((card) => (
                <SortableChart
                  key={card.id}
                  card={card}
                  records={records}
                  available={available}
                  onRemove={() => removeCard(card.id)}
                  onAddSeries={(k) => addSeriesToCard(card.id, k)}
                  onRemoveSeries={(k) => removeSeriesFromCard(card.id, k)}
                  onResize={(h) => setCardHeight(card.id, h)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}

function SortableChart({
  card,
  records,
  available,
  onRemove,
  onAddSeries,
  onRemoveSeries,
  onResize,
}: {
  card: ChartCard;
  records: FitRecord[];
  available: SeriesKey[];
  onRemove: () => void;
  onAddSeries: (k: SeriesKey) => void;
  onRemoveSeries: (k: SeriesKey) => void;
  onResize: (h: number) => void;
}) {
  const t = useT();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
  });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : undefined,
    opacity: isDragging ? 0.8 : 1,
  };
  const addable = available.filter((k) => !card.series.includes(k));
  const title = card.series.map((k) => SERIES_LABELS[k]).join(" · ");
  const height = card.height ?? DEFAULT_HEIGHT;

  return (
    <Card ref={setNodeRef} style={style} className={isDragging ? "shadow-xl" : undefined}>
      <CardHeader className="flex-row items-start justify-between gap-2 space-y-0 py-3">
        <div className="flex min-w-0 items-start gap-2">
          <button
            {...attributes}
            {...listeners}
            className="mt-0.5 cursor-grab rounded p-1 text-muted-foreground hover:bg-accent hover:text-accent-foreground active:cursor-grabbing"
            aria-label={t("common.dragToReorder")}
          >
            <GripVertical className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <CardTitle className="text-sm font-medium">{title}</CardTitle>
            <div className="mt-1 flex flex-wrap gap-1">
              {card.series.map((k) => (
                <Badge
                  key={k}
                  variant="outline"
                  className="pl-2 pr-1 font-mono text-[10px]"
                  style={{
                    borderColor: `${SERIES_COLORS[k]}55`,
                    color: SERIES_COLORS[k],
                  }}
                >
                  {SERIES_LABELS[k]}
                  {card.series.length > 1 && (
                    <button
                      onClick={() => onRemoveSeries(k)}
                      className="ml-1 rounded hover:bg-muted"
                      aria-label={`${t("common.remove")} ${SERIES_LABELS[k]}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </Badge>
              ))}
              {addable.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      className="inline-flex items-center rounded-md border border-dashed border-border px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-accent"
                      aria-label={t("charts.addSeries")}
                    >
                      <Plus className="mr-1 h-3 w-3" /> {t("charts.series")}
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    {addable.map((k) => (
                      <DropdownMenuItem key={k} onClick={() => onAddSeries(k)}>
                        {SERIES_LABELS[k]}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={onRemove}
          aria-label={t("charts.remove")}
        >
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent className="pt-0">
        <TimeSeriesChart records={records} series={card.series} height={height} />
        <ResizeHandle height={height} onResize={onResize} />
      </CardContent>
    </Card>
  );
}

function ResizeHandle({ height, onResize }: { height: number; onResize: (h: number) => void }) {
  const t = useT();
  const startRef = useRef<{ y: number; h: number; pointerId: number } | null>(null);
  const onResizeRef = useRef(onResize);
  onResizeRef.current = onResize;
  const [dragging, setDragging] = useState(false);

  function endDrag(el: HTMLDivElement | null, pointerId: number | undefined) {
    startRef.current = null;
    setDragging(false);
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    if (el && pointerId != null) {
      try {
        el.releasePointerCapture(pointerId);
      } catch {
        // ignore
      }
    }
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    startRef.current = { y: e.clientY, h: height, pointerId: e.pointerId };
    setDragging(true);
    document.body.style.cursor = "ns-resize";
    document.body.style.userSelect = "none";
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const start = startRef.current;
    if (!start || e.pointerId !== start.pointerId) return;
    const dy = e.clientY - start.y;
    const next = Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, Math.round(start.h + dy)));
    onResizeRef.current(next);
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    endDrag(e.currentTarget, e.pointerId);
  }

  // Failsafe: if the component unmounts mid-drag, restore page state.
  useEffect(() => {
    return () => {
      if (startRef.current) {
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      }
    };
  }, []);

  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label={t("charts.resize")}
      aria-valuenow={height}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onLostPointerCapture={() => {
        startRef.current = null;
        setDragging(false);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      }}
      className={
        "group mt-2 flex h-5 cursor-ns-resize touch-none select-none items-center justify-center rounded-md border border-dashed border-transparent hover:border-border hover:bg-muted/50 " +
        (dragging ? "border-primary/50 bg-primary/10" : "")
      }
      title={t("charts.resize")}
    >
      <div
        className={
          "h-1.5 w-16 rounded-full transition-colors " +
          (dragging ? "bg-primary" : "bg-border group-hover:bg-primary/70")
        }
      />
    </div>
  );
}
