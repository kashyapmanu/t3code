import * as Schema from "effect/Schema";
import { useLocalStorage } from "~/hooks/useLocalStorage";

const MarkupModeSchema = Schema.Literals(["comment", "draw"]);

/** The one button opens with whatever was used last, commenting until then. */
export function useLastMarkupMode() {
  return useLocalStorage("t3code.markupEntryMode", "comment", MarkupModeSchema);
}
