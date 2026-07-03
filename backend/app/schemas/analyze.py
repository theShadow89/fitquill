from typing import Any

from pydantic import BaseModel


class Anomaly(BaseModel):
    type: str
    description: str
    details: dict[str, Any] = {}


class Suggestion(BaseModel):
    target: str  # e.g. "session.sport", "record[42].heart_rate"
    suggested_value: Any | None = None
    rationale: str
    confidence: float = 0.5


class AnalysisResult(BaseModel):
    anomalies: list[Anomaly]
    suggestions: list[Suggestion]
    ai_available: bool
