import { AlertTriangle, Check, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { analyzeFit, apiConfig, type ServerConfig } from "../api/client";
import { aiHeaders, isAIConfigured, loadAISettings } from "../lib/ai-settings";
import { useT } from "../lib/i18n";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Skeleton } from "./ui/skeleton";
import type { AnalysisResult } from "../types/analyze";
import type { FitDocument } from "../types/fit";

interface Props {
  doc: FitDocument;
}

export function AIPanel({ doc }: Props) {
  const t = useT();
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [ignored, setIgnored] = useState<Set<string>>(new Set());
  const [serverCfg, setServerCfg] = useState<ServerConfig | null>(null);
  const [cfgLoaded, setCfgLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    apiConfig()
      .then((c) => {
        if (active) setServerCfg(c);
      })
      .catch(() => {
        // ignore — treated as no AI
      })
      .finally(() => {
        if (active) setCfgLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const aiAvailable = isAIConfigured(loadAISettings(), serverCfg);

  const run = useCallback(async () => {
    setBusy(true);
    try {
      const r = await analyzeFit(doc, aiHeaders(loadAISettings()));
      setResult(r);
      if (r.anomalies.length === 0 && r.suggestions.length === 0) {
        toast.success(t("ai.toast.noAnomalies.title"), {
          description: t("ai.toast.noAnomalies.body"),
        });
      }
    } catch (e) {
      toast.error(t("ai.toast.failed"), { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }, [doc, t]);

  useEffect(() => {
    if (!cfgLoaded) return;
    if (!aiAvailable) return;
    const s = loadAISettings();
    if (s.autoAnalyze && !result && !busy) {
      run();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfgLoaded, aiAvailable]);

  function toggleIgnore(key: string) {
    setIgnored((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  // Wait for the config probe before deciding whether to render anything,
  // so the panel doesn't flash in and out on first paint.
  if (!cfgLoaded) return null;
  if (!aiAvailable) return null;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <CardTitle className="text-base">{t("ai.title")}</CardTitle>
        </div>
        <Button onClick={run} disabled={busy} size="sm">
          {busy ? t("ai.analyzing") : result ? t("ai.reanalyze") : t("ai.analyze")}
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {busy && !result && (
          <div className="space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        )}

        {result && (
          <>
            <section>
              <SectionTitle>{t("ai.anomalies", { count: result.anomalies.length })}</SectionTitle>
              {result.anomalies.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("ai.noAnomalies")}</p>
              ) : (
                <ul className="space-y-1.5">
                  {result.anomalies.map((a, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2 rounded-md border bg-muted/30 px-3 py-2 text-sm"
                    >
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                      <div className="min-w-0">
                        <Badge variant="outline" className="mr-2 font-mono text-[10px]">
                          {a.type}
                        </Badge>
                        {a.description}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {result.ai_available && (
              <section>
                <SectionTitle>{t("ai.suggestions", { count: result.suggestions.length })}</SectionTitle>
                {result.suggestions.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t("ai.noSuggestions")}</p>
                ) : (
                  <ul className="space-y-2">
                    {result.suggestions.map((s, i) => {
                      const key = `${s.target}-${i}`;
                      const ign = ignored.has(key);
                      return (
                        <li
                          key={key}
                          className={
                            "rounded-md border bg-muted/20 p-3 text-sm transition-opacity " +
                            (ign ? "opacity-40" : "")
                          }
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-mono text-xs text-muted-foreground">
                                {s.target}
                              </div>
                              <div className="mt-0.5 flex items-center gap-2">
                                <span className="font-medium">
                                  → {String(s.suggested_value ?? "—")}
                                </span>
                                <Badge variant="outline" className="text-[10px]">
                                  {t("ai.confidence", { pct: Math.round(s.confidence * 100) })}
                                </Badge>
                              </div>
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              aria-label={ign ? t("ai.restore") : t("ai.ignore")}
                              onClick={() => toggleIgnore(key)}
                            >
                              {ign ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
                            </Button>
                          </div>
                          <div className="mt-1 text-xs text-muted-foreground">{s.rationale}</div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}
          </>
        )}

        {!result && !busy && (
          <p className="text-sm text-muted-foreground">{t("ai.idle")}</p>
        )}
      </CardContent>
    </Card>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mb-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
      {children}
    </h3>
  );
}
