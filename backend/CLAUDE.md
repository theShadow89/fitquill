# CLAUDE.md — backend conventions

Read [../CLAUDE.md](../CLAUDE.md) first for the project-wide context. This file covers Python-specific details.

## Stack

Python 3.12, FastAPI, Pydantic v2, `fit-tool` for FIT parse/encode. Tests with pytest. Lint with ruff.

## Module map

```
app/
├── ai/
│   ├── provider.py       AIProvider ABC + AIDisabledError + NoneProvider
│   ├── claude.py         Anthropic impl (tool use + prompt caching)
│   ├── openai.py         OpenAI impl (function calling, supports base_url)
│   ├── ollama.py         Ollama HTTP impl (structured format)
│   └── factory.py        get_ai_provider() (env) + resolve_ai_provider() (Depends, header-aware)
├── routers/
│   ├── fit.py            /api/fit/{parse,encode}
│   ├── merge.py          /api/merge, /api/merge/ai, /api/merge/apply, /api/merge/select
│   ├── analyze.py        /api/analyze
│   └── coherence.py      /api/ai/coherence
├── schemas/
│   ├── fit.py            FitDocument + sub-models, mirrors frontend types/fit.ts
│   ├── merge.py          MergeRequest, MergeResult, MergeConflict, MergeApplyRequest, MergeSelectRequest, …
│   └── analyze.py        Analyze types
├── services/
│   ├── fit_parser.py     bytes -> FitDocument (uses fit-tool)
│   ├── fit_encoder.py    FitDocument -> bytes (uses fit-tool)
│   ├── merger.py         merge_documents, apply_decisions, select_merge
│   └── validator.py      Deterministic anomaly detection
├── config.py             pydantic-settings, reads .env
└── main.py               FastAPI app, CORS, router wiring
```

## Conventions

- **Type hints everywhere**: function parameters and return types. Pydantic models for any structured payload.
- **No business logic in routers**: routers parse/validate request, call a service, return the result. Services don't know about HTTP.
- **Pydantic v2 idioms**: `model_dump()` not `dict()`, `model_copy(update=…)` for derived instances, `Literal[…]` for enums of strings.
- **Pure functions in services**: prefer no I/O. The merger and parser take inputs and return outputs; the only I/O lives in routers (uploaded files, response Blob) and AI providers (network).
- **No global state**: every request gets a fresh AIProvider via `Depends(resolve_ai_provider)`. Don't add module-level caches that cross requests.
- **No filesystem writes** for user data. Tests can write to tmpfs, prod must not.
- **No log of payloads**: only path + status + duration. If you need to debug content, do it in a one-off script outside the request path.
- **Errors**: raise `HTTPException` from routers. `AIDisabledError` is the AI-specific signal — catch in routers and either fall back to deterministic-only or return 4xx.

## AI provider abstraction

When adding an AI feature:

```python
from fastapi import Depends
from app.ai.factory import resolve_ai_provider
from app.ai.provider import AIProvider, AIDisabledError

@router.post(...)
async def my_endpoint(
    req: MyRequest,
    provider: AIProvider = Depends(resolve_ai_provider),
) -> MyResult:
    try:
        result = await provider.complete_json(
            system="…",
            user=json.dumps(payload, default=str),
            tool_name="…",
            tool_description="…",
            input_schema={…},
            max_tokens=2048,
        )
    except AIDisabledError:
        # Provide a graceful no-AI path, or raise.
        ...
```

Always pass `default=str` to `json.dumps` of pydantic-derived dicts (timestamps may be non-stringifiable).

For Claude, `complete_json` already enables prompt caching on the system prompt. Keep system prompts stable and large to maximize hit rate.

## FIT parsing / encoding

`fit-tool` is the underlying library. `services/fit_parser.py` walks all messages and projects them into our Pydantic models. `services/fit_encoder.py` does the inverse, including a manually-built `ActivityMessage` at the end (required by some clients like swim.com).

Currently parsed and encoded message types: `FileId`, `FileCreator`, `DeviceInfo`, `Event`, `Record`, `Length`, `Lap`, `Session`, `Sport`, `Activity`, `Hrv`, `ClimbPro`, `CoursePoint`, `Course`. Fields cover full tier-1 (lap totals, ascent/descent, lap_trigger, GPS bbox), tier-2 (NP / TSS / IF / training effect / threshold_power / total_work) and tier-3 (running dynamics: vertical_oscillation, vertical_ratio, stance_time, step_length; cycling power detail: accumulated_power, L/R balance, torque effectiveness, pedal smoothness).

When adding a FIT field:
1. Add to `schemas/fit.py` (matching the camel-case naming convention used by `fit-tool`).
2. Update parser to read it.
3. Update encoder to write it.
4. Mirror in `frontend/src/types/fit.ts`.
5. Add a roundtrip assertion in `tests/test_roundtrip.py`.

The roundtrip test (`parse → encode → re-parse`) is the canonical correctness check. Don't merge a parser/encoder change without it.

## Tests

```bash
pytest -q                 # all tests
pytest tests/test_roundtrip.py -v
pytest -k merge           # filter
```

`tests/conftest.py` exposes the synthetic FIT bytes fixtures (`synthetic_fit_bytes`, `synthetic_swim_fit_bytes`, `synthetic_course_fit_bytes`).

`tests/fixtures/sample_bike.fit` and `sample_swim.fit` are **anonymized** real files (timestamps shifted, GPS translated to (0,0), serials/product names scrubbed). Re-anonymize via `python -m tests.anonymize_fixture INPUT.fit OUTPUT.fit`. Drop the un-anonymized source under `tests/fixtures/raw/` — that directory is gitignored.

## Ruff

`pyproject.toml` sets `line-length = 100`, target `py312`. Run `ruff check . --fix` for auto-fixable issues. Do not silence warnings unless there's a specific reason — comment why.

## Privacy / security

- No `print` debugging in committed code.
- No telemetry, no metrics shipping outside the box.
- `.env` is git-ignored. `.env.example` is the public template.
- API key validation is best-effort: if the user sends a bad header, the upstream provider returns 401, which we surface — we don't ping the provider on every request to test the key.
- Be wary of accidentally including upload bytes in error messages.

## Common gotchas

- **uint16/uint32 sentinels** (`0xFFFF`, `0xFFFFFFFF`) sometimes leak through `fit-tool` as their numeric value. Filter at the schema or service boundary, not at the chart.
- **Calorie totals**: session-level only, not per-record. Don't sum lap calories into session unless the file actually has them per lap.
- **Swim files**: must preserve `SportMessage` and `ActivityMessage` for swim.com round-trip. The encoder synthesizes `ActivityMessage` if missing.
- **`_Msg.seq` is the message-order key — never `exclude` it or strip it client-side.** The parser stamps each projected message with its original 0-based stream position; `encode_fit` re-emits in that order when `seq` is a contiguous `0..N-1` permutation (unedited / metadata-only edits), reproducing the source layout byte-faithfully. It must survive the parse → JSON → encode round-trip (and Dexie storage) untouched. swim.com pairs timer start/stop events *positionally* to window per-record HR; re-grouping them (all starts, then all stops) collapses the windows and the HR chart goes blocky. Structurally-edited docs (deleted/inserted/reordered messages → non-contiguous `seq`) fall back to `_swim_timeline` / fixed order.
- **Lap timestamps after reorder**: the encoder uses the order in `doc.laps`, but FIT consumers also look at `start_time`. Always normalize timestamps (`start_time` increasing, `timestamp` = `start_time + total_elapsed_time * 1000`) when laps are reordered.
- **`base.model_copy(update={...})` returns a new instance** — assign it. Don't mutate Pydantic models in place.
- **HRV sentinel**: `fit-tool` returns padded HRV arrays where unused slots equal `0xFFFF / 1000 = 65.535 s`. Filter at parse time (already done in `fit_parser._hrv`).
- **Merger session aggregation**: `_recompute_session(records, sess_a, sess_b)` combines NP/TSS/IF — actually it **drops** them, because they can't be combined safely. Sums ascent/descent/calories/total_work/total_moving_time. Maxes max_power/max_cadence/max_temperature. Mins min_heart_rate/min_altitude. If you add a new session field, decide which bucket it falls into.
