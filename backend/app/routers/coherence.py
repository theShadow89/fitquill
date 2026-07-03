"""Coherence endpoint: smooth the time series of imported segments.

Given a list of record-index overrides (heart_rate, cadence, power, speed, ...),
the endpoint applies a deterministic boundary blend and, if an AI provider is
available, can also propose a full-segment rescale.

Input: the full modified doc + boundaries describing where imports were spliced
in. Output: a dict of record overrides {index: {field: new_value}}.
"""

from __future__ import annotations

import json
from typing import Any, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.ai.factory import resolve_ai_provider
from app.ai.provider import AIDisabledError, AIProvider
from app.schemas.fit import FitDocument

router = APIRouter(prefix="/api/ai/coherence", tags=["ai"])


SMOOTHABLE_FIELDS = ("heart_rate", "cadence", "power", "speed", "temperature")


class CoherenceBoundary(BaseModel):
    start_index: int = Field(..., description="First record index of imported segment")
    end_index: int = Field(..., description="Last record index of imported segment (inclusive)")


class CoherenceRequest(BaseModel):
    doc: FitDocument
    boundaries: list[CoherenceBoundary]
    fields: list[Literal["heart_rate", "cadence", "power", "speed", "temperature"]] = Field(
        default_factory=lambda: ["heart_rate"]
    )
    window_seconds: int = Field(
        default=45,
        ge=5,
        le=300,
        description="Seconds of blend on each side of each boundary",
    )
    use_ai: bool = False


class RecordOverride(BaseModel):
    index: int
    changes: dict[str, float | int | None]


class CoherenceResult(BaseModel):
    overrides: list[RecordOverride]
    blended_count: int
    ai_available: bool
    ai_applied: bool


def _nearest_non_null(values: list[float | None], idx: int, max_steps: int) -> float | None:
    """Find the closest non-null value within max_steps of idx."""
    n = len(values)
    for step in range(1, max_steps + 1):
        if idx - step >= 0 and values[idx - step] is not None:
            return values[idx - step]
        if idx + step < n and values[idx + step] is not None:
            return values[idx + step]
    return None


def _linear_blend(
    values: list[float | None],
    anchor_idx: int,
    outside_val: float,
    inside_val: float,
    window: int,
    direction: Literal["before", "after"],
) -> dict[int, float]:
    """Produce a linear transition across `window` records on one side of the anchor."""
    out: dict[int, float] = {}
    n = len(values)
    if direction == "before":
        for i in range(1, window + 1):
            idx = anchor_idx - i
            if idx < 0:
                break
            t = 1 - (i / (window + 1))  # t closer to 1 near boundary
            blended = outside_val * (1 - t) + inside_val * t
            out[idx] = blended
    else:  # after
        for i in range(0, window + 1):
            idx = anchor_idx + i
            if idx >= n:
                break
            t = 1 - (i / (window + 1))
            blended = inside_val * t + outside_val * (1 - t)
            out[idx] = blended
    return out


def _smooth_field(
    records: list[Any],
    field: str,
    boundaries: list[CoherenceBoundary],
    window_records: int,
) -> dict[int, float]:
    """Return per-record blended values for this field across all boundaries.

    Strategy: at each boundary (start and end of an imported segment), we linearly
    interpolate `window_records` records before/after so the transition from the
    outside value to the imported value is smooth.
    """
    values: list[float | None] = []
    for r in records:
        v = getattr(r, field, None)
        values.append(float(v) if v is not None else None)

    out: dict[int, float] = {}

    for b in boundaries:
        # start boundary: transition from "outside" (pre-import) to "inside" (imported)
        outside_start = _nearest_non_null(values, b.start_index - 1, window_records * 2)
        inside_start = _nearest_non_null(values, b.start_index, window_records)
        if outside_start is not None and inside_start is not None:
            blend = _linear_blend(
                values,
                anchor_idx=b.start_index,
                outside_val=outside_start,
                inside_val=inside_start,
                window=window_records,
                direction="before",
            )
            out.update(blend)
            # Also smooth a bit INTO the imported segment from the start
            blend2 = _linear_blend(
                values,
                anchor_idx=b.start_index,
                outside_val=outside_start,
                inside_val=inside_start,
                window=min(window_records // 2, (b.end_index - b.start_index) // 2 + 1),
                direction="after",
            )
            out.update(blend2)

        # end boundary: transition from "inside" (imported) back to "outside" (after-import)
        inside_end = _nearest_non_null(values, b.end_index, window_records)
        outside_end = _nearest_non_null(values, b.end_index + 1, window_records * 2)
        if inside_end is not None and outside_end is not None:
            blend = _linear_blend(
                values,
                anchor_idx=b.end_index,
                outside_val=outside_end,
                inside_val=inside_end,
                window=window_records,
                direction="after",
            )
            out.update(blend)
            blend2 = _linear_blend(
                values,
                anchor_idx=b.end_index,
                outside_val=outside_end,
                inside_val=inside_end,
                window=min(window_records // 2, (b.end_index - b.start_index) // 2 + 1),
                direction="before",
            )
            out.update(blend2)
    return out


def _round_for_field(field: str, v: float) -> float | int:
    if field in ("heart_rate", "cadence", "power", "temperature"):
        return int(round(v))
    return round(v, 2)


_AI_SYSTEM = """You are an assistant that helps make a time series of sports data coherent
(heart rate, cadence, power, speed) when a segment imported from another session is inserted.
You receive the statistical profile before/during/after the imported segment. For each
requested field, propose a multiplicative scale factor to apply to the imported segment's
values, so as to align them with the athlete's trend. The factor must be between 0.7 and 1.3
(conservative rescale). Respond by calling the `propose_rescale` tool."""


_RESCALE_SCHEMA = {
    "type": "object",
    "properties": {
        "rescales": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "field": {"type": "string"},
                    "scale": {"type": "number", "minimum": 0.7, "maximum": 1.3},
                    "rationale": {"type": "string"},
                },
                "required": ["field", "scale", "rationale"],
            },
        }
    },
    "required": ["rescales"],
}


def _segment_stats(
    records: list[Any], start: int, end: int, field: str
) -> dict[str, float | None]:
    vals = [getattr(records[i], field) for i in range(start, min(end + 1, len(records)))]
    clean = [float(v) for v in vals if v is not None]
    if not clean:
        return {"count": 0, "mean": None, "min": None, "max": None}
    return {
        "count": len(clean),
        "mean": sum(clean) / len(clean),
        "min": min(clean),
        "max": max(clean),
    }


async def _ai_rescale(
    provider: AIProvider,
    records: list[Any],
    boundaries: list[CoherenceBoundary],
    fields: list[str],
) -> dict[str, float]:
    """Ask the LLM for per-field scale factors to make imported values coherent."""
    profile: dict[str, Any] = {"boundaries": [], "outside": {}}
    n = len(records)
    outside_idxs = list(range(n))
    for b in boundaries:
        for i in range(b.start_index, b.end_index + 1):
            if i in outside_idxs:
                outside_idxs.remove(i)

    for f in fields:
        outside_vals = [getattr(records[i], f) for i in outside_idxs]
        outside_clean = [float(v) for v in outside_vals if v is not None]
        profile["outside"][f] = (
            {
                "mean": sum(outside_clean) / len(outside_clean),
                "min": min(outside_clean),
                "max": max(outside_clean),
                "count": len(outside_clean),
            }
            if outside_clean
            else None
        )

    for b in boundaries:
        entry: dict[str, Any] = {"start": b.start_index, "end": b.end_index, "fields": {}}
        for f in fields:
            entry["fields"][f] = _segment_stats(records, b.start_index, b.end_index, f)
        profile["boundaries"].append(entry)

    user = json.dumps(profile, default=str)
    resp = await provider.complete_json(
        system=_AI_SYSTEM,
        user=user,
        tool_name="propose_rescale",
        tool_description="Produces a rescale factor per field",
        input_schema=_RESCALE_SCHEMA,
        max_tokens=512,
    )
    out: dict[str, float] = {}
    for entry in resp.get("rescales", []):
        f = entry.get("field")
        s = entry.get("scale")
        if f in fields and isinstance(s, (int, float)) and 0.7 <= s <= 1.3:
            out[f] = float(s)
    return out


@router.post("", response_model=CoherenceResult)
async def coherence(
    req: CoherenceRequest,
    provider: AIProvider = Depends(resolve_ai_provider),
) -> CoherenceResult:
    records = req.doc.records
    if not records or not req.boundaries:
        return CoherenceResult(
            overrides=[], blended_count=0, ai_available=provider.name != "none", ai_applied=False
        )

    # Estimate samples/sec from timestamps
    ts = [r.timestamp for r in records if r.timestamp is not None]
    if len(ts) >= 2:
        span_s = (ts[-1] - ts[0]) / 1000
        rate = len(ts) / span_s if span_s > 0 else 1.0
    else:
        rate = 1.0
    window_records = max(5, int(req.window_seconds * rate))

    # Deterministic boundary smoothing
    per_field_smooth: dict[str, dict[int, float]] = {}
    for f in req.fields:
        per_field_smooth[f] = _smooth_field(records, f, req.boundaries, window_records)

    # Optional AI rescale of the entire imported segment
    ai_available = provider.name != "none"
    ai_applied = False
    rescales: dict[str, float] = {}
    if req.use_ai and ai_available:
        try:
            rescales = await _ai_rescale(provider, records, req.boundaries, req.fields)
            ai_applied = bool(rescales)
        except AIDisabledError:
            ai_available = False
        except Exception:  # best-effort: deterministic smoothing still applies
            ai_applied = False

    # Combine: apply rescale inside boundaries, keep deterministic blend near edges
    overrides_by_index: dict[int, dict[str, float | int | None]] = {}

    for f, smoothed in per_field_smooth.items():
        for idx, v in smoothed.items():
            overrides_by_index.setdefault(idx, {})[f] = _round_for_field(f, v)

    for f, scale in rescales.items():
        for b in req.boundaries:
            for i in range(b.start_index, min(b.end_index + 1, len(records))):
                orig = getattr(records[i], f, None)
                if orig is None:
                    continue
                if i in overrides_by_index and f in overrides_by_index[i]:
                    # keep deterministic blend near edges
                    continue
                scaled = float(orig) * scale
                overrides_by_index.setdefault(i, {})[f] = _round_for_field(f, scaled)

    overrides = [
        RecordOverride(index=i, changes=changes) for i, changes in sorted(overrides_by_index.items())
    ]
    return CoherenceResult(
        overrides=overrides,
        blended_count=len(overrides),
        ai_available=ai_available,
        ai_applied=ai_applied,
    )
