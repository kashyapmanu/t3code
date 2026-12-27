import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { createModelSelection, pickModelSelection } from "@t3tools/shared/model";

import { getCustomModelOptionsByInstance, selectsPlanAgent } from "~/modelSelection";
import { SETTINGS_PICKER_TRIGGER_CLASSNAME } from "../settings/settingsLayout";
import type { useRebuildModel } from "./CustomFrontendRebuild";
import { ProviderModelPicker } from "./ProviderModelPicker";
import { TraitsPicker } from "./TraitsPicker";

export default function RebuildModelPicker({
  model: { project, settings, providers, entries, entry, selection, setSelection },
}: {
  readonly model: NonNullable<ReturnType<typeof useRebuildModel>>;
}) {
  const instanceId = selection?.instanceId ?? entries[0]?.instanceId ?? ("" as ProviderInstanceId);
  const model = selection?.model ?? "";
  return (
    <>
      <ProviderModelPicker
        environmentId={project.environmentId}
        activeInstanceId={instanceId}
        model={model}
        lockedProvider={null}
        instanceEntries={entries}
        modelOptionsByInstance={getCustomModelOptionsByInstance(
          settings,
          providers,
          instanceId,
          model,
          { keepHiddenSelection: true },
        )}
        isComposerOwned={false}
        size="sm"
        triggerClassName={SETTINGS_PICKER_TRIGGER_CLASSNAME}
        onInstanceModelChange={(nextInstanceId, nextModel) =>
          setSelection(
            selection
              ? pickModelSelection(selection, nextInstanceId, nextModel)
              : createModelSelection(nextInstanceId, nextModel),
          )
        }
      />
      {selection && entry ? (
        <TraitsPicker
          provider={entry.driverKind}
          models={entry.models}
          model={model}
          modelOptions={selection.options ?? []}
          allowPromptInjectedEffort={false}
          includePlanAgent={selectsPlanAgent(selection.options)}
          size="sm"
          triggerClassName={SETTINGS_PICKER_TRIGGER_CLASSNAME}
          onModelOptionsChange={(options) =>
            setSelection(createModelSelection(instanceId, model, options))
          }
        />
      ) : null}
    </>
  );
}
