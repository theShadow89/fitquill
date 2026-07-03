export interface Anomaly {
  type: string;
  description: string;
  details: Record<string, unknown>;
}

export interface Suggestion {
  target: string;
  suggested_value: unknown;
  rationale: string;
  confidence: number;
}

export interface AnalysisResult {
  anomalies: Anomaly[];
  suggestions: Suggestion[];
  ai_available: boolean;
}
