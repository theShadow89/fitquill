export type AIProviderKind = "claude" | "openai" | "ollama" | "server";

export interface AISettings {
  provider: AIProviderKind;
  apiKey: string;
  model: string;
  endpoint: string;
  autoCoherenceOnImport: boolean;
  autoAnalyze: boolean;
}

const STORAGE_KEY = "fit-quill-ai-settings-v1";

export const DEFAULT_SETTINGS: AISettings = {
  provider: "server",
  apiKey: "",
  model: "",
  endpoint: "",
  autoCoherenceOnImport: true,
  autoAnalyze: false,
};

export function loadAISettings(): AISettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveAISettings(s: AISettings): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
}

/**
 * Build request headers with user-selected AI config, if any.
 * If provider is "server", no headers are sent and the backend uses its env defaults.
 */
export function aiHeaders(settings: AISettings | null): Record<string, string> {
  if (!settings || settings.provider === "server") return {};
  const h: Record<string, string> = { "X-AI-Provider": settings.provider };
  if (settings.apiKey) h["X-AI-Api-Key"] = settings.apiKey;
  if (settings.model) h["X-AI-Model"] = settings.model;
  if (settings.endpoint) h["X-AI-Endpoint"] = settings.endpoint;
  return h;
}

/**
 * Best-effort check that AI calls would actually succeed.
 * - "server" mode: backend says ai_provider != "none" AND has env key for that provider.
 * - User mode: client-side provider chosen, plus either an API key in settings
 *   or a server-stored env key for that provider, or ollama (no key required).
 */
export function isAIConfigured(
  settings: AISettings | null,
  serverConfig: { ai_provider?: string; server_has_key?: Record<string, boolean> } | null,
): boolean {
  if (!settings) return false;
  if (settings.provider === "server") {
    if (!serverConfig) return false;
    const p = serverConfig.ai_provider;
    if (!p || p === "none") return false;
    return Boolean(serverConfig.server_has_key?.[p]);
  }
  if (settings.provider === "ollama") return true;
  if (settings.apiKey) return true;
  return Boolean(serverConfig?.server_has_key?.[settings.provider]);
}

export const PROVIDER_LABELS: Record<AIProviderKind, string> = {
  server: "Usa config server (env)",
  claude: "Anthropic Claude",
  openai: "OpenAI / compatibile",
  ollama: "Ollama (locale o remoto)",
};

export const MODEL_SUGGESTIONS: Record<Exclude<AIProviderKind, "server">, string[]> = {
  claude: [
    "claude-opus-4-7",
    "claude-sonnet-4-6",
    "claude-haiku-4-5",
  ],
  openai: ["gpt-4o-mini", "gpt-4o", "gpt-4-turbo"],
  ollama: ["llama3.1:8b", "llama3.1:70b", "qwen2.5:7b", "mistral:7b"],
};

export const ENDPOINT_HINTS: Record<Exclude<AIProviderKind, "server">, string> = {
  claude: "(non applicabile: Anthropic usa endpoint fisso)",
  openai: "https://api.openai.com/v1 (default) · proxy / Azure / LiteLLM custom qui",
  ollama: "http://localhost:11434 o URL del tuo server Ollama",
};
