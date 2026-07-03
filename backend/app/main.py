# FitQuill — editor, dashboard and AI merge for FIT activity files.
# Copyright (C) 2026 Stefano Castoldi
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
#
# This program is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU General Public License for more details.
#
# You should have received a copy of the GNU General Public License
# along with this program.  If not, see <https://www.gnu.org/licenses/>.

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import analyze as analyze_router
from app.routers import coherence as coherence_router
from app.routers import fit as fit_router
from app.routers import merge as merge_router

app = FastAPI(title="FitQuill API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


app.include_router(fit_router.router)
app.include_router(merge_router.router)
app.include_router(analyze_router.router)
app.include_router(coherence_router.router)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/config")
def config() -> dict[str, object]:
    return {
        "ai_provider": settings.ai_provider,
        "server_has_key": {
            "claude": bool(settings.anthropic_api_key),
            "openai": bool(settings.openai_api_key),
            "ollama": True,
        },
        "server_defaults": {
            "claude_model": settings.claude_model,
            "openai_model": settings.openai_model,
            "ollama_url": settings.ollama_url,
            "ollama_model": settings.ollama_model,
        },
    }
