import type { Editor } from "@pierre/diffs/edit";

import { caretAfterFormat, changedLines } from "./scratchpadText";

type PadDocument = NonNullable<
  NonNullable<ReturnType<Editor<"file", undefined, undefined>["getEditState"]>>["document"]
>;

/** One undoable edit of the lines that differ, with the caret kept at the same code. */
export function replaceWithFormatted<LAnnotation>(
  editor: Pick<
    Editor<"file", LAnnotation, undefined>,
    "applyEdits" | "getViewState" | "setSelections"
  >,
  document: Pick<PadDocument, "getText" | "offsetAt" | "positionAt">,
  text: string,
) {
  const before = document.getText();
  const selection = editor.getViewState().selections?.at(-1);
  const caret = selection
    ? document.offsetAt(selection.direction === -1 ? selection.start : selection.end)
    : null;
  const change = changedLines(before, text);
  editor.applyEdits([
    {
      range: { start: document.positionAt(change.start), end: document.positionAt(change.end) },
      newText: change.text,
    },
  ]);
  if (caret === null) return;
  const at = document.positionAt(caretAfterFormat(before, caret, document.getText()));
  editor.setSelections([{ start: at, end: at, direction: "none" }]);
}
