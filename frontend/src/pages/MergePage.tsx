import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, RotateCcw, Save } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  MergeLapEditor,
  buildSelectedDoc,
  defaultSelection,
  type LapSelection,
} from "../components/MergeLapEditor";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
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
import { addFit, listFits, type StoredFit } from "../db/library";
import { sportName } from "../lib/fit-enums";
import { useT, type T } from "../lib/i18n";

export function MergePage() {
  const t = useT();
  const files = useLiveQuery(() => listFits(), []);
  const [idA, setIdA] = useState<string>("");
  const [idB, setIdB] = useState<string>("");
  const [selection, setSelection] = useState<LapSelection[]>([]);
  const [startTimeOverride, setStartTimeOverride] = useState<number | null>(null);
  const navigate = useNavigate();

  const byId = useMemo(
    () => new Map((files ?? []).map((f) => [String(f.id ?? ""), f] as const)),
    [files],
  );
  const fileA = idA ? byId.get(idA) : undefined;
  const fileB = idB ? byId.get(idB) : undefined;
  const ready = !!fileA && !!fileB && fileA.id !== fileB.id;

  // Reset selection when files change
  useEffect(() => {
    if (!fileA || !fileB) {
      setSelection([]);
      setStartTimeOverride(null);
      return;
    }
    setSelection(defaultSelection(fileA.doc, fileB.doc));
    setStartTimeOverride(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileA?.id, fileB?.id]);

  const effective = useMemo(() => {
    if (!fileA || !fileB) return null;
    return buildSelectedDoc(fileA.doc, fileB.doc, selection, startTimeOverride);
  }, [fileA, fileB, selection, startTimeOverride]);

  const baseFirstTs = useMemo(() => {
    if (!effective || effective.records.length === 0) return null;
    for (const r of effective.records) if (r.timestamp != null) return r.timestamp;
    return null;
  }, [effective]);

  const defaultSize = useMemo(
    () =>
      fileA && fileB
        ? (fileA.doc.laps?.length ?? 0) + (fileB.doc.laps?.length ?? 0)
        : 0,
    [fileA, fileB],
  );
  const editsCount =
    Math.abs(selection.length - defaultSize) + (startTimeOverride != null ? 1 : 0);

  function resetEdits() {
    if (!fileA || !fileB) return;
    setSelection(defaultSelection(fileA.doc, fileB.doc));
    setStartTimeOverride(null);
  }

  async function handleSave() {
    if (!effective || !fileA || !fileB) return;
    if (effective.records.length === 0 || effective.laps.length === 0) {
      toast.error(t("merge.lap.empty"));
      return;
    }
    const name = `${stripExt(fileA.name)} + ${stripExt(fileB.name)}.fit`;
    const id = await addFit({
      name,
      uploadedAt: Date.now(),
      source: "merged",
      parentId: fileA.id,
      doc: effective,
      notes: `merged: ${effective.laps.length} laps, ${effective.records.length} records`,
    });
    toast.success(t("merge.toast.saved"), { description: name });
    navigate(`/dashboard/${id}`);
  }

  if (files === undefined) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-1/3" />
        <Skeleton className="h-36 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 h-7">
          <Link to="/">
            <ArrowLeft className="h-4 w-4" />
            {t("nav.library")}
          </Link>
        </Button>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{t("merge.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("merge.lap.help")}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <FilePicker
          label={t("merge.sessionA")}
          files={files}
          value={idA}
          onChange={setIdA}
          other={idB}
          tFn={t}
        />
        <FilePicker
          label={t("merge.sessionB")}
          files={files}
          value={idB}
          onChange={setIdB}
          other={idA}
          tFn={t}
        />
      </div>

      {!ready ? (
        <Card>
          <CardContent className="p-6 text-center text-sm text-muted-foreground">
            {t("merge.cherryPick.runFirst")}
          </CardContent>
        </Card>
      ) : effective ? (
        <>
          <Card>
            <CardHeader className="flex-row items-center justify-between gap-2 space-y-0">
              <CardTitle className="text-base">{t("merge.lap.result")}</CardTitle>
              <div className="flex items-center gap-2">
                {editsCount > 0 && <Badge variant="warning">{editsCount}</Badge>}
                {editsCount > 0 && (
                  <Button variant="outline" size="sm" onClick={resetEdits}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t("merge.editor.resetEdits")}
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <MergeLapEditor
                docA={fileA!.doc}
                docB={fileB!.doc}
                selected={selection}
                onChange={setSelection}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("merge.editor.startTime")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">
                    {t("merge.editor.startTime")}
                  </Label>
                  <Input
                    type="datetime-local"
                    value={
                      startTimeOverride != null
                        ? toLocalInput(startTimeOverride)
                        : baseFirstTs != null
                        ? toLocalInput(baseFirstTs)
                        : ""
                    }
                    onChange={(e) => setStartTimeOverride(fromLocalInput(e.target.value))}
                    className="max-w-xs"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {t("merge.editor.startTimeHelp")}
                  </p>
                </div>
                {startTimeOverride != null && (
                  <div className="flex items-end">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setStartTimeOverride(null)}
                      className="h-9"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {t("common.reset")}
                    </Button>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("merge.result")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <Stat
                  label={t("merge.editor.totalDistance")}
                  value={fmtDistance(effective.sessions?.[0]?.total_distance ?? null)}
                />
                <Stat
                  label={t("merge.editor.totalDuration")}
                  value={fmtDuration(effective.sessions?.[0]?.total_elapsed_time ?? null)}
                />
                <Stat
                  label={t("merge.editor.recordsKept")}
                  value={`${effective.records.length}`}
                />
                <Stat
                  label={t("merge.editor.lapsKept")}
                  value={`${effective.laps.length}`}
                />
              </div>
              <Button
                onClick={handleSave}
                disabled={effective.records.length === 0 || effective.laps.length === 0}
                className="w-full sm:w-auto"
              >
                <Save className="h-4 w-4" />
                {t("merge.saveAsNew")}
              </Button>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}

function FilePicker({
  label,
  files,
  value,
  onChange,
  other,
  tFn,
}: {
  label: string;
  files: StoredFit[];
  value: string;
  onChange: (id: string) => void;
  other: string;
  tFn: T;
}) {
  const selected = files.find((f) => String(f.id ?? "") === value);
  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <Label>{label}</Label>
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger>
            <SelectValue placeholder={tFn("merge.selectFile")} />
          </SelectTrigger>
          <SelectContent>
            {files.length === 0 ? (
              <div className="p-3 text-sm text-muted-foreground">{tFn("merge.noFiles")}</div>
            ) : (
              files.map((f) => (
                <SelectItem
                  key={f.id}
                  value={String(f.id ?? "")}
                  disabled={String(f.id ?? "") === other}
                >
                  {f.name}
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
        {selected ? <Preview file={selected} tFn={tFn} /> : <PreviewSkeleton tFn={tFn} />}
      </CardContent>
    </Card>
  );
}

function Preview({ file, tFn }: { file: StoredFit; tFn: T }) {
  const s = file.doc.sessions?.[0];
  const dist = s?.total_distance != null ? `${(s.total_distance / 1000).toFixed(2)} km` : "—";
  const dur =
    s?.total_elapsed_time != null ? `${Math.round(s.total_elapsed_time / 60)} min` : "—";
  const lapsCount = file.doc.laps?.length ?? 0;
  return (
    <div className="rounded-md border bg-muted/20 px-3 py-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-medium">{file.name}</span>
        <Badge variant="outline">{sportName(tFn, s?.sport, file.doc.sport?.sport_name)}</Badge>
      </div>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
        <span>{tFn("merge.lap.totalLaps", { count: lapsCount })}</span>
        <span>{tFn("library.records", { count: (file.doc.records ?? []).length })}</span>
        <span>{dist}</span>
        <span>{dur}</span>
      </div>
    </div>
  );
}

function PreviewSkeleton({ tFn }: { tFn: T }) {
  return (
    <div className="rounded-md border border-dashed bg-muted/10 px-3 py-2 text-sm text-muted-foreground">
      {tFn("merge.noFileSelected")}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border bg-muted/20 p-3">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function fmtDistance(m: number | null | undefined): string {
  if (m == null || !Number.isFinite(m) || m < 0) return "—";
  if (m >= 1000) return `${(m / 1000).toFixed(2)} km`;
  return `${Math.round(m)} m`;
}

function fmtDuration(s: number | null | undefined): string {
  if (s == null || !Number.isFinite(s) || s < 0) return "—";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  if (h > 0) return `${h}h ${m}m ${sec}s`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

function stripExt(name: string): string {
  return name.replace(/\.fit$/i, "");
}

function toLocalInput(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInput(s: string): number | null {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}
