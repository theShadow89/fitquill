# CLAUDE.md — agent onboarding for FitQuill

This file is read automatically by Claude Code when the workspace is opened. It captures the project's identity, decisions and conventions that are not obvious from the code alone. Keep it short and current.

## What this project is

**FitQuill** is a self-hosted web app to view, edit and merge `.fit` activity files (Garmin / ANT+ / swim.com). The backend is fully stateless — no user data is ever persisted server-side. The user library lives in the browser via IndexedDB.

Owner: Stefano Castoldi (personal project).
License: **GPL-3.0-or-later** (copyleft — derivatives must remain GPL).

## Stack

| Layer | Tech |
|---|---|
| Backend | Python 3.12, FastAPI, `fit-tool`, Pydantic v2 |
| Frontend | React 18, TypeScript strict, Vite, Tailwind, shadcn/ui |
| Storage (browser) | Dexie / IndexedDB |
| Charts | uPlot (line series), custom SVG (swim bars, merge timeline) |
| Map | MapLibre GL + CARTO Voyager (light) / Dark Matter (dark) |
| Drag & drop | @dnd-kit |
| AI | Pluggable: Anthropic Claude, OpenAI (or compatible), Ollama |
| Deploy | Docker Compose (`backend` + `frontend-nginx`, optional `ollama` profile) |

## Run / build / test

```bash
# Full stack (recommended for everything except editor reload)
docker compose up -d --build
# App: http://localhost:8080  ·  API: http://localhost:8000

# Backend dev
cd backend && python3.12 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
uvicorn app.main:app --reload   # :8000
pytest -q
ruff check .

# Frontend dev
cd frontend && npm install
npm run dev    # :5173, API proxied to :8000
npm run build  # tsc -b && vite build
```

When the user reports a frontend bug, prefer `docker compose build frontend && docker compose up -d frontend` for the full stack instead of `npm run dev` — that is what the user runs.

## High-level layout

```
.
├── backend/              FastAPI app
│   └── app/
│       ├── ai/           AIProvider abstraction + Claude/OpenAI/Ollama impls
│       ├── routers/      FastAPI routers, one per surface
│       ├── schemas/      Pydantic models (FIT, merge, analyze)
│       └── services/     Business logic (parser, encoder, merger, validator)
├── frontend/             React + Vite SPA
│   └── src/
│       ├── api/          fetch client
│       ├── components/   UI components, including domain ones (SwimLapsEditor, MergeLapEditor, …)
│       ├── db/           Dexie schema + helpers for the browser library
│       ├── lib/          ai-settings, fit-enums, i18n, useHistoryState, utils
│       ├── pages/        Top-level routes
│       └── types/        Shared TS types
├── docs/                 FIT field reference
├── frontend/public/
│   └── favicon.svg       FitQuill quill mark, themed primary tile
├── docker-compose.yml
└── LICENSE               GNU GPL v3
```

## Conventions (cross-cutting)

- **Privacy first**: never log payloads, never write to disk on the backend, never send raw user data to third-party AI providers more than necessary (only compressed stats / summaries).
- **License headers**: GPL header is present in `backend/app/main.py` and `frontend/src/main.tsx` only. The full LICENSE is at root. Don't add headers to every file unless it's a deliberate batch task.
- **Stateless backend**: no in-memory caches that survive a request, no db, no global mutable state. Anything stateful goes in the browser.
- **i18n**: the app is English-only. User-facing strings still go through `useT()` from `src/lib/i18n.ts` (single `EN` dictionary); the framework is kept for future locales but there is no language switcher.
- **No emojis** in UI text or code unless the user explicitly asks. The product feel is sober, technical.
- **Auto mode behaviour** (when in agent / autonomous mode): execute, don't plan-out-loud. Brief updates, end-of-turn summary in two sentences.
- **Don't commit / push** unless the user explicitly asks. The user (Stefano) handles git himself.

## Recent significant decisions

These are not obvious from the code; they reflect the user's judgment.

- **Merge UI is now a 3-pane diff** (`MergeLapEditor.tsx`), modeled after JetBrains' merge tool. A previous attempt with a "visual timeline + drag-to-delete" was rejected as illegible. Lap-level cherry-pick with sport-aware cards (swim/run/bike/generic) is the canonical UX. The earlier `MergeTimeline.tsx` is left in the repo but not imported.
- **Charts are smooth (Catmull-Rom spline)**, support drag-to-zoom on X with reset, and cards are vertically resizable via pointer-capture handles. uPlot is the chart engine. Avoid linear paths.
- **Cross-chart cursor sync** through `HoverProvider`: hovering on any chart, the GPS map or the lap timeline reflects the same record on all the others. Each chart skips the synthetic `setCursor` while it's the active source (`localHoverRef`) to avoid pixel-level flicker.
- **Charts default layout is sport-aware and built dynamically** from available series via `buildDefaultCards(sport, available)` in `ChartPanel.tsx`. We never pile 3 series on independent Y axes by default — each card has at most 2 closely-related series (HR / power+cadence / speed / altitude+grade / running dynamics).
- **Resize handles use Pointer Events with `setPointerCapture`**, NOT global `mousemove`/`mouseup` listeners. The previous window-listener approach lost mouseup events when React re-rendered and broke the cursor. This is a recurring trap — when adding any drag handle, use the same pattern (see `ChartPanel.tsx` and `SwimChartsPanel.tsx`).
- **AI is optional** at every level: panel hides when no provider, settings allow per-user override sent as HTTP headers (never persisted server-side). Server `ai_provider=none` is fine and is the default.
- **Strava integration was removed** (after a publish-only OAuth implementation). Maintaining a stateless OAuth proxy plus per-user app credentials proved too heavy for the value. Don't re-add without an explicit decision and a privacy review.
- **Library is grouped by sport** in `LibraryPage.tsx`. Group order is hardcoded for common sports (run, cycle, swim, walk, hike, fitness, training, generic); rare sports trail by FIT code; "Other / unclassified" is last.
- **Sport names are i18n-resolved**: `sportName(t, code, customName?)` in `lib/fit-enums.ts` translates standard FIT codes (0-48 + 53) via `sport.*` keys and prefers a device-provided `SportMessage.sport_name` when the code is GENERIC (0). Same pattern for `swimStrokeName(t, code)` and `poolLengthUnitName(t, code)`. Direct access to `SPORTS` / `SWIM_STROKES` / `POOL_LENGTH_UNITS` dicts is gone — use the helpers.
- **Distance / numeric sentinels** (e.g. `42_949_672.95` from uint32_max/100) get filtered out at multiple boundaries — chart series, merge session aggregation, HRV RR samples. If you see absurd values in UI, look for missed sanitization.
- **Brand mark**: custom `QuillIcon.tsx` (lucide-compatible, feather + ECG writing trace) replaces the previous `Zap` placeholder in the AppShell. Same artwork is in `public/favicon.svg`. Don't recolour or rotate further without updating both.
- **Map base layer**: CARTO Voyager (light) / Dark Matter (dark) raster tiles, free for non-commercial use, no API key. The previous OSM raster + 55%-black overlay hack was illegible in dark mode. Track is `#22d3ee` (dark) / `#0284c7` (light) with a contrasting halo.
- **Anonymized fixtures**: `backend/tests/fixtures/sample_bike.fit` and `sample_swim.fit` are de-identified copies (timestamps shifted, GPS translated, serials and product names scrubbed) safe to commit. The transformation is reproducible via `backend/tests/anonymize_fixture.py` from a private source dropped in `backend/tests/fixtures/raw/` (gitignored).
- **English-only**: the previous Italian locale and language switcher were removed for the public release. All UI is English; the leftover hard-coded Italian strings (RecordsEditor, RecordsOpsBar, RecordSplitMergeDialog, ImportLapContent, FitExplorer, SwimLapsEditor sub-forms) and the backend AI prompts / validator messages were translated to English.

## AI provider abstraction

`backend/app/ai/provider.py` defines `AIProvider` ABC with `complete_json()`. Three implementations:

- `claude.py` — Anthropic SDK, **forced tool use** + **prompt caching** on system prompt.
- `openai.py` — OpenAI SDK, function calling. Supports custom `base_url` for Azure / vLLM / LiteLLM proxies.
- `ollama.py` — direct HTTP, structured outputs via `format`.

`factory.py` exposes `resolve_ai_provider()` (FastAPI Depends) that reads `X-AI-Provider`, `X-AI-Api-Key`, `X-AI-Model`, `X-AI-Endpoint` request headers and falls back to env-configured `get_ai_provider()`. Keys from headers are never persisted.

When adding a new AI-using endpoint: depend on `resolve_ai_provider`, accept the user's settings via `aiHeaders(loadAISettings())` on the frontend.

## Open / known limitations

- **AGPL not used**: GPL-3.0 has the SaaS loophole — a fork hosting FitQuill as a service is not required to share its modifications. User chose this consciously.
- **Merge `apply` and `select` endpoints** are still wired in the backend but no longer called from the frontend after the redesign. Safe to delete when the user confirms.
- **Bridge interpolation in merge** can synthesize many records for absurd gaps (multi-day). Cap if needed.

## When working on this project

- For bug fixes touching shared types, run frontend `npm run build` AND backend `pytest -q` before declaring done.
- Don't introduce new chart libraries — uPlot covers it. Custom SVG is OK for special cases (swim bars, merge timeline).
- Keep `i18n.ts` keys flat and namespaced (`merge.lap.metric.pace`, not nested objects).
- The user prefers terse responses, no preamble, no double dashes. State trade-offs explicitly.
- If the user asks to "release" or "publish", that means GitHub, but he pushes himself. Prepare files, don't run `git push`.

## Pointers

- FIT field reference: [docs/fit-field-reference.md](docs/fit-field-reference.md)
- Backend conventions: [backend/CLAUDE.md](backend/CLAUDE.md)
- Frontend conventions: [frontend/CLAUDE.md](frontend/CLAUDE.md)
- Contributor guide: [CONTRIBUTING.md](CONTRIBUTING.md)
