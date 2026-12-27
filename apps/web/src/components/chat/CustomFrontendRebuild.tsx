import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import { useAtom } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { scheduledTaskDefaultModel } from "@t3tools/client-runtime/scheduled-task-model";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import * as Atom from "effect/reactivity/Atom";
import { T, useGT, useMessages } from "gt-react";
import { CheckIcon } from "lucide-react";
import { lazy, Suspense } from "react";

import {
  type CustomFrontendRebuild,
  REBUILD_MODEL_STORAGE_KEY,
  RebuildModelSchema,
  rebuildPrompt,
} from "~/customFrontendRebuild.logic";
import { useLocalStorage } from "~/hooks/useLocalStorage";
import { usePrimarySettings } from "~/hooks/useSettings";
import { cn, newMessageId, newThreadId } from "~/lib/utils";
import { providerInstanceEntriesFor } from "~/providerInstances";
import {
  useAllEnvironmentShellsBootstrapped,
  useProjects,
  useQuietThreadVisibleTurnItems,
  waitForThreadShell,
} from "~/state/entities";
import {
  useEnvironment,
  useEnvironmentProvidersIgnoringCheckedAt,
  usePrimaryEnvironmentId,
} from "~/state/environments";
import { useManagedPolicy } from "~/state/managedPolicy";
import { EMPTY_SERVER_PROVIDERS } from "~/state/server";
import { threadEnvironment } from "~/state/threads";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";
import { DEFAULT_INTERACTION_MODE } from "~/types";
import { Button } from "../ui/button";
import { Spinner } from "../ui/spinner";
import { stackedThreadToast, toastManager } from "../ui/toast";

// The sidebar holds this file from startup; the pickers bring the model list and usage limits.
const RebuildModelPicker = lazy(() => import("./RebuildModelPicker"));

/** The checkout this frontend was built from; vite.config.ts sets it. */
const FORK_PATH = import.meta.env.VITE_CUSTOM_FRONTEND_REPO?.trim() ?? "";

const findForkProject = (
  projects: ReadonlyArray<EnvironmentProject>,
  environmentId: string | null,
) =>
  FORK_PATH === ""
    ? undefined
    : projects.find(
        (project) => project.environmentId === environmentId && project.workspaceRoot === FORK_PATH,
      );

/** The model that rebuilds: the one chosen here, or the fork's default once that is unavailable. */
export function useRebuildModel() {
  const environmentId = usePrimaryEnvironmentId();
  const project = findForkProject(useProjects(), environmentId);
  const connected = useEnvironment(environmentId)?.serverConfig != null;
  const settings = usePrimarySettings();
  const managedPolicy = useManagedPolicy(environmentId);
  const providersByEnvironment = useEnvironmentProvidersIgnoringCheckedAt();
  const [chosen, setSelection] = useLocalStorage(
    REBUILD_MODEL_STORAGE_KEY,
    null,
    RebuildModelSchema,
  );
  if (!project || !connected) return null;
  const providers = providersByEnvironment.get(project.environmentId) ?? EMPTY_SERVER_PROVIDERS;
  const entries = providerInstanceEntriesFor(providers, settings, project.id);
  const selection =
    chosen &&
    entries.some(
      (entry) => entry.instanceId === chosen.instanceId && entry.enabled && entry.isAvailable,
    )
      ? chosen
      : scheduledTaskDefaultModel({ settings, providers, managedPolicy }, project);
  const entry = entries.find((candidate) => candidate.instanceId === selection?.instanceId);
  return { project, settings, providers, entries, entry, selection, setSelection };
}

/** Says why there is no Rebuild button. Silent while projects load, since the fork may be there. */
export function RebuildMissingProject() {
  const environmentId = usePrimaryEnvironmentId();
  const project = findForkProject(useProjects(), environmentId);
  const loaded = useAllEnvironmentShellsBootstrapped();
  return project || !loaded ? null : <T>Add your fork as a project to rebuild it from here</T>;
}

/** Outlives the popup, so that reopening it cannot start a second rebuild in the same checkout. */
const rebuildStartingAtom = Atom.make(false).pipe(Atom.keepAlive);

export function RebuildButton(props: {
  readonly installedVersion: string;
  readonly buildVersion: string;
  readonly onStarted: (rebuild: CustomFrontendRebuild) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const model = useRebuildModel();
  const [starting, setStarting] = useAtom(rebuildStartingAtom);
  const startThreadTurn = useOrchestrationCommand(threadEnvironment.startTurn, {
    reportFailure: false,
  });
  if (!model) return null;
  const { project, selection, settings } = model;
  const start = async () => {
    if (!selection || starting) return;
    setStarting(true);
    const threadId = newThreadId();
    const createdAt = new Date().toISOString();
    const title = "Rebuild custom frontend";
    const { defaultRuntimeMode: runtimeMode } = resolveProjectSettings(
      settings,
      project.id,
      project,
    ).settings;
    const result = await startThreadTurn({
      environmentId: project.environmentId,
      input: {
        threadId,
        message: {
          messageId: newMessageId(),
          role: "user",
          text: rebuildPrompt(props),
          attachments: [],
        },
        modelSelection: selection,
        runtimeMode,
        interactionMode: DEFAULT_INTERACTION_MODE,
        bootstrap: {
          createThread: {
            projectId: project.id,
            title,
            modelSelection: selection,
            runtimeMode,
            interactionMode: DEFAULT_INTERACTION_MODE,
            branch: null,
            worktreePath: null,
            createdAt,
          },
        },
        createdAt,
      },
    });
    if (result._tag === "Failure") {
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: gt`Could not start the rebuild`,
          description: thrownErrorMessage(squashAtomCommandFailure(result), m) ?? undefined,
        }),
      );
    } else {
      await waitForThreadShell(scopeThreadRef(project.environmentId, threadId));
      props.onStarted({
        environmentId: project.environmentId,
        threadId,
        targetVersion: props.installedVersion,
      });
    }
    setStarting(false);
  };
  return (
    <Button size="xs" disabled={!selection || starting} onClick={() => void start()}>
      {starting ? <Spinner size="xs" /> : null}
      <T context="verb, builds the custom frontend again">Rebuild</T>
    </Button>
  );
}

export function RebuildDetails(props: {
  readonly installedVersion: string;
  readonly buildVersion: string;
}) {
  const model = useRebuildModel();
  return (
    <div className="space-y-2.5 pt-2.5">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 tabular-nums">
        <dt className="text-muted-foreground">
          <T>App</T>
        </dt>
        <dd>{props.installedVersion}</dd>
        <dt className="text-muted-foreground">
          <T>Your frontend</T>
        </dt>
        <dd>{props.buildVersion}</dd>
      </dl>
      <p className="max-w-96 text-muted-foreground">
        <T>
          An agent merges the update into your fork, keeps your design, runs the checks and installs
          the result.
        </T>
      </p>
      {model ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <Suspense fallback={<div aria-hidden className="h-8 sm:h-7" />}>
            <RebuildModelPicker model={model} />
          </Suspense>
        </div>
      ) : null}
    </div>
  );
}

/** The agent's own task list. It loads the rebuild's thread, so render it only while open. */
export function RebuildSteps({ threadRef }: { readonly threadRef: ScopedThreadRef }) {
  const items = useQuietThreadVisibleTurnItems(threadRef);
  const list = items.findLast(({ item }) => item.type === "todo_list")?.item;
  const steps = list?.type === "todo_list" ? list.steps : [];
  if (steps.length === 0) {
    return (
      <p className="pt-2.5 text-muted-foreground">
        <T>The steps show here once the agent has planned them.</T>
      </p>
    );
  }
  return (
    <ul className="space-y-1.5 pt-2.5">
      {steps.map((step) => (
        <li
          key={step.id}
          className={cn(
            "flex items-center gap-2",
            step.status !== "running" && "text-muted-foreground",
          )}
        >
          <span aria-hidden className="grid size-3.5 shrink-0 place-items-center">
            {step.status === "completed" ? (
              <CheckIcon className="size-3.5" />
            ) : (
              <span
                className={cn(
                  "size-1.5 rounded-xs bg-current",
                  step.status === "pending" && "opacity-35",
                )}
              />
            )}
          </span>
          <span className="min-w-0 truncate" dir="auto">
            {step.text}
          </span>
        </li>
      ))}
    </ul>
  );
}
