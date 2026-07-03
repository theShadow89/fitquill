# FitQuill

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)
![Python 3.12+](https://img.shields.io/badge/python-3.12%2B-blue)
![Node 20+](https://img.shields.io/badge/node-20%2B-green)
![Docker](https://img.shields.io/badge/docker-ready-2496ED?logo=docker)

Editor, dashboard and AI-assisted merge for `.fit` activity files (Garmin / ANT+ / swim.com).

Self-hosted web app, **privacy first**: the backend is fully stateless and never stores user data. The file library lives in the browser via IndexedDB.

> Built with FastAPI + React. Docker Compose-ready. Works without any AI provider.

---

## Table of contents

- [Features](#features)
- [Quickstart](#quickstart)
- [Configuration](#configuration)
- [Development](#development)
- [API](#api)
- [Architecture](#architecture)
- [Privacy and security](#privacy-and-security)
- [Testing](#testing)
- [Contributing](#contributing)
- [License](#license)

---

## Features

### Library
- Multi-upload of `.fit` files (drag & drop or file picker)
- One card per file showing sport, distance, duration, GPS badge
- Sessions grouped by **activity type** (running, cycling, swimming, …)
- Download `.fit` (original or edited), delete, jump to dashboard or editor

### Dashboard
- Customisable summary (pinnable stats; cards auto-hide when the field is empty)
- GPS map (MapLibre + CARTO Voyager / Dark Matter), themed for light and dark, with built-in zoom / scale / fullscreen controls
- ClimbPro markers on the map (when present in the FIT file) with category badges
- Time-series charts for HR, power, cadence, speed, altitude, distance, temperature, grade, plus running dynamics (vertical oscillation, vertical ratio, stance time, step length, L/R balance)
  - **Smooth** curves (Catmull-Rom spline)
  - **Drag-to-zoom** on the X axis with a Reset button
  - **Vertical resize** per card (handle at the bottom)
  - **Cross-chart cursor sync**: hovering on one chart highlights the same record on all other charts and on the GPS map
- HRV chart with RMSSD + average HR derived from per-beat RR intervals (when the file contains HRV samples)
- Swim panel with detailed laps and lengths, plus SWOLF / strokes / pace / time-per-length charts
- Generic explorer for FIT sections (file_id, sessions, laps, lengths, records, events, device_infos, hrvs, climb_pros, course_points)
- Optional AI analysis with deterministic anomaly detection and suggestions

### Editor
- File metadata (`file_id`): name, sport, manufacturer, serial number, activity start date/time (with timestamp shifting)
- Time trim of records via slider
- Per-record editing (single or batch), split / merge of consecutive records, undo / redo with history
- **Swim laps editor**: add / remove / split / merge laps and lengths, drag & drop lengths across laps (with visible drop indicator), import laps from other sessions with automatic AI time-series coherence
- Save in place or as a new library file

### Merge
- **Three-pane diff style** (A → Result ← B)
- Lap-by-lap selection of what goes into the merged result
- Sport-aware lap cards: swimming (lengths, SWOLF, stroke), running (pace), cycling (speed), generic (HR)
- Result in chronological order, live aggregated distance / duration / records / laps summary
- Override of activity start date/time (shifts all timestamps)
- Automatic AI coherence when importing a lap from another session

### AI configuration
- Pluggable AI provider: **Claude** (Anthropic), **OpenAI** (or compatible endpoint / Azure / vLLM), local **Ollama**
- Configurable server-side via `.env` or browser-side via the Settings page (per-user credential override sent as HTTP headers, never persisted server-side)
- Automation toggles: coherence on import, AI analysis when opening the dashboard

---

## Quickstart

Requires only **Docker** and **Docker Compose**.

```bash
git clone https://github.com/<your-username>/fit-quill.git
cd fit-quill
cp .env.example .env
docker compose up -d --build
```

- App: http://localhost:8080
- API: http://localhost:8000

You can start straight away: upload a `.fit`, explore the dashboard. No AI needed — the editor and the merge work without it.

### With AI (optional)

Edit `.env` and set:

```bash
AI_PROVIDER=claude
ANTHROPIC_API_KEY=sk-ant-...
```

or OpenAI:

```bash
AI_PROVIDER=openai
OPENAI_API_KEY=sk-...
```

or local Ollama (zero external calls):

```bash
AI_PROVIDER=ollama
docker compose --profile local-ai up -d --build
docker exec fit-quill-ollama-1 ollama pull llama3.1:8b
```

Alternatively, configure provider and API key in the in-app **Settings** page without touching `.env`. Credentials stay in the browser `localStorage` and are sent as HTTP headers on every AI call; the server never persists them.

---

## Configuration

All variables come from `.env` (or the Docker Compose environment):

| Variable | Default | Description |
|---|---|---|
| `AI_PROVIDER` | `none` | `claude` / `openai` / `ollama` / `none` |
| `ANTHROPIC_API_KEY` | — | Anthropic key (when `AI_PROVIDER=claude`) |
| `CLAUDE_MODEL` | `claude-sonnet-4-6` | Claude model |
| `OPENAI_API_KEY` | — | OpenAI key |
| `OPENAI_MODEL` | `gpt-4o-mini` | OpenAI model |
| `OLLAMA_URL` | `http://ollama:11434` | Ollama server URL |
| `OLLAMA_MODEL` | `llama3.1:8b` | Ollama model (must support structured `format`) |

For per-user override in the browser: open `/settings`.

---

## Development

### Backend (Python 3.12 + FastAPI)

```bash
cd backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
uvicorn app.main:app --reload    # http://localhost:8000
pytest -q
ruff check .
```

### Frontend (React 18 + TypeScript + Vite)

```bash
cd frontend
npm install
npm run dev    # http://localhost:5173, API proxied to :8000
npm run build  # production
```

### Full stack via Docker

```bash
docker compose up -d --build         # start
docker compose logs -f frontend      # tail logs
docker compose down                  # stop and remove
```

---

## API

The backend exposes a stateless REST API. No endpoint persists user data.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Healthcheck |
| `GET` | `/api/config` | Configured AI provider and server capabilities |
| `POST` | `/api/fit/parse` | Multipart `.fit` → `FitDocument` JSON |
| `POST` | `/api/fit/encode` | `FitDocument` JSON → `.fit` bytes |
| `POST` | `/api/merge` | Deterministic merge of two `FitDocument`s |
| `POST` | `/api/merge/ai` | Merge + AI conflict decisions |
| `POST` | `/api/merge/apply` | Apply conflict-resolution decisions |
| `POST` | `/api/merge/select` | Lap-level cherry-pick merge |
| `POST` | `/api/analyze` | Deterministic anomalies + AI suggestions |
| `POST` | `/api/ai/coherence` | AI smoothing / rescaling of time-series at junctions |

For AI calls with browser-side credential override, include these headers:

```
X-AI-Provider: claude | openai | ollama
X-AI-Api-Key:  <key>
X-AI-Model:    <model>
X-AI-Endpoint: <custom endpoint>
```

---

## Architecture

```
┌──────────────────────────┐         ┌────────────────────────┐
│  Browser                 │         │  Backend (FastAPI)     │
│  ┌────────────────────┐  │  HTTP   │  ┌──────────────────┐  │
│  │ React + Vite       │◄─┼─────────┼─►│ /api/fit/*       │  │
│  │ Dexie (IndexedDB)  │  │         │  │ /api/merge/*     │  │
│  │ uPlot · MapLibre   │  │         │  │ /api/analyze     │  │
│  └────────────────────┘  │         │  └────────┬─────────┘  │
│  Library, Dashboard,     │         │           │            │
│  Editor, Merge, Settings │         │  ┌────────▼─────────┐  │
└──────────────────────────┘         │  │ AIProvider (ABC) │  │
                                     │  │  ├─ Claude       │  │
                                     │  │  ├─ OpenAI       │  │
                                     │  │  └─ Ollama       │  │
                                     │  └──────────────────┘  │
                                     └────────────────────────┘
```

- **Backend**: Python 3.12 + FastAPI + [`fit-tool`](https://pypi.org/project/fit-tool/) for FIT parse/encode, Pydantic v2 for models
- **Frontend**: React 18 + TypeScript + Vite + Tailwind + shadcn/ui, [Dexie](https://dexie.org/) for IndexedDB, [uPlot](https://github.com/leeoniya/uPlot) for charts, [MapLibre GL](https://maplibre.org/) for the map, [@dnd-kit](https://dndkit.com/) for drag & drop
- **AI layer**: `AIProvider` (ABC) abstraction with three implementations — Claude (forced tool use + prompt caching), OpenAI (function calling, supports compatible endpoints), Ollama (structured outputs)
- **Deploy**: Docker Compose with two containers (Python backend, Nginx frontend serving the static build), optional `ollama` via the `local-ai` profile

See [docs/fit-field-reference.md](docs/fit-field-reference.md) for the supported FIT fields.

---

## Privacy and security

- **No user data persists server-side**: endpoints parse/encode/merge and return. No filesystem or database actively stores user data.
- **No payload logging**: logs only carry metadata (path, status, timing).
- **AI credentials never persisted server-side when sent from the browser**: passed as HTTP headers, read per-request, discarded.
- **Fully offline mode available**: with `AI_PROVIDER=ollama` (or `none`) the entire chain stays on the private network.
- **No built-in authentication**: there's nothing to protect server-side because data lives only in the user's browser. If you expose the instance publicly, put it behind a reverse proxy with network-level authentication.

---

## Testing

```bash
# Backend: unit + integration
cd backend && pytest -q

# Frontend: type-check + build
cd frontend && npm run build
```

The FIT roundtrip tests (`backend/tests/test_roundtrip.py`) ensure that `parse → encode → re-parse` preserves semantically relevant fields. When you add fields to `schemas/fit.py`, update parser, encoder and tests accordingly.

---

## Contributing

Pull requests welcome. For non-trivial changes, please open an issue first to discuss the approach.

1. Fork the repo
2. Create a branch off `main` (`git checkout -b feature/foo`)
3. Commit with a descriptive message
4. Before opening the PR: backend `pytest -q && ruff check .`, frontend `npm run build`
5. Open the PR

See [CONTRIBUTING.md](CONTRIBUTING.md) for detailed guidelines.

---

## License

[GPL-3.0-or-later](LICENSE) — Copyright (c) 2026 Stefano Castoldi.

This is a strong **copyleft** license: you are free to use, study, modify and redistribute the software, **provided that any derivative work is also released under the same license** and its source code is made available. Commercial use is allowed under the same terms.

In short: if you fork or modify FitQuill and distribute it (including as a network service), your changes must remain open source under GPL-3.0.

See <https://www.gnu.org/licenses/gpl-3.0.html> for the full text of the license.
