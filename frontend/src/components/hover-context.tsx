import { createContext, useCallback, useContext, useMemo, useState } from "react";

interface HoverCtx {
  index: number | null;
  setIndex: (i: number | null) => void;
}

const HoverContext = createContext<HoverCtx | null>(null);

export function HoverProvider({ children }: { children: React.ReactNode }) {
  const [index, setIndexState] = useState<number | null>(null);
  const setIndex = useCallback((i: number | null) => setIndexState(i), []);
  const value = useMemo(() => ({ index, setIndex }), [index, setIndex]);
  return <HoverContext.Provider value={value}>{children}</HoverContext.Provider>;
}

export function useHover() {
  const ctx = useContext(HoverContext);
  if (!ctx) throw new Error("useHover must be used inside HoverProvider");
  return ctx;
}
