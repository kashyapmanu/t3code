import { useAtomRefresh, useAtomValue } from "@effect/atom-react";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import { revisionedQuery } from "@t3tools/client-runtime/state/revisionedQuery";
import { AuthFilesystemWriteScope, AuthTerminalOperateScope } from "@t3tools/contracts/auth";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { fileContentRevision } from "@t3tools/shared/fileContentRevision";
import { resolveEventKeys } from "@t3tools/shared/keybindingMatching";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { T, useGT, useMessages } from "gt-react";
import {
  ChevronDownIcon,
  HammerIcon,
  IndentIncreaseIcon,
  MessageSquarePlusIcon,
  PlayIcon,
  SwordsIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type FocusEvent } from "react";

import type { DraftId } from "~/composerDraftStore";
import { useClientSettings } from "~/hooks/useSettings";
import { useStableCallback } from "~/hooks/useStableCallback";
import { useTheme } from "~/hooks/useTheme";
import { formatShortcutLabel } from "~/keybindings";
import { isElementOfAnyWindow, useOwnerWindow } from "~/lib/ownerWindow";
import { isMacPlatform } from "~/lib/utils";
import { registerCommands } from "~/shortcuts/dispatcher";
import { projectEnvironment } from "~/state/projects";
import { useEnvironmentScope } from "~/state/session";
import { useAtomCommand } from "~/state/use-atom-command";

import { DiffWorkerPoolProvider } from "../DiffWorkerPoolProvider";
import { EditableFileSurface, type FileEditor } from "../files/FilePreviewPanel";
import { FileSurfaceAction, FileSurfaceLoading } from "../files/fileSurfaceChrome";
import { dropFileDraft, saveFileNow, saveOverChangedFile } from "../files/fileSaveSessions";
import { getProjectFileQueryAtom, useProjectFileQuery } from "../files/projectFilesQueryState";
import { formatScratchpad } from "../scratchpad/formatScratchpad";
import { replaceWithFormatted } from "../scratchpad/replaceWithFormatted";
import { SURFACE_SUBHEADER_CLASS } from "../surfaceSubheader";
import { Button } from "../ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "../ui/empty";
import { Menu, MenuPopup, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "../ui/menu";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Spinner } from "../ui/spinner";
import { toastManager } from "../ui/toast";
import {
  DOJO_CURRENT_PATH,
  DOJO_PROBLEMS_PATH,
  dojoProblemPath,
  noteOffset,
  isDojoSlug,
  parseDojoCurrent,
  parseDojoNotes,
  parseDojoProblem,
  parseDojoResult,
  parseDojoTests,
  titleFromSlug,
  type DojoAnswer,
  type DojoNote,
  type DojoResult,
  type NewDojoTest,
} from "./dojoFiles";
import dojoEditorCss from "./dojoEditor.css?inline";
import { DojoCompile } from "./DojoCompile";
import { DojoNotes, type PlacedNote } from "./DojoNotes";
import { DojoTests } from "./DojoTests";
import { dojoFileAtom, useDojoFile, useDojoPicks } from "./dojoState";
import { runDojo } from "./runDojo";
import { useJavaTyping } from "./useJavaTyping";

const ignorePostRender = () => undefined;

const shortcut = (key: string, held: { mod?: boolean; shift?: boolean; alt?: boolean }) =>
  formatShortcutLabel({
    key,
    metaKey: false,
    ctrlKey: false,
    shiftKey: held.shift ?? false,
    altKey: held.alt ?? false,
    modKey: held.mod ?? false,
  });

interface DojoPanelProps {
  readonly environmentId: EnvironmentId;
  readonly projectId?: ProjectId | undefined;
  readonly cwd: string | undefined;
  readonly composerDraftTarget: ScopedThreadRef | DraftId;
  readonly workspaceMutationId: string | null;
  /** Appends text to the thread's message box. */
  readonly onAddToMessage: (text: string) => void;
}

function ProblemPicker({
  environmentId,
  cwd,
  slug,
  title,
  revision,
  onPick,
}: {
  readonly environmentId: EnvironmentId;
  readonly cwd: string;
  readonly slug: string;
  readonly title: string;
  readonly revision: string | null;
  readonly onPick: (slug: string) => void;
}) {
  const gt = useGT();
  const listing = useAtomValue(
    revisionedQuery(
      projectEnvironment.listEntries({
        environmentId,
        input: { cwd, directoryPath: DOJO_PROBLEMS_PATH },
      }),
      revision,
    ),
  );
  const slugs = AsyncResult.getOrElse(listing, () => ({ entries: [] }))
    .entries.filter((entry) => entry.kind === "directory")
    .map((entry) => entry.path.slice(entry.path.lastIndexOf("/") + 1))
    .filter(isDojoSlug);
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button type="button" variant="ghost" size="xs" aria-label={gt`Problem: ${{ title }}`} />
        }
      >
        <span className="max-w-24 truncate @md/dojo:max-w-56">{title}</span>
        <ChevronDownIcon className="opacity-60" />
      </MenuTrigger>
      <MenuPopup align="start">
        <MenuRadioGroup value={slug} onValueChange={(next: string) => onPick(next)}>
          {slugs.map((option) => (
            <MenuRadioItem key={option} value={option}>
              {option === slug ? title : titleFromSlug(option)}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuPopup>
    </Menu>
  );
}

function DojoProblemView({
  environmentId,
  projectId,
  cwd,
  slug,
  composerDraftTarget,
  workspaceMutationId: revision,
  onAddToMessage,
  onPick,
}: DojoPanelProps & {
  readonly cwd: string;
  readonly slug: string;
  readonly onPick: (slug: string) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const view = useOwnerWindow();
  const { resolvedTheme } = useTheme();
  const wordWrap = useClientSettings((settings) => settings.wordWrap);
  const canWrite = useEnvironmentScope(environmentId, AuthFilesystemWriteScope);
  const canRun = useEnvironmentScope(environmentId, AuthTerminalOperateScope);
  const writeFile = useAtomCommand(projectEnvironment.writeFile, { reportFailure: false });

  const folder = dojoProblemPath(slug);
  const solutionPath = `${folder}/Solution.java`;
  const testsPath = `${folder}/tests.json`;
  const notesPath = `${folder}/notes.json`;
  const problemFile = useDojoFile(environmentId, cwd, `${folder}/problem.json`, revision);
  const testsFile = useDojoFile(environmentId, cwd, testsPath, revision);
  const notesFile = useDojoFile(environmentId, cwd, notesPath, revision);
  const resultFile = useDojoFile(environmentId, cwd, `${folder}/result.json`, revision);
  const compileFile = useDojoFile(environmentId, cwd, `${folder}/compile.json`, revision);
  const refreshTests = useAtomRefresh(dojoFileAtom(environmentId, cwd, testsPath));
  const refreshNotes = useAtomRefresh(dojoFileAtom(environmentId, cwd, notesPath));
  // Reads the solution again when Coach changes it; the query below shows it.
  useAtomValue(
    revisionedQuery(getProjectFileQueryAtom(environmentId, cwd, solutionPath), revision),
  );
  const solution = useProjectFileQuery(environmentId, cwd, solutionPath);

  const problem = problemFile.text === null ? null : parseDojoProblem(problemFile.text);
  const tests = testsFile.text === null ? [] : parseDojoTests(testsFile.text);
  const result = resultFile.text === null ? null : parseDojoResult(resultFile.text);
  const compiled = compileFile.text === null ? null : parseDojoResult(compileFile.text);
  const code = solution.data?.contents ?? null;
  const allNotes = notesFile.text === null ? null : parseDojoNotes(notesFile.text);
  const notes = (allNotes ?? []).flatMap((note, index): ReadonlyArray<PlacedNote> => {
    if (note.answer !== undefined || code === null) return [];
    const at = noteOffset(code, note);
    return [{ index, note, line: at === null ? null : code.slice(0, at).split("\n").length }];
  });
  const codeRevision = code === null ? null : fileContentRevision(code);
  const isStale = (from: DojoResult | null) =>
    from !== null && codeRevision !== null && from.codeRevision !== codeRevision;
  const stale = isStale(result);
  // A run compiles too, so the later of the two has the compiler's last word.
  const compiledLast =
    compiled !== null && (compiled.finishedAt ?? "") > (result?.finishedAt ?? "");
  const compileResult = compiledLast ? compiled : result?.status === "compile" ? result : null;
  const compileStale = isStale(compileResult);
  const title = problem?.title ?? titleFromSlug(slug);

  const [running, setRunning] = useState<"compile" | "run" | null>(null);
  const [formatting, setFormatting] = useState(false);
  const [runProblem, setRunProblem] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [focusInside, setFocusInside] = useState(false);
  // A new object per attach: the same editor attaches again when the file is replaced from disk.
  const [attached, setAttached] = useState<{ readonly editor: FileEditor } | null>(null);
  const editor = attached?.editor ?? null;
  const rootRef = useRef<HTMLDivElement>(null);
  useJavaTyping(rootRef, editor);
  const onPendingChange = useStableCallback((_path: string, next: boolean) => setPending(next));

  const run = async (kind: "compile" | "run") => {
    if (running || !canRun || code === null) return;
    setRunning(kind);
    setRunProblem(null);
    const saveAndRun = async () => {
      const target = { environmentId, cwd, relativePath: solutionPath };
      return (await saveFileNow(target, onPendingChange))
        ? runDojo({ environmentId, cwd, slug, compileOnly: kind === "compile" })
        : gt`Your code could not be saved, so nothing ran.`;
    };
    setRunProblem(
      await saveAndRun().catch((error: unknown) => thrownErrorMessage(error, m) ?? String(error)),
    );
    setRunning(null);
  };

  const format = async () => {
    const document = editor?.getEditState()?.document;
    if (!editor || !document || formatting) return;
    const before = document.getText();
    setFormatting(true);
    const formatted = await formatScratchpad(before, "java").catch((error: unknown) => ({
      ok: false as const,
      message: thrownErrorMessage(error, m) ?? String(error),
    }));
    setFormatting(false);
    // Typing or another problem meanwhile makes the answer an old one.
    if (editor.getEditState()?.document !== document || document.getText() !== before) return;
    if (!formatted.ok) {
      toastManager.add({ type: "error", title: formatted.message });
      return;
    }
    if (formatted.text !== before) replaceWithFormatted(editor, document, formatted.text);
  };

  /** Edits the list as it was read, so fields this tab does not know stay. */
  const changeList = async (
    relativePath: string,
    text: string | null,
    problemTitle: string,
    change: (list: ReadonlyArray<unknown>) => ReadonlyArray<unknown>,
  ) => {
    const written = await writeFile({
      environmentId,
      input: {
        cwd,
        relativePath,
        contents: `${JSON.stringify(change(JSON.parse(text ?? "[]") as ReadonlyArray<unknown>), null, 2)}\n`,
        ...(text === null ? {} : { ifRevisions: [fileContentRevision(text)] }),
      },
    });
    if (written._tag === "Success") return true;
    toastManager.add({
      type: "error",
      title: problemTitle,
      description: thrownErrorMessage(squashAtomCommandFailure(written), m) ?? undefined,
    });
    return false;
  };
  const changeTests = async (change: (tests: ReadonlyArray<unknown>) => ReadonlyArray<unknown>) => {
    const saved = await changeList(testsPath, testsFile.text, gt`Could not save the test`, change);
    refreshTests();
    return saved;
  };
  const addTest = (test: NewDojoTest) => changeTests((all) => [...all, { by: "me", ...test }]);
  const removeTest = (index: number) =>
    void changeTests((all) => all.filter((_, place) => place !== index));

  const noteRange = (note: DojoNote) => {
    const document = editor?.getEditState()?.document;
    const at = document ? noteOffset(document.getText(), note) : null;
    if (!document || at === null) return null;
    return { start: document.positionAt(at), end: document.positionAt(at + note.code.length) };
  };
  const showNote = (note: DojoNote) => {
    const range = noteRange(note);
    if (!editor || !range) return;
    editor.setSelections([{ ...range, direction: "forward" }]);
    editor.focus({ lineNumber: range.start.line + 1 });
  };
  const showLine = (line: number, column?: number) => {
    const document = editor?.getEditState()?.document;
    if (!editor || !document) return;
    // The code may be shorter now than when it ran.
    const place = Math.min(line, document.lineCount) - 1;
    const text = document.getLineText(place);
    const character =
      column === undefined ? Math.max(0, text.search(/\S/)) : Math.min(column - 1, text.length);
    const start = { line: place, character };
    editor.setSelections([{ start, end: start, direction: "none" }]);
    editor.focus({ lineNumber: place + 1, character });
  };
  const answerNote = async ({ index, note }: PlacedNote, answer: DojoAnswer) => {
    const range = answer === "accepted" ? noteRange(note) : null;
    if (answer === "accepted" && !range) return;
    // The answer goes first: a change that lands without it would be offered twice.
    const saved = await changeList(
      notesPath,
      notesFile.text,
      gt`Could not save your answer`,
      (all) =>
        all.map((entry, place) => (place === index ? { ...(entry as object), answer } : entry)),
    );
    refreshNotes();
    if (!saved || answer !== "accepted") return;
    const now = noteRange(note);
    if (now) editor?.applyEdits([{ range: now, newText: note.suggest ?? "" }]);
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the editor draws markers itself and takes them only through its own method
  useEffect(() => {
    // While the file is replaced the editor has no document; the next attach draws.
    const document = attached?.editor.getEditState()?.document;
    if (!document) return;
    const lines = document.getText().split("\n");
    const marks = [
      ...(compileStale ? [] : (compileResult?.errors ?? [])),
      ...(stale ? [] : (result?.tests ?? [])).flatMap(({ line, message }) =>
        line === undefined || message === undefined ? [] : [{ line, message, column: undefined }],
      ),
    ];
    const text = document.getText();
    const noteMarks = notes.flatMap(({ note }) => {
      const at = noteOffset(text, note);
      if (at === null) return [];
      return {
        start: document.positionAt(at + Math.max(0, note.code.search(/\S/))),
        end: document.positionAt(at + note.code.length),
        severity: "info" as const,
        message: note.text,
      };
    });
    attached.editor.setMarkers([
      ...noteMarks,
      ...marks.map(({ line, column, message }) => ({
        start: {
          line: line - 1,
          // A missing `;` is reported past the end of the line, where nothing can be underlined.
          character:
            column !== undefined && column <= (lines[line - 1]?.length ?? 0)
              ? column - 1
              : Math.max(0, lines[line - 1]?.search(/\S/) ?? 0),
        },
        end: { line: line - 1, character: Number.MAX_SAFE_INTEGER },
        severity: "error" as const,
        message,
      })),
    ]);
  }, [attached, compileResult, compileStale, notes, result, stale]);

  const onShortcut = useStableCallback((event: KeyboardEvent) => {
    const { target } = event;
    if (!isElementOfAnyWindow(target) || !rootRef.current?.contains(target)) return false;
    const keys = resolveEventKeys(event);
    const mac = isMacPlatform(navigator.platform);
    const mod = mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
    const wantsRun = mod && !event.altKey && event.key === "Enter";
    const wantsFormat =
      event.shiftKey &&
      event.altKey &&
      !event.metaKey &&
      !event.ctrlKey &&
      // Option turns the letter into a symbol on a Mac, so the key's place counts too.
      (keys.has("f") || event.code === "KeyF");
    if (!wantsRun && !wantsFormat) return false;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) {
      void (wantsRun ? run(event.shiftKey ? "compile" : "run") : format());
    }
    return true;
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- claims Run and Format while focus is in here; the newest scope wins
  useEffect(() => {
    if (!focusInside) return;
    return registerCommands({}, { capture: true, view, onKeyDown: onShortcut });
  }, [focusInside, onShortcut, view]);

  const formatLabel = gt`Format (${{ key: shortcut("f", { shift: true, alt: true }) }})`;
  const compileLabel = canRun
    ? gt`Check that it compiles (${{ key: shortcut("Enter", { mod: true, shift: true }) }})`
    : gt`This connection cannot run commands`;
  const runLabel = canRun
    ? gt`Run the tests (${{ key: shortcut("Enter", { mod: true }) }})`
    : gt`This connection cannot run commands`;
  return (
    <div
      ref={rootRef}
      className="@container/dojo flex min-h-0 flex-1 flex-col overflow-hidden bg-background"
      onFocus={() => setFocusInside(true)}
      onBlur={(event: FocusEvent<HTMLDivElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocusInside(false);
      }}
    >
      <div className={SURFACE_SUBHEADER_CLASS} data-surface-subheader>
        <ProblemPicker
          environmentId={environmentId}
          cwd={cwd}
          slug={slug}
          title={title}
          revision={revision}
          onPick={onPick}
        />
        <div className="ms-auto flex shrink-0 items-center gap-1">
          <span role="status" className="px-1 text-2xs text-muted-foreground">
            {pending ? gt`Saving…` : code === null ? null : gt`Saved`}
          </span>
          <FileSurfaceAction
            label={formatLabel}
            disabled={formatting || !editor}
            focusableWhenDisabled
            onPress={() => void format()}
          >
            {formatting ? <Spinner size="sm" /> : <IndentIncreaseIcon className="size-3.5" />}
          </FileSurfaceAction>
          <FileSurfaceAction
            label={gt`Ask about my code`}
            onPress={() =>
              // Sent to the agent, so it stays English.
              onAddToMessage(`Please look at my code for ${title} in the Dojo (\`${folder}\`).`)
            }
          >
            <MessageSquarePlusIcon className="size-3.5" />
          </FileSurfaceAction>
          <SharedTooltipTrigger
            label={compileLabel}
            disabled={false}
            render={
              <Button
                type="button"
                size="xs"
                variant="outline"
                aria-label={gt({
                  context: "verb, checks the code with the Java compiler",
                })`Compile`}
                aria-disabled={running !== null || !canRun || undefined}
                onClick={() => void run("compile")}
              />
            }
          >
            {running === "compile" ? <Spinner size="sm" /> : <HammerIcon className="size-3.5" />}
            <span className="hidden @md/dojo:inline">
              {running === "compile"
                ? gt`Compiling…`
                : gt({ context: "verb, checks the code with the Java compiler" })`Compile`}
            </span>
          </SharedTooltipTrigger>
          <SharedTooltipTrigger
            label={runLabel}
            disabled={false}
            render={
              <Button
                type="button"
                size="xs"
                aria-disabled={running !== null || !canRun || undefined}
                onClick={() => void run("run")}
              />
            }
          >
            {running === "run" ? <Spinner size="sm" /> : <PlayIcon className="size-3.5" />}
            {running === "run" ? gt`Running…` : gt({ context: "verb, runs the tests" })`Run`}
          </SharedTooltipTrigger>
        </div>
      </div>
      {solution.changedOnDisk ? (
        <div
          role="status"
          className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border/60 px-3 py-1.5 text-xs"
        >
          <span className="min-w-48 flex-1 text-muted-foreground">
            <T>This code was also changed outside this tab. Which version do you want to keep?</T>
          </span>
          <Button
            size="xs"
            variant="outline"
            disabled={solution.isOverwriting}
            onClick={() => {
              setRunProblem(null);
              saveOverChangedFile(
                { environmentId, cwd, relativePath: solutionPath },
                onPendingChange,
              );
            }}
          >
            <T>Keep mine</T>
          </Button>
          <Button
            size="xs"
            variant="outline"
            disabled={solution.isOverwriting}
            onClick={() => {
              setRunProblem(null);
              dropFileDraft({ environmentId, cwd, relativePath: solutionPath });
              setPending(false);
              solution.refresh();
            }}
          >
            <T>Take the other one</T>
          </Button>
        </div>
      ) : null}
      <div className="flex min-h-24 flex-1 flex-col bg-code">
        {code !== null ? (
          <DiffWorkerPoolProvider>
            <EditableFileSurface
              key={resolvedTheme}
              environmentId={environmentId}
              projectId={projectId}
              cwd={cwd}
              relativePath={solutionPath}
              composerDraftTarget={composerDraftTarget}
              contents={code}
              resolvedTheme={resolvedTheme}
              revealRequestId={0}
              wordWrap={wordWrap}
              extraCSS={dojoEditorCss}
              onPostRender={ignorePostRender}
              onPendingChange={onPendingChange}
              onEditorChange={(next) => setAttached(next && { editor: next })}
            />
          </DiffWorkerPoolProvider>
        ) : solution.error !== null ? (
          <p role="alert" className="m-auto px-6 text-center text-xs text-destructive">
            {solution.error}
          </p>
        ) : (
          <FileSurfaceLoading />
        )}
      </div>
      {runProblem !== null ? (
        <p
          role="alert"
          className="max-h-32 shrink-0 overflow-auto border-t border-border/60 px-3 py-2 text-xs whitespace-pre-wrap text-destructive"
        >
          {runProblem}
        </p>
      ) : null}
      {compileResult !== null && (compileResult.status !== "done" || !compileStale) ? (
        <DojoCompile result={compileResult} stale={compileStale} onShowLine={showLine} />
      ) : null}
      {notes.length > 0 ? (
        <DojoNotes
          notes={notes}
          canEdit={canWrite && editor !== null}
          onShow={showNote}
          onAnswer={(note, answer) => void answerNote(note, answer)}
        />
      ) : null}
      {problem === null || tests === null ? (
        problemFile.pending || testsFile.pending ? null : (
          <p
            role="alert"
            className="shrink-0 border-t border-border/60 px-3 py-2 text-xs text-destructive"
          >
            <T>This problem's files could not be read. Ask your agent to check them.</T>
          </p>
        )
      ) : (
        <DojoTests
          problem={problem}
          tests={tests}
          result={result}
          stale={stale}
          canEdit={canWrite}
          onAdd={addTest}
          onShowLine={showLine}
          onRemove={removeTest}
        />
      )}
    </div>
  );
}

function DojoEmpty() {
  return (
    <Empty size="compact">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SwordsIcon />
        </EmptyMedia>
        <EmptyTitle>
          <T>No problem open</T>
        </EmptyTitle>
        <EmptyDescription>
          <T>Ask for a problem in the chat, and it opens here.</T>
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

/** An editor and a test runner shared with the agent through the project's `dojo` folder. */
export default function DojoPanel(props: DojoPanelProps) {
  const { environmentId, workspaceMutationId } = props;
  const cwd = props.cwd ?? "";
  const current = useDojoFile(
    environmentId,
    cwd,
    cwd === "" ? null : DOJO_CURRENT_PATH,
    workspaceMutationId,
  );
  const pickKey = `${environmentId}\u0000${cwd}`;
  const picked = useDojoPicks(({ picks }) => picks[pickKey]);
  const pick = useDojoPicks((state) => state.pick);
  if (current.pending && cwd !== "") return <FileSurfaceLoading />;
  const open = current.text === null ? null : parseDojoCurrent(current.text);
  const slug = picked?.over === open ? picked.slug : open;
  if (slug === null) return <DojoEmpty />;
  return (
    <DojoProblemView
      key={slug}
      {...props}
      cwd={cwd}
      slug={slug}
      onPick={(next) => pick(pickKey, { slug: next, over: open })}
    />
  );
}
