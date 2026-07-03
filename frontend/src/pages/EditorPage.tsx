import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, Redo2, Save, SaveAll, Undo2 } from "lucide-react";
import { useEffect, useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ImportLapContent } from "../components/ImportLapContent";
import { LapTimeline } from "../components/LapTimeline";
import { SwimLapsEditor } from "../components/SwimLapsEditor";
import {
  RecordSplitMergeDialog,
  type SplitMergeMode,
} from "../components/RecordSplitMergeDialog";
import {
  RecordsEditor,
  type InsertionEntry,
  type RecordOverrides,
} from "../components/RecordsEditor";
import { RecordsOpsBar } from "../components/RecordsOpsBar";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { Skeleton } from "../components/ui/skeleton";
import { Slider } from "../components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { addFit, getFit, renameFit, updateFitDoc } from "../db/library";
import { FILE_TYPES, isSwimming, MANUFACTURERS, sportOptions } from "../lib/fit-enums";
import { useHistoryState } from "../lib/use-history-state";
import { aiHeaders, loadAISettings } from "../lib/ai-settings";
import { useT } from "../lib/i18n";
import { coherence } from "../api/client";
import type { FitDocument, FitRecord, Lap, Length } from "../types/fit";
import { useState } from "react";

interface EditorState {
  name: string;
  fileType: string;
  manufacturer: string;
  serialNumber: string;
  sport: string;
  subSport: string;
  startTime: string;
  totalCalories: string;
  trim: [number, number];
  overrides: RecordOverrides;
  deleted: Set<number>;
  insertions: InsertionEntry[];
  mergedPartners: Set<number>;
  lapsEdit: Lap[] | null;
  lengthsEdit: Length[] | null;
}

const EMPTY_STATE: EditorState = {
  name: "",
  fileType: "",
  manufacturer: "",
  serialNumber: "",
  sport: "",
  subSport: "",
  startTime: "",
  totalCalories: "",
  trim: [0, 0],
  overrides: new Map(),
  deleted: new Set(),
  insertions: [],
  mergedPartners: new Set(),
  lapsEdit: null,
  lengthsEdit: null,
};

function toLocalInput(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInput(s: string): number | null {
  if (!s) return null;
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d.getTime();
}

export function EditorPage() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const fitId = id ? Number(id) : undefined;
  const navigate = useNavigate();
  const file = useLiveQuery(() => (fitId ? getFit(fitId) : undefined), [fitId]);

  const [origStartMs, setOrigStartMs] = useState<number | null>(null);
  const { state, setState, undo, redo, reset, canUndo, canRedo, undoDepth } =
    useHistoryState<EditorState>(EMPTY_STATE);

  const {
    name,
    fileType,
    manufacturer,
    serialNumber,
    sport,
    subSport,
    startTime,
    totalCalories,
    trim,
    overrides,
    deleted,
    insertions,
    mergedPartners,
    lapsEdit,
    lengthsEdit,
  } = state;

  const [dialog, setDialog] = useState<{
    mode: SplitMergeMode;
    a: FitRecord;
    b: FitRecord | undefined;
    origIndex: number;
  } | null>(null);
  const [importLapOpen, setImportLapOpen] = useState(false);

  const records = file?.doc?.records ?? [];
  const recordCount = records.length;
  const firstRecordTs = records[0]?.timestamp ?? null;
  const lastRecordTs =
    records.length && records[records.length - 1]?.timestamp
      ? (records[records.length - 1].timestamp as number)
      : null;
  const totalMinutes = useMemo(() => {
    if (firstRecordTs == null || lastRecordTs == null) return 0;
    return (lastRecordTs - firstRecordTs) / 60000;
  }, [firstRecordTs, lastRecordTs]);

  useEffect(() => {
    if (!file) return;
    const fid = file.doc.file_id ?? {};
    const sess0 = file.doc.sessions?.[0];
    const origStart = fid.time_created ?? file.doc.records?.[0]?.timestamp ?? null;
    setOrigStartMs(origStart);
    reset({
      name: file.name,
      fileType: fid.type != null ? String(fid.type) : "",
      manufacturer: fid.manufacturer != null ? String(fid.manufacturer) : "",
      serialNumber: fid.serial_number != null ? String(fid.serial_number) : "",
      sport: sess0?.sport != null ? String(sess0.sport) : "",
      subSport: sess0?.sub_sport != null ? String(sess0.sub_sport) : "",
      startTime: origStart != null ? toLocalInput(origStart) : "",
      totalCalories: sess0?.total_calories != null ? String(sess0.total_calories) : "",
      trim: [0, totalMinutes],
      overrides: new Map(),
      deleted: new Set(),
      insertions: [],
      mergedPartners: new Set(),
      lapsEdit: null,
      lengthsEdit: null,
    });
  }, [file?.id, totalMinutes, file, reset]);

  useEffect(() => {
    function handler(e: KeyboardEvent) {
      const meta = e.metaKey || e.ctrlKey;
      if (!meta) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const editable =
        tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable;
      if (e.key === "z" && !e.shiftKey) {
        if (editable) return;
        e.preventDefault();
        undo();
      } else if ((e.key === "z" && e.shiftKey) || e.key === "y") {
        if (editable) return;
        e.preventDefault();
        redo();
      }
    }
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [undo, redo]);

  if (!fitId) return <p>ID mancante</p>;
  if (file === undefined) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-1/3" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (!file) return <p>{t("common.notFound")}</p>;

  const effectiveLaps = lapsEdit ?? file.doc.laps ?? [];
  const effectiveLengths = lengthsEdit ?? file.doc.lengths ?? [];
  const swim = isSwimming(file.doc.sessions?.[0]?.sport);

  function patch<K extends keyof EditorState>(key: K, value: EditorState[K]) {
    setState((s) => ({ ...s, [key]: value }));
  }

  async function runCoherenceOnImport(insertedCount: number) {
    const aiSettings = loadAISettings();
    if (!aiSettings.autoCoherenceOnImport) return;
    if (!file) return;
    const base = file.doc.records ?? [];
    const start = base.length;
    const end = start + insertedCount - 1;
    if (end < start) return;
    try {
      const doc = computeUpdatedDoc();
      const total = doc.records.length;
      if (total === 0) return;
      const clampedEnd = Math.min(end, total - 1);
      const res = await coherence(
        {
          doc,
          boundaries: [{ start_index: start, end_index: clampedEnd }],
          fields: ["heart_rate", "cadence", "power", "speed"],
          window_seconds: 45,
          use_ai: aiSettings.provider !== "server" || aiSettings.autoAnalyze,
        },
        aiHeaders(aiSettings),
      );
      if (res.overrides.length === 0) {
        toast.info(t("editor.toast.coherentSeries"));
        return;
      }
      setState((s) => {
        const next = new Map(s.overrides);
        for (const o of res.overrides) {
          const prev = next.get(o.index) ?? {};
          next.set(o.index, { ...prev, ...o.changes });
        }
        return { ...s, overrides: next };
      });
      toast.success(
        res.ai_applied
          ? t("editor.toast.coherenceApplied", { count: res.overrides.length })
          : t("editor.toast.smoothingApplied", { count: res.overrides.length }),
      );
    } catch (e) {
      toast.error(t("editor.toast.coherenceFailed"), { description: (e as Error).message });
    }
  }

  function handleImportNonSwimLap(sourceLap: Lap) {
    setState((s) => {
      const currentLaps = s.lapsEdit ?? file!.doc.laps ?? [];
      const lastEnd = currentLaps[currentLaps.length - 1]?.timestamp ?? lastRecordTs ?? 0;
      const durationMs = (sourceLap.total_elapsed_time ?? 0) * 1000;
      const newLap: Lap = {
        ...sourceLap,
        start_time: lastEnd,
        timestamp: lastEnd + durationMs,
      };
      return { ...s, lapsEdit: [...currentLaps, newLap] };
    });
    setImportLapOpen(false);
  }

  function openSplit(origIndex: number) {
    const base = file!.doc.records ?? [];
    const a = { ...base[origIndex], ...overrides.get(origIndex) } as FitRecord;
    const b = base[origIndex + 1]
      ? ({ ...base[origIndex + 1], ...overrides.get(origIndex + 1) } as FitRecord)
      : undefined;
    setDialog({ mode: "split", a, b, origIndex });
  }

  function openMerge(origIndex: number) {
    const base = file!.doc.records ?? [];
    const a = { ...base[origIndex], ...overrides.get(origIndex) } as FitRecord;
    const b = base[origIndex + 1]
      ? ({ ...base[origIndex + 1], ...overrides.get(origIndex + 1) } as FitRecord)
      : undefined;
    if (!b) return;
    setDialog({ mode: "merge", a, b, origIndex });
  }

  function confirmDialog(record: FitRecord) {
    if (!dialog) return;
    if (dialog.mode === "split") {
      setState((s) => ({
        ...s,
        insertions: [...s.insertions, { afterOrigIndex: dialog.origIndex, record }],
      }));
    } else {
      setState((s) => {
        const nextOv = new Map(s.overrides);
        nextOv.set(dialog.origIndex, record);
        const nextM = new Set(s.mergedPartners);
        nextM.add(dialog.origIndex + 1);
        return { ...s, overrides: nextOv, mergedPartners: nextM };
      });
    }
    setDialog(null);
  }

  function computeUpdatedDoc(): FitDocument {
    const base = file!.doc;
    const baseRecords = base.records ?? [];
    const baseLaps = base.laps ?? [];
    const baseSessions = base.sessions ?? [];
    const baseEvents = base.events ?? [];
    const baseLengths = base.lengths ?? [];
    const baseFileId = base.file_id ?? {};
    const insByAfter = new Map<number, InsertionEntry[]>();
    insertions.forEach((ins) => {
      const arr = insByAfter.get(ins.afterOrigIndex) ?? [];
      arr.push(ins);
      insByAfter.set(ins.afterOrigIndex, arr);
    });

    let records: FitRecord[] = [];
    for (let i = 0; i < baseRecords.length; i++) {
      if (deleted.has(i) || mergedPartners.has(i)) continue;
      const r = { ...baseRecords[i], ...overrides.get(i) };
      records.push(r);
      const ins = insByAfter.get(i);
      if (ins) for (const e of ins) records.push(e.record);
    }

    if (firstRecordTs != null && (trim[0] > 0 || trim[1] < totalMinutes)) {
      const startMs = firstRecordTs + trim[0] * 60000;
      const endMs = firstRecordTs + trim[1] * 60000;
      records = records.filter(
        (r) => r.timestamp != null && r.timestamp >= startMs && r.timestamp <= endMs,
      );
    }

    const newStartMs = fromLocalInput(startTime);
    const deltaMs =
      newStartMs != null && origStartMs != null ? newStartMs - origStartMs : 0;

    const shiftTs = (ts: number | null | undefined) =>
      ts != null && deltaMs !== 0 ? ts + deltaMs : ts ?? null;

    if (deltaMs !== 0) {
      records = records.map((r) => ({ ...r, timestamp: shiftTs(r.timestamp) ?? undefined }));
    }

    const sessionSport = baseSessions[0]?.sport ?? null;
    const effectiveSport = sport !== "" ? Number(sport) : sessionSport;
    const isSwimSport = effectiveSport === 5;

    let laps: Lap[] = (lapsEdit ?? baseLaps).map((l) => ({
      ...l,
      timestamp: shiftTs(l.timestamp) ?? undefined,
      start_time: shiftTs(l.start_time) ?? undefined,
    }));

    laps = laps.map((l) => {
      const start = l.start_time;
      const end = l.timestamp;
      if (start == null || end == null) return l;
      const inLap = records.filter(
        (r) => r.timestamp != null && r.timestamp >= start && r.timestamp <= end,
      );
      // Recompute per-lap HR aggregates from the underlying per-record samples so a
      // split/merge/trim keeps them coherent (deterministic, no AI needed — the truth
      // is the record track). Drop HR dropouts (0) and the uint8 sentinel using the same
      // physiological range the charts use (VALID_RANGE in TimeSeriesChart), and reduce
      // rather than spread since a lap can hold thousands of records.
      const hrs = inLap
        .map((r) => r.heart_rate)
        .filter((x): x is number => x != null && x >= 20 && x <= 250);
      const dists = inLap
        .map((r) => r.distance)
        .filter((x): x is number => x != null && x > 0);
      return {
        ...l,
        avg_heart_rate: hrs.length
          ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length)
          : l.avg_heart_rate,
        max_heart_rate: hrs.length ? hrs.reduce((a, b) => (b > a ? b : a)) : l.max_heart_rate,
        min_heart_rate: hrs.length ? hrs.reduce((a, b) => (b < a ? b : a)) : l.min_heart_rate,
        total_distance: isSwimSport
          ? l.total_distance
          : dists.length > 1
          ? dists[dists.length - 1] - dists[0]
          : l.total_distance,
      };
    });

    const inU16 = (v: number) => v >= 0 && v <= 65535;

    const sessionAggregates = {
      total_distance: laps.reduce((sum, l) => sum + (l.total_distance ?? 0), 0),
      total_elapsed_time: laps.reduce((sum, l) => sum + (l.total_elapsed_time ?? 0), 0),
      total_timer_time: laps.reduce((sum, l) => sum + (l.total_timer_time ?? 0), 0),
      num_lengths: laps.reduce((sum, l) => sum + (l.num_lengths ?? 0), 0),
      num_active_lengths: laps.reduce(
        (sum, l) => sum + (l.num_active_lengths ?? 0),
        0,
      ),
      total_strokes: laps.reduce((sum, l) => sum + (l.total_strokes ?? 0), 0),
    };

    const sessions = baseSessions.map((s, i) =>
      i === 0
        ? {
            ...s,
            sport: sport === "" ? s.sport : Number(sport),
            sub_sport: subSport === "" ? s.sub_sport : Number(subSport),
            timestamp: shiftTs(s.timestamp) ?? undefined,
            start_time: shiftTs(s.start_time) ?? undefined,
            total_distance:
              sessionAggregates.total_distance > 0
                ? Math.round(sessionAggregates.total_distance * 100) / 100
                : s.total_distance,
            total_elapsed_time:
              sessionAggregates.total_elapsed_time > 0
                ? Math.round(sessionAggregates.total_elapsed_time * 1000) / 1000
                : s.total_elapsed_time,
            total_timer_time:
              sessionAggregates.total_timer_time > 0
                ? Math.round(sessionAggregates.total_timer_time * 1000) / 1000
                : s.total_timer_time,
            num_lengths: isSwimSport && inU16(sessionAggregates.num_lengths)
              ? sessionAggregates.num_lengths
              : s.num_lengths,
            num_active_lengths:
              isSwimSport && inU16(sessionAggregates.num_active_lengths)
                ? sessionAggregates.num_active_lengths
                : s.num_active_lengths,
            total_strokes: isSwimSport
              ? sessionAggregates.total_strokes
              : s.total_strokes,
            total_calories: (() => {
              if (totalCalories.trim() === "") return s.total_calories;
              const userVal = Number(totalCalories);
              return Number.isFinite(userVal) && inU16(userVal)
                ? userVal
                : s.total_calories;
            })(),
          }
        : {
            ...s,
            timestamp: shiftTs(s.timestamp) ?? undefined,
            start_time: shiftTs(s.start_time) ?? undefined,
          },
    );

    const events = baseEvents.map((e) => ({
      ...e,
      timestamp: shiftTs(e.timestamp) ?? undefined,
    }));

    const lengthsSource = lengthsEdit ?? baseLengths;
    const lengths = lengthsSource.map((l) => ({
      ...l,
      timestamp: shiftTs(l.timestamp) ?? undefined,
      start_time: shiftTs(l.start_time) ?? undefined,
    }));

    const newFileId = {
      ...baseFileId,
      type: fileType === "" ? baseFileId.type : Number(fileType),
      manufacturer: manufacturer === "" ? baseFileId.manufacturer : Number(manufacturer),
      serial_number:
        serialNumber === "" ? baseFileId.serial_number : Number(serialNumber),
      time_created: shiftTs(baseFileId.time_created) ?? undefined,
    };

    const updatedSport = base.sport
      ? {
          ...base.sport,
          sport: sport === "" ? base.sport.sport : Number(sport),
          sub_sport:
            subSport === "" ? base.sport.sub_sport : Number(subSport),
        }
      : base.sport;

    const updatedActivity = base.activity
      ? {
          ...base.activity,
          timestamp: shiftTs(base.activity.timestamp) ?? undefined,
          local_timestamp:
            shiftTs(base.activity.local_timestamp) ?? undefined,
          total_timer_time:
            sessions[0]?.total_timer_time ?? base.activity.total_timer_time,
          num_sessions: sessions.length || base.activity.num_sessions,
        }
      : base.activity;

    return {
      ...base,
      file_id: newFileId,
      records,
      laps,
      sessions,
      events,
      lengths,
      sport: updatedSport,
      activity: updatedActivity,
    };
  }

  async function handleSave(asNew: boolean) {
    const nextDoc = computeUpdatedDoc();
    if (asNew) {
      const newId = await addFit({
        name: name || `${file!.name} (modificato)`,
        uploadedAt: Date.now(),
        source: "edited",
        parentId: file!.id,
        doc: nextDoc,
      });
      toast.success(t("editor.toast.savedAsNew"));
      navigate(`/dashboard/${newId}`);
    } else {
      await updateFitDoc(file!.id!, nextDoc);
      if (name && name !== file!.name) await renameFit(file!.id!, name);
      toast.success(t("editor.toast.saved"));
      navigate(`/dashboard/${file!.id}`);
    }
  }

  const dirty = canUndo;
  const recordEditCount = overrides.size + insertions.length + mergedPartners.size + deleted.size;
  const timeShifted =
    origStartMs != null && fromLocalInput(startTime) !== origStartMs && startTime !== "";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Button asChild variant="ghost" size="sm" className="-ml-2 h-7">
            <Link to={`/dashboard/${fitId}`}>
              <ArrowLeft className="h-4 w-4" />
              {t("editor.back")}
            </Link>
          </Button>
          <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight">
            {t("editor.title", { name: file.name })}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>
              {dirty
                ? undoDepth === 1
                  ? t("editor.unsavedOne", { count: undoDepth })
                  : t("editor.unsavedMany", { count: undoDepth })
                : t("editor.noChanges")}
            </span>
            {timeShifted && <Badge variant="warning">{t("editor.badge.timeShifted")}</Badge>}
            {recordEditCount > 0 && (
              <Badge variant="warning">{t("editor.badge.recordEdits", { count: recordEditCount })}</Badge>
            )}
            {lapsEdit && <Badge variant="success">{t("editor.badge.lapsModified")}</Badge>}
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={undo}
            disabled={!canUndo}
            aria-label={t("editor.undo")}
            title={t("editor.undo")}
          >
            <Undo2 className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={redo}
            disabled={!canRedo}
            aria-label={t("editor.redo")}
            title={t("editor.redo")}
          >
            <Redo2 className="h-4 w-4" />
          </Button>
          <Button variant="outline" onClick={() => handleSave(true)}>
            <SaveAll className="h-4 w-4" />
            {t("editor.saveAsNew")}
          </Button>
          <Button onClick={() => handleSave(false)} disabled={!dirty}>
            <Save className="h-4 w-4" />
            {t("common.save")}
          </Button>
        </div>
      </div>

      <Tabs defaultValue="file">
        <TabsList>
          <TabsTrigger value="file">{t("editor.tabs.file")}</TabsTrigger>
          <TabsTrigger value="session">{t("editor.tabs.session")}</TabsTrigger>
          <TabsTrigger value="laps">
            {t("editor.tabs.laps")}{lapsEdit && " •"}
          </TabsTrigger>
          <TabsTrigger value="trim">{t("editor.tabs.trim")}</TabsTrigger>
          <TabsTrigger value="records">
            {t("editor.tabs.records")}
            {recordEditCount > 0 && (
              <span className="ml-2 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground">
                {recordEditCount}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="file" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("editor.fileMetadata")}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <Field label={t("editor.field.name")}>
                <Input value={name} onChange={(e) => patch("name", e.target.value)} />
              </Field>
              <Field label={t("editor.field.startTime")}>
                <Input
                  type="datetime-local"
                  value={startTime}
                  onChange={(e) => patch("startTime", e.target.value)}
                />
                <p className="text-[11px] text-muted-foreground">
                  {t("editor.field.startTimeHelp")}
                </p>
              </Field>
              <Field label={t("editor.field.fileType")}>
                <Select value={fileType} onValueChange={(v) => patch("fileType", v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(FILE_TYPES).map(([v, l]) => (
                      <SelectItem key={v} value={v}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label={t("editor.field.manufacturer")}>
                <Select value={manufacturer} onValueChange={(v) => patch("manufacturer", v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(MANUFACTURERS).map(([v, l]) => (
                      <SelectItem key={v} value={v}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label={t("editor.field.serialNumber")}>
                <Input
                  type="number"
                  value={serialNumber}
                  onChange={(e) => patch("serialNumber", e.target.value)}
                />
              </Field>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="session" className="mt-4">
          {(file.doc.sessions ?? []).length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t("editor.session")}</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2">
                <Field label={t("editor.field.sport")}>
                  <Select value={sport} onValueChange={(v) => patch("sport", v)}>
                    <SelectTrigger>
                      <SelectValue placeholder="—" />
                    </SelectTrigger>
                    <SelectContent>
                      {sportOptions(t).map((opt) => (
                        <SelectItem key={opt.code} value={String(opt.code)}>
                          {opt.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label={t("editor.field.subSport")}>
                  <Input
                    type="number"
                    value={subSport}
                    onChange={(e) => patch("subSport", e.target.value)}
                  />
                </Field>
                <Field label={t("editor.field.totalCalories")}>
                  <Input
                    type="number"
                    min={0}
                    max={65535}
                    value={totalCalories}
                    onChange={(e) => patch("totalCalories", e.target.value)}
                    placeholder="—"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {t("editor.field.totalCaloriesHelp")}
                  </p>
                </Field>
              </CardContent>
            </Card>
          ) : (
            <p className="text-sm text-muted-foreground">{t("editor.noSession")}</p>
          )}
        </TabsContent>

        <TabsContent value="laps" className="mt-4">
          {effectiveLaps.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("editor.noLaps")}</p>
          ) : swim ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t("editor.swimLaps")}</CardTitle>
                <p className="text-xs text-muted-foreground">{t("editor.swimLapsHelp")}</p>
              </CardHeader>
              <CardContent>
                <SwimLapsEditor
                  laps={effectiveLaps}
                  lengths={effectiveLengths}
                  records={records}
                  poolLength={file.doc.sessions?.[0]?.pool_length ?? null}
                  poolLengthUnit={file.doc.sessions?.[0]?.pool_length_unit ?? null}
                  currentFitId={fitId}
                  onChange={(payload) => {
                    setState((s) => {
                      const nextOverrides = payload.recordTimestampOverrides?.size
                        ? new Map(s.overrides)
                        : s.overrides;
                      if (payload.recordTimestampOverrides) {
                        for (const [idx, newTs] of payload.recordTimestampOverrides) {
                          const prev = nextOverrides.get(idx) ?? {};
                          nextOverrides.set(idx, { ...prev, timestamp: newTs });
                        }
                      }
                      const nextInsertions = payload.recordInsertions?.length
                        ? [...s.insertions, ...payload.recordInsertions]
                        : s.insertions;
                      return {
                        ...s,
                        lapsEdit: payload.laps,
                        lengthsEdit: payload.lengths,
                        overrides: nextOverrides,
                        insertions: nextInsertions,
                      };
                    });
                    if (payload.recordInsertions?.length) {
                      void runCoherenceOnImport(payload.recordInsertions.length);
                    }
                  }}
                />
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader className="flex-row items-start justify-between space-y-0">
                <CardTitle className="text-base">
                  {t("editor.lapTimeline", { count: effectiveLaps.length })}
                </CardTitle>
                <Button variant="outline" size="sm" onClick={() => setImportLapOpen(true)}>
                  {t("editor.importLap")}
                </Button>
              </CardHeader>
              <CardContent>
                <LapTimeline
                  laps={effectiveLaps}
                  firstTs={
                    effectiveLaps[0]?.start_time ??
                    firstRecordTs ??
                    file.doc.file_id?.time_created ??
                    null
                  }
                  lastTs={
                    effectiveLaps[effectiveLaps.length - 1]?.timestamp ??
                    lastRecordTs ??
                    null
                  }
                  onChange={(next) => patch("lapsEdit", next)}
                  onReset={() => patch("lapsEdit", null)}
                  isDirty={lapsEdit != null}
                />
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="trim" className="mt-4">
          {recordCount > 0 && firstRecordTs != null ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t("editor.trim")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  {t("editor.trimHelp", {
                    minutes: totalMinutes.toFixed(1),
                    count: recordCount,
                  })}
                </p>
                <div className="space-y-3">
                  <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
                    <span>{trim[0].toFixed(1)} min</span>
                    <span>{trim[1].toFixed(1)} min</span>
                  </div>
                  <Slider
                    min={0}
                    max={totalMinutes}
                    step={Math.max(totalMinutes / 1000, 0.1)}
                    value={trim}
                    onValueChange={(v) =>
                      patch("trim", [v[0], v[1]] as [number, number])
                    }
                  />
                </div>
              </CardContent>
            </Card>
          ) : (
            <p className="text-sm text-muted-foreground">{t("editor.trimEmpty")}</p>
          )}
        </TabsContent>

        <TabsContent value="records" className="mt-4">
          {recordCount > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t("editor.editRecords")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <RecordsOpsBar
                  baseRecords={records}
                  overrides={overrides}
                  onChangeOverrides={(next) => patch("overrides", next)}
                />
                <RecordsEditor
                  baseRecords={records}
                  overrides={overrides}
                  deleted={deleted}
                  insertions={insertions}
                  mergedPartners={mergedPartners}
                  onChangeOverrides={(next) => patch("overrides", next)}
                  onChangeDeleted={(next) => patch("deleted", next)}
                  onChangeInsertions={(next) => patch("insertions", next)}
                  onSplit={openSplit}
                  onMergeNext={openMerge}
                />
              </CardContent>
            </Card>
          ) : (
            <p className="text-sm text-muted-foreground">{t("editor.noRecords")}</p>
          )}
        </TabsContent>
      </Tabs>

      {dialog && (
        <RecordSplitMergeDialog
          open
          mode={dialog.mode}
          a={dialog.a}
          b={dialog.b}
          onCancel={() => setDialog(null)}
          onConfirm={confirmDialog}
        />
      )}

      <Dialog open={importLapOpen} onOpenChange={setImportLapOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("editor.importLapDialog")}</DialogTitle>
          </DialogHeader>
          <ImportLapContent
            currentFitId={fitId}
            sport={file.doc.sessions?.[0]?.sport ?? null}
            onImport={(lap) => handleImportNonSwimLap(lap)}
            onCancel={() => setImportLapOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}
