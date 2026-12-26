import { parseKeybindingShortcut } from "@t3tools/shared/keybindings";
import * as Schema from "effect/Schema";
import { useLocalStorage } from "~/hooks/useLocalStorage";

export const defaultReadAloudKey = "mod+alt+r";
// This command lives in the custom client. The stock server rejects unknown commands.
export function useReadAloudShortcut() {
  const [key, setKey] = useLocalStorage(
    "t3code.readAloudShortcut",
    defaultReadAloudKey,
    Schema.String,
  );
  const shortcut = parseKeybindingShortcut(key) ?? parseKeybindingShortcut(defaultReadAloudKey)!;
  return { shortcut, key, setKey };
}
