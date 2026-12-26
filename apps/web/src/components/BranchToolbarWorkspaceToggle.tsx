import { useAtomValue } from "@effect/atom-react";
import { useGT, useMessages } from "gt-react";
import { FolderGit2Icon, FolderGitIcon, FolderIcon, HistoryIcon } from "lucide-react";

import { shortcutLabelForCommand } from "../keybindings";
import { primaryServerKeybindingsAtom } from "../state/server";
import {
  type EnvMode,
  resolveCurrentWorkspaceLabel,
  resolveEnvModeLabel,
} from "./BranchToolbar.logic";
import { SharedTooltipTrigger } from "./ui/shared-tooltip";
import { ToggleGroup, ToggleGroupItem } from "./ui/toggle-group";

const PREVIOUS_WORKTREE_VALUE = "previous-worktree";

/** Where a new thread works, with every choice in view. Started threads use the select. */
export function BranchToolbarWorkspaceToggle(props: {
  effectiveEnvMode: EnvMode;
  activeWorktreePath: string | null;
  onEnvModeChange: (mode: EnvMode) => void;
  previousWorktreeLabel: string | null;
  onUsePreviousWorktree: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const shortcutLabel = shortcutLabelForCommand(
    useAtomValue(primaryServerKeybindingsAtom),
    "composer.workspace",
  );
  const CurrentIcon = props.activeWorktreePath ? FolderGitIcon : FolderIcon;
  const modes = [
    {
      mode: "local" as const,
      icon: CurrentIcon,
      label: resolveCurrentWorkspaceLabel(props.activeWorktreePath, m),
    },
    {
      mode: "worktree" as const,
      icon: FolderGit2Icon,
      label: resolveEnvModeLabel("worktree", m),
    },
  ];
  return (
    <ToggleGroup
      variant="trackless"
      aria-label={gt`Workspace`}
      value={[props.effectiveEnvMode]}
      onValueChange={([next]) => {
        // Pressing the selected choice again reports an empty group; one choice always stays on.
        if (next === undefined) return;
        if (next === PREVIOUS_WORKTREE_VALUE) props.onUsePreviousWorktree();
        else props.onEnvModeChange(next as EnvMode);
      }}
    >
      {modes.map(({ mode, icon: Icon, label }) => {
        const selected = mode === props.effectiveEnvMode;
        const item = (
          <ToggleGroupItem
            key={mode}
            value={mode}
            // The shortcut clicks its target, so it sits on the choice that would change something.
            {...(selected ? {} : { "data-composer-shortcut": "composer.workspace" })}
          >
            <Icon aria-hidden="true" className="size-3.5" />
            {label}
          </ToggleGroupItem>
        );
        return selected || !shortcutLabel ? (
          item
        ) : (
          <SharedTooltipTrigger key={mode} render={item} label={shortcutLabel} />
        );
      })}
      {props.previousWorktreeLabel ? (
        <SharedTooltipTrigger
          render={
            <ToggleGroupItem
              value={PREVIOUS_WORKTREE_VALUE}
              aria-label={props.previousWorktreeLabel}
            />
          }
          label={props.previousWorktreeLabel}
        >
          <HistoryIcon aria-hidden="true" className="size-3.5" />
        </SharedTooltipTrigger>
      ) : null}
    </ToggleGroup>
  );
}
