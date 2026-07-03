# CLAUDE.md — frontend conventions

Read [../CLAUDE.md](../CLAUDE.md) first for the project-wide context. This file covers React / TypeScript / UI specifics.

## Stack

React 18 + TypeScript strict, Vite, Tailwind, shadcn/ui (radix primitives), Dexie (IndexedDB), uPlot, MapLibre GL, @dnd-kit, sonner (toasts), lucide-react (icons), react-router-dom v6.

## File map

```
src/
├── api/client.ts             fetch wrappers; one function per backend endpoint
├── components/
│   ├── ui/                   shadcn primitives — don't redesign, compose
│   ├── icons/QuillIcon.tsx   FitQuill brand mark (lucide-compatible)
│   ├── app-shell.tsx         Sidebar, header, route boundary
│   ├── TimeSeriesChart.tsx   uPlot wrapper, drag-zoom + cross-chart cursor sync
│   ├── ChartPanel.tsx        Sortable chart cards, dynamic defaults via buildDefaultCards()
│   ├── SwimChartsPanel.tsx   Swim bar chart with brush-zoom
│   ├── SwimLapsEditor.tsx    Swim parziale editor, drag & drop, sub-forms
│   ├── MergeLapEditor.tsx    3-pane diff-style merge UI
│   ├── SessionSummary.tsx    Stat cards; auto-hides empty values + per-sport defaults
│   ├── HrvChart.tsx          Beat-by-beat RR plot when doc.hrvs present
│   ├── MapView.tsx           CARTO tiles + GPS track halo + ClimbPro markers
│   ├── AIPanel.tsx           Hides itself when no AI configured
│   └── hover-context.tsx     HoverProvider — single shared record-index for cursor sync
├── db/library.ts             Dexie schema + CRUD for stored .fit
├── lib/
│   ├── ai-settings.ts        loadAISettings/saveAISettings, aiHeaders, isAIConfigured
│   ├── fit-enums.ts          sportName(t,code,custom?), swimStrokeName(t,code), etc.
│   ├── i18n.ts               useT(), translate(), getLang() (English-only)
│   ├── use-history-state.ts  Undo/redo hook used by EditorPage
│   └── utils.ts              cn() (classnames merger)
├── pages/                    LibraryPage, DashboardPage, EditorPage,
│                              MergePage, SettingsPage
├── types/                    fit.ts, merge.ts, analyze.ts (mirrors of backend schemas)
├── App.tsx                   Routes + ThemeProvider + Toaster + useSyncHtmlLang
├── main.tsx                  Entry point with GPL header
└── index.css                 Tailwind layers + uPlot theming + MapLibre theming
```

`public/`:
- `favicon.svg` — primary tile with the QuillIcon, also linked from `index.html`.

## Conventions

### TypeScript

- **Strict mode**. Avoid `any`; prefer `unknown` + narrowing.
- One default-exported component per file; private helpers and sub-components after the export.
- Type-only imports use `import type { ... }`.
- Discriminated unions for state shapes (e.g. `{ kind: "loading" } | { kind: "error", err: string }`).

### React

- Functional components + hooks. No class components.
- `useMemo` / `useCallback` only when there's a real perf reason or stable identity is needed (e.g. effect deps, dnd-kit IDs).
- Avoid prop drilling for distant consumers — extract a small custom hook or context.
- Keys on lists: stable IDs, never array indices when items can reorder.

### Styling

- Tailwind classes. Use `cn()` from `lib/utils.ts` for conditional classes.
- shadcn/ui primitives are in `components/ui/`. Use them; don't roll your own Button / Card / Dialog.
- Use HSL CSS variables (`hsl(var(--primary))`) for ad-hoc colors that should respect the theme. Hard-coded hex is OK for series colors (HR red, distance blue, …) which shouldn't follow the theme.
- No inline styles unless the value is dynamic (transforms, computed widths).

### i18n

- **Every user-facing string** goes through `useT()`:
  ```tsx
  const t = useT();
  return <Button>{t("editor.saveAsNew")}</Button>;
  ```
- Add new keys to the `EN` object in `src/lib/i18n.ts` (English-only; no other locale). Keep keys flat and dotted: `merge.lap.metric.pace`.
- Use `{name}` placeholders + `{ name: value }` params for interpolation.
- Date formatters call `getLang()` (always `"en"`) for `toLocaleDateString`/`toLocaleString`.
- The `<html lang>` is set to `en` via `useSyncHtmlLang()` in `App.tsx`.

### State / data flow

- Local `useState` for component state.
- `dexie-react-hooks` `useLiveQuery` for IndexedDB-backed data (the library).
- `localStorage` for user preferences (AI settings, chart sizes, etc.). Document the key in `STORAGE_KEY` constants.
- No global store (no Redux / Zustand). The app is small enough to thread props or use a tiny context (`HoverProvider`, `ThemeProvider`).

### Drag & drop / pointer-capture

- For sortable lists: `@dnd-kit` `<DndContext>` + `<SortableContext>` + `useSortable`. Use `<DragOverlay>` to show a preview while dragging.
- Drop indicators: read `isOver` from `useSortable` and compare with `active.id` to render a top-line on the over-target.
- For custom resize/drag handles (not sortable): **always use Pointer Events with `setPointerCapture`**, never global `mousemove`/`mouseup` on `window`. The latter is brittle when React re-renders during drag (closures invalidate, listeners get removed mid-gesture, cursor gets stuck).
  - Pattern in `ChartPanel.tsx` ResizeHandle:
    ```tsx
    onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); ... }}
    onPointerMove={(e) => { ... }}
    onPointerUp={(e) => { e.currentTarget.releasePointerCapture(e.pointerId); ... }}
    onPointerCancel={onPointerUp}
    ```

### Charts

- Default: smooth Catmull-Rom spline (`uPlot.paths.spline()`).
- Drag-to-zoom on X: `cursor.drag: { x: true, setScale: true, uni: 20 }`.
- Show selection rect via CSS in `index.css` (`.u-select` styled with primary tint + dashed border).
- Filter sentinel values per-series (see `VALID_RANGE` in `TimeSeriesChart.tsx`). Don't trust raw record fields.
- Vertical resize: card-level handle that updates a height prop; the chart's effect on height changes calls `plot.setSize` without rebuilding.
- Default layout for cycling / running is built dynamically from available series via `buildDefaultCards(sport, available)` — never pile 3+ series with independent Y axes by default.
- Cross-chart cursor sync via `HoverProvider`: hooks call `setHoverIndex(idx)` on hover, the effect on `hoverIndex` change calls `plot.setCursor()` on every other chart. The chart that is currently hovered (`localHoverRef`) skips the synthetic cursor to avoid flicker.

### Map

- Base tiles: CARTO Voyager (light) / Dark Matter (dark) via raster sources. No API key.
- Track is rendered with a contrasting halo (7 px shadow + 4 px coloured line). Don't recolour the halo to match the track — they must contrast.
- Built-in MapLibre controls (`NavigationControl`, `ScaleControl`, `FullscreenControl`) are themed via `index.css`.
- Optional `climbPros={doc.climb_pros}` prop draws Garmin ClimbPro markers (start events only) with a category badge.

### AI integration

- All AI-using API calls accept `aiHeaders(loadAISettings())` as the second arg.
- Components that only make sense with AI (e.g. `AIPanel`) gate themselves with `isAIConfigured(loadAISettings(), serverConfig)` and return `null` when false.
- Auto-trigger toggles live in `loadAISettings()`: `autoCoherenceOnImport`, `autoAnalyze`. Respect them in the page.

## Build / test

```bash
npm run dev      # vite dev server, :5173, API proxied to :8000
npm run build    # tsc -b && vite build (full type-check)
npm run preview  # serve dist/
```

When in doubt about types, `npm run build` is the canonical verification — ts-build catches everything dev mode skips.

## Common gotchas

- **`useEffect` cleanups removing listeners** added imperatively in event handlers will fire when deps change mid-gesture. If you need a long-lived listener that survives re-renders, store the latest handler in a ref and bind once on mount; better, use Pointer Events with capture.
- **uPlot ResizeObserver closure**: when the height prop is reactive, capture it in a ref so the observer always reads the current value. See `TimeSeriesChart.tsx` `heightRef`.
- **Dexie writes in render**: don't. Mutations go in event handlers / effects.
- **Sentinel distance values** (~`42_949_672.95`): always sanitize before charting or aggregating.
- **English-only**: the app has a single `EN` locale and no language switcher. New user-facing strings go through `useT()` with an `EN` key (or an inline English literal in the leaf edit dialogs, which are not fully migrated to `useT()`).
- **Sport / swim-stroke / pool-unit helpers require a translator**. `sportName(t, code, customName?)`, `swimStrokeName(t, code)`, `poolLengthUnitName(t, code)`. Don't import the raw `SPORT_I18N_KEYS` / `SWIM_STROKE_I18N_KEYS` dicts directly.

## Adding a feature

1. Add types in `types/` (mirror backend schema if applicable).
2. If the feature hits a backend endpoint, add a function in `api/client.ts`.
3. Add user-facing strings to `i18n.ts` (EN).
4. Build the component(s). Use shadcn primitives.
5. Wire into the relevant page.
6. Manually test in the browser via Docker (the user runs Docker, not `npm run dev`).
7. `npm run build` to type-check.
