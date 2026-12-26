import { create } from "zustand";

import type { ScratchpadLanguageId } from "./scratchpadLanguages";

export interface ScratchpadDraft {
  readonly text: string;
  /** Null follows what the text looks like. */
  readonly language: ScratchpadLanguageId | null;
}

export const EMPTY_SCRATCHPAD: ScratchpadDraft = { text: "", language: null };

interface ScratchpadStore {
  readonly drafts: Readonly<Record<string, ScratchpadDraft>>;
  readonly update: (threadKey: string, patch: Partial<ScratchpadDraft>) => void;
  /** Closing the tab forgets what was written. */
  readonly discard: (threadKey: string) => void;
}

/** Memory only, on purpose: a draft survives switching tabs and threads, and nothing else. */
export const useScratchpadStore = create<ScratchpadStore>()((set) => ({
  drafts: {},
  update: (threadKey, patch) =>
    set(({ drafts }) => ({
      drafts: { ...drafts, [threadKey]: { ...(drafts[threadKey] ?? EMPTY_SCRATCHPAD), ...patch } },
    })),
  discard: (threadKey) =>
    set((state) => {
      if (!(threadKey in state.drafts)) return state;
      const { [threadKey]: _discarded, ...drafts } = state.drafts;
      return { drafts };
    }),
}));
