"""End-to-end smoke: parse → analyze → merge → encode → re-parse."""

import io

from fastapi.testclient import TestClient

from app.ai.factory import resolve_ai_provider
from app.ai.provider import AIProvider
from app.main import app


class StaticFake(AIProvider):
    name = "fake"

    async def complete_json(self, **_kwargs: object) -> dict:  # type: ignore[override]
        return {"suggestions": [], "decisions": []}


client = TestClient(app)


def test_full_pipeline(synthetic_fit_bytes: bytes) -> None:
    app.dependency_overrides[resolve_ai_provider] = lambda: StaticFake()
    try:
        # 1. Parse
        parse = client.post(
            "/api/fit/parse",
            files={"file": ("a.fit", io.BytesIO(synthetic_fit_bytes), "application/octet-stream")},
        )
        assert parse.status_code == 200
        doc = parse.json()

        # 2. Analyze (anomalies only since the fake returns empty suggestions)
        analyze = client.post("/api/analyze", json=doc)
        assert analyze.status_code == 200
        assert analyze.json()["ai_available"] is True

        # 3. Deterministic merge with a shifted copy of itself
        shifted = dict(doc)
        shifted["records"] = [
            {**r, "timestamp": (r["timestamp"] or 0) + 60_000} for r in doc["records"]
        ]
        shifted["laps"] = [
            {
                **lap,
                "start_time": (lap["start_time"] or 0) + 60_000,
                "timestamp": (lap["timestamp"] or 0) + 60_000,
            }
            for lap in doc["laps"]
        ]
        shifted["sessions"] = [
            {
                **s,
                "start_time": (s["start_time"] or 0) + 60_000,
                "timestamp": (s["timestamp"] or 0) + 60_000,
            }
            for s in doc["sessions"]
        ]
        merge = client.post(
            "/api/merge",
            json={"doc_a": doc, "doc_b": shifted, "gap_threshold_seconds": 60.0},
        )
        assert merge.status_code == 200
        merged_doc = merge.json()["document"]
        assert len(merged_doc["records"]) == len(doc["records"]) + len(shifted["records"])

        # 4. Encode merged doc
        encode = client.post("/api/fit/encode", json=merged_doc)
        assert encode.status_code == 200
        blob = encode.content
        assert len(blob) > 0

        # 5. Re-parse encoded output
        reparse = client.post(
            "/api/fit/parse",
            files={"file": ("merged.fit", io.BytesIO(blob), "application/octet-stream")},
        )
        assert reparse.status_code == 200
        assert len(reparse.json()["records"]) == len(merged_doc["records"])
    finally:
        app.dependency_overrides.clear()
