import { useGT } from "gt-react";
import { ShipWheelIcon } from "lucide-react";

import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { ComposerControl, ComposerControlIcon } from "./ComposerControl";

/** Whether a new thread starts as a captain. On is a solid tile, so it reads without colour. */
export function CaptainDraftToggle(props: {
  readonly pressed: boolean;
  readonly onPressedChange: (pressed: boolean) => void;
}) {
  const gt = useGT();
  const label = gt`Start as a captain`;
  return (
    <SharedTooltipTrigger
      label={label}
      render={
        <ComposerControl
          size="xs"
          aria-label={label}
          aria-pressed={props.pressed}
          className="w-7 px-0 aria-pressed:bg-foreground aria-pressed:text-background aria-pressed:hover:bg-foreground/85 aria-pressed:hover:text-background sm:w-6.5 dark:aria-pressed:text-background"
          data-composer-context-control
          // Keeps the caret in the prompt.
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => props.onPressedChange(!props.pressed)}
        />
      }
    >
      <ComposerControlIcon icon={ShipWheelIcon} />
    </SharedTooltipTrigger>
  );
}
