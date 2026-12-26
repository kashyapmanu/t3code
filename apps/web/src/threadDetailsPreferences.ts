import * as Schema from "effect/Schema";

import {
  readLocalStorageValue,
  subscribeLocalStorageKey,
  useLocalStorage,
} from "./hooks/useLocalStorage";

/** Per-device: the installed desktop app drops client settings its own schema doesn't know. */
const OPEN_BY_DEFAULT_KEY = "t3code:thread-details:open-by-default";

export const DEFAULT_THREAD_DETAILS_OPEN = true;

export function useThreadDetailsOpenByDefault() {
  return useLocalStorage(OPEN_BY_DEFAULT_KEY, DEFAULT_THREAD_DETAILS_OPEN, Schema.Boolean);
}

const read = () =>
  readLocalStorageValue(OPEN_BY_DEFAULT_KEY, DEFAULT_THREAD_DETAILS_OPEN, Schema.Boolean);

let openByDefault = read();

export const threadDetailsOpenByDefault = () => openByDefault;

/** Fires after the preference changes in any window. */
export function onThreadDetailsOpenByDefaultChange(onChange: () => void) {
  // Some unit tests stub a window that has storage but no events.
  if (typeof window === "undefined" || !("addEventListener" in window)) return;
  subscribeLocalStorageKey(OPEN_BY_DEFAULT_KEY, () => {
    const next = read();
    if (next === openByDefault) return;
    openByDefault = next;
    onChange();
  });
}
