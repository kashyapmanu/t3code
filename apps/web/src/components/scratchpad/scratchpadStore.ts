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
  /** The last closed draft with text, held for reopening its tab. */
  readonly closed: { readonly threadKey: string; readonly draft: ScratchpadDraft } | null;
  /** Forgets a thread's draft. `keep` holds its text for `restore`. */
  readonly discard: (threadKey: string, keep: boolean) => void;
  readonly restore: (threadKey: string) => void;
}

/** Memory only, on purpose: a draft survives switching tabs and threads, and nothing else. */
export const useScratchpadStore = create<ScratchpadStore>()((set) => ({
  drafts: {},
  closed: null,
  update: (threadKey, patch) =>
    set(({ drafts }) => ({
      drafts: { ...drafts, [threadKey]: { ...(drafts[threadKey] ?? EMPTY_SCRATCHPAD), ...patch } },
    })),
  discard: (threadKey, keep) =>
    set((state) => {
      const { [threadKey]: draft, ...drafts } = state.drafts;
      if (!draft) return state;
      return keep && draft.text !== "" ? { drafts, closed: { threadKey, draft } } : { drafts };
    }),
  restore: (threadKey) =>
    set(({ drafts, closed }) =>
      closed?.threadKey === threadKey
        ? { drafts: { ...drafts, [threadKey]: closed.draft }, closed: null }
        : {},
    ),
}));
