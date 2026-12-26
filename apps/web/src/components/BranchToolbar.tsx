import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import { contextMenuSourceOf } from "../contextMenuSource";
import {
  ClipboardApiUnavailableError,
  ClipboardWriteError,
  writeTextToClipboard,
} from "../hooks/useCopyToClipboard";
import * as Schema from "effect/Schema";
import * as Atom from "effect/reactivity/Atom";
import { formatFilePathForClipboard } from "@t3tools/client-runtime/media-actions";
import { readLocalApi } from "../localApi";
import { stackedThreadToast, toastManager } from "./ui/toast";
import { ComposerContextLabel } from "./ComposerContextLabel";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { type M, msg, T, useGT, useMessages } from "gt-react";
import {
  FolderGit2Icon,
  FolderGitIcon,
  FolderIcon,
  PlusIcon,
  ScaleIcon,
  SquareDashedIcon,
} from "lucide-react";
import {
  Fragment,
  type Ref,
  type MouseEvent as ReactMouseEvent,
  memo,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

import { useAtomValue } from "@effect/atom-react";
import {
  useComposerDraftStore,
  type ComposerThreadTarget,
  type DraftId,
} from "../composerDraftStore";
import {
  handleHighlightedPinKeyDown,
  isPinnedSectionBoundary,
  useSetEnvironmentPinned,
} from "../hooks/useEnvironmentPin";
import { useOrderWhileOpen } from "../hooks/useOrderWhileOpen";
import { shortcutLabelForCommand } from "../keybindings";
import { primaryServerKeybindingsAtom } from "../state/server";
import { EnvironmentMachineIcon } from "./EnvironmentMachineIcon";
import { ProjectPinButton } from "./ProjectPinButton";
import { useProject } from "../state/entities";
import { environmentThreadShells } from "../state/threads";
import {
  ADD_TO_MACHINE_LABEL_CLASS,
  type EnvMode,
  type EnvironmentOption,
  type PreviousWorktreeSeed,
  resolveCurrentWorkspaceLabel,
  resolveEnvModeLabel,
  resolveLockedWorkspaceLabel,
  resolvePreviousWorktreeLabel,
  resolvePreviousWorktreeSeed,
  shouldShowEnvironmentIndicator,
} from "./BranchToolbar.logic";
import {
  BranchToolbarBranchSelector,
  type BranchToolbarBranchSelectorHandle,
} from "./BranchToolbarBranchSelector";
import { BranchToolbarEnvironmentSelector } from "./BranchToolbarEnvironmentSelector";
import { openAddProjectToMachine } from "./AddProjectToMachineDialog";
import { type AddProjectTarget, useAddProjectTargets } from "../hooks/useAddProjectTargets";
import { BranchToolbarEnvModeSelector } from "./BranchToolbarEnvModeSelector";
import { PreviousWorktreeItemContent } from "./PreviousWorktreeItemContent";
import { WorktreeRepositoriesControl } from "./WorktreeRepositoriesControl";
import { useWorktreeBaseBranch } from "../worktreeRepositoryChoiceStore";
import { ThreadDetailsControl } from "./chat/ThreadDetailsControl";
import {
  THREAD_DETAILS_PANEL_ICON_CLASS,
  THREAD_DETAILS_PANEL_LOCKED_ROW_CLASS,
} from "./chat/threadDetailsPanelStyles";
import { ComposerControl } from "./chat/ComposerControl";
import { BranchToolbarWorkspaceToggle } from "./BranchToolbarWorkspaceToggle";
import { ComposerSettingRow } from "./chat/ComposerSettingRow";
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubPopup,
  MenuSubTrigger,
  MenuTrigger,
} from "./ui/menu";
import { MiddleTruncate } from "./ui/middle-truncate";
import { ComposerSurface } from "./chat/ComposerSurface";
import { useComposerMenuProps } from "./chat/composerEventScope";
import { cn } from "~/lib/utils";

import { SharedTooltipTrigger } from "./ui/shared-tooltip";
import { textDirection } from "~/textDirection";

const isClipboardApiUnavailableError = Schema.is(ClipboardApiUnavailableError);
const isClipboardWriteError = Schema.is(ClipboardWriteError);

const EMPTY_PREVIOUS_WORKTREE_SEED_ATOM = Atom.make<PreviousWorktreeSeed | null>(null);

const previousWorktreeSeedAtomFamily = Atom.family((key: string) => {
  const [environmentId, projectId, currentWorktreePath] = JSON.parse(key) as [
    EnvironmentId,
    ProjectId,
    string | null,
  ];
  const projectRefs = [scopeProjectRef(environmentId, projectId)];
  return Atom.make((get) =>
    resolvePreviousWorktreeSeed({
      threads: get(environmentThreadShells.threadShellsForProjectRefsAtom(projectRefs)),
      currentWorktreePath,
    }),
  ).pipe(
    Atom.withEquality(
      (previous: PreviousWorktreeSeed | null, next: PreviousWorktreeSeed | null) =>
        previous === next ||
        (previous !== null &&
          next !== null &&
          previous.branch === next.branch &&
          previous.worktreePath === next.worktreePath),
    ),
    Atom.setIdleTTL(5 * 60_000),
  );
});

export interface BranchToolbarHandle {
  openBranchPicker: () => void;
  usePreviousWorktree: () => void;
}

interface BranchToolbarProps {
  /** `setup` is the shelf under a new thread's prompt; `composer` lists the same controls. */
  layout?: "composer" | "panel" | "setup";
  panelSection?: "all" | "machine" | "workspace" | "branch";
  /** Marks the machine row's icon with local checkout or worktree, for when no workspace row shows. */
  badgeWorkspaceMode?: boolean;
  /** The machine row is hidden, so the workspace row shows even for a folder with no worktrees. */
  machineRowHidden?: boolean;
  forceNewWorktree?: boolean;
  ref?: Ref<BranchToolbarHandle>;
  environmentId: EnvironmentId;
  threadId: ThreadId;
  projectId: ProjectId;
  worktreePath: string | null;
  isServerThread: boolean;
  /** The chat runs without a project, so the strip says that instead of naming a folder. */
  isScratchProject?: boolean;
  /** Offers the workspace choice: the project folder is a repository or tracks one. */
  showGitControls: boolean;
  /** False when the project folder has no branch of its own to pick. Defaults to `showGitControls`. */
  showBranchControls?: boolean;
  draftId?: DraftId;
  onEnvModeChange: (mode: EnvMode) => void;
  envMode: EnvMode;
  activeThreadBranchOverride?: string | null;
  onActiveThreadBranchOverrideChange?: (branch: string | null) => void;
  startFromOrigin: boolean;
  onStartFromOriginChange: (startFromOrigin: boolean) => void;
  autoEnvironmentLabel?: string | undefined;
  onAutoEnvironment?: (() => void) | undefined;
  envLocked: boolean;
  machineLocked?: boolean;
  onCheckoutPullRequestRequest?: (reference: string) => void;
  onComposerFocusRequest?: () => void;
  composerTarget?: ComposerThreadTarget | undefined;
  availableEnvironments?: readonly EnvironmentOption[];
  onEnvironmentChange?: (environmentId: EnvironmentId) => void;
}

function showWorkspaceContextMenu(event: ReactMouseEvent, workspacePath: string, m: M) {
  const api = readLocalApi();
  if (!api) return;
  event.preventDefault();
  event.stopPropagation();
  void api.contextMenu
    .show(
      [{ id: "copy-path", label: m(msg("Copy full path")), icon: "copy" }],
      { x: event.clientX, y: event.clientY },
      contextMenuSourceOf(event),
    )
    .then((action) => {
      if (action !== "copy-path") return;
      const clipboardPath = formatFilePathForClipboard(workspacePath);
      void writeTextToClipboard(clipboardPath, {
        target: "workspace path",
        unavailableMessage: msg("Clipboard API is unavailable while copying workspace path."),
        failureMessage: msg("Failed to copy workspace path to the clipboard."),
      }).then(undefined, (error: unknown) => {
        toastManager.add(
          stackedThreadToast({
            type: "error",
            title: m(msg("Failed to copy path")),
            description: isClipboardApiUnavailableError(error)
              ? m(msg("Clipboard API is unavailable while copying workspace path."))
              : isClipboardWriteError(error)
                ? m(msg("Failed to copy workspace path to the clipboard."))
                : (thrownErrorMessage(error, m) ?? m(msg("An error occurred."))),
          }),
        );
      });
    });
}

interface RunContextSelectorProps {
  mode?: "toolbar" | "machine" | "workspace";
  badgeWorkspaceMode?: boolean;
  workspaceRoot?: string;
  forceNewWorktree: boolean;
  /** False when the folder has no repository a worktree could come from. */
  offersWorkspaceModes: boolean;
  autoEnvironmentLabel?: string | undefined;
  onAutoEnvironment?: (() => void) | undefined;
  envLocked: boolean;
  envModeLocked: boolean;
  environmentId: EnvironmentId;
  availableEnvironments: readonly EnvironmentOption[] | undefined;
  showEnvironmentPicker: boolean;
  showEnvironmentIndicator: boolean;
  onEnvironmentChange: ((environmentId: EnvironmentId) => void) | undefined;
  effectiveEnvMode: EnvMode;
  activeWorktreePath: string | null;
  onEnvModeChange: (mode: EnvMode) => void;
  previousWorktreeLabel: string | null;
  previousWorktreeBranch: string | null;
  onUsePreviousWorktree: () => void;
  addTargets: readonly AddProjectTarget[];
  onAddToMachine: (environmentId: EnvironmentId) => void;
}

const RunContextSelector = memo(function RunContextSelector({
  mode = "toolbar",
  badgeWorkspaceMode = false,
  workspaceRoot,
  forceNewWorktree: requestedForceNewWorktree,
  offersWorkspaceModes,
  autoEnvironmentLabel,
  onAutoEnvironment,
  envLocked,
  envModeLocked,
  environmentId,
  availableEnvironments,
  showEnvironmentPicker,
  showEnvironmentIndicator: showToolbarMachine,
  onEnvironmentChange,
  effectiveEnvMode: requestedEnvMode,
  activeWorktreePath,
  onEnvModeChange,
  previousWorktreeLabel,
  previousWorktreeBranch,
  onUsePreviousWorktree,
  addTargets,
  onAddToMachine,
}: RunContextSelectorProps) {
  const gt = useGT();
  const m = useMessages();
  const [menuOpen, setMenuOpen] = useState(false);
  const setEnvironmentPinned = useSetEnvironmentPinned();
  const keybindings = useAtomValue(primaryServerKeybindingsAtom);
  const pinShortcutLabel = shortcutLabelForCommand(keybindings, "thread.pin");
  const composerFloatingLayerProps = useComposerMenuProps();
  const orderedEnvironments = useOrderWhileOpen(
    availableEnvironments ?? [],
    (env) => env.environmentId,
    menuOpen,
  );
  const activeEnvironment =
    availableEnvironments?.find((env) => env.environmentId === environmentId) ?? null;
  // A folder no worktree can come from runs threads in place, whatever mode was requested.
  const forceNewWorktree = offersWorkspaceModes && requestedForceNewWorktree;
  const effectiveEnvMode = offersWorkspaceModes ? requestedEnvMode : "local";
  const WorkspaceIcon =
    effectiveEnvMode === "worktree"
      ? FolderGit2Icon
      : activeWorktreePath && offersWorkspaceModes
        ? FolderGitIcon
        : FolderIcon;
  const workspaceLabel = forceNewWorktree
    ? resolveEnvModeLabel("worktree", m)
    : envModeLocked
      ? resolveLockedWorkspaceLabel(activeWorktreePath, effectiveEnvMode, m)
      : effectiveEnvMode === "worktree"
        ? resolveEnvModeLabel("worktree", m)
        : resolveCurrentWorkspaceLabel(activeWorktreePath, m);
  const isPanel = mode !== "toolbar";
  const showMachineMenu = mode !== "workspace" && (showEnvironmentPicker || addTargets.length > 0);
  const showWorkspaceMenu =
    mode !== "machine" && offersWorkspaceModes && (mode === "toolbar" || !forceNewWorktree);
  const isLocked =
    envLocked || (mode === "machine" ? !showMachineMenu : envModeLocked || !showWorkspaceMenu);
  const showEnvironmentIndicator = mode === "machine" || (mode === "toolbar" && showToolbarMachine);
  const machineLabel = autoEnvironmentLabel ?? activeEnvironment?.label ?? gt`Run on`;
  const context = showEnvironmentIndicator ? machineLabel : workspaceLabel;
  const panelLabel = isPanel ? gt`Run context: ${{ context }}` : undefined;
  const workspacePath =
    forceNewWorktree || (effectiveEnvMode === "worktree" && !activeWorktreePath)
      ? null
      : (activeWorktreePath ?? workspaceRoot);
  const handleContextMenu = (event: ReactMouseEvent) => {
    if (isPanel && workspacePath) {
      showWorkspaceContextMenu(event, workspacePath, m);
    }
  };
  const workspaceIcon = (
    <SharedTooltipTrigger
      render={<span className="inline-flex shrink-0" />}
      label={
        isPanel ? (
          forceNewWorktree ? (
            gt`Each model starts in its own worktree.`
          ) : workspacePath ? (
            <bdi dir="ltr">{workspacePath}</bdi>
          ) : (
            workspaceLabel
          )
        ) : (
          workspaceLabel
        )
      }
    >
      <WorkspaceIcon className={isPanel ? THREAD_DETAILS_PANEL_ICON_CLASS : "size-3.5 shrink-0"} />
    </SharedTooltipTrigger>
  );
  const environmentIcon = (
    <SharedTooltipTrigger
      render={<span className="relative inline-flex shrink-0" />}
      label={badgeWorkspaceMode ? `${machineLabel}, ${workspaceLabel}` : machineLabel}
    >
      {autoEnvironmentLabel ? (
        <ScaleIcon
          className={isPanel ? THREAD_DETAILS_PANEL_ICON_CLASS : "size-3.5 shrink-0"}
          aria-hidden="true"
        />
      ) : (
        <EnvironmentMachineIcon
          kind={activeEnvironment?.machine ?? "server"}
          // Wide machine glyphs need a little more box to match the square row icons.
          className={
            isPanel ? cn(THREAD_DETAILS_PANEL_ICON_CLASS, "-mx-px size-4.5") : "size-3.5 shrink-0"
          }
        />
      )}
      {badgeWorkspaceMode ? (
        <WorkspaceIcon
          className="absolute -end-1 -bottom-1 size-2.5 rounded-xs bg-popover text-muted-foreground"
          strokeWidth={2.5}
          aria-hidden="true"
        />
      ) : null}
    </SharedTooltipTrigger>
  );
  const icon = showEnvironmentIndicator ? environmentIcon : workspaceIcon;
  const triggerContent = (
    <>
      {icon}
      <ComposerContextLabel displayMode={isPanel ? "panel" : "toolbar"}>
        {showEnvironmentIndicator ? (
          <span dir={textDirection(machineLabel)}>{machineLabel}</span>
        ) : mode === "toolbar" ? (
          (autoEnvironmentLabel ?? workspaceLabel)
        ) : (
          workspaceLabel
        )}
      </ComposerContextLabel>
      {mode === "machine" && !offersWorkspaceModes ? workspaceIcon : null}
    </>
  );

  if (isLocked) {
    return (
      <span
        className={cn(
          "inline-flex h-7 min-w-0 max-w-[48%] flex-initial items-center justify-start gap-1 rounded-md border border-transparent px-1.75 font-normal text-foreground/70 text-sm sm:h-6 dark:text-muted-foreground",
          isPanel && "max-w-full",
          isPanel && THREAD_DETAILS_PANEL_LOCKED_ROW_CLASS,
        )}
        onContextMenu={handleContextMenu}
        aria-label={panelLabel}
        data-composer-context-control
      >
        {triggerContent}
      </span>
    );
  }

  return (
    <Menu open={menuOpen} onOpenChange={setMenuOpen}>
      <MenuTrigger
        render={isPanel ? <ThreadDetailsControl part="select" /> : <ComposerControl size="xs" />}
        className={isPanel ? undefined : "min-w-0 max-w-[48%] flex-initial justify-start"}
        onContextMenu={handleContextMenu}
        onMouseDownCapture={
          isPanel
            ? (event) => {
                if (event.button !== 0 || event.ctrlKey) event.stopPropagation();
              }
            : undefined
        }
        aria-label={panelLabel}
        data-composer-context-control
        data-composer-shortcut={[
          showMachineMenu && showEnvironmentPicker ? "composer.host" : "",
          showWorkspaceMenu && !envModeLocked ? "composer.workspace" : "",
        ].join(" ")}
      >
        {triggerContent}
      </MenuTrigger>
      <MenuPopup
        align="start"
        side={isPanel ? "bottom" : "top"}
        className={
          isPanel
            ? "w-(--anchor-width)"
            : previousWorktreeLabel
              ? "w-[min(21rem,calc(100vw-2rem))]"
              : undefined
        }
        onKeyDown={(event) =>
          handleHighlightedPinKeyDown(
            event,
            keybindings,
            orderedEnvironments,
            (env) => env.environmentId,
            (env) => setEnvironmentPinned(env.environmentId, !env.pinned),
          )
        }
        {...(!isPanel ? composerFloatingLayerProps : {})}
      >
        {showMachineMenu ? (
          <>
            <MenuGroup>
              <MenuGroupLabel>
                <T>Run on</T>
              </MenuGroupLabel>
              <MenuRadioGroup
                value={autoEnvironmentLabel ? "auto" : environmentId}
                onValueChange={(value) =>
                  value === "auto"
                    ? onAutoEnvironment?.()
                    : onEnvironmentChange?.(value as EnvironmentId)
                }
              >
                {onAutoEnvironment && (
                  <MenuRadioItem
                    value="auto"
                    disabled={envLocked}
                    closeOnClick
                    onClick={() => {
                      if (autoEnvironmentLabel) onAutoEnvironment?.();
                    }}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <ScaleIcon className="size-3" aria-hidden="true" />
                      <span className="min-w-0 truncate">
                        {autoEnvironmentLabel ?? gt`Auto balance`}
                      </span>
                    </span>
                  </MenuRadioItem>
                )}
                {orderedEnvironments.map((env, index) => {
                  const showPinnedBreak = isPinnedSectionBoundary(
                    orderedEnvironments,
                    index,
                    (candidate) => candidate.pinned === true,
                  );
                  return (
                    <Fragment key={env.environmentId}>
                      {showPinnedBreak ? <MenuSeparator /> : null}
                      <MenuRadioItem
                        data-pin-item-id={env.environmentId}
                        disabled={
                          envLocked || (!onEnvironmentChange && env.environmentId !== environmentId)
                        }
                        value={env.environmentId}
                        closeOnClick
                      >
                        <span className="flex w-full min-w-0 items-center gap-1.5">
                          <EnvironmentMachineIcon kind={env.machine} className="size-3 shrink-0" />
                          <span className="min-w-0 flex-1 truncate" dir={textDirection(env.label)}>
                            {env.label}
                          </span>
                          <ProjectPinButton
                            name={env.label}
                            pinned={env.pinned === true}
                            shortcutLabel={pinShortcutLabel}
                            onToggle={() => setEnvironmentPinned(env.environmentId, !env.pinned)}
                          />
                        </span>
                      </MenuRadioItem>
                    </Fragment>
                  );
                })}
              </MenuRadioGroup>
              {addTargets.length > 0 ? (
                <MenuSub>
                  <MenuSubTrigger>
                    <span className={ADD_TO_MACHINE_LABEL_CLASS}>
                      <PlusIcon className="size-3" />
                      <span className="min-w-0 truncate">
                        <T>Add to another machine</T>
                      </span>
                    </span>
                  </MenuSubTrigger>
                  <MenuSubPopup {...(!isPanel ? composerFloatingLayerProps : {})}>
                    {addTargets.map((target) => (
                      <MenuItem
                        key={target.environmentId}
                        onClick={() => onAddToMachine(target.environmentId)}
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <EnvironmentMachineIcon kind={target.machine} className="size-3" />
                          <span className="min-w-0 truncate" dir={textDirection(target.label)}>
                            {target.label}
                          </span>
                        </span>
                      </MenuItem>
                    ))}
                  </MenuSubPopup>
                </MenuSub>
              ) : null}
            </MenuGroup>
            {showWorkspaceMenu ? <MenuSeparator /> : null}
          </>
        ) : null}
        {showWorkspaceMenu ? (
          <MenuGroup>
            <MenuGroupLabel>
              <T>Workspace</T>
            </MenuGroupLabel>
            <MenuRadioGroup
              value={effectiveEnvMode}
              onValueChange={(value) => {
                if (value === "previous-worktree") {
                  onUsePreviousWorktree();
                  return;
                }
                onEnvModeChange(value as EnvMode);
              }}
            >
              <MenuRadioItem
                disabled={envModeLocked || forceNewWorktree}
                value="local"
                closeOnClick
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  {activeWorktreePath ? (
                    <FolderGitIcon className="size-3" />
                  ) : (
                    <FolderIcon className="size-3" />
                  )}
                  <MiddleTruncate value={resolveCurrentWorkspaceLabel(activeWorktreePath, m)} />
                </span>
              </MenuRadioItem>
              <MenuRadioItem disabled={envModeLocked} value="worktree" closeOnClick>
                <span className="flex min-w-0 items-center gap-1.5">
                  <FolderGit2Icon className="size-3" />
                  <span className="min-w-0 truncate">{resolveEnvModeLabel("worktree", m)}</span>
                </span>
              </MenuRadioItem>
              {previousWorktreeLabel ? (
                <MenuRadioItem disabled={envModeLocked} value="previous-worktree" closeOnClick>
                  <PreviousWorktreeItemContent branch={previousWorktreeBranch} />
                </MenuRadioItem>
              ) : null}
            </MenuRadioGroup>
          </MenuGroup>
        ) : null}
      </MenuPopup>
    </Menu>
  );
});

export const BranchToolbar = memo(function BranchToolbar({
  layout = "composer",
  panelSection = "all",
  badgeWorkspaceMode = false,
  machineRowHidden = false,
  forceNewWorktree = false,
  ref,
  environmentId,
  threadId,
  projectId,
  worktreePath,
  isServerThread,
  isScratchProject = false,
  showGitControls,
  showBranchControls = showGitControls,
  draftId,
  onEnvModeChange,
  envMode,
  activeThreadBranchOverride,
  onActiveThreadBranchOverrideChange,
  startFromOrigin,
  onStartFromOriginChange,
  autoEnvironmentLabel,
  onAutoEnvironment,
  envLocked,
  machineLocked = envLocked,
  onCheckoutPullRequestRequest,
  onComposerFocusRequest,
  composerTarget,
  availableEnvironments,
  onEnvironmentChange,
}: BranchToolbarProps) {
  const gt = useGT();
  const m = useMessages();
  const branchSelectorRef = useRef<BranchToolbarBranchSelectorHandle>(null);
  const threadRef = scopeThreadRef(environmentId, threadId);
  const setDraftThreadContext = useComposerDraftStore((store) => store.setDraftThreadContext);
  // The composer retains resolved thread details while bootstrap cleanup can remove its shell.
  const activeProjectRef = scopeProjectRef(environmentId, projectId);
  const activeProject = useProject(activeProjectRef);
  const activeWorktreePath = forceNewWorktree ? null : worktreePath;
  const effectiveEnvMode = forceNewWorktree ? "worktree" : envMode;
  const envModeLocked = envLocked || (isServerThread && activeWorktreePath !== null);

  const canUsePreviousWorktree = !isServerThread && !envModeLocked && !forceNewWorktree;
  const previousWorktreeSeed = useAtomValue(
    canUsePreviousWorktree
      ? previousWorktreeSeedAtomFamily(
          JSON.stringify([environmentId, projectId, activeWorktreePath]),
        )
      : EMPTY_PREVIOUS_WORKTREE_SEED_ATOM,
  );
  const previousWorktreeLabel = previousWorktreeSeed
    ? resolvePreviousWorktreeLabel(previousWorktreeSeed, m)
    : null;
  const onUsePreviousWorktree = () => {
    if (!previousWorktreeSeed) return;
    setDraftThreadContext(draftId ?? threadRef, {
      branch: previousWorktreeSeed.branch,
      worktreePath: previousWorktreeSeed.worktreePath,
      envMode: "worktree",
      projectRef: activeProjectRef,
    });
  };

  useImperativeHandle(
    ref,
    () => ({
      openBranchPicker: () => branchSelectorRef.current?.open(),
      usePreviousWorktree: () => {
        if (!showGitControls || !canUsePreviousWorktree || !previousWorktreeSeed) return;
        onUsePreviousWorktree();
        onComposerFocusRequest?.();
      },
    }),
    [
      canUsePreviousWorktree,
      onComposerFocusRequest,
      onUsePreviousWorktree,
      previousWorktreeSeed,
      showGitControls,
    ],
  );

  const cloneTargets = useAddProjectTargets(activeProject, availableEnvironments);
  const addTargets = machineLocked ? [] : cloneTargets;
  const onAddToMachine = (targetEnvironmentId: EnvironmentId | null) =>
    openAddProjectToMachine({ projectRef: activeProjectRef, targetEnvironmentId });
  // A project on one machine still gets the picker when it can be added to another.
  const hasMultipleEnvironments = (availableEnvironments?.length ?? 0) > 1 || addTargets.length > 0;
  const showEnvironmentPicker =
    !machineLocked && hasMultipleEnvironments && onEnvironmentChange !== undefined;
  const activeEnvironmentOption =
    availableEnvironments?.find((env) => env.environmentId === environmentId) ?? null;
  // Started threads get no handler but still show which machine they run on,
  // matching the strip visibility ChatView computes from the same inputs.
  const showEnvironmentIndicator = shouldShowEnvironmentIndicator({
    activeEnvironment: activeEnvironmentOption,
    canPickEnvironment: hasMultipleEnvironments,
  });
  const plainProjectBaseBranch = useWorktreeBaseBranch(activeProject ?? null);

  if (!activeProject) return null;

  const startsNewWorktree =
    showGitControls && effectiveEnvMode === "worktree" && activeWorktreePath === null;
  const offersRepositoryChoice =
    startsNewWorktree &&
    !isServerThread &&
    !envModeLocked &&
    (activeProject.trackedFolders?.length ?? 0) > 0;

  const runContextProps = {
    forceNewWorktree,
    offersWorkspaceModes: showGitControls,
    workspaceRoot: activeProject.workspaceRoot,
    autoEnvironmentLabel,
    onAutoEnvironment,
    envLocked,
    envModeLocked,
    environmentId,
    availableEnvironments,
    showEnvironmentPicker,
    showEnvironmentIndicator,
    onEnvironmentChange,
    effectiveEnvMode,
    activeWorktreePath,
    onEnvModeChange,
    previousWorktreeLabel,
    previousWorktreeBranch: previousWorktreeSeed?.branch ?? null,
    onUsePreviousWorktree,
    addTargets,
    onAddToMachine,
  } satisfies RunContextSelectorProps;

  if (layout === "panel") {
    const showMachine =
      activeEnvironmentOption !== null ||
      !!autoEnvironmentLabel ||
      showEnvironmentPicker ||
      (!envLocked && addTargets.length > 0);
    const showMachineRow = showMachine && (panelSection === "all" || panelSection === "machine");
    const showWorkspaceRow =
      (showGitControls || !showMachine || machineRowHidden) &&
      (panelSection === "all" || panelSection === "workspace");
    const showBranchRow = panelSection === "all" || panelSection === "branch";
    // Thread details hides a block only when it is `:empty`, so skip the wrapper too.
    if (!showMachineRow && !showWorkspaceRow && !showBranchRow) return null;
    return (
      <div className="flex w-full flex-col" data-thread-panel-run-context>
        {showMachineRow ? (
          <RunContextSelector
            {...runContextProps}
            mode="machine"
            badgeWorkspaceMode={badgeWorkspaceMode && showGitControls}
          />
        ) : null}
        {showWorkspaceRow ? <RunContextSelector {...runContextProps} mode="workspace" /> : null}
        {showBranchRow ? (
          <BranchToolbarBranchSelector
            displayMode="panel"
            forceNewWorktree={forceNewWorktree}
            className="w-full"
            environmentId={environmentId}
            threadId={threadId}
            {...(draftId ? { draftId } : {})}
            envLocked={envLocked}
            effectiveEnvModeOverride={effectiveEnvMode}
            {...(activeThreadBranchOverride !== undefined ? { activeThreadBranchOverride } : {})}
            {...(onActiveThreadBranchOverrideChange ? { onActiveThreadBranchOverrideChange } : {})}
            startFromOrigin={startFromOrigin}
            onStartFromOriginChange={onStartFromOriginChange}
            {...(onCheckoutPullRequestRequest ? { onCheckoutPullRequestRequest } : {})}
            {...(onComposerFocusRequest ? { onComposerFocusRequest } : {})}
            composerTarget={composerTarget}
          />
        ) : null}
      </div>
    );
  }

  const environmentControl =
    showEnvironmentIndicator && availableEnvironments ? (
      <BranchToolbarEnvironmentSelector
        autoEnvironmentLabel={autoEnvironmentLabel}
        onAutoEnvironment={onAutoEnvironment}
        envLocked={machineLocked}
        environmentId={environmentId}
        availableEnvironments={availableEnvironments}
        {...(showEnvironmentPicker ? { onEnvironmentChange } : {})}
        {...(addTargets.length > 0 ? { onAddToMachine: () => onAddToMachine(null) } : {})}
      />
    ) : null;
  const workspaceSelect = (
    <BranchToolbarEnvModeSelector
      forceNewWorktree={forceNewWorktree}
      envLocked={envModeLocked}
      effectiveEnvMode={effectiveEnvMode}
      activeWorktreePath={activeWorktreePath}
      onEnvModeChange={onEnvModeChange}
      previousWorktreeLabel={previousWorktreeLabel}
      previousWorktreeBranch={previousWorktreeSeed?.branch ?? null}
      onUsePreviousWorktree={onUsePreviousWorktree}
    />
  );
  const repositoriesControl = offersRepositoryChoice ? (
    <WorktreeRepositoriesControl
      project={activeProject}
      draftTarget={draftId ?? threadRef}
      offersBaseBranch={!showBranchControls}
    />
  ) : null;
  const plainProjectNote =
    showGitControls && !showBranchControls && startsNewWorktree ? (
      <span className="px-2 py-1" data-composer-context-control>
        {plainProjectBaseBranch === ""
          ? m(msg("Each repository starts from its own default branch"))
          : m(
              msg`Repositories start from ${{ branch: plainProjectBaseBranch }} where they have it`,
            )}
      </span>
    ) : null;
  const branchControl =
    showGitControls && showBranchControls ? (
      <BranchToolbarBranchSelector
        forceNewWorktree={forceNewWorktree}
        ref={branchSelectorRef}
        className="min-w-0 flex-initial"
        environmentId={environmentId}
        threadId={threadId}
        {...(draftId ? { draftId } : {})}
        envLocked={envLocked}
        effectiveEnvModeOverride={effectiveEnvMode}
        {...(activeThreadBranchOverride !== undefined ? { activeThreadBranchOverride } : {})}
        {...(onActiveThreadBranchOverrideChange ? { onActiveThreadBranchOverrideChange } : {})}
        startFromOrigin={startFromOrigin}
        onStartFromOriginChange={onStartFromOriginChange}
        {...(onCheckoutPullRequestRequest ? { onCheckoutPullRequestRequest } : {})}
        {...(onComposerFocusRequest ? { onComposerFocusRequest } : {})}
      />
    ) : null;

  if (layout === "setup") {
    // The headline already names the project, so a folder without worktrees needs no row.
    if (!showGitControls && !environmentControl) return null;
    return (
      <ComposerSurface.ContextStrip className="flex-wrap justify-between gap-x-2 gap-y-1 text-sm font-normal text-foreground/70 dark:text-muted-foreground">
        {!showGitControls ? null : envModeLocked || forceNewWorktree ? (
          workspaceSelect
        ) : (
          <BranchToolbarWorkspaceToggle
            effectiveEnvMode={effectiveEnvMode}
            activeWorktreePath={activeWorktreePath}
            onEnvModeChange={onEnvModeChange}
            previousWorktreeLabel={previousWorktreeLabel}
            onUsePreviousWorktree={onUsePreviousWorktree}
          />
        )}
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1">
          {environmentControl}
          {repositoriesControl}
          {plainProjectNote}
          {branchControl}
        </div>
      </ComposerSurface.ContextStrip>
    );
  }

  return (
    <ComposerSurface.ContextStrip className="flex-col items-stretch gap-0 text-sm font-normal text-foreground/70 dark:text-muted-foreground">
      {environmentControl ? (
        <ComposerSettingRow label={gt`Run on`}>{environmentControl}</ComposerSettingRow>
      ) : null}
      <ComposerSettingRow label={gt`Folder`}>
        {showGitControls ? (
          workspaceSelect
        ) : (
          <SharedTooltipTrigger
            render={
              <span
                className="inline-flex h-7 min-w-0 items-center gap-1.5 px-1.75 text-sm sm:h-6"
                onContextMenu={(event) =>
                  showWorkspaceContextMenu(event, activeProject.workspaceRoot, m)
                }
                data-composer-context-control
              />
            }
            label={<bdi dir="ltr">{activeProject.workspaceRoot}</bdi>}
          >
            {isScratchProject ? (
              <SquareDashedIcon className="size-3.5 shrink-0" />
            ) : (
              <FolderIcon className="size-3.5 shrink-0" />
            )}
            <ComposerContextLabel>
              {isScratchProject ? <T>No project</T> : <bdi>{activeProject.title}</bdi>}
            </ComposerContextLabel>
          </SharedTooltipTrigger>
        )}
      </ComposerSettingRow>
      {repositoriesControl ? (
        <ComposerSettingRow label={gt`Repositories`}>{repositoriesControl}</ComposerSettingRow>
      ) : null}
      {plainProjectNote}
      {branchControl ? (
        <ComposerSettingRow label={gt`Branch`}>{branchControl}</ComposerSettingRow>
      ) : null}
    </ComposerSurface.ContextStrip>
  );
});
