import { useComposerHandleContext } from "~/composerHandleContext";
import { matchesKeybindingShortcut } from "@t3tools/shared/keybindings";
import { useEffect, useEffectEvent } from "react";

import { isCommandPaletteOpen } from "../../commandPaletteBus";
import { isElementOfAnyWindow, useOwnerWindow } from "../../lib/ownerWindow";
import { readAloudController } from "../../speech/readAloud";
import { useReadAloudShortcut } from "../../speech/readAloudShortcut";

const SIDE_CHAT = "[data-side-chat-pane]";

/**
 * The read-aloud button of the reply on screen: the lowest one in view, or else the end of a
 * long reply that runs past the bottom. The list reuses its rows, so DOM order says nothing.
 */
function readAloudButtonInView(document: Document, pane: Element | null) {
  const buttons = [
    ...(pane ?? document).querySelectorAll<HTMLButtonElement>("[data-read-aloud-button]"),
  ]
    .filter((button) => button.closest(SIDE_CHAT) === pane && button.checkVisibility())
    .map((button) => ({
      button,
      top: button.getBoundingClientRect().top,
      view: button.closest("[data-thread-find-key]")?.getBoundingClientRect(),
    }))
    .toSorted((a, b) => a.top - b.top);
  const notAbove = buttons.filter(({ top, view }) => !view || top >= view.top);
  const inView = notAbove.filter(({ top, view }) => !view || top < view.bottom);
  return (inView.at(-1) ?? notAbove[0] ?? buttons.at(-1))?.button;
}

/** Reads the reply on screen aloud; while one is read, pauses and resumes it. */
export function ReadAloudShortcut({ pane = null }: { pane?: Element | null | undefined }) {
  const composer = useComposerHandleContext();
  const view = useOwnerWindow();
  const { shortcut } = useReadAloudShortcut();
  const handleShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      !matchesKeybindingShortcut(event, shortcut, navigator.platform) ||
      (isElementOfAnyWindow(event.target) && event.target.closest("[data-keybinding-capture]")) ||
      isCommandPaletteOpen(view) ||
      view.document.querySelector('[aria-modal="true"]')
    )
      return;
    const targetPane = isElementOfAnyWindow(event.target) ? event.target.closest(SIDE_CHAT) : null;
    if (targetPane !== pane) return;
    const { status } = readAloudController.getSnapshot();
    const reading = status === "playing" || status === "loading";
    const button =
      reading || status === "paused" ? undefined : readAloudButtonInView(view.document, pane);
    if (!reading && status !== "paused" && !button) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    if (reading) readAloudController.pause();
    else if (status === "paused") void readAloudController.resume();
    else return button?.click();
    composer?.current?.focus();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- listens for the read-aloud key in the window that shows the chat
  useEffect(() => {
    const listen = (event: KeyboardEvent) => handleShortcut(event);
    view.addEventListener("keydown", listen, true);
    return () => view.removeEventListener("keydown", listen, true);
  }, [view]);
  return null;
}
