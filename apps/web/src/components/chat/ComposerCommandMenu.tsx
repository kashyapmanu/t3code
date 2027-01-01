import { formatProviderSkillDisplayName } from "@t3tools/shared/inlineSkills";
import type { ComposerPathSearchTarget } from "@t3tools/client-runtime/state/threads";
import type { ProviderSkillSourceKind } from "@t3tools/client-runtime/providerSkills";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { PullRequestContextMetadata } from "@t3tools/contracts/composerContext";
import type { EnvironmentMachineKind, ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ProjectEntry } from "@t3tools/contracts/project";
import type { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProviderSkill, ServerProviderSlashCommand } from "@t3tools/contracts/server";
import { CornerDownLeftIcon, MessagesSquareIcon } from "lucide-react";
import { LegendList } from "@legendapp/list/react";
import { msg, useGT, useMessages, type Msg } from "gt-react";
import {
  type ComponentProps,
  createContext,
  memo,
  type ReactNode,
  use,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { useStore } from "zustand";

import { type ComposerSlashCommand, type ComposerTriggerKind } from "../../composer-logic";
import { useStableCallback } from "~/hooks/useStableCallback";
import { observeResize } from "~/lib/observeResize";
import { cn } from "~/lib/utils";
import { Command, CommandGroup, CommandItem, CommandList } from "../ui/command";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { EnvironmentMachineIcon } from "../EnvironmentMachineIcon";
import { PierreEntryIcon } from "./PierreEntryIcon";
import { ProviderInstanceIcon } from "./ProviderInstanceIcon";
import { ComposerBanner } from "./ComposerBanner";
import {
  type ComposerMenuHighlight,
  resolveComposerMenuActiveItemId,
  useComposerMenuActiveItemId,
} from "./composerMenuHighlight";
import type { ComposerMenuGroupKey } from "./composerMenuGroups";
import { findComposerMenuMatch } from "./composerMenuMatches";
import { resolvePullRequestState } from "../pullRequest/pullRequestPresentation";

export type ComposerCommandItem =
  | {
      type: "more";
      group: ComposerMenuGroupKey;
      id: string;
      label: string;
      description: string;
    }
  | {
      id: string;
      type: "path";
      path: string;
      pathKind: ProjectEntry["kind"];
      searchTarget: ComposerPathSearchTarget;
      label: string;
      description: string;
    }
  | {
      id: string;
      type: "slash-command";
      command: ComposerSlashCommand;
      label: string;
      description: string;
    }
  | {
      id: string;
      type: "provider-slash-command";
      provider: ProviderDriverKind;
      command: ServerProviderSlashCommand;
      label: string;
      description: string;
    }
  | {
      id: string;
      type: "skill";
      provider: ProviderDriverKind;
      skill: ServerProviderSkill;
      label: string;
      description: string;
    }
  | {
      id: string;
      type: "pull-request";
      pullRequest: PullRequestContextMetadata;
      label: string;
      description: string;
    }
  | {
      id: string;
      type: "thread";
      thread: ScopedThreadRef;
      label: string;
      description: string;
    }
  | {
      id: string;
      type: "environment";
      environmentId: EnvironmentId;
      machine: EnvironmentMachineKind;
      label: string;
      description: string;
    }
  | {
      id: string;
      type: "model";
      instanceId: ProviderInstanceId;
      model: string;
      driverKind: ProviderDriverKind;
      providerDisplayName: string;
      acpRegistryAgentId: string | undefined;
      acpRegistryIconUrl: string | undefined;
      label: string;
      description: string;
      modelSearchText: string;
    };

// Mounting every row only gets slow well past this; below it, plain rows cost less than a list.
const MAX_PLAIN_ROWS = 50;
const DESCRIPTION_TOOLTIP_DELAY_MS = 650;

const GROUP_ROW_CLASS_NAME =
  "grid grid-cols-[70px_minmax(0,1fr)] @min-[621px]/composer-menu:grid-cols-[82px_minmax(0,1fr)] @max-[470px]/composer-menu:block";
const GROUP_LABEL_CLASS_NAME =
  "block pt-1.5 pl-2 text-2xs leading-4 text-secondary-label @max-[470px]/composer-menu:px-2 @max-[470px]/composer-menu:pt-0.75 @max-[470px]/composer-menu:pb-1";

/** Whether the highlighted row's description tooltip was closed. Only that row reads it. */
const DescriptionDismissedContext = createContext(false);

const HIDDEN_BY_MODAL = '[aria-hidden="true"], [inert]';

function isOwnFocusTarget(list: HTMLElement, listId: string, node: EventTarget | null) {
  return (
    node instanceof Element &&
    (list.contains(node) || node.closest(`[aria-controls="${CSS.escape(listId)}"]`) !== null)
  );
}

export const ComposerCommandMenu = memo(function ComposerCommandMenu(props: {
  listId: string;
  composerFormRef: RefObject<HTMLFormElement | null>;
  items: ComposerCommandItem[];
  resolvedTheme: "light" | "dark";
  isLoading: boolean;
  triggerKind: ComposerTriggerKind | null;
  emptyStateText?: string;
  highlight: ComposerMenuHighlight;
  searchKey: string | null;
  groupStarts: ReadonlyMap<string, ComposerMenuGroupKey>;
  query: string;
  onSelect: (item: ComposerCommandItem) => void;
  onDismiss: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const compact = props.triggerKind !== "pull-request";
  const { highlight, searchKey } = props;
  const activeItemId = useComposerMenuActiveItemId(highlight, props.items, searchKey);
  const listRef = useRef<HTMLDivElement>(null);
  const [scrollElement, setScrollElement] = useState<HTMLElement | null>(null);
  const highlightScrollTopRef = useRef<number | null>(null);
  const pointerHighlightedItemIdRef = useRef<string | null>(null);
  const previousActiveItemIdRef = useRef(activeItemId);
  const previousListIdRef = useRef<string | null>(null);
  // A dismissal ends with its highlight, so coming back to the row opens the tooltip again.
  const [dismissedItemId, setDismissedItemId] = useState<string | null>(null);
  if (dismissedItemId !== null && dismissedItemId !== activeItemId) setDismissedItemId(null);
  const setDescriptionDismissed = useStableCallback((dismissed: boolean) =>
    setDismissedItemId(dismissed ? activeItemId : null),
  );

  const setHighlightedItem = useStableCallback((itemId: string | null) =>
    highlight.setState({ highlightedItemId: itemId, highlightedSearchKey: searchKey }),
  );
  const onPointerHighlight = useStableCallback((itemId: string) => {
    pointerHighlightedItemIdRef.current = itemId;
    highlight.setState({ highlightedItemId: itemId, highlightedSearchKey: searchKey });
  });

  const onRowHighlighted = useStableCallback((itemId: string, row: HTMLElement) => {
    const pointerHighlightedItemId = pointerHighlightedItemIdRef.current;
    pointerHighlightedItemIdRef.current = null;
    const viewport = row.closest<HTMLElement>('[data-slot="scroll-area-viewport"]');
    if (pointerHighlightedItemId !== itemId) {
      if (viewport && itemId === props.items[0]?.id) viewport.scrollTop = 0;
      else row.scrollIntoView({ block: "nearest" });
    }
    highlightScrollTopRef.current = viewport?.scrollTop ?? null;
  });

  const groupLabels = new Map<ComposerMenuGroupKey, string>();
  for (const groupKey of props.groupStarts.values()) {
    if (!groupLabels.has(groupKey)) groupLabels.set(groupKey, m(GROUP_LABEL_BY_KEY[groupKey]));
  }
  const rowGroupKeys = new Map<string, ComposerMenuGroupKey>();
  let currentGroup: ComposerMenuGroupKey | undefined;
  for (const item of props.items) {
    const group = props.groupStarts.get(item.id);
    if (group !== undefined) currentGroup = group;
    if (currentGroup !== undefined) rowGroupKeys.set(item.id, currentGroup);
  }
  const showSearchingFiles =
    props.isLoading &&
    props.triggerKind === "path" &&
    props.items.length > 0 &&
    !groupLabels.has("files");
  const showPathHint = props.triggerKind === "path" && props.query.trim().length === 0;

  // Passive so the editor has published aria-controls for the new highlight in its own layout effect.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a highlight that arrives while focus is elsewhere keeps its tooltip closed
  useEffect(() => {
    const list = listRef.current;
    const arrived =
      previousActiveItemIdRef.current === null || previousListIdRef.current !== props.listId;
    previousActiveItemIdRef.current = activeItemId;
    previousListIdRef.current = props.listId;
    if (!arrived || !activeItemId || !list) return;
    if (!isOwnFocusTarget(list, props.listId, list.ownerDocument.activeElement)) {
      setDescriptionDismissed(true);
    }
  }, [activeItemId, props.listId, setDescriptionDismissed]);

  const onOutsidePointerDown = useEffectEvent((event: PointerEvent) => {
    const path = event.composedPath();
    const list = listRef.current;
    const composerForm = props.composerFormRef.current;
    if ((list && path.includes(list)) || (composerForm && path.includes(composerForm))) return;
    props.onDismiss();
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- closes the portaled tooltip on modal/focus loss and dismisses the drawer on outside pointer down
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const doc = list.ownerDocument;
    const isOwn = (node: EventTarget | null) => isOwnFocusTarget(list, props.listId, node);
    const ac = new AbortController();
    const onPointerDown = (event: PointerEvent) => onOutsidePointerDown(event);
    const onFocusIn = (event: FocusEvent) => {
      if (!isOwn(event.target) || list.closest(HIDDEN_BY_MODAL)) return;
      const vp = list.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]');
      if (!vp || vp.scrollTop === highlightScrollTopRef.current) setDescriptionDismissed(false);
    };
    const onFocusOut = (event: FocusEvent) => {
      if (isOwn(event.target) && !isOwn(event.relatedTarget)) setDescriptionDismissed(true);
    };
    const observer = new MutationObserver(() => {
      if (list.closest(HIDDEN_BY_MODAL)) setDescriptionDismissed(true);
    });
    observer.observe(doc.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-hidden", "inert"],
    });
    doc.addEventListener("pointerdown", onPointerDown, { capture: true, signal: ac.signal });
    doc.addEventListener("focusin", onFocusIn, { capture: true, signal: ac.signal });
    doc.addEventListener("focusout", onFocusOut, { capture: true, signal: ac.signal });
    return () => {
      observer.disconnect();
      ac.abort();
    };
  }, [props.listId, setDescriptionDismissed]);

  const virtualized = props.items.length > MAX_PLAIN_ROWS;
  // Keep the aria-activedescendant mounted even when the highlight scrolls offscreen.
  const activeIndex = virtualized ? props.items.findIndex((item) => item.id === activeItemId) : -1;
  // Rows subscribe to the highlight themselves: a list row re-renders whenever this changes.
  const renderRow = ({ item, index }: { item: ComposerCommandItem; index: number }) => {
    const groupKey = rowGroupKeys.get(item.id);
    return (
      <HighlightableMenuItem
        key={item.id}
        highlight={highlight}
        items={props.items}
        searchKey={searchKey}
        index={index}
        itemCount={props.items.length}
        optionId={composerSuggestionOptionId(props.listId, item.id)}
        item={item}
        triggerKind={props.triggerKind}
        resolvedTheme={props.resolvedTheme}
        query={props.query}
        groupLabel={groupKey === undefined ? undefined : groupLabels.get(groupKey)}
        startsGroup={props.groupStarts.has(item.id)}
        onDescriptionDismissedChange={setDescriptionDismissed}
        onHighlighted={onRowHighlighted}
        onPointerHighlight={onPointerHighlight}
        onSelect={props.onSelect}
      />
    );
  };
  return (
    <Command
      autoHighlight={false}
      mode="none"
      virtualized
      onItemHighlighted={(highlightedValue, { reason }) => {
        const itemId = typeof highlightedValue === "string" ? highlightedValue : null;
        if (reason === "pointer" && itemId !== null && itemId !== activeItemId) {
          onPointerHighlight(itemId);
          return;
        }
        pointerHighlightedItemIdRef.current = null;
        setHighlightedItem(itemId);
      }}
    >
      <ComposerBanner.Surface
        ref={listRef}
        className={cn(
          "flex min-h-0 w-full flex-col overflow-hidden pb-(--chat-composer-attachment-overlap) **:data-[slot=scroll-area-scrollbar]:data-[orientation=vertical]:my-4",
          compact &&
            "@container/composer-menu overflow-visible before:border-(--chat-composer-contrast-outline)",
        )}
        data-compact-suggestions={compact ? "" : undefined}
        data-composer-command-drawer="true"
        onScrollCapture={(event) => {
          // Keeping the highlighted row in view must not close the tooltip it just opened.
          if (
            event.target instanceof HTMLElement &&
            event.target.scrollTop === highlightScrollTopRef.current
          ) {
            return;
          }
          setDescriptionDismissed(true);
        }}
      >
        {props.items.length > 0 ? (
          <CommandList
            id={props.listId}
            aria-label={
              props.triggerKind ? m(LISTBOX_LABEL_BY_TRIGGER[props.triggerKind]) : undefined
            }
            className="min-h-0 scroll-pb-6"
            scrollAreaClassName={compact ? "max-h-100" : "max-h-72"}
          >
            <CommandGroup
              ref={
                virtualized
                  ? (node) =>
                      setScrollElement(
                        node?.closest<HTMLElement>('[data-slot="scroll-area-viewport"]') ?? null,
                      )
                  : undefined
              }
            >
              <DescriptionDismissedContext value={dismissedItemId !== null}>
                {virtualized ? (
                  <LegendList<ComposerCommandItem>
                    scrollElement={scrollElement}
                    data={props.items}
                    keyExtractor={(item) => item.id}
                    renderItem={renderRow}
                    extraData={renderRow}
                    estimatedItemSize={28}
                    alwaysRender={{ indices: activeIndex < 0 ? [] : [activeIndex] }}
                    ListFooterComponent={
                      showSearchingFiles ? (
                        <SearchingFilesRow
                          label={m(FILES_GROUP_LABEL)}
                          searching={m(SEARCHING_LABEL)}
                        />
                      ) : null
                    }
                  />
                ) : (
                  <>
                    {props.items.map((item, index) => renderRow({ item, index }))}
                    {showSearchingFiles ? (
                      <SearchingFilesRow
                        label={m(FILES_GROUP_LABEL)}
                        searching={m(SEARCHING_LABEL)}
                      />
                    ) : null}
                  </>
                )}
              </DescriptionDismissedContext>
            </CommandGroup>
          </CommandList>
        ) : (
          <div className="px-5 pt-3.5 pb-7">
            <p className="text-secondary-label text-xs">
              {props.isLoading
                ? props.triggerKind === "skill" || props.triggerKind === "slash-command"
                  ? gt`Searching workspace skills...`
                  : props.triggerKind === "pull-request"
                    ? gt`Finding pull request...`
                    : gt`Searching workspace files...`
                : (props.emptyStateText ??
                  (props.triggerKind === "skill"
                    ? gt`No skills found. Try / to browse provider commands.`
                    : props.triggerKind === "path"
                      ? gt`No matching files or folders.`
                      : gt`No matching command.`))}
            </p>
          </div>
        )}
        {showPathHint ? (
          <p className="mx-4 shrink-0 border-t border-border/60 pt-2 pb-2.5 text-xs leading-4 text-secondary-label">
            {m(PATH_MENU_HINT)}
          </p>
        ) : null}
      </ComposerBanner.Surface>
    </Command>
  );
});

function SearchingFilesRow({ label, searching }: { label: string; searching: string }) {
  return (
    <div className={cn(GROUP_ROW_CLASS_NAME, "pt-2.5 @max-[470px]/composer-menu:pt-2")}>
      <span className={GROUP_LABEL_CLASS_NAME}>{label}</span>
      <div className="flex h-7 min-w-0 items-center px-2 text-xs text-secondary-label @max-[470px]/composer-menu:h-10.5">
        {searching}
      </div>
    </div>
  );
}

function HighlightableMenuItem({
  highlight,
  items,
  searchKey,
  ...row
}: Omit<ComponentProps<typeof ComposerCommandMenuItem>, "isActive"> & {
  highlight: ComposerMenuHighlight;
  items: ReadonlyArray<ComposerCommandItem>;
  searchKey: string | null;
}) {
  const isActive = useStore(
    highlight,
    (state) =>
      // Only the picked row or the first can be active, so the others skip searching the list.
      (row.index === 0 || state.highlightedItemId === row.item.id) &&
      resolveComposerMenuActiveItemId({ items, currentSearchKey: searchKey, ...state }) ===
        row.item.id,
  );
  return <ComposerCommandMenuItem {...row} isActive={isActive} />;
}

const ComposerCommandMenuItem = memo(function ComposerCommandMenuItem(props: {
  index: number;
  itemCount: number;
  optionId: string;
  item: ComposerCommandItem;
  triggerKind: ComposerTriggerKind | null;
  resolvedTheme: "light" | "dark";
  query: string;
  groupLabel: string | undefined;
  startsGroup: boolean;
  isActive: boolean;
  onDescriptionDismissedChange: (dismissed: boolean) => void;
  onHighlighted: (itemId: string, row: HTMLElement) => void;
  onPointerHighlight: (itemId: string) => void;
  onSelect: (item: ComposerCommandItem) => void;
}) {
  const m = useMessages();
  const item = props.item;
  const pullRequestPresentation =
    props.item.type === "pull-request" ? resolvePullRequestState(props.item.pullRequest, m) : null;
  const rowRef = useRef<HTMLDivElement>(null);
  const onHighlighted = useEffectEvent(props.onHighlighted);
  // The list can mount and highlight a far row in one commit, and only then measure and place it.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- scrolls the highlighted row's DOM node into view
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (props.isActive && row) queueMicrotask(() => onHighlighted(props.item.id, row));
  }, [props.isActive, props.item.id]);

  const renderOption = (children: ReactNode, className?: string) => (
    <CommandItem
      ref={rowRef}
      render={<div id={props.optionId} />}
      index={props.index}
      // A long list mounts only the rows near the viewport, so the browser cannot count the set itself.
      aria-posinset={props.index + 1}
      aria-setsize={props.itemCount}
      aria-selected={props.isActive}
      aria-description={props.groupLabel}
      value={props.item.id}
      data-composer-item-id={props.item.id}
      active={props.isActive}
      className={className}
      onMouseMove={() => {
        if (!props.isActive) props.onPointerHighlight(props.item.id);
      }}
      onMouseEnter={() => {
        if (props.isActive) props.onDescriptionDismissedChange(false);
      }}
      onMouseLeave={() => {
        if (props.isActive) props.onDescriptionDismissedChange(true);
      }}
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      onClick={() => {
        props.onSelect(props.item);
      }}
    >
      {children}
    </CommandItem>
  );

  if (props.triggerKind === "pull-request") {
    return renderOption(
      <>
        {pullRequestPresentation ? (
          <pullRequestPresentation.Icon
            role="img"
            aria-label={pullRequestPresentation.label}
            className={cn("size-4 shrink-0", pullRequestPresentation.toneClassName)}
          />
        ) : null}
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span className="min-w-0 max-w-[45%] shrink-0 truncate font-sans text-xs font-medium">
            {props.item.label}
          </span>
          <ItemDescription
            text={props.item.description}
            isActive={props.isActive}
            openDelayMs={0}
            className="flex-1"
          />
        </span>
      </>,
    );
  }

  const isMore = item.type === "more";
  const nameText = item.type === "skill" ? formatProviderSkillDisplayName(item.skill) : item.label;
  // The group label already says "Thread" and "Machine".
  const descriptionText =
    item.type === "environment" ||
    (item.type === "thread" && item.description === m(THREAD_TYPE_LABEL))
      ? ""
      : item.description;
  const nameMatch = isMore ? null : findComposerMenuMatch(nameText, props.query);
  const descriptionMatch =
    !nameMatch && descriptionText ? findComposerMenuMatch(descriptionText, props.query) : null;
  const hasDescription = descriptionText.length > 0;
  const inlineOnNarrow = props.triggerKind === "path" && item.type !== "path" && !isMore;
  const groupGap = props.startsGroup && props.index > 0;

  return (
    <div className={cn(GROUP_ROW_CLASS_NAME, groupGap && "pt-2.5 @max-[470px]/composer-menu:pt-2")}>
      {props.startsGroup && props.groupLabel ? (
        <span aria-hidden="true" className={GROUP_LABEL_CLASS_NAME}>
          {props.groupLabel}
        </span>
      ) : null}
      {renderOption(
        <>
          <span
            className={cn(
              "flex min-w-0 items-center gap-2",
              !hasDescription && "col-span-2",
              !inlineOnNarrow && "@max-[470px]/composer-menu:flex-none",
            )}
          >
            {item.type === "path" ? (
              <PierreEntryIcon
                pathValue={item.path}
                kind={item.pathKind}
                theme={props.resolvedTheme}
              />
            ) : null}
            {item.type === "thread" ? (
              <MessagesSquareIcon
                aria-hidden="true"
                className="size-4 shrink-0 text-secondary-label"
              />
            ) : null}
            {item.type === "environment" ? (
              <EnvironmentMachineIcon
                kind={item.machine}
                aria-hidden="true"
                className="size-4 shrink-0 text-secondary-label"
              />
            ) : null}
            {item.type === "model" ? (
              <ProviderInstanceIcon
                driverKind={item.driverKind}
                displayName={item.providerDisplayName}
                acpRegistryAgentId={item.acpRegistryAgentId}
                acpRegistryIconUrl={item.acpRegistryIconUrl}
                className="size-4 shrink-0"
                iconClassName="size-4"
              />
            ) : null}
            {item.type === "path" ? (
              <PathLabel name={item.label} file={item.pathKind === "file"} match={nameMatch} />
            ) : (
              <span className={cn("min-w-0 truncate", isMore && "text-secondary-label")}>
                <HighlightedText text={nameText} match={nameMatch} />
              </span>
            )}
          </span>
          {hasDescription ? (
            <ItemDescription
              text={descriptionText}
              isActive={props.isActive}
              dir={item.type === "path" ? "ltr" : undefined}
              match={descriptionMatch}
              query={props.query}
              openDelayMs={DESCRIPTION_TOOLTIP_DELAY_MS}
              className={cn(
                "@max-[470px]/composer-menu:text-2xs @max-[470px]/composer-menu:leading-3.75",
                inlineOnNarrow
                  ? "@max-[470px]/composer-menu:max-w-[45%] @max-[470px]/composer-menu:flex-none"
                  : props.triggerKind === "path" && "@max-[470px]/composer-menu:pl-6",
              )}
            />
          ) : null}
          {!isMore ? (
            <span
              aria-hidden="true"
              className={cn(
                "grid size-3.5 place-items-center text-secondary-label",
                !props.isActive && "invisible",
                "@max-[470px]/composer-menu:hidden",
              )}
            >
              <CornerDownLeftIcon className="size-3.5" />
            </span>
          ) : null}
        </>,
        cn(
          "col-start-2 grid h-7 min-h-0 grid-cols-[152px_minmax(0,1fr)_14px] items-center gap-2.5 rounded-lg px-2 py-0 text-xs",
          props.triggerKind === "path"
            ? "@min-[621px]/composer-menu:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_14px]"
            : "@min-[621px]/composer-menu:grid-cols-[176px_minmax(0,1fr)_14px]",
          "@min-[621px]/composer-menu:gap-3.5",
          "@max-[470px]/composer-menu:flex @max-[470px]/composer-menu:flex-col @max-[470px]/composer-menu:items-stretch @max-[470px]/composer-menu:justify-center @max-[470px]/composer-menu:h-10.5",
          inlineOnNarrow
            ? "@max-[470px]/composer-menu:flex-row @max-[470px]/composer-menu:items-center @max-[470px]/composer-menu:justify-between @max-[470px]/composer-menu:gap-3"
            : "@max-[470px]/composer-menu:gap-x-0 @max-[470px]/composer-menu:gap-y-px",
          (inlineOnNarrow || !hasDescription) && "@max-[470px]/composer-menu:h-7.5",
        ),
      )}
    </div>
  );
});

function HighlightedText({
  text,
  match,
}: {
  text: string;
  match: readonly [start: number, end: number] | null;
}) {
  if (!match) return <>{text}</>;
  const [start, end] = match;
  if (start >= text.length || end <= 0 || end <= start) return <>{text}</>;
  const from = Math.max(0, start);
  const to = Math.min(text.length, end);
  return (
    <>
      {text.slice(0, from)}
      <span className="font-semibold">{text.slice(from, to)}</span>
      {text.slice(to)}
    </>
  );
}

function PathLabel({
  name,
  file,
  match,
}: {
  name: string;
  file: boolean;
  match: readonly [start: number, end: number] | null;
}) {
  const dot = file ? name.lastIndexOf(".") : -1;
  if (dot <= 0)
    return (
      <span dir="ltr" className="min-w-0 truncate">
        <HighlightedText text={name} match={match} />
      </span>
    );
  const base = name.slice(0, dot);
  const extension = name.slice(dot);
  const segmentMatch = (offset: number, length: number) => {
    if (!match) return null;
    const start = Math.max(match[0], offset);
    const end = Math.min(match[1], offset + length);
    return end > start ? ([start - offset, end - offset] as const) : null;
  };
  return (
    <span dir="ltr" className="flex min-w-0">
      <span className="truncate">
        <HighlightedText text={base} match={segmentMatch(0, base.length)} />
      </span>
      <span className="max-w-[45%] shrink-0 truncate">
        <HighlightedText text={extension} match={segmentMatch(dot, extension.length)} />
      </span>
    </span>
  );
}

/** Only the highlighted row can open a tooltip, so the others mount none once theirs has faded out. */
function ItemDescription({
  text,
  isActive,
  dir,
  match = null,
  query = "",
  openDelayMs,
  className,
}: {
  text: string;
  isActive: boolean;
  dir?: "ltr" | undefined;
  match?: readonly [start: number, end: number] | null | undefined;
  /** Each keystroke restarts the rest before the tooltip opens. */
  query?: string | undefined;
  openDelayMs: number;
  className?: string | undefined;
}) {
  // Read conditionally: a dismissal must not re-render the other rows.
  const dismissed = isActive && use(DescriptionDismissedContext);
  const descriptionRef = useRef<HTMLSpanElement>(null);
  const [truncated, setTruncated] = useState(false);
  const [restedQuery, setRestedQuery] = useState<string | null>(null);
  const [popupMounted, setPopupMounted] = useState(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- measures the rendered description so only cut-off text gets a tooltip
  useLayoutEffect(() => {
    const description = descriptionRef.current;
    if (!isActive || !description) {
      // A tooltip that mounts already open skips its fade and slides in from the window's corner.
      setTruncated(false);
      return;
    }
    const measure = () => setTruncated(description.scrollWidth > description.clientWidth);
    measure();
    return observeResize(description, measure);
  }, [isActive]);

  const readable = isActive && truncated && !dismissed;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a timer opens the tooltip only once the highlight rests on the row
  useEffect(() => {
    if (!readable || openDelayMs === 0) return;
    const timer = window.setTimeout(() => setRestedQuery(query), openDelayMs);
    return () => {
      window.clearTimeout(timer);
      setRestedQuery(null);
    };
  }, [readable, openDelayMs, query]);

  const open = readable && (openDelayMs === 0 || restedQuery === query);
  if (open && !popupMounted) setPopupMounted(true);

  const spanProps = {
    dir: dir ?? "auto",
    className: cn("min-w-0 truncate text-left text-secondary-label text-xs", className),
  };
  const content = <HighlightedText text={text} match={match} />;
  if (!isActive && !popupMounted) return <span {...spanProps}>{content}</span>;
  return (
    <Tooltip
      open={open}
      onOpenChangeComplete={(opened) => {
        if (!opened) setPopupMounted(false);
      }}
    >
      <TooltipTrigger tabIndex={-1} render={<span ref={descriptionRef} {...spanProps} />}>
        {content}
      </TooltipTrigger>
      <TooltipPopup dir={dir}>{text}</TooltipPopup>
    </Tooltip>
  );
}

export function composerSuggestionOptionId(listId: string, itemId: string): string {
  // JSON escapes lone UTF-16 surrogates before URI encoding without losing identity.
  return `${listId}-${encodeURIComponent(JSON.stringify(itemId))}`;
}

const LISTBOX_LABEL_BY_TRIGGER: Record<ComposerTriggerKind, string> = {
  path: msg("Files and folders"),
  "pull-request": msg("Pull requests"),
  "slash-command": msg("Commands"),
  skill: msg("Skills"),
};

const THREAD_TYPE_LABEL = msg({ context: "noun, search result type" })`Thread`;
const SEARCHING_LABEL = msg("Searching…");
const PATH_MENU_HINT = msg("Type to also find threads, models and projects.");
const FILES_GROUP_LABEL = msg("Files");

type ComposerMenuLabel = string | Msg;

const SKILL_SOURCE_LABEL_BY_KIND: Record<ProviderSkillSourceKind, ComposerMenuLabel> = {
  app: msg({ context: "skill source badge" })`App`,
  repo: msg({ context: "skill source badge" })`Repo`,
  project: msg({ context: "skill source badge" })`Project`,
  personal: msg({ context: "skill source badge" })`Personal`,
  system: msg({ context: "skill source badge" })`System`,
  other: msg({ context: "skill source badge" })`Provider`,
};

const GROUP_LABEL_BY_KEY: Record<ComposerMenuGroupKey, ComposerMenuLabel> = {
  commands: msg("Commands"),
  skills: msg("Skills"),
  threads: msg("Threads"),
  machines: msg("Machines"),
  models: msg("Models"),
  projects: msg("Projects"),
  files: FILES_GROUP_LABEL,
  "skills:app": SKILL_SOURCE_LABEL_BY_KIND.app,
  "skills:repo": SKILL_SOURCE_LABEL_BY_KIND.repo,
  "skills:project": SKILL_SOURCE_LABEL_BY_KIND.project,
  "skills:personal": SKILL_SOURCE_LABEL_BY_KIND.personal,
  "skills:system": SKILL_SOURCE_LABEL_BY_KIND.system,
  "skills:other": SKILL_SOURCE_LABEL_BY_KIND.other,
};
