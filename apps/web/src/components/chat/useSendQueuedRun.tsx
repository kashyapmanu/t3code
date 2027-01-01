import { RegistryContext, useAtom } from "@effect/atom-react";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import * as Atom from "effect/reactivity/Atom";
import { useContext, useEffect } from "react";
import { errorDisplayMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { queuedSkillRestart } from "@t3tools/client-runtime/state/thread-execution";
import type { ThreadOutline } from "@t3tools/client-runtime/state/models";
import {
  getUserQueuedThreadRuns,
  resolveActiveThreadRun,
  type ThreadQueueWorkflowState,
} from "@t3tools/client-runtime/state/thread-workflows";
import type { EnvironmentId, RunId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { msg, useMessages } from "gt-react";
import { PackageIcon } from "lucide-react";
import { threadEnvironment } from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import { Button } from "../ui/button";
import { toastManager } from "../ui/toast";
import type { ComposerBannerStackItem } from "./ComposerBannerStack";
import { queuedRunEdits } from "./queuedMessageEdit";

type QueuedSkillRestart = NonNullable<ReturnType<typeof queuedSkillRestart>>;

export interface QueuedSkillRestartPrompt {
  readonly queuedRunId: RunId;
  readonly restart: QueuedSkillRestart;
}

// The queue row and a saved edit can both open a confirmation that outlives the initial send.
export const queueBusyRunAtom = Atom.family((_threadKey: string) => Atom.make<RunId | null>(null));
/** A refused queued skill waits here for a choice, in the thread it came from. */
export const queuedSkillRestartAtom = Atom.family((_threadKey: string) =>
  Atom.make<QueuedSkillRestartPrompt | null>(null),
);

export function useSendQueuedRun() {
  const registry = useContext(RegistryContext);
  const m = useMessages();
  const resume = useAtomCommand(threadEnvironment.resumeThreadQueue, { reportFailure: false });
  const promote = useAtomCommand(threadEnvironment.promoteQueuedRun, { reportFailure: false });
  return async (
    environmentId: EnvironmentId,
    threadId: ThreadId,
    queuedRunId: RunId,
    activeRun: ThreadQueueWorkflowState["activeRun"],
  ) => {
    const key = scopedThreadKey({ environmentId, threadId });
    const busy = queueBusyRunAtom(key);
    if (registry.get(busy) !== null) return;
    registry.set(busy, queuedRunId);
    const result = activeRun
      ? await promote({
          environmentId,
          input: { threadId, queuedRunId, targetRunId: activeRun.id },
        })
      : await resume({ environmentId, input: { threadId, runId: queuedRunId } });
    registry.set(busy, null);
    if (result._tag !== "Failure" || isAtomCommandInterrupted(result)) return;
    const error = squashAtomCommandFailure(result);
    const restart = queuedSkillRestart(error, activeRun, m);
    if (!restart) {
      toastManager.add({
        type: "error",
        title: m(msg("Could not send queued message")),
        description: errorDisplayMessage(error, m) ?? m(msg("An error occurred.")),
      });
      return;
    }
    registry.set(queuedSkillRestartAtom(key), { queuedRunId, restart });
  };
}

/** The queued-skill restart choice, shown as the composer's notice while it still applies. */
export function useQueuedSkillRestartNotice(input: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly projection: Pick<ThreadOutline, "runs" | "messages"> | null;
  readonly editingRunId: RunId | null;
}): ComposerBannerStackItem | null {
  const key = scopedThreadKey({ environmentId: input.environmentId, threadId: input.threadId });
  const [pending, setPending] = useAtom(queuedSkillRestartAtom(key));
  const registry = useContext(RegistryContext);
  const m = useMessages();
  const promote = useAtomCommand(threadEnvironment.promoteQueuedRun, { reportFailure: false });
  const activeRun = input.projection ? resolveActiveThreadRun(input.projection) : null;
  const queued = input.projection ? getUserQueuedThreadRuns(input.projection) : [];
  const applies =
    pending !== null &&
    activeRun !== null &&
    activeRun.id === pending.restart.input.targetRunId &&
    activeRun.activeAttemptId === pending.restart.input.restartForSkillAttemptId &&
    pending.queuedRunId !== input.editingRunId &&
    queued.some((run) => run.id === pending.queuedRunId);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clears a stale choice when its thread has loaded and its turn, queue row or edit went away
  useEffect(() => {
    if (pending !== null && input.projection !== null && !applies) setPending(null);
  }, [pending, applies, input.projection, setPending]);
  if (!applies || pending === null) return null;
  const keepQueued = () => setPending(null);
  const confirm = async () => {
    const busy = queueBusyRunAtom(key);
    if (registry.get(busy) !== null || queuedRunEdits.get(key)?.runId === pending.queuedRunId)
      return;
    setPending(null);
    registry.set(busy, pending.queuedRunId);
    const retry = await promote({
      environmentId: input.environmentId,
      input: {
        threadId: input.threadId,
        queuedRunId: pending.queuedRunId,
        ...pending.restart.input,
      },
    });
    registry.set(busy, null);
    if (retry._tag === "Failure" && !isAtomCommandInterrupted(retry)) {
      const error = squashAtomCommandFailure(retry);
      toastManager.add({
        type: "error",
        title: m(msg("Could not send queued message")),
        description: errorDisplayMessage(error, m) ?? m(msg("An error occurred.")),
      });
    }
  };
  return {
    id: `queued-skill-restart:${pending.queuedRunId}`,
    variant: "info",
    icon: <PackageIcon />,
    title: pending.restart.title,
    description: pending.restart.message,
    actions: (
      <>
        <Button size="xs" variant="ghost" onClick={keepQueued}>
          {pending.restart.cancelText}
        </Button>
        <Button size="xs" variant="ghost" onClick={() => void confirm()}>
          {pending.restart.confirmText}
        </Button>
      </>
    ),
    dismissLabel: m(msg("Dismiss")),
    onDismiss: keepQueued,
    closesOnEscape: true,
  };
}
