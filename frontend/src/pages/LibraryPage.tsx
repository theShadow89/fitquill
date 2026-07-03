import { useLiveQuery } from "dexie-react-hooks";
import {
  Activity,
  Clock,
  Download,
  GitMerge,
  MapPin,
  MoreVertical,
  Pencil,
  Route,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { encodeFit, triggerDownload } from "../api/client";
import { FileUpload } from "../components/FileUpload";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import { Skeleton } from "../components/ui/skeleton";
import { deleteFit, listFits, type StoredFit } from "../db/library";
import { sportName } from "../lib/fit-enums";
import { getLang, useT, type T } from "../lib/i18n";

function formatDate(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleDateString(getLang(), {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function sourceLabel(t: T, src: StoredFit["source"]): string {
  return src === "edited" ? t("library.source.edited") : src === "merged" ? t("library.source.merged") : t("library.source.original");
}

function sourceVariant(src: StoredFit["source"]) {
  return src === "edited" ? "warning" : src === "merged" ? "success" : "secondary";
}

function fmtDistance(m?: number | null): string {
  return m != null ? `${(m / 1000).toFixed(2)} km` : "—";
}

function fmtDuration(s?: number | null): string {
  if (s == null) return "—";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function LibraryPage() {
  const t = useT();
  const files = useLiveQuery(() => listFits(), []);
  const [toDelete, setToDelete] = useState<StoredFit | null>(null);

  async function handleDownload(f: StoredFit) {
    try {
      const blob = await encodeFit(f.doc);
      const name = f.name.endsWith(".fit") ? f.name : `${f.name}.fit`;
      triggerDownload(blob, name);
      toast.success(t("library.toast.downloadStarted"), { description: name });
    } catch (e) {
      toast.error(t("library.toast.downloadFailed"), { description: (e as Error).message });
    }
  }

  async function handleConfirmDelete() {
    if (!toDelete?.id) return;
    await deleteFit(toDelete.id);
    toast.success(t("library.toast.fileDeleted"), { description: toDelete.name });
    setToDelete(null);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">{t("library.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("library.subtitle")}</p>
      </header>

      <div className="grid gap-4 md:grid-cols-[1fr_auto]">
        <FileUpload />
        <div className="hidden md:flex md:items-end">
          <Button asChild variant="outline" className="h-full">
            <Link to="/merge">
              <GitMerge className="h-4 w-4" />
              {t("library.merge")}
            </Link>
          </Button>
        </div>
      </div>

      {files === undefined ? (
        <div className="grid gap-3 md:grid-cols-2">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : files.length === 0 ? (
        <EmptyState />
      ) : (
        <GroupedLibrary
          files={files}
          onDownload={handleDownload}
          onDelete={(f) => setToDelete(f)}
        />
      )}

      <Dialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("library.delete.title")}</DialogTitle>
            <DialogDescription>{t("library.delete.body")}</DialogDescription>
          </DialogHeader>
          <div className="rounded-md border bg-muted/30 px-3 py-2 text-sm">
            <div className="font-medium">{toDelete?.name}</div>
            <div className="text-xs text-muted-foreground">
              {t("library.delete.meta", {
                count: (toDelete?.doc.records ?? []).length,
                date: toDelete ? formatDate(toDelete.uploadedAt) : "",
              })}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToDelete(null)}>
              {t("common.cancel")}
            </Button>
            <Button variant="destructive" onClick={handleConfirmDelete}>
              {t("common.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const SPORT_GROUP_ORDER = [1, 2, 5, 11, 17, 4, 10, 0];

function GroupedLibrary({
  files,
  onDownload,
  onDelete,
}: {
  files: StoredFit[];
  onDownload: (f: StoredFit) => void;
  onDelete: (f: StoredFit) => void;
}) {
  const t = useT();
  const groups = useMemo(() => {
    const map = new Map<string, { sport: number | null; files: StoredFit[] }>();
    for (const f of files) {
      const sport = f.doc.sessions?.[0]?.sport ?? null;
      const key = sport == null ? "other" : String(sport);
      if (!map.has(key)) map.set(key, { sport, files: [] });
      map.get(key)!.files.push(f);
    }
    const entries = [...map.values()];
    // Sort within each group by uploadedAt desc
    for (const g of entries) {
      g.files.sort((a, b) => b.uploadedAt - a.uploadedAt);
    }
    // Sort groups: known sports in canonical order, then unknown by frequency, "other" last
    return entries.sort((a, b) => {
      if (a.sport == null && b.sport != null) return 1;
      if (b.sport == null && a.sport != null) return -1;
      if (a.sport == null && b.sport == null) return 0;
      const ai = SPORT_GROUP_ORDER.indexOf(a.sport!);
      const bi = SPORT_GROUP_ORDER.indexOf(b.sport!);
      const aRank = ai === -1 ? 100 + a.sport! : ai;
      const bRank = bi === -1 ? 100 + b.sport! : bi;
      return aRank - bRank;
    });
  }, [files]);

  return (
    <div className="space-y-6">
      {groups.map((g) => {
        const heading =
          g.sport == null
            ? t("library.group.other")
            : sportName(t, g.sport, g.files[0]?.doc.sport?.sport_name);
        return (
          <section key={g.sport ?? "other"} className="space-y-3">
            <div className="flex items-baseline justify-between gap-3 border-b pb-1">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                {heading}
              </h2>
              <span className="text-xs tabular-nums text-muted-foreground">
                {t("library.group.count", { count: g.files.length })}
              </span>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {g.files.map((f) => (
                <FileCard
                  key={f.id}
                  file={f}
                  onDownload={() => onDownload(f)}
                  onDelete={() => onDelete(f)}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function FileCard({
  file,
  onDownload,
  onDelete,
}: {
  file: StoredFit;
  onDownload: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  const session = file.doc.sessions?.[0];
  const records = file.doc.records ?? [];
  const hasGps = records.some((r) => r.position_lat != null);
  return (
    <Card className="overflow-hidden transition-colors hover:border-primary/40">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Link
                to={`/dashboard/${file.id}`}
                className="truncate font-medium hover:text-primary"
                title={file.name}
              >
                {file.name}
              </Link>
              <Badge variant={sourceVariant(file.source) as "secondary"}>
                {sourceLabel(t, file.source)}
              </Badge>
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              {(() => {
                const ts =
                  file.doc.file_id?.time_created ??
                  file.doc.sessions?.[0]?.start_time ??
                  null;
                return ts != null ? formatDate(ts) : formatDate(file.uploadedAt);
              })()}
            </div>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={t("nav.fileActions")}>
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link to={`/dashboard/${file.id}`}>{t("library.action.open")}</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to={`/edit/${file.id}`}>
                  <Pencil />
                  {t("library.action.edit")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onDownload}>
                <Download />
                {t("library.action.download")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onDelete} className="text-destructive focus:text-destructive">
                <Trash2 />
                {t("library.action.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div
          className={
            session?.total_ascent != null
              ? "mt-3 grid grid-cols-4 gap-2 text-sm"
              : "mt-3 grid grid-cols-3 gap-2 text-sm"
          }
        >
          <Stat
            icon={<Activity className="h-3.5 w-3.5" />}
            value={sportName(t, session?.sport, file.doc.sport?.sport_name)}
          />
          <Stat
            icon={<Route className="h-3.5 w-3.5" />}
            value={fmtDistance(session?.total_distance)}
          />
          <Stat
            icon={<Clock className="h-3.5 w-3.5" />}
            value={fmtDuration(session?.total_elapsed_time)}
          />
          {session?.total_ascent != null && (
            <Stat
              icon={<TrendingUp className="h-3.5 w-3.5" />}
              value={`${session.total_ascent} m`}
            />
          )}
        </div>

        <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
          <span>{t("library.records", { count: records.length })}</span>
          {hasGps && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" /> GPS
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function Stat({ icon, value }: { icon: React.ReactNode; value: string }) {
  return (
    <div className="flex items-center gap-1.5 truncate">
      <span className="text-muted-foreground">{icon}</span>
      <span className="truncate">{value}</span>
    </div>
  );
}

function EmptyState() {
  const t = useT();
  return (
    <div className="rounded-lg border border-dashed p-10 text-center">
      <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-full bg-muted">
        <Activity className="h-5 w-5 text-muted-foreground" />
      </div>
      <div className="font-medium">{t("library.empty.title")}</div>
      <div className="mt-1 text-sm text-muted-foreground">{t("library.empty.body")}</div>
    </div>
  );
}
