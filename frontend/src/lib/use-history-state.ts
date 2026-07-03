import { useCallback, useReducer } from "react";

interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
  lastPushTime: number;
}

type Action<T> =
  | { type: "push"; updater: (prev: T) => T; coalesceMs: number }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "reset"; value: T };

const MAX_HISTORY = 100;

function reducer<T>(state: HistoryState<T>, action: Action<T>): HistoryState<T> {
  switch (action.type) {
    case "push": {
      const next = action.updater(state.present);
      if (next === state.present) return state;
      const now = Date.now();
      const coalesce = now - state.lastPushTime < action.coalesceMs && state.past.length > 0;
      if (coalesce) {
        return { ...state, present: next, future: [], lastPushTime: now };
      }
      const past = [...state.past, state.present];
      if (past.length > MAX_HISTORY) past.shift();
      return { past, present: next, future: [], lastPushTime: now };
    }
    case "undo": {
      if (!state.past.length) return state;
      const prev = state.past[state.past.length - 1];
      return {
        past: state.past.slice(0, -1),
        present: prev,
        future: [state.present, ...state.future],
        lastPushTime: 0,
      };
    }
    case "redo": {
      if (!state.future.length) return state;
      const [next, ...rest] = state.future;
      return {
        past: [...state.past, state.present],
        present: next,
        future: rest,
        lastPushTime: 0,
      };
    }
    case "reset":
      return { past: [], present: action.value, future: [], lastPushTime: 0 };
  }
}

export interface UseHistoryState<T> {
  state: T;
  setState: (updater: T | ((prev: T) => T)) => void;
  undo: () => void;
  redo: () => void;
  reset: (next: T) => void;
  canUndo: boolean;
  canRedo: boolean;
  undoDepth: number;
  redoDepth: number;
}

export function useHistoryState<T>(initial: T, coalesceMs = 400): UseHistoryState<T> {
  const [h, dispatch] = useReducer(reducer<T>, {
    past: [],
    present: initial,
    future: [],
    lastPushTime: 0,
  });

  const setState = useCallback(
    (updater: T | ((prev: T) => T)) => {
      const fn =
        typeof updater === "function"
          ? (updater as (prev: T) => T)
          : (() => updater as T);
      dispatch({ type: "push", updater: fn, coalesceMs });
    },
    [coalesceMs],
  );

  const undo = useCallback(() => dispatch({ type: "undo" }), []);
  const redo = useCallback(() => dispatch({ type: "redo" }), []);
  const reset = useCallback((next: T) => dispatch({ type: "reset", value: next }), []);

  return {
    state: h.present,
    setState,
    undo,
    redo,
    reset,
    canUndo: h.past.length > 0,
    canRedo: h.future.length > 0,
    undoDepth: h.past.length,
    redoDepth: h.future.length,
  };
}
