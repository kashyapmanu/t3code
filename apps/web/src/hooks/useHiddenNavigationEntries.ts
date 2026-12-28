import {
  NAVIGATION_ENTRY_LABELS,
  type OPTIONAL_NAVIGATION_ENTRIES,
} from "@t3tools/client-runtime/navigation-entries";
import * as Schema from "effect/Schema";
import { msg } from "gt-react";
import { useLocalStorage } from "./useLocalStorage";

/** The sidebar's own list: phones have no scheduled tasks tab. */
export const SIDEBAR_NAVIGATION_ENTRIES = [
  "pullRequests",
  "issues",
  "scheduledTasks",
  "usage",
] as const satisfies ReadonlyArray<(typeof OPTIONAL_NAVIGATION_ENTRIES)[number] | "scheduledTasks">;

export const SIDEBAR_NAVIGATION_ENTRY_LABELS = {
  ...NAVIGATION_ENTRY_LABELS,
  scheduledTasks: msg("Scheduled tasks"),
};

const HiddenNavigationEntries = Schema.Array(Schema.Literals(SIDEBAR_NAVIGATION_ENTRIES));
const DEFAULT_HIDDEN_ENTRIES: typeof HiddenNavigationEntries.Type = [];

export function useHiddenNavigationEntries() {
  return useLocalStorage(
    "t3code.hiddenNavigationEntries",
    DEFAULT_HIDDEN_ENTRIES,
    HiddenNavigationEntries,
  );
}
