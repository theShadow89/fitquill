import json
from typing import Any

import httpx

from app.ai.provider import AIProvider


class OllamaProvider(AIProvider):
    """Uses Ollama's structured outputs (format=<schema>) from v0.5+."""

    name = "ollama"

    def __init__(self, url: str = "http://localhost:11434", model: str = "llama3.1:8b") -> None:
        self.url = url.rstrip("/")
        self.model = model

    async def complete_json(
        self,
        *,
        system: str,
        user: str,
        tool_name: str,  # noqa: ARG002
        tool_description: str,  # noqa: ARG002
        input_schema: dict[str, Any],
        max_tokens: int = 4096,
    ) -> dict[str, Any]:
        async with httpx.AsyncClient(timeout=120.0) as client:
            r = await client.post(
                f"{self.url}/api/chat",
                json={
                    "model": self.model,
                    "messages": [
                        {
                            "role": "system",
                            "content": (
                                system
                                + "\n\nRispondi ESCLUSIVAMENTE con un JSON valido che rispetti lo schema richiesto. Nessun testo al di fuori del JSON."
                            ),
                        },
                        {"role": "user", "content": user},
                    ],
                    "format": input_schema,
                    "stream": False,
                    "options": {"num_predict": max_tokens},
                },
            )
            r.raise_for_status()
            data = r.json()
            content = data.get("message", {}).get("content", "")
            if not content:
                raise RuntimeError("Ollama returned empty content")
            return json.loads(content)
