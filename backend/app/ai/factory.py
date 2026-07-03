from functools import lru_cache

from fastapi import Header

from app.ai.provider import AIProvider, NoneProvider
from app.config import settings


@lru_cache(maxsize=1)
def get_ai_provider() -> AIProvider:
    return _build(
        provider=settings.ai_provider,
        api_key=None,
        model=None,
        endpoint=None,
    )


def _build(
    provider: str | None,
    api_key: str | None,
    model: str | None,
    endpoint: str | None,
) -> AIProvider:
    effective = (provider or settings.ai_provider or "none").lower()

    if effective == "claude":
        key = api_key or settings.anthropic_api_key
        if not key:
            return NoneProvider()
        from app.ai.claude import ClaudeProvider

        return ClaudeProvider(api_key=key, model=model or settings.claude_model)

    if effective == "openai":
        key = api_key or settings.openai_api_key
        if not key:
            return NoneProvider()
        from app.ai.openai import OpenAIProvider

        return OpenAIProvider(
            api_key=key,
            model=model or settings.openai_model,
            base_url=endpoint,
        )

    if effective == "ollama":
        from app.ai.ollama import OllamaProvider

        return OllamaProvider(
            url=endpoint or settings.ollama_url,
            model=model or settings.ollama_model,
        )

    return NoneProvider()


def resolve_ai_provider(
    x_ai_provider: str | None = Header(default=None, alias="X-AI-Provider"),
    x_ai_api_key: str | None = Header(default=None, alias="X-AI-Api-Key"),
    x_ai_model: str | None = Header(default=None, alias="X-AI-Model"),
    x_ai_endpoint: str | None = Header(default=None, alias="X-AI-Endpoint"),
) -> AIProvider:
    """FastAPI dependency: prefer per-request config from headers, fall back to env."""
    if x_ai_provider or x_ai_api_key or x_ai_model or x_ai_endpoint:
        return _build(
            provider=x_ai_provider,
            api_key=x_ai_api_key,
            model=x_ai_model,
            endpoint=x_ai_endpoint,
        )
    return get_ai_provider()
