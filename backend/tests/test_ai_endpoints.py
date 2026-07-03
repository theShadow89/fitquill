from typing import Any

from fastapi.testclient import TestClient

from app.ai.factory import resolve_ai_provider
from app.ai.provider import AIProvider
from app.main import app


class FakeProvider(AIProvider):
    name = "fake"

    def __init__(self, response: dict[str, Any]) -> None:
        self.response = response

    async def complete_json(self, **kwargs: Any) -> dict[str, Any]:  # type: ignore[override]
        return self.response


def _override(response: dict[str, Any]) -> None:
    app.dependency_overrides[resolve_ai_provider] = lambda: FakeProvider(response)


def _clear() -> None:
    app.dependency_overrides.clear()


client = TestClient(app)


def test_analyze_with_ai_returns_suggestions() -> None:
    _override(
        {
            "suggestions": [
                {
                    "target": "session.sport",
                    "suggested_value": 1,
                    "rationale": "cadenza/HR suggeriscono corsa",
                    "confidence": 0.8,
                }
            ]
        }
    )
    try:
        doc = {
            "file_id": {"type": 4},
            "device_infos": [],
            "events": [],
            "records": [
                {"timestamp": 1_000_000_000_000 + i * 1000, "heart_rate": 130 + i, "speed": 3.5}
                for i in range(5)
            ],
            "laps": [],
            "sessions": [{"start_time": 1_000_000_000_000, "total_elapsed_time": 5.0}],
        }
        resp = client.post("/api/analyze", json=doc)
        assert resp.status_code == 200, resp.text
        body = resp.json()
        assert body["ai_available"] is True
        assert any(a["type"] == "missing_sport" for a in body["anomalies"])
        assert any(s["target"] == "session.sport" for s in body["suggestions"])
    finally:
        _clear()


def test_analyze_without_ai_still_returns_anomalies() -> None:
    # Use default (NoneProvider)
    doc = {
        "file_id": {},
        "device_infos": [],
        "events": [],
        "records": [],
        "laps": [],
        "sessions": [],
    }
    resp = client.post("/api/analyze", json=doc)
    assert resp.status_code == 200
    body = resp.json()
    assert body["ai_available"] is False
    assert any(a["type"] == "no_records" for a in body["anomalies"])
    assert body["suggestions"] == []


def test_merge_ai_returns_decisions() -> None:
    _override(
        {
            "decisions": [
                {
                    "conflict_index": 0,
                    "resolution": "bridge",
                    "rationale": "gap di 10 minuti, plausibile pausa",
                    "confidence": 0.7,
                }
            ]
        }
    )
    try:
        doc_a = {
            "file_id": {"type": 4, "manufacturer": 255},
            "device_infos": [],
            "events": [],
            "records": [
                {"timestamp": 1_000_000_000_000 + i * 1000, "heart_rate": 130}
                for i in range(5)
            ],
            "laps": [],
            "sessions": [{"sport": 1}],
        }
        doc_b = {
            "file_id": {"type": 4, "manufacturer": 255},
            "device_infos": [],
            "events": [],
            "records": [
                {"timestamp": 1_000_000_600_000 + i * 1000, "heart_rate": 140}
                for i in range(5)
            ],
            "laps": [],
            "sessions": [{"sport": 1}],
        }
        resp = client.post(
            "/api/merge/ai",
            json={"doc_a": doc_a, "doc_b": doc_b, "gap_threshold_seconds": 60.0},
        )
        assert resp.status_code == 200, resp.text
        body = resp.json()
        assert body["ai_available"] is True
        assert len(body["conflicts"]) >= 1
        assert body["ai_decisions"][0]["resolution"] == "bridge"
    finally:
        _clear()
