import json

from fastapi import APIRouter, Depends

from app.ai.factory import resolve_ai_provider
from app.ai.provider import AIDisabledError, AIProvider
from app.schemas.merge import (
    MergeAIDecision,
    MergeAIRequest,
    MergeAIResult,
    MergeRequest,
    MergeResult,
)
from app.services.merger import merge_documents

router = APIRouter(prefix="/api/merge", tags=["merge"])


@router.post("", response_model=MergeResult)
def merge(req: MergeRequest) -> MergeResult:
    return merge_documents(req.doc_a, req.doc_b, gap_threshold_seconds=req.gap_threshold_seconds)


_MERGE_SYSTEM = """You are an assistant that helps merge two partial FIT files of sports activities.
You have already performed a deterministic merge and receive the list of detected conflicts. For each
conflict, propose a concise resolution.
The allowed resolutions are:
- "use_a": keep the value from the first document (chronological order)
- "use_b": keep the value from the second document
- "bridge": if the conflict is a small gap, suggest filling it with interpolated records
- "keep_merged": the current resolution is correct, no action
- "flag": serious conflict, show to the user before saving
Respond by calling the `decide_conflicts` tool."""


_DECISIONS_SCHEMA = {
    "type": "object",
    "properties": {
        "decisions": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "conflict_index": {"type": "integer", "minimum": 0},
                    "resolution": {
                        "type": "string",
                        "enum": ["use_a", "use_b", "bridge", "keep_merged", "flag"],
                    },
                    "rationale": {"type": "string"},
                    "confidence": {"type": "number", "minimum": 0, "maximum": 1},
                },
                "required": ["conflict_index", "resolution", "rationale", "confidence"],
            },
        }
    },
    "required": ["decisions"],
}


@router.post("/ai", response_model=MergeAIResult)
async def merge_ai(
    req: MergeAIRequest,
    provider: AIProvider = Depends(resolve_ai_provider),
) -> MergeAIResult:
    det = merge_documents(
        req.doc_a, req.doc_b, gap_threshold_seconds=req.gap_threshold_seconds
    )

    decisions: list[MergeAIDecision] = []
    ai_available = provider.name != "none"

    if ai_available and det.conflicts:
        payload = {
            "hint": req.hint,
            "gap_threshold_seconds": req.gap_threshold_seconds,
            "conflicts": [
                {"index": i, **c.model_dump()} for i, c in enumerate(det.conflicts)
            ],
            "doc_a_summary": {
                "records": len(req.doc_a.records),
                "session": req.doc_a.sessions[0].model_dump() if req.doc_a.sessions else None,
                "file_id": req.doc_a.file_id.model_dump(),
            },
            "doc_b_summary": {
                "records": len(req.doc_b.records),
                "session": req.doc_b.sessions[0].model_dump() if req.doc_b.sessions else None,
                "file_id": req.doc_b.file_id.model_dump(),
            },
        }
        try:
            ai_response = await provider.complete_json(
                system=_MERGE_SYSTEM,
                user=json.dumps(payload, default=str),
                tool_name="decide_conflicts",
                tool_description="Produces a resolution for each conflict",
                input_schema=_DECISIONS_SCHEMA,
                max_tokens=2048,
            )
            for item in ai_response.get("decisions", []):
                decisions.append(
                    MergeAIDecision(
                        conflict_index=int(item.get("conflict_index", 0)),
                        resolution=item.get("resolution", "flag"),
                        rationale=item.get("rationale", ""),
                        confidence=float(item.get("confidence", 0.5)),
                    )
                )
        except AIDisabledError:
            ai_available = False

    return MergeAIResult(
        document=det.document,
        conflicts=det.conflicts,
        ai_decisions=decisions,
        ai_available=ai_available,
    )
