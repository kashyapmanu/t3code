import { normalizeLineBreaks, type FileContents, type SupportedLanguages } from "@pierre/diffs";
import {
  Editor,
  type EditorChangeEvent,
  type EditorFactory,
  type EditorOptions,
} from "@pierre/diffs/edit";
import { EditProvider, File, Virtualizer } from "@pierre/diffs/react";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { resolveEventKeys } from "@t3tools/shared/keybindingMatching";
import { getMessages, part, plural, useGT, useMessages } from "gt-react";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type MouseEvent,
} from "react";
import { flushSync } from "react-dom";

import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import { useCopyToClipboard } from "~/hooks/useCopyToClipboard";
import { useClientSettings } from "~/hooks/useSettings";
import { useStableCallback } from "~/hooks/useStableCallback";
import { useTheme } from "~/hooks/useTheme";
import { useDiffThemeName } from "~/lib/diffRendering";
import { isEditableFocused } from "~/lib/editableFocus";
import { isElementOfAnyWindow, useOwnerWindow } from "~/lib/ownerWindow";
import { getSyntaxHighlighterPromise, PREFERRED_HIGHLIGHTER } from "~/lib/syntaxHighlighting";
import { isMacPlatform } from "~/lib/utils";
import { registerCommands } from "~/shortcuts/dispatcher";

import { DiffWorkerPoolProvider } from "../DiffWorkerPoolProvider";
import { FILE_LINK_REVEAL_UNSAFE_CSS } from "../files/fileSurfaceChrome";
import { useEditableAfterHighlight } from "../files/useEditableAfterHighlight";
import { toastManager } from "../ui/toast";
import { detectScratchpadLanguage } from "./detectScratchpadLanguage";
import { formatScratchpad } from "./formatScratchpad";
import scratchpadEditorCss from "./scratchpadEditor.css?inline";
import { scratchpadLanguage, type ScratchpadLanguageId } from "./scratchpadLanguages";
import { lastScratchpadLanguage, rememberScratchpadLanguage } from "./scratchpadLanguagePreference";
import { EMPTY_SCRATCHPAD, useScratchpadStore } from "./scratchpadStore";
import { caretAfterFormat, changedLines, messageText, textStats } from "./scratchpadText";
import { ScratchpadToolbar } from "./ScratchpadToolbar";

type PadEditor = Editor<"file", undefined, undefined>;
type PadChange = EditorChangeEvent<"file", undefined, undefined>;

const createEditor: EditorFactory<undefined, undefined> = (editorType, options, editStateKey) =>
  new Editor(editorType, options, editStateKey);

const UNSAFE_CSS = `${FILE_LINK_REVEAL_UNSAFE_CSS}\n${scratchpadEditorCss}`;
const INSPECT_DELAY_MS = 300;
/** A change this long was pasted, so its language can show at once. */
const PASTE_LENGTH = 24;

let revision = 0;
/** The name is what a screen reader calls the text; `lang` picks the colors. */
const fileOf = (name: string, contents: string, language: ScratchpadLanguageId): FileContents => {
  revision += 1;
  return {
    name,
    lang: language as SupportedLanguages,
    contents,
    cacheKey: `scratchpad:${revision}`,
  };
};

const contentOf = (root: HTMLElement | null) =>
  root
    ?.querySelector("diffs-container")
    ?.shadowRoot?.querySelector<HTMLElement>('[data-content][contenteditable="true"]') ?? null;

const END_OF_TEXT = {
  preventScroll: true,
  lineNumber: Number.MAX_SAFE_INTEGER,
  character: Number.MAX_SAFE_INTEGER,
};

/** Shift+Alt+F, and Mod+S out of habit. */
function isFormatShortcut(event: KeyboardEvent) {
  const keys = resolveEventKeys(event);
  const mac = isMacPlatform(navigator.platform);
  const mod = mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
  if (mod) return !event.shiftKey && !event.altKey && keys.has("s");
  // Option turns the letter into a symbol on a Mac, so the key's place counts too.
  return (
    event.shiftKey &&
    event.altKey &&
    !event.metaKey &&
    !event.ctrlKey &&
    (keys.has("f") || event.code === "KeyF")
  );
}

function CaretPosition({
  editorRef,
}: {
  readonly editorRef: { readonly current: PadEditor | null };
}) {
  const gt = useGT();
  const view = useOwnerWindow();
  const [caret, setCaret] = useState({ line: 1, column: 1 });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the editor reports no caret moves, so this follows the document's selection
  useEffect(() => {
    let frame: number | null = null;
    const read = () => {
      frame = null;
      const selection = editorRef.current?.getViewState().selections?.at(-1);
      if (!selection) return;
      const at = selection.direction === -1 ? selection.start : selection.end;
      setCaret((now) =>
        now.line === at.line + 1 && now.column === at.character + 1
          ? now
          : { line: at.line + 1, column: at.character + 1 },
      );
    };
    const onSelectionChange = () => {
      frame ??= view.requestAnimationFrame(read);
    };
    view.document.addEventListener("selectionchange", onSelectionChange);
    return () => {
      view.document.removeEventListener("selectionchange", onSelectionChange);
      if (frame !== null) view.cancelAnimationFrame(frame);
    };
  }, [editorRef, view]);
  const { line, column } = caret;
  return <span>{gt`Ln ${{ line }}, Col ${{ column }}`}</span>;
}

function ScratchpadSurface({
  threadKey,
  onAddToMessage,
}: {
  readonly threadKey: string;
  readonly onAddToMessage?: ((text: string) => void) | undefined;
}) {
  const gt = useGT();
  const m = useMessages();
  const view = useOwnerWindow();
  const { resolvedTheme } = useTheme();
  const diffThemeName = useDiffThemeName(resolvedTheme);
  const defaultWordWrap = useClientSettings((settings) => settings.wordWrap);
  const [wordWrapOverride, setWordWrapOverride] = useState<boolean | null>(null);
  const wordWrap = wordWrapOverride ?? defaultWordWrap;

  // Read once: from here on the editor owns the text, and the store only keeps a copy.
  const [draft] = useState(
    () =>
      useScratchpadStore.getState().drafts[threadKey] ?? {
        ...EMPTY_SCRATCHPAD,
        language: lastScratchpadLanguage(),
      },
  );
  const [choice, setChoice] = useState(draft.language);
  const [language, setLanguage] = useState<ScratchpadLanguageId>(
    () => draft.language ?? detectScratchpadLanguage(draft.text) ?? "markdown",
  );
  const [shown, setShown] = useState(() =>
    fileOf(gt`Scratchpad`, normalizeLineBreaks(draft.text), language),
  );
  const [empty, setEmpty] = useState(draft.text === "");
  const [history, setHistory] = useState({ canUndo: false, canRedo: false });
  const [stats, setStats] = useState(() => textStats(draft.text));
  const [formatting, setFormatting] = useState(false);
  const [problem, setProblem] = useState<{ message: string; line?: number } | null>(null);
  const [attached, setAttached] = useState(false);
  const [focusInside, setFocusInside] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const focusRef = useRef<HTMLDivElement>(null);
  /** Holds only the editor's scroller. */
  const areaRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<PadEditor | null>(null);
  const inspectTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The language last asked for, as its grammar can take a moment to load.
  const wantedLanguage = useRef(language);

  const { ready, onPostRender } = useEditableAfterHighlight(shown);

  const showIn = async (next: ScratchpadLanguageId) => {
    if (wantedLanguage.current === next) return;
    const previous = wantedLanguage.current;
    wantedLanguage.current = next;
    await getSyntaxHighlighterPromise(next);
    if (wantedLanguage.current !== next || rootRef.current === null) return;
    const editor = editorRef.current;
    const before = editor?.getEditState()?.document;
    if (!editor || !before) {
      setLanguage(next);
      setShown((file) => fileOf(file.name, file.contents, next));
      return;
    }
    const content = contentOf(rootRef.current);
    // New rows would end an input method's composition. Its last edit looks at the text again.
    if (content?.hasAttribute("data-composing")) {
      wantedLanguage.current = previous;
      return;
    }
    const { selections } = editor.getViewState();
    const viewport = areaRef.current?.firstElementChild;
    const scrollTop = viewport?.scrollTop ?? 0;
    const hadFocus = content?.matches(":focus") ?? false;
    // In one step, so no key lands between reading the text and showing it again.
    flushSync(() => {
      setLanguage(next);
      setShown(fileOf(shown.name, before.getText(), next));
    });
    // A file in another language starts a new document, which would forget what can be undone.
    const after = editor.getEditState()?.document;
    if (after && after !== before) {
      after.history.undoStack.push(...before.history.undoStack);
      after.history.redoStack.push(...before.history.redoStack);
    }
    if (selections?.length) {
      editor.setSelections(
        selections.map(({ start, end, direction }) => ({
          start,
          end,
          direction: direction === -1 ? "backward" : direction === 1 ? "forward" : "none",
        })),
      );
    }
    if (hadFocus) editor.focus({ preventScroll: true });
    viewport?.scrollTo({ top: scrollTop });
  };

  const inspect = (following: ScratchpadLanguageId | null) => {
    const text = editorRef.current?.getText();
    if (text === undefined) return;
    setStats(textStats(text));
    if (following !== null) return;
    const detected = text.trim() === "" ? "markdown" : detectScratchpadLanguage(text);
    if (detected) void showIn(detected);
  };
  const inspectStable = useStableCallback(() => inspect(choice));
  const scheduleInspect = (delay: number) => {
    clearTimeout(inspectTimer.current);
    inspectTimer.current = setTimeout(inspectStable, delay);
  };
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- drops the pending look at the text when the panel goes away
  useEffect(() => () => clearTimeout(inspectTimer.current), []);

  const onEditChange = ({ file, editor, changes }: PadChange) => {
    const text = file.contents;
    useScratchpadStore.getState().update(threadKey, { text, language: choice });
    setEmpty(text === "");
    const { canUndo, canRedo } = editor;
    setHistory((now) =>
      now.canUndo === canUndo && now.canRedo === canRedo ? now : { canUndo, canRedo },
    );
    setProblem(null);
    scheduleInspect(
      changes.some((change) => change.text.length >= PASTE_LENGTH) ? 0 : INSPECT_DELAY_MS,
    );
  };

  const changeLanguage = (next: ScratchpadLanguageId | null) => {
    setChoice(next);
    setProblem(null);
    useScratchpadStore.getState().update(threadKey, { language: next });
    rememberScratchpadLanguage(next);
    if (next === null) inspect(null);
    else void showIn(next);
  };

  const format = async () => {
    const editor = editorRef.current;
    const document = editor?.getEditState()?.document;
    if (!editor || !document || formatting) return;
    if (scratchpadLanguage(language).formatter === undefined) return;
    const before = document.getText();
    if (before.trim() === "") return;
    setFormatting(true);
    setProblem(null);
    const result = await formatScratchpad(before, language).catch(async (error: unknown) => ({
      ok: false as const,
      message: thrownErrorMessage(error, await getMessages()) ?? String(error),
    }));
    setFormatting(false);
    // Typing, another language or closing the tab meanwhile makes the answer an old one.
    if (editorRef.current !== editor || editor.getEditState()?.document !== document) return;
    if (document.getText() !== before) return;
    if (!result.ok) {
      setProblem(result);
      return;
    }
    if (result.text === before) return;
    const viewport = areaRef.current?.firstElementChild;
    const scrollTop = viewport?.scrollTop ?? 0;
    const selection = editor.getViewState().selections?.at(-1);
    const caret = selection
      ? document.offsetAt(selection.direction === -1 ? selection.start : selection.end)
      : null;
    const change = changedLines(before, result.text);
    editor.applyEdits([
      {
        range: { start: document.positionAt(change.start), end: document.positionAt(change.end) },
        newText: change.text,
      },
    ]);
    if (caret !== null) {
      const at = document.positionAt(caretAfterFormat(before, caret, document.getText()));
      editor.setSelections([{ start: at, end: at, direction: "none" }]);
    }
    viewport?.scrollTo({ top: scrollTop });
  };

  const clear = () => {
    const editor = editorRef.current;
    const document = editor?.getEditState()?.document;
    if (!editor || !document) return;
    editor.applyEdits([
      {
        range: {
          start: { line: 0, character: 0 },
          end: document.positionAt(document.getText().length),
        },
        newText: "",
      },
    ]);
    editor.focus({ lineNumber: 1 });
  };

  const find = () => {
    // The editor opens its find bar from the shortcut only. Not bubbling keeps the key from the app.
    const mac = isMacPlatform(navigator.platform);
    contentOf(rootRef.current)?.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "f",
        code: "KeyF",
        metaKey: mac,
        ctrlKey: !mac,
        cancelable: true,
      }),
    );
  };

  const { copyToClipboard, isCopied } = useCopyToClipboard({
    onError: (error) =>
      toastManager.add({
        type: "error",
        title: gt`Could not copy the scratchpad`,
        description: thrownErrorMessage(error, m) ?? error.message,
      }),
  });
  const text = () => editorRef.current?.getText() ?? shown.contents;

  const onShortcut = (event: KeyboardEvent) => {
    const { target } = event;
    if (!isElementOfAnyWindow(target) || !rootRef.current?.contains(target)) return false;
    if (!isFormatShortcut(event)) return false;
    // Claimed even with nothing to format, or the browser offers to save the page.
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) void format();
    return true;
  };
  const onShortcutStable = useStableCallback(onShortcut);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- claims the format keys while focus is in here; the newest scope wins, so this one goes ahead of the composer's Mod+S
  useEffect(() => {
    if (!focusInside) return;
    return registerCommands({}, { capture: true, view, onKeyDown: onShortcutStable });
  }, [focusInside, onShortcutStable, view]);

  const focusEditor = () => {
    const editor = editorRef.current;
    if (!editor) return;
    // Without a caret the editor takes focus but shows none.
    const hasCaret = Boolean(editor.getViewState().selections?.length);
    editor.focus(hasCaret ? { preventScroll: true } : END_OF_TEXT);
  };
  const onAttach = (editor: PadEditor) => {
    editorRef.current = editor;
    setAttached(true);
    // The tab that opened this is what had focus; a message being written keeps it.
    const active = view.document.activeElement;
    const area = rootRef.current?.closest("[data-workspace-area]");
    if (
      active === null ||
      active === view.document.body ||
      active === focusRef.current ||
      (area?.contains(active) && !isEditableFocused(active))
    ) {
      focusEditor();
    }
  };
  const editorOptions: EditorOptions<"file", undefined, undefined> = {
    onAttach,
    onComplete: () => {
      editorRef.current = null;
    },
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the editor draws markers itself and takes them only through its own method
  useEffect(() => {
    if (!attached) return;
    editorRef.current?.setMarkers(
      problem?.line === undefined
        ? []
        : [
            {
              start: { line: problem.line - 1, character: 0 },
              end: { line: problem.line - 1, character: Number.MAX_SAFE_INTEGER },
              severity: "error",
              message: problem.message,
            },
          ],
    );
  }, [attached, problem]);

  const onMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    const content = contentOf(rootRef.current);
    const viewport = areaRef.current?.firstElementChild;
    if (event.button !== 0 || !content || !viewport) return;
    if (event.clientY <= content.getBoundingClientRect().bottom) return;
    const box = viewport.getBoundingClientRect();
    const onScrollbar =
      event.clientX > box.left + viewport.clientWidth ||
      event.clientY > box.top + viewport.clientHeight;
    const path = event.nativeEvent.composedPath();
    const inFind = path.some(
      (node) => isElementOfAnyWindow(node) && node.matches("[data-search-panel]"),
    );
    if (onScrollbar || inFind) return;
    event.preventDefault();
    editorRef.current?.focus(END_OF_TEXT);
  };

  const { lines, words, characters } = stats;
  const placeholder = gt`Write or paste. Nothing is saved.`;
  const line = problem?.line;
  const message = problem?.message ?? "";
  return (
    <div
      ref={rootRef}
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background"
      onFocus={() => setFocusInside(true)}
      onBlur={(event: FocusEvent<HTMLDivElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocusInside(false);
      }}
    >
      <ScratchpadToolbar
        choice={choice}
        language={language}
        empty={empty}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        wordWrap={wordWrap}
        formatting={formatting}
        copied={isCopied}
        onLanguageChange={changeLanguage}
        onFormat={() => void format()}
        onUndo={() => editorRef.current?.undo()}
        onRedo={() => editorRef.current?.redo()}
        onFind={find}
        onWordWrapChange={setWordWrapOverride}
        onCopy={() => copyToClipboard(text())}
        onClear={clear}
        onAddToMessage={onAddToMessage && (() => onAddToMessage(messageText(text(), language)))}
      />
      {problem === null ? null : (
        <p
          role="alert"
          className="line-clamp-2 shrink-0 border-b border-border/60 px-3 py-1 text-xs text-destructive-foreground"
        >
          {line === undefined ? message : gt`Line ${{ line }}: ${{ message }}`}
        </p>
      )}
      {/* Panel focus lands here and passes to the editor, now or once it attaches. */}
      <div
        ref={focusRef}
        tabIndex={-1}
        data-workspace-focus-default
        data-scratchpad-focus
        aria-label={gt`Scratchpad`}
        className="sr-only"
        onFocus={() => queueMicrotask(focusEditor)}
      />
      <EditProvider createEditor={createEditor}>
        <div
          ref={areaRef}
          className="flex min-h-0 flex-1 cursor-text flex-col bg-code"
          onMouseDown={onMouseDown}
        >
          <Virtualizer
            className="min-h-0 flex-1 overflow-auto"
            config={{ overscrollSize: 600, intersectionObserverMargin: 1200 }}
          >
            <File
              file={shown}
              // Once editing, a new language is colored in place: turning this off would drop keys.
              // An empty file asks for no highlight, so waiting for one could last forever.
              edit={ready || attached || shown.contents === ""}
              editorOptions={editorOptions}
              onEditChange={onEditChange}
              options={{
                disableFileHeader: true,
                overflow: wordWrap ? "wrap" : "scroll",
                theme: diffThemeName,
                preferredHighlighter: PREFERRED_HIGHLIGHTER,
                themeType: resolvedTheme,
                unsafeCSS: UNSAFE_CSS,
                onPostRender: (_container, instance, phase) => onPostRender(instance.file, phase),
              }}
              className="min-h-full"
              style={
                {
                  "--scratchpad-placeholder": empty ? JSON.stringify(placeholder) : "none",
                } as CSSProperties
              }
            />
          </Virtualizer>
        </div>
      </EditProvider>
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 border-t border-border/60 px-3 py-1 text-2xs text-muted-foreground tabular-nums">
        <CaretPosition editorRef={editorRef} />
        <span className="ms-auto">
          {gt`${plural({ count: lines }, { one: part`${{ count: lines }} line`, other: part`${{ count: lines }} lines` })}`}
        </span>
        <span>
          {gt`${plural({ count: words }, { one: part`${{ count: words }} word`, other: part`${{ count: words }} words` })}`}
        </span>
        <span>
          {gt`${plural({ count: characters }, { one: part`${{ count: characters }} character`, other: part`${{ count: characters }} characters` })}`}
        </span>
      </div>
    </div>
  );
}

/** A throwaway editor. Its text lives in memory until the tab closes. */
export default function ScratchpadPanel({
  threadRef,
  onAddToMessage,
}: {
  readonly threadRef: ScopedThreadRef;
  /** Appends the text to the thread's message box. Absent where there is none to add to. */
  readonly onAddToMessage?: ((text: string) => void) | undefined;
}) {
  const threadKey = scopedThreadKey(threadRef);
  return (
    <DiffWorkerPoolProvider>
      <ScratchpadSurface key={threadKey} threadKey={threadKey} onAddToMessage={onAddToMessage} />
    </DiffWorkerPoolProvider>
  );
}
