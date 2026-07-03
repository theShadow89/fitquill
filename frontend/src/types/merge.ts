import type { FitDocument } from "./fit";

export type ConflictType =
  | "large_gap"
  | "overlap"
  | "sport_mismatch"
  | "manufacturer_mismatch"
  | "empty_document";

export interface MergeConflict {
  type: ConflictType;
  description: string;
  details: Record<string, unknown>;
}

export interface MergeResult {
  document: FitDocument;
  conflicts: MergeConflict[];
}

export interface MergeAIDecision {
  conflict_index: number;
  resolution: "use_a" | "use_b" | "bridge" | "keep_merged" | "flag";
  rationale: string;
  confidence: number;
}

export interface MergeAIResult {
  document: FitDocument;
  conflicts: MergeConflict[];
  ai_decisions: MergeAIDecision[];
  ai_available: boolean;
}
