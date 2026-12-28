import { useEffect, type RefObject } from "react";

import { useStableCallback } from "~/hooks/useStableCallback";
import { isElementOfAnyWindow } from "~/lib/ownerWindow";

import type { FileEditor } from "../files/FilePreviewPanel";
import {
  stepLeft,
  stepRight,
  typeBackspace,
  typeCharacter,
  typeEnter,
  typeTab,
  type TypingEdit,
} from "./javaTyping";

/** The editor's own code, not its search box or a comment form. */
function isCodeEvent(event: Event) {
  const target = event.composedPath()[0] ?? null;
  return isElementOfAnyWindow(target) && target.matches("[data-content]");
}

/** Adds bracket pairs and whole-step indentation to the editor, for a single caret. */
export function useJavaTyping(rootRef: RefObject<HTMLElement | null>, editor: FileEditor | null) {
  const caretState = () => {
    const document = editor?.getEditState()?.document;
    const selections = editor?.getViewState().selections;
    const selection = selections?.length === 1 ? selections[0] : undefined;
    if (!editor || !document || !selection) return null;
    const start = document.offsetAt(selection.start);
    const end = document.offsetAt(selection.end);
    return {
      editor,
      document,
      text: document.getText(),
      collapsed: start === end,
      anchor: selection.direction === -1 ? end : start,
      caret: selection.direction === -1 ? start : end,
    };
  };

  const claim = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };

  const change = (event: Event, resolve: (text: string, caret: number) => TypingEdit | null) => {
    const state = caretState();
    if (!state?.collapsed) return;
    const { editor, document, text, caret } = state;
    const edit = resolve(text, caret);
    if (edit === null) return;
    claim(event);
    if (edit.start !== edit.end || edit.text !== "") {
      const range = { start: document.positionAt(edit.start), end: document.positionAt(edit.end) };
      editor.applyEdits([{ range, newText: edit.text }]);
    }
    const at = document.positionAt(edit.caret);
    editor.setSelections([{ start: at, end: at, direction: "none" }]);
  };

  const onBeforeInput = useStableCallback((event: InputEvent) => {
    if (event.isComposing || !isCodeEvent(event)) return;
    switch (event.inputType) {
      case "insertText": {
        const char = event.data ?? "";
        change(event, (text, caret) => typeCharacter(text, caret, char));
        return;
      }
      case "insertParagraph":
      case "insertLineBreak":
        change(event, typeEnter);
        return;
      case "deleteContentBackward":
        change(event, typeBackspace);
    }
  });

  const onKeyDown = useStableCallback((event: KeyboardEvent) => {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    if (!isCodeEvent(event)) return;
    if (event.key === "Tab" && !event.shiftKey) {
      change(event, typeTab);
      return;
    }
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const state = caretState();
    // Without Shift, an arrow key first ends a selection.
    if (!state || (!state.collapsed && !event.shiftKey)) return;
    const { editor, document, text, caret } = state;
    const next = (event.key === "ArrowLeft" ? stepLeft : stepRight)(text, caret);
    if (next === null) return;
    claim(event);
    const anchor = event.shiftKey ? state.anchor : next;
    editor.setSelections([
      {
        start: document.positionAt(Math.min(anchor, next)),
        end: document.positionAt(Math.max(anchor, next)),
        direction: anchor === next ? "none" : next < anchor ? "backward" : "forward",
      },
    ]);
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the editor handles native events itself, so these must be caught on their way down
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    root.addEventListener("beforeinput", onBeforeInput, { capture: true });
    root.addEventListener("keydown", onKeyDown, { capture: true });
    return () => {
      root.removeEventListener("beforeinput", onBeforeInput, { capture: true });
      root.removeEventListener("keydown", onKeyDown, { capture: true });
    };
  }, [onBeforeInput, onKeyDown, rootRef]);
}
