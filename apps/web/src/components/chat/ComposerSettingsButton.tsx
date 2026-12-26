import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { useGT } from "gt-react";
import { CircleAlertIcon } from "lucide-react";

import { type ProviderInstanceEntry, shouldShowInstanceBadge } from "../../providerInstances";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { ComposerControl } from "./ComposerControl";
import type { RuntimeModeOption } from "./ComposerFooterControls";
import { ProviderInstanceIcon } from "./ProviderInstanceIcon";

/** The model's logo beside Send. It opens the list with the model, permissions and workspace. */
export function ComposerSettingsButton(props: {
  panelId: string;
  open: boolean;
  onToggle: () => void;
  instanceId: ProviderInstanceId;
  instanceEntries: ReadonlyArray<ProviderInstanceEntry>;
  modelLabel: string;
  modelCount: number;
  unavailable: boolean;
  /** Set only when it differs from the user's default, which the list alone would hide. */
  permission: RuntimeModeOption | null;
}) {
  const gt = useGT();
  const entry = props.instanceEntries.find((entry) => entry.instanceId === props.instanceId);
  const PermissionIcon = props.permission?.icon;
  const label = [
    gt`Chat settings`,
    props.unavailable ? gt`No provider available` : props.modelLabel,
    props.permission?.label,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <SharedTooltipTrigger
      render={
        <ComposerControl
          size="sm"
          aria-label={label}
          aria-expanded={props.open}
          aria-controls={props.panelId}
          data-composer-settings-toggle=""
          onClick={props.onToggle}
          className="gap-1.5 aria-expanded:bg-accent"
        />
      }
      label={label}
    >
      {PermissionIcon ? <PermissionIcon aria-hidden="true" className="size-4" /> : null}
      {props.unavailable || !entry ? (
        <CircleAlertIcon aria-hidden="true" className="size-4" />
      ) : (
        <ProviderInstanceIcon
          driverKind={entry.driverKind}
          displayName={entry.displayName}
          accentColor={entry.accentColor}
          acpRegistryAgentId={entry.acpRegistryAgentId}
          acpRegistryIconUrl={entry.acpRegistryIconUrl}
          showBadge={shouldShowInstanceBadge(entry, props.instanceEntries)}
          size="compact"
          iconClassName="size-4 mx-0!"
          indicatorBackground="var(--card)"
        />
      )}
      {props.modelCount > 1 ? (
        <span aria-hidden="true" className="text-xs tabular-nums">
          {props.modelCount}
        </span>
      ) : null}
    </SharedTooltipTrigger>
  );
}
