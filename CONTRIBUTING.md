# Contributing to FitQuill

Thanks for your interest. PRs are welcome for bug fixes, improvements, new features, translations and documentation.

## Before you start

- For non-trivial changes (new endpoints, significant rewrites, breaking changes), open an **issue** first to align on the approach.
- Browse open issues: somebody might already be working on it.

## License of contributions

FitQuill is licensed under **GPL-3.0-or-later**. By submitting a contribution you agree that your contribution will be released under the same license. Do not submit code you do not have the right to license under GPL-3.0.

## Development setup

See the [Development](README.md#development) section in the README. In short:

```bash
# Backend
cd backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
uvicorn app.main:app --reload

# Frontend
cd frontend
npm install
npm run dev
```

## Style

### Backend (Python 3.12)

- `ruff check .` must pass. Config in `pyproject.toml` (`line-length = 100`, target Python 3.12).
- Type hints are required on public parameters and return types.
- Add docstrings on non-trivial functions.
- No debug `print` in commits; use `logging`.

### Frontend (TypeScript + React)

- Strict TypeScript. Avoid `any` when possible (prefer `unknown` + narrow).
- Functional components with hooks. No class components.
- Tailwind for styling. shadcn/ui for base components.
- One default-exported component per file; private helpers at the bottom.
- User-facing strings go through `useT()` (see [`src/lib/i18n.ts`](frontend/src/lib/i18n.ts)) so they can be translated.

### Commits

- Imperative, short messages: `add merge cherry-pick view`, not `added merge cherry-pick view`.
- First line ≤ 72 characters.
- Optional body explaining the "why".

## Tests

Before opening a PR:

```bash
# Backend
cd backend && pytest -q && ruff check .

# Frontend (at least the type-check via build)
cd frontend && npm run build
```

Add tests for any backend logic change. For the frontend, the build passing plus manual testing of the feature is enough.

## Pull requests

1. Fork the repo
2. Branch off `main`: `git checkout -b feature/<short-name>`
3. Commit with a descriptive message
4. Push and open the PR
5. Describe: what, why, how you tested. Screenshots or GIFs for UI changes.

## Issues

### Bug

Include:
- Browser version and OS
- Minimal `.fit` file that reproduces the issue (redacted if needed)
- Browser console output
- Backend logs (`docker compose logs backend`) when relevant

### Feature request

Describe the **use case** first, the proposed solution second. A feature without a clear use case is hard to evaluate.

## Privacy

Do not commit:
- Real `.fit` files (unless they are publishable test fixtures)
- API keys
- IndexedDB dumps
- `.env` files

The `.gitignore` covers the standard cases. Run `git status` before committing.

## Code of conduct

Be respectful. Critique the code, not the person. Trolling issues are closed without reply.
