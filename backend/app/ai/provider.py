from abc import ABC, abstractmethod
from typing import Any


class AIProvider(ABC):
    """Abstract AI provider.

    Implementations return a structured dict matching `input_schema` by using
    provider-specific structured-output mechanisms (tool use, JSON mode, etc.).
    """

    name: str

    @abstractmethod
    async def complete_json(
        self,
        *,
        system: str,
        user: str,
        tool_name: str,
        tool_description: str,
        input_schema: dict[str, Any],
        max_tokens: int = 4096,
    ) -> dict[str, Any]:
        raise NotImplementedError


class AIDisabledError(RuntimeError):
    """Raised when an AI-backed endpoint is invoked but no provider is configured."""


class NoneProvider(AIProvider):
    name = "none"

    async def complete_json(self, **_: Any) -> dict[str, Any]:  # type: ignore[override]
        raise AIDisabledError(
            "AI features are disabled. Set AI_PROVIDER in the environment and provide credentials."
        )
