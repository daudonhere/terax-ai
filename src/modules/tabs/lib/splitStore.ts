import { create } from "zustand";

const STORAGE_KEY = "terax.tab-split";

/** A pair of side-by-side tabs within one space. */
export type TabSplit = { primary: number; secondary: number };

type SplitState = {
  splits: Record<string, TabSplit>;
  setSplit: (spaceId: string, primary: number, secondary: number) => void;
  clearSplit: (spaceId: string) => void;
};

function read(): Record<string, TabSplit> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, TabSplit>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function write(splits: Record<string, TabSplit>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(splits));
  } catch {
    // storage may fail in private mode
  }
}

export const useSplitStore = create<SplitState>((set, get) => ({
  splits: read(),
  setSplit: (spaceId, primary, secondary) => {
    const next = { ...get().splits, [spaceId]: { primary, secondary } };
    write(next);
    set({ splits: next });
  },
  clearSplit: (spaceId) => {
    if (!get().splits[spaceId]) return;
    const next = { ...get().splits };
    delete next[spaceId];
    write(next);
    set({ splits: next });
  },
}));

/** Split only pairs these tab kinds (no terminals). */
export function isSplittableKind(kind: string): boolean {
  return kind === "editor" || kind === "preview" || kind === "git-history";
}
