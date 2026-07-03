import type { AnalysisResult } from "../types/analyze";
import type { FitDocument } from "../types/fit";
import type { MergeAIResult, MergeResult } from "../types/merge";

async function throwIfError(resp: Response): Promise<Response> {
  if (!resp.ok) {
    let detail = resp.statusText;
    try {
      const body = await resp.json();
      if (body?.detail) detail = body.detail;
    } catch {
      // ignore
    }
    throw new Error(`${resp.status} ${detail}`);
  }
  return resp;
}

function jsonHeaders(extra?: Record<string, string>): HeadersInit {
  return { "Content-Type": "application/json", ...(extra ?? {}) };
}

export async function apiHealth(): Promise<{ status: string }> {
  const r = await fetch("/api/health").then(throwIfError);
  return r.json();
}

export interface ServerConfig {
  ai_provider: string;
  server_has_key?: Record<string, boolean>;
  server_defaults?: Record<string, string>;
}

export async function apiConfig(): Promise<ServerConfig> {
  const r = await fetch("/api/config").then(throwIfError);
  return r.json();
}

export async function parseFit(file: File): Promise<FitDocument> {
  const fd = new FormData();
  fd.append("file", file);
  const r = await fetch("/api/fit/parse", { method: "POST", body: fd }).then(throwIfError);
  return r.json();
}

export async function encodeFit(doc: FitDocument): Promise<Blob> {
  const r = await fetch("/api/fit/encode", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify(doc),
  }).then(throwIfError);
  return r.blob();
}

export async function mergeFits(
  docA: FitDocument,
  docB: FitDocument,
  gapThresholdSeconds = 60,
): Promise<MergeResult> {
  const r = await fetch("/api/merge", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({
      doc_a: docA,
      doc_b: docB,
      gap_threshold_seconds: gapThresholdSeconds,
    }),
  }).then(throwIfError);
  return r.json();
}

export async function analyzeFit(
  doc: FitDocument,
  aiHeaders?: Record<string, string>,
): Promise<AnalysisResult> {
  const r = await fetch("/api/analyze", {
    method: "POST",
    headers: jsonHeaders(aiHeaders),
    body: JSON.stringify(doc),
  }).then(throwIfError);
  return r.json();
}

export async function mergeFitsAI(
  docA: FitDocument,
  docB: FitDocument,
  hint: string | null,
  gapThresholdSeconds = 60,
  aiHeaders?: Record<string, string>,
): Promise<MergeAIResult> {
  const r = await fetch("/api/merge/ai", {
    method: "POST",
    headers: jsonHeaders(aiHeaders),
    body: JSON.stringify({
      doc_a: docA,
      doc_b: docB,
      gap_threshold_seconds: gapThresholdSeconds,
      hint,
    }),
  }).then(throwIfError);
  return r.json();
}

export interface CoherenceBoundary {
  start_index: number;
  end_index: number;
}

export interface CoherenceRequest {
  doc: FitDocument;
  boundaries: CoherenceBoundary[];
  fields?: string[];
  window_seconds?: number;
  use_ai?: boolean;
}

export interface RecordOverride {
  index: number;
  changes: Record<string, number | null>;
}

export interface CoherenceResult {
  overrides: RecordOverride[];
  blended_count: number;
  ai_available: boolean;
  ai_applied: boolean;
}

export async function coherence(
  req: CoherenceRequest,
  aiHeaders?: Record<string, string>,
): Promise<CoherenceResult> {
  const r = await fetch("/api/ai/coherence", {
    method: "POST",
    headers: jsonHeaders(aiHeaders),
    body: JSON.stringify(req),
  }).then(throwIfError);
  return r.json();
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
