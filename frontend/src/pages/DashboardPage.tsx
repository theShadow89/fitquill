import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, Calendar, Download, Pencil } from "lucide-react";
import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { encodeFit, triggerDownload } from "../api/client";
import { AIPanel } from "../components/AIPanel";
import { ChartPanel } from "../components/ChartPanel";
import { FitExplorer } from "../components/FitExplorer";
import { HoverProvider } from "../components/hover-context";
import { HrvChart } from "../components/HrvChart";
import { MapView } from "../components/MapView";
import { SessionSummary } from "../components/SessionSummary";
import { SwimChartsPanel } from "../components/SwimChartsPanel";
import { SwimPanel } from "../components/SwimPanel";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Skeleton } from "../components/ui/skeleton";
import { getFit } from "../db/library";
import { isSwimming } from "../lib/fit-enums";
import { getLang, useT } from "../lib/i18n";

export function DashboardPage() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const fitId = id ? Number(id) : undefined;
  const file = useLiveQuery(() => (fitId ? getFit(fitId) : undefined), [fitId]);

  const records = useMemo(() => file?.doc?.records ?? [], [file]);

  if (!fitId) return <p>{t("common.missingId")}</p>;
  if (file === undefined) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }
  if (!file) return <p>{t("common.notFound")}</p>;

  async function handleDownload() {
    if (!file) return;
    try {
      const blob = await encodeFit(file.doc);
      const name = file.name.endsWith(".fit") ? file.name : `${file.name}.fit`;
      triggerDownload(blob, name);
      toast.success(t("library.toast.downloadStarted"), { description: name });
    } catch (e) {
      toast.error(t("library.toast.downloadFailed"), { description: (e as Error).message });
    }
  }

  const sport = file.doc.sessions?.[0]?.sport;
  const swim = isSwimming(sport);
  const hasRecords = records.length > 0;
  const hasGps = records.some((r) => r.position_lat != null);
  const lengths = file.doc.lengths ?? [];

  return (
    <HoverProvider>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Button asChild variant="ghost" size="sm" className="-ml-2 h-7">
              <Link to="/">
                <ArrowLeft className="h-4 w-4" />
                {t("dashboard.back")}
              </Link>
            </Button>
            <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight" title={file.name}>
              {file.name}
            </h1>
            {(() => {
              const ts =
                file.doc.file_id?.time_created ??
                file.doc.sessions?.[0]?.start_time ??
                null;
              if (ts == null) return null;
              const d = new Date(ts);
              const label = d.toLocaleString(getLang(), {
                year: "numeric",
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              });
              return (
                <div className="mt-1 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Calendar className="h-3.5 w-3.5" />
                  {label}
                </div>
              );
            })()}
            {(() => {
              // If the device provided a custom sport name (different from the
              // default we'd derive from the integer code), show it next to the
              // date. Useful for files where sport=GENERIC and the real
              // activity is encoded in text.
              const customName = file.doc.sport?.sport_name?.trim();
              if (!customName) return null;
              return (
                <div className="mt-0.5 text-xs text-muted-foreground/80 italic">
                  &ldquo;{customName}&rdquo;
                </div>
              );
            })()}
          </div>
          <div className="flex gap-2">
            <Button asChild variant="outline">
              <Link to={`/edit/${fitId}`}>
                <Pencil className="h-4 w-4" />
                {t("dashboard.edit")}
              </Link>
            </Button>
            <Button onClick={handleDownload}>
              <Download className="h-4 w-4" />
              {t("dashboard.download")}
            </Button>
          </div>
        </div>

        <SessionSummary doc={file.doc} />

        {swim && <SwimPanel doc={file.doc} />}

        {hasGps && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("dashboard.gps")}</CardTitle>
            </CardHeader>
            <CardContent>
              <MapView records={records} climbPros={file.doc.climb_pros ?? []} />
            </CardContent>
          </Card>
        )}

        {swim && lengths.length > 0 && (
          <SwimChartsPanel lengths={lengths} poolLength={file.doc.sessions?.[0]?.pool_length ?? null} />
        )}

        {hasRecords && <ChartPanel records={records} sport={sport} />}

        {(file.doc.hrvs?.length ?? 0) > 0 && <HrvChart hrvs={file.doc.hrvs} />}

        <FitExplorer doc={file.doc} />

        <AIPanel doc={file.doc} />
      </div>
    </HoverProvider>
  );
}
