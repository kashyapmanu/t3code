import { useGT } from "gt-react";
import { SquareMousePointerIcon } from "lucide-react";
import type { MouseEvent, Ref } from "react";

import { formatShortcutLabel } from "~/keybindings";
import { useRegionShortcut } from "../files/regionShortcut";
import { Button, type ButtonSize, type ButtonVariant } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { useLastMarkupMode } from "./lastMarkupMode";

type Open = (event: MouseEvent<HTMLButtonElement>) => void;

/** Opens the drawing tools with the one used last; the toolbar switches between them. */
export function MarkupEntryButton({
  onComment,
  onDraw,
  showShortcut = true,
  disabled = false,
  blocked = false,
  blockedReason,
  variant = "ghost",
  size = "icon-xs",
  className,
  ref,
}: {
  readonly onComment?: Open | undefined;
  readonly onDraw?: Open | undefined;
  /** Off where the comment shortcut does not reach. */
  readonly showShortcut?: boolean;
  readonly disabled?: boolean;
  /** Keeps the button focusable while it cannot open, saying why if it knows. */
  readonly blocked?: boolean | undefined;
  readonly blockedReason?: string | undefined;
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly className?: string;
  readonly ref?: Ref<HTMLButtonElement>;
}) {
  const gt = useGT();
  const [last] = useLastMarkupMode();
  const { shortcut } = useRegionShortcut();
  if (!onComment && !onDraw) return null;
  const open = onComment && (last === "comment" || !onDraw) ? onComment : onDraw!;
  const label =
    onComment && onDraw
      ? gt`Comment or draw`
      : onComment
        ? gt`Comment on a region`
        : gt({ context: "verb, opens the drawing tools" })`Draw`;
  const key = formatShortcutLabel(shortcut);
  const tooltip =
    (blocked ? blockedReason : undefined) ??
    (!onComment || !showShortcut
      ? label
      : onDraw
        ? gt`Comment or draw (${{ key }} to comment)`
        : gt`Comment on a region (${{ key }})`);
  return (
    <SharedTooltipTrigger
      label={tooltip}
      render={
        <Button
          ref={ref}
          type="button"
          variant={variant}
          size={size}
          className={className}
          aria-label={label}
          disabled={disabled}
          aria-disabled={blocked || undefined}
          onClick={blocked ? undefined : open}
        />
      }
    >
      <SquareMousePointerIcon aria-hidden />
    </SharedTooltipTrigger>
  );
}
