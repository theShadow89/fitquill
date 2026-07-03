from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    ai_provider: Literal["claude", "openai", "ollama", "none"] = "none"
    anthropic_api_key: str | None = None
    openai_api_key: str | None = None
    ollama_url: str = "http://ollama:11434"
    ollama_model: str = "llama3.1:8b"
    claude_model: str = "claude-sonnet-4-6"
    openai_model: str = "gpt-4o-mini"

    cors_origins: list[str] = ["http://localhost:8080", "http://localhost:5173"]
    max_upload_bytes: int = 50 * 1024 * 1024


settings = Settings()
