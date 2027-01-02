import { useGT } from "gt-react";
import { ArrowDownIcon, ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import {
  type ComponentProps,
  type ReactNode,
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
} from "react";

import { observeResize } from "~/lib/observeResize";
import { cn } from "~/lib/utils";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "../ui/collapsible";
import { Kbd } from "../ui/kbd";
import { ESCAPE_LAYER_SELECTOR } from "./composerFocusRedirect";
import { getTerminalFocusOwner } from "~/lib/terminalFocus";
import "./StatusDock.css";

/** The surface of a notice, which stands on its own between the status pill and the composer. */
export const DOCK_SURFACE_CLASS =
  "pointer-events-auto mx-auto max-w-full overflow-hidden text-foreground";

/** Draws a request's own card without its frame: the dock is the frame around it. */
export const DOCK_UNFRAMED_CLASS =
  "p-1.5 *:border-0 *:bg-transparent *:p-0 *:[&>div:last-child]:border-0 *:[&>div:last-child]:bg-transparent";

/** A notice in a pill of its own, such as read aloud. */
export function StatusDockPill({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-dock-notice=""
      className={cn(
        DOCK_SURFACE_CLASS,
        "flex h-8 w-fit select-none items-center gap-2 rounded-full px-3.5",
        className,
      )}
      {...props}
    />
  );
}

/** Closes what was opened in the pill on a press anywhere outside it. */
export function useCloseOnOutsidePress(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  close: () => void,
) {
  const onPress = useEffectEvent((event: PointerEvent) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const element = ref.current;
    if ((element?.closest('[data-activity="frame"]') ?? element)?.contains(target)) return;
    // Its toggle closes it by itself.
    if (element?.id && target.closest(`[aria-controls="${CSS.escape(element.id)}"]`)) return;
    // Its own tooltips render in portals.
    if (target.closest("[data-base-ui-portal]")) return;
    close();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- listens for presses outside the open panel
  useEffect(() => {
    const ownerDocument = ref.current?.ownerDocument;
    if (!open || !ownerDocument) return;
    ownerDocument.addEventListener("pointerdown", onPress, true);
    return () => ownerDocument.removeEventListener("pointerdown", onPress, true);
  }, [open, ref]);
}

/** What is open in the pill or over the composer. Escape closes it before it may stop the agent. */
export const DOCK_ESCAPE_LAYER_SELECTOR =
  "[data-thread-status][data-expanded], [data-dock-card][data-open], [data-dock-notices][data-open], [data-composer-settings][data-open]";

/**
 * Closes what `ref` holds open on Escape, through its own toggle inside it or the one that names it
 * in `aria-controls`. It listens on the document, so
 * inner handlers go first and the chat's window listener sees the key as taken.
 */
export function useCloseOnEscape(ref: RefObject<HTMLElement | null>, active: boolean) {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const element = ref.current;
    if (
      event.key !== "Escape" ||
      event.defaultPrevented ||
      event.isComposing ||
      event.keyCode === 229 ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      event.shiftKey ||
      !element?.matches(DOCK_ESCAPE_LAYER_SELECTOR) ||
      // A notice or dictation can take the pill's place while it stays open.
      !element.checkVisibility()
    )
      return;
    const doc = element.ownerDocument;
    if (getTerminalFocusOwner(doc) !== null) return;
    // A menu or dialog over the pill, or thread find in the same chat, takes the key first.
    const pane = (event.target as Element).closest("[data-side-chat-pane]");
    const findOpen = [...doc.querySelectorAll("[data-thread-find-bar]")].some(
      (bar) => !bar.closest("[inert]") && bar.closest("[data-side-chat-pane]") === pane,
    );
    const layerAbove = [...doc.querySelectorAll(ESCAPE_LAYER_SELECTOR)].some(
      (layer) => !layer.contains(element),
    );
    if (findOpen || layerAbove) return;
    const toggle = element.id
      ? doc.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(element.id)}"]`)
      : element.querySelector<HTMLElement>('[aria-expanded="true"]');
    if (!toggle) return;
    const focusInside = element.contains(doc.activeElement);
    event.preventDefault();
    toggle.click();
    if (focusInside) toggle.focus();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- listens for Escape while the pill is shown
  useEffect(() => {
    const ownerDocument = ref.current?.ownerDocument;
    if (!active || !ownerDocument) return;
    ownerDocument.addEventListener("keydown", onKeyDown);
    return () => ownerDocument.removeEventListener("keydown", onKeyDown);
  }, [active, ref]);
}

/** What an open pill or card shows over its bar. */
const DOCK_BODY =
  '[data-activity="details"], [data-dock-behind], [data-dock-card] > [data-slot="collapsible-panel"], [data-dock-stop], [data-activity="question-header"]';
// Fast first, like the frame, so the content is gone before the edges cut into it.
const DOCK_LEAVE = { duration: 170, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" };

/**
 * Fades what just left the pill while the frame closes over it, so the frame never shrinks empty.
 * It works on what React removed, which covers every way out: a press, an answer, work that ended.
 */
function fadeOutBodies(
  content: HTMLElement,
  frame: HTMLElement,
  bodies: ReadonlyArray<Element>,
  size: DOMRectReadOnly,
) {
  frame.querySelector(":scope > [data-dock-ghost]")?.remove();
  if (bodies.length === 0 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ghost = frame.ownerDocument.createElement("div");
  ghost.dataset.dockGhost = "";
  ghost.inert = true;
  ghost.ariaHidden = "true";
  // In the box it was laid out in, so nothing in it moves.
  ghost.style.width = `${size.width}px`;
  ghost.style.height = `${size.height}px`;
  ghost.append(...bodies.map((body) => body.cloneNode(true)));
  for (const element of ghost.querySelectorAll("[id]")) element.removeAttribute("id");
  frame.append(ghost);
  // The closed bar can be wide enough to run under Stop.
  const stop = ghost.querySelector<HTMLElement>(":scope > [data-dock-stop]");
  if (stop && content.offsetWidth > size.width - 2 * stop.offsetWidth) stop.remove();
  ghost.animate({ opacity: [1, 0] }, { ...DOCK_LEAVE, fill: "forwards" }).onfinish = () =>
    ghost.remove();
}

/** Sizes the frame to its natural content, never to its own animated box. */
export function measureDock(content: HTMLDivElement | null) {
  const frame = content?.parentElement;
  if (!content || !frame) return;
  const overlay = frame.closest<HTMLElement>("[data-chat-composer-overlay]");
  let size = new DOMRect();
  const measure = () => {
    // Emptied, the frame fades out at the size it had.
    if (content.offsetHeight === 0) return;
    size = new DOMRect(0, 0, content.offsetWidth, content.offsetHeight);
    frame.style.width = `${content.offsetWidth}px`;
    frame.style.height = `${content.offsetHeight}px`;
    // What someone opens lies over the messages; a card that waits for an answer must not hide them.
    const waits = content.querySelector("[data-dock-card]") !== null;
    overlay?.style.setProperty("--status-dock-height", `${waits ? content.offsetHeight : 32}px`);
  };
  measure();
  const stopMeasuring = observeResize(content, measure);
  // Runs before the browser paints the change and before the new size is measured.
  const removals = new MutationObserver((records) => {
    const removed = records.flatMap((record) =>
      [...record.removedNodes].flatMap((node) =>
        !(node instanceof Element)
          ? []
          : node.matches(DOCK_BODY)
            ? [node]
            : // A panel is matched under its card, which it may have left.
              node.matches('[data-slot="collapsible-panel"]') &&
                record.target instanceof Element &&
                record.target.matches("[data-dock-card]")
              ? [node]
              : [...node.querySelectorAll(DOCK_BODY)],
      ),
    );
    const opened = records.some((record) => record.addedNodes.length > 0);
    if (removed.length > 0) fadeOutBodies(content, frame, removed, size);
    else if (opened && content.querySelector(DOCK_BODY)) fadeOutBodies(content, frame, [], size);
  });
  removals.observe(content, { childList: true, subtree: true });
  return () => {
    stopMeasuring();
    removals.disconnect();
  };
}

/**
 * Something the thread waits on the user for: the request with its answers, over a bar that names
 * it. Closed, only the bar stays. The dock's frame draws the surface around it.
 */
export function StatusDockCard({
  icon,
  label,
  position,
  toggleTitle,
  actions,
  wide = false,
  question,
  children,
  open,
  ...props
}: Omit<ComponentProps<typeof Collapsible>, "className" | "render"> & {
  icon: ReactNode;
  label: ReactNode;
  /** Which of several waiting requests this is, such as "1/3", with its pager where it has one. */
  position?: ReactNode;
  /** Tooltip of the bar, which opens and closes the card. */
  toggleTitle?: string;
  actions?: ReactNode;
  wide?: boolean;
  /** Draws a question card, with its own header and Minimize control and its question in the pill. */
  question?: {
    /** Short label of the open card's first row. */
    cardLabel: ReactNode;
    cardLabelDir?: "ltr" | "rtl" | undefined;
    /** Text of the open card's Minimize control. */
    minimizeLabel: string;
    /** Accessible name of the minimized pill. */
    pillLabel: string;
  };
  children: ReactNode;
}) {
  const gt = useGT();
  const ref = useRef<HTMLDivElement>(null);
  const focusInsideOnToggleRef = useRef(false);
  const previousOpenRef = useRef(open);
  useCloseOnEscape(ref, true);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- moves focus between the minimized pill and the open card
  useEffect(() => {
    if (previousOpenRef.current === open) return;
    previousOpenRef.current = open;
    const focusInside = focusInsideOnToggleRef.current;
    focusInsideOnToggleRef.current = false;
    if (!question || !focusInside) return;
    ref.current
      ?.querySelector<HTMLElement>(open ? '[data-activity="minimize"]' : '[data-activity="main"]')
      ?.focus();
  }, [open, question]);
  const rememberFocusInside = () => {
    const active = ref.current?.ownerDocument.activeElement ?? null;
    focusInsideOnToggleRef.current = ref.current?.contains(active) ?? false;
  };
  if (question) {
    return (
      <Collapsible
        ref={ref}
        data-dock-card=""
        data-wide={wide ? "" : undefined}
        className="group/dock"
        open={open}
        {...props}
      >
        {open ? (
          <div data-activity="question-header">
            {icon}
            <span
              data-activity="question-label"
              className="text-xs text-muted-foreground"
              dir={question.cardLabelDir}
            >
              {question.cardLabel}
            </span>
            {/* Shows while the dock can scroll to the end, and presses the dock's own arrow. */}
            <button
              type="button"
              data-activity="header-arrow"
              aria-label={gt`Scroll to end`}
              onPointerDown={(event) => event.preventDefault()}
              onClick={(event) =>
                event.currentTarget
                  .closest('[data-activity="frame"]')
                  ?.querySelector<HTMLButtonElement>(':scope > [data-activity="arrow"]')
                  ?.click()
              }
            >
              <ArrowDownIcon aria-hidden />
            </button>
            <CollapsibleTrigger
              type="button"
              data-activity="minimize"
              className="select-none"
              aria-label={question.minimizeLabel}
              onClick={rememberFocusInside}
            >
              <ChevronDownIcon aria-hidden />
              <span>{question.minimizeLabel}</span>
              <Kbd aria-hidden>Esc</Kbd>
            </CollapsibleTrigger>
            {position ? (
              <span className="shrink-0 text-muted-foreground tabular-nums">{position}</span>
            ) : null}
            {actions ? <span className="flex shrink-0 items-center">{actions}</span> : null}
          </div>
        ) : null}
        {/* The frame moves to the new size, so the panel itself must not. */}
        <CollapsiblePanel animate={false}>
          <div className="text-sm">{children}</div>
        </CollapsiblePanel>
        {!open ? (
          <div data-activity="summary">
            <CollapsibleTrigger
              type="button"
              data-activity="main"
              className="select-none"
              title={toggleTitle}
              aria-label={question.pillLabel}
              onClick={rememberFocusInside}
            >
              {icon}
              <span className="truncate" dir="auto">
                {label}
              </span>
              {position ? (
                <span className="shrink-0 text-muted-foreground tabular-nums">{position}</span>
              ) : null}
              <ChevronUpIcon aria-hidden className="text-muted-foreground" />
            </CollapsibleTrigger>
          </div>
        ) : null}
      </Collapsible>
    );
  }
  return (
    <Collapsible
      ref={ref}
      data-dock-card=""
      data-wide={wide ? "" : undefined}
      className="group/dock"
      open={open}
      {...props}
    >
      {/* The frame moves to the new size, so the panel itself must not. */}
      <CollapsiblePanel animate={false}>
        <div className="text-sm">{children}</div>
      </CollapsiblePanel>
      <div data-activity="summary">
        <CollapsibleTrigger
          type="button"
          data-activity="main"
          className="select-none"
          title={toggleTitle}
        >
          {icon}
          <span className="truncate">{label}</span>
          {position ? (
            <span className="shrink-0 text-muted-foreground tabular-nums">{position}</span>
          ) : null}
          <ChevronDownIcon
            aria-hidden
            className="text-muted-foreground group-not-data-open/dock:rotate-180"
          />
        </CollapsibleTrigger>
        {actions ? <span className="flex shrink-0 items-center pe-1">{actions}</span> : null}
      </div>
    </Collapsible>
  );
}
