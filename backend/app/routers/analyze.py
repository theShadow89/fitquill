import json
from typing import Any

from fastapi import APIRouter, Depends

from app.ai.factory import resolve_ai_provider
from app.ai.provider import AIDisabledError, AIProvider
from app.schemas.analyze import AnalysisResult, Anomaly, Suggestion
from app.schemas.fit import FitDocument
from app.services.validator import find_anomalies

router = APIRouter(prefix="/api/analyze", tags=["analyze"])


_SYSTEM_PROMPT = """You are an assistant expert in FIT files (sports activities: running, cycling, swimming).
You receive a session summary and a list of anomalies detected by the validator.
You must propose concrete, conservative suggestions: plausible values for missing fields,
fixes for obvious anomalies, and short explanations. Use low confidence (<0.6) when you
are unsure. Do not invent data if there are not enough clues; in that case omit the
suggestion. Always respond by calling the `propose_suggestions` tool."""


_SUGGESTIONS_SCHEMA = {
    "type": "object",
    "properties": {
        "suggestions": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "target": {
                        "type": "string",
                        "description": "Field path, e.g. 'session.sport' or 'record[42].heart_rate'",
                    },
                    "suggested_value": {
                        "description": "Proposed value (number, string, or null)",
                    },
                    "rationale": {"type": "string"},
                    "confidence": {"type": "number", "minimum": 0, "maximum": 1},
                },
                "required": ["target", "rationale", "confidence"],
            },
        }
    },
    "required": ["suggestions"],
}


def _build_summary(doc: FitDocument, anomalies: list[dict[str, Any]]) -> str:
    session = doc.sessions[0] if doc.sessions else None
    return json.dumps(
        {
            "records_count": len(doc.records),
            "laps_count": len(doc.laps),
            "session": session.model_dump() if session else None,
            "file_id": doc.file_id.model_dump(),
            "sample_records": [
                r.model_dump() for r in doc.records[:3] + doc.records[-3:]
            ],
            "anomalies": anomalies[:50],
        },
        default=str,
    )


@router.post("", response_model=AnalysisResult)
async def analyze(
    doc: FitDocument,
    provider: AIProvider = Depends(resolve_ai_provider),
) -> AnalysisResult:
    anomalies_raw = find_anomalies(doc)
    anomalies = [Anomaly(**a) for a in anomalies_raw]

    suggestions: list[Suggestion] = []
    ai_available = provider.name != "none"

    if ai_available and anomalies_raw:
        try:
            ai_response = await provider.complete_json(
                system=_SYSTEM_PROMPT,
                user=_build_summary(doc, anomalies_raw),
                tool_name="propose_suggestions",
                tool_description="Produces a list of concrete suggestions for the FIT file",
                input_schema=_SUGGESTIONS_SCHEMA,
                max_tokens=2048,
            )
            for item in ai_response.get("suggestions", []):
                suggestions.append(
                    Suggestion(
                        target=item.get("target", "unknown"),
                        suggested_value=item.get("suggested_value"),
                        rationale=item.get("rationale", ""),
                        confidence=float(item.get("confidence", 0.5)),
                    )
                )
        except AIDisabledError:
            ai_available = False

    return AnalysisResult(
        anomalies=anomalies, suggestions=suggestions, ai_available=ai_available
    )
