from typing import Any, Literal

from pydantic import BaseModel

from app.schemas.fit import FitDocument

ConflictType = Literal[
    "large_gap",
    "overlap",
    "sport_mismatch",
    "manufacturer_mismatch",
    "empty_document",
]


class MergeConflict(BaseModel):
    type: ConflictType
    description: str
    details: dict[str, Any] = {}


class MergeRequest(BaseModel):
    doc_a: FitDocument
    doc_b: FitDocument
    gap_threshold_seconds: float = 60.0


class MergeResult(BaseModel):
    document: FitDocument
    conflicts: list[MergeConflict]


class MergeAIRequest(BaseModel):
    doc_a: FitDocument
    doc_b: FitDocument
    gap_threshold_seconds: float = 60.0
    hint: str | None = None


class MergeAIDecision(BaseModel):
    conflict_index: int
    resolution: str  # e.g. "use_a", "use_b", "bridge", "keep_merged", "flag"
    rationale: str
    confidence: float = 0.5


class MergeAIResult(BaseModel):
    document: FitDocument
    conflicts: list[MergeConflict]
    ai_decisions: list[MergeAIDecision]
    ai_available: bool
