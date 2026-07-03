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
import { GripVertical, Plus, RotateCcw, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { swimStrokeColor, swimStrokeShort } from "../lib/fit-enums";
import { useT } from "../lib/i18n";
import type { Length } from "../types/fit";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

type LengthMetric = "swolf" | "strokes" | "time" | "pace";

const METRIC_UNIT: Record<LengthMetric, string> = {
  swolf: "",
  strokes: "strokes",
  time: "s",
  pace: "s/100m",
};

interface ChartCard {
  id: string;
  metric: LengthMetric;
  height?: number;
}

const DEFAULT_CARDS: ChartCard[] = [{ id: "swolf", metric: "swolf" }];

const STORAGE_KEY = "fit-quill-swim-charts-v2";

const MIN_HEIGHT = 140;
const MAX_HEIGHT = 560;
const DEFAULT_HEIGHT = 220;

interface Props {
  lengths: Length[];
  poolLength: number | null;
}

export function SwimChartsPanel({ lengths, poolLength }: Props) {
  const t = useT();
  const [cards, setCards] = useState<ChartCard[]>(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        return JSON.parse(stored) as ChartCard[];
      } catch {
        // ignore
      }
    }
    return DEFAULT_CARDS;
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cards));
  }, [cards]);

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

  function addCard(metric: LengthMetric) {
    setCards((c) => [...c, { id: `${metric}-${Date.now()}`, metric }]);
  }

  function removeCard(id: string) {
    setCards((c) => c.filter((x) => x.id !== id));
  }

  function setCardHeight(id: string, h: number) {
    setCards((c) => c.map((card) => (card.id === id ? { ...card, height: h } : card)));
  }

  const metricOptions: LengthMetric[] = ["swolf", "strokes", "time", "pace"];
  const metricLabel = (m: LengthMetric) => t(`swim.metric.${m}`);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">{t("swim.chartsTitle")}</h2>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm">
              <Plus className="h-4 w-4" />
              {t("charts.new")}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {metricOptions.map((m) => (
              <DropdownMenuItem key={m} onClick={() => addCard(m)}>
                {metricLabel(m)}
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
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
            <div className="grid gap-3 md:grid-cols-2">
              {cards.map((card) => (
                <SortableLengthChart
                  key={card.id}
                  card={card}
                  lengths={lengths}
                  poolLength={poolLength}
                  metricLabel={metricLabel(card.metric)}
                  onRemove={() => removeCard(card.id)}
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

function SortableLengthChart({
  card,
  lengths,
  poolLength,
  metricLabel,
  onRemove,
  onResize,
}: {
  card: ChartCard;
  lengths: Length[];
  poolLength: number | null;
  metricLabel: string;
  onRemove: () => void;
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
          <CardTitle className="text-sm font-medium">
            {metricLabel}
            {METRIC_UNIT[card.metric] && (
              <span className="ml-1 text-xs text-muted-foreground">({METRIC_UNIT[card.metric]})</span>
            )}
          </CardTitle>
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
        <LengthBarChart metric={card.metric} lengths={lengths} poolLength={poolLength} height={height} />
        <ResizeHandle height={height} onResize={onResize} min={MIN_HEIGHT} max={MAX_HEIGHT} />
      </CardContent>
    </Card>
  );
}

interface Point {
  idx: number;
  value: number;
  color: string;
  stroke: number | null;
  isRest: boolean;
}

function computeValue(
  metric: LengthMetric,
  len: Length,
  poolLength: number | null,
): number | null {
  const t = len.total_timer_time ?? len.total_elapsed_time;
  const s = len.total_strokes;
  switch (metric) {
    case "swolf":
      return t != null && s != null ? t + s : null;
    case "strokes":
      return s ?? null;
    case "time":
      return t ?? null;
    case "pace":
      return t != null && poolLength ? (t / poolLength) * 100 : null;
  }
}

function fmtValue(metric: LengthMetric, v: number): string {
  switch (metric) {
    case "swolf":
      return String(Math.round(v));
    case "strokes":
      return String(Math.round(v));
    case "time":
      return `${v.toFixed(2)}s`;
    case "pace": {
      const m = Math.floor(v / 60);
      const s = Math.floor(v % 60);
      return `${m}:${s.toString().padStart(2, "0")}`;
    }
  }
}

function LengthBarChart({
  metric,
  lengths,
  poolLength,
  height,
}: {
  metric: LengthMetric;
  lengths: Length[];
  poolLength: number | null;
  height: number;
}) {
  const t = useT();
  const [hover, setHover] = useState<number | null>(null);
  const [zoom, setZoom] = useState<{ start: number; end: number } | null>(null);
  const [drag, setDrag] = useState<{ x0: number; x1: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const allPoints: Point[] = useMemo(() => {
    const out: Point[] = [];
    let seq = 0;
    for (const len of lengths) {
      const isRest = len.length_type === 0;
      if (isRest) continue;
      seq += 1;
      const v = computeValue(metric, len, poolLength);
      if (v == null) continue;
      out.push({
        idx: seq,
        value: v,
        color: swimStrokeColor(len.swim_stroke),
        stroke: len.swim_stroke ?? null,
        isRest: false,
      });
    }
    return out;
  }, [lengths, metric, poolLength]);

  const points = useMemo(() => {
    if (!zoom) return allPoints;
    return allPoints.slice(zoom.start, zoom.end + 1);
  }, [allPoints, zoom]);

  const max = useMemo(() => {
    let m = 0;
    for (const p of points) if (p.value > m) m = p.value;
    return m || 1;
  }, [points]);

  const min = useMemo(() => {
    if (!points.length) return 0;
    let m = Infinity;
    for (const p of points) if (p.value < m) m = p.value;
    return m === Infinity ? 0 : Math.max(0, m * 0.85);
  }, [points]);

  if (allPoints.length === 0) {
    return (
      <p className="py-6 text-center text-xs text-muted-foreground">
        {t("swim.noLengthData")}
      </p>
    );
  }

  const barW = Math.max(3, Math.min(24, 700 / Math.max(1, points.length)));
  const gap = Math.max(1, barW * 0.18);
  const width = points.length * (barW + gap);

  function xToIndex(clientX: number): number {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    const xFrac = (clientX - rect.left) / rect.width;
    const clamped = Math.max(0, Math.min(1, xFrac));
    const idx = Math.floor(clamped * points.length);
    return Math.max(0, Math.min(points.length - 1, idx));
  }

  function onMouseDown(e: React.MouseEvent) {
    if (points.length < 4) return;
    const i = xToIndex(e.clientX);
    setDrag({ x0: i, x1: i });
  }
  function onMouseMoveChart(e: React.MouseEvent) {
    if (drag) {
      const i = xToIndex(e.clientX);
      setDrag({ ...drag, x1: i });
    }
  }
  function onMouseUpChart() {
    if (!drag) return;
    const lo = Math.min(drag.x0, drag.x1);
    const hi = Math.max(drag.x0, drag.x1);
    if (hi - lo >= 1) {
      const offset = zoom?.start ?? 0;
      setZoom({ start: offset + lo, end: offset + hi });
    }
    setDrag(null);
  }
  function onMouseLeaveChart() {
    setHover(null);
    if (drag) setDrag(null);
  }

  const range = Math.max(0.0001, max - min);
  const plotH = height - 24;

  const dragLeft = drag ? Math.min(drag.x0, drag.x1) * (barW + gap) : 0;
  const dragW = drag ? (Math.abs(drag.x1 - drag.x0) + 1) * (barW + gap) - gap : 0;

  return (
    <div className="relative space-y-1.5">
      {zoom && (
        <button
          type="button"
          onClick={() => setZoom(null)}
          className="absolute right-0 top-0 z-10 inline-flex items-center gap-1 rounded-md border bg-background/90 px-2 py-1 text-[11px] font-medium shadow-sm hover:bg-accent"
          aria-label={t("charts.resetZoom")}
          title={t("charts.resetZoom")}
        >
          <RotateCcw className="h-3 w-3" />
          {t("common.reset")}
        </button>
      )}
      <div className="relative overflow-x-auto select-none">
        <svg
          ref={svgRef}
          width="100%"
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          onMouseLeave={onMouseLeaveChart}
          onMouseDown={onMouseDown}
          onMouseMove={onMouseMoveChart}
          onMouseUp={onMouseUpChart}
        >
          {points.map((p, i) => {
            const h = Math.max(2, ((p.value - min) / range) * plotH);
            const x = i * (barW + gap);
            const y = height - h - 14;
            const isHover = hover === i;
            return (
              <g key={i} onMouseEnter={() => setHover(i)}>
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  fill={p.color}
                  fillOpacity={isHover ? 0.95 : 0.72}
                  rx={Math.min(3, barW / 3)}
                />
                {points.length <= 50 && (
                  <text
                    x={x + barW / 2}
                    y={height - 3}
                    fontSize={8}
                    textAnchor="middle"
                    fill="currentColor"
                    opacity={0.4}
                  >
                    {p.idx}
                  </text>
                )}
              </g>
            );
          })}
          {drag && dragW > 0 && (
            <rect
              x={dragLeft}
              y={0}
              width={dragW}
              height={height - 14}
              fill="currentColor"
              fillOpacity={0.08}
              stroke="currentColor"
              strokeOpacity={0.4}
              strokeDasharray="3 3"
            />
          )}
        </svg>
      </div>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="tabular-nums">
          {points.length} {t("swim.lengths")} · {t("common.min")} {fmtValue(metric, min || 0)} ·{" "}
          {t("common.max")} {fmtValue(metric, max)}
        </span>
        {hover != null && points[hover] && (
          <span className="tabular-nums">
            {t("swim.length")} {points[hover].idx} · {swimStrokeShort(points[hover].stroke)} ·{" "}
            <strong>{fmtValue(metric, points[hover].value)}</strong>
          </span>
        )}
      </div>
    </div>
  );
}

function ResizeHandle({
  height,
  onResize,
  min,
  max,
}: {
  height: number;
  onResize: (h: number) => void;
  min: number;
  max: number;
}) {
  const t = useT();
  const startRef = useRef<{ y: number; h: number; pointerId: number } | null>(null);
  const onResizeRef = useRef(onResize);
  onResizeRef.current = onResize;
  const [dragging, setDragging] = useState(false);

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
    const next = Math.max(min, Math.min(max, Math.round(start.h + dy)));
    onResizeRef.current(next);
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    startRef.current = null;
    setDragging(false);
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }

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
