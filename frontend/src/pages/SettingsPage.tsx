import { CheckCircle2, Eye, EyeOff, Save } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { apiConfig, type ServerConfig } from "../api/client";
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
import {
  DEFAULT_SETTINGS,
  ENDPOINT_HINTS,
  MODEL_SUGGESTIONS,
  PROVIDER_LABELS,
  loadAISettings,
  saveAISettings,
  type AIProviderKind,
  type AISettings,
} from "../lib/ai-settings";
import { useT } from "../lib/i18n";

export function SettingsPage() {
  const t = useT();
  const [settings, setSettings] = useState<AISettings>(() => loadAISettings());
  const [serverCfg, setServerCfg] = useState<ServerConfig | null>(null);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    apiConfig()
      .then(setServerCfg)
      .catch(() => setServerCfg(null));
  }, []);

  function update<K extends keyof AISettings>(key: K, value: AISettings[K]) {
    setSettings((s) => ({ ...s, [key]: value }));
  }

  function handleSave() {
    saveAISettings(settings);
    toast.success(t("settings.saved"));
  }

  function handleReset() {
    setSettings({ ...DEFAULT_SETTINGS });
  }

  const currentServerProvider = serverCfg?.ai_provider ?? "none";
  const serverHasKey = serverCfg?.server_has_key ?? {};
  const serverDefaults = serverCfg?.server_defaults ?? {};

  return (
    <div className="space-y-6 max-w-2xl">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">{t("settings.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("settings.subtitle")}</p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("settings.provider.title")}</CardTitle>
          <p className="text-xs text-muted-foreground">
            {t("settings.provider.current", { provider: currentServerProvider })}
            {currentServerProvider !== "none" && <> {t("settings.provider.useServer")}</>}
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label>{t("settings.provider.label")}</Label>
            <Select
              value={settings.provider}
              onValueChange={(v) => update("provider", v as AIProviderKind)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(PROVIDER_LABELS) as AIProviderKind[]).map((p) => (
                  <SelectItem key={p} value={p}>
                    {p === "server" ? t("settings.provider.server") : PROVIDER_LABELS[p]}
                    {p === "server" && currentServerProvider !== "none" && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        ({currentServerProvider})
                      </span>
                    )}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {settings.provider !== "server" && (
            <>
              {settings.provider !== "ollama" && (
                <div className="space-y-1.5">
                  <Label>{t("settings.apiKey")}</Label>
                  <div className="flex gap-2">
                    <Input
                      type={showKey ? "text" : "password"}
                      value={settings.apiKey}
                      onChange={(e) => update("apiKey", e.target.value)}
                      placeholder={
                        settings.provider === "claude"
                          ? "sk-ant-..."
                          : settings.provider === "openai"
                          ? "sk-..."
                          : ""
                      }
                      autoComplete="off"
                    />
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => setShowKey((v) => !v)}
                      aria-label={showKey ? t("settings.apiKey.hide") : t("settings.apiKey.show")}
                    >
                      {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </Button>
                  </div>
                  {serverHasKey[settings.provider] && (
                    <p className="text-[11px] text-emerald-500 flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" />
                      {t("settings.apiKey.envHint", { provider: settings.provider })}
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <Label>{t("settings.model")}</Label>
                <Input
                  value={settings.model}
                  onChange={(e) => update("model", e.target.value)}
                  placeholder={
                    MODEL_SUGGESTIONS[settings.provider]?.[0] ??
                    (settings.provider === "claude"
                      ? serverDefaults.claude_model
                      : settings.provider === "openai"
                      ? serverDefaults.openai_model
                      : serverDefaults.ollama_model) ??
                    ""
                  }
                  list={`models-${settings.provider}`}
                />
                <datalist id={`models-${settings.provider}`}>
                  {(MODEL_SUGGESTIONS[settings.provider] ?? []).map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
                <p className="text-[11px] text-muted-foreground">
                  {t("settings.model.suggested", {
                    models: (MODEL_SUGGESTIONS[settings.provider] ?? []).join(", ") || "—",
                  })}
                </p>
              </div>

              {settings.provider !== "claude" && (
                <div className="space-y-1.5">
                  <Label>{t("settings.endpoint")}</Label>
                  <Input
                    value={settings.endpoint}
                    onChange={(e) => update("endpoint", e.target.value)}
                    placeholder={
                      settings.provider === "ollama"
                        ? serverDefaults.ollama_url ?? "http://localhost:11434"
                        : "https://api.openai.com/v1"
                    }
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {ENDPOINT_HINTS[settings.provider]}
                  </p>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("settings.automation.title")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.autoCoherenceOnImport}
              onChange={(e) => update("autoCoherenceOnImport", e.target.checked)}
              className="mt-1 h-4 w-4 accent-primary"
            />
            <div>
              <div className="text-sm font-medium">{t("settings.autoCoherence.title")}</div>
              <div className="text-xs text-muted-foreground">{t("settings.autoCoherence.body")}</div>
            </div>
          </label>
          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.autoAnalyze}
              onChange={(e) => update("autoAnalyze", e.target.checked)}
              className="mt-1 h-4 w-4 accent-primary"
            />
            <div>
              <div className="text-sm font-medium">{t("settings.autoAnalyze.title")}</div>
              <div className="text-xs text-muted-foreground">{t("settings.autoAnalyze.body")}</div>
            </div>
          </label>
        </CardContent>
      </Card>

      <div className="flex gap-2">
        <Button onClick={handleSave}>
          <Save className="h-4 w-4" />
          {t("common.save")}
        </Button>
        <Button variant="outline" onClick={handleReset}>
          {t("settings.reset")}
        </Button>
      </div>
    </div>
  );
}
