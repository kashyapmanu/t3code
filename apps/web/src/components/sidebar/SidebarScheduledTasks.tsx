import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { formatRelativeTimeLabel } from "@t3tools/client-runtime/relative-time";
import { scheduledTaskOverview } from "@t3tools/client-runtime/scheduled-task-overview";
import {
  atomCommandFailureMessage,
  isAtomCommandInterrupted,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { reportedScheduledRunStatus, type ScheduledTask } from "@t3tools/contracts/scheduledTask";
import { useNavigate } from "@tanstack/react-router";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { getMessages, T, useGT, useLocale, useMessages } from "gt-react";
import { CalendarClockIcon, PlusIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { useNowMinute } from "../../hooks/useNowMinute";
import { useClientSettings } from "../../hooks/useSettings";
import { useProjects, useQuietThreadShell } from "../../state/entities";
import { environmentAtomList, environmentIdsKey } from "../../state/environmentAtomList";
import { useConnectedEnvironmentIds, useEnvironmentLabel } from "../../state/environments";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { buildThreadRouteParams } from "../../threadRoutes";
import { ScheduledRelativeLabel } from "../settings/ScheduledRelativeLabel";
import { scheduleLabel } from "../settings/scheduledTasksSettings.logic";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTitle, PopoverTrigger } from "../ui/popover";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import {
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebarMobile,
  useSidebarStatusPopupPlacement,
} from "../ui/sidebar";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { SidebarPopupRow } from "./SidebarPopupRow";

const UPCOMING_LIMIT = 5;

const scheduledTasksAtom = environmentAtomList("web-sidebar-scheduled-tasks", (environmentId) =>
  serverEnvironment.scheduledTasksLive({ environmentId, input: {} }),
);

interface TaskEntry {
  readonly environmentId: EnvironmentId;
  readonly task: ScheduledTask;
  readonly timeZone: string | undefined;
}

/** What is scheduled, running or failed on every connected machine. Settings has the full editor. */
export function SidebarScheduledTasks() {
  const gt = useGT();
  const navigate = useNavigate();
  const placement = useSidebarStatusPopupPlacement();
  const { hasRail, isMobile, setOpenMobile } = useSidebarMobile();
  const [open, setOpen] = useState(false);
  const environmentIds = useConnectedEnvironmentIds();
  const results = useAtomValue(scheduledTasksAtom(environmentIdsKey(environmentIds)));
  const lists = results.map((result) => AsyncResult.getOrElse(result, () => null));
  const entries = environmentIds.flatMap((environmentId, index): ReadonlyArray<TaskEntry> => {
    const list = lists[index];
    return list ? list.tasks.map((task) => ({ environmentId, task, timeZone: list.timeZone })) : [];
  });
  const overview = scheduledTaskOverview(entries);
  const hasFailed = overview.failed.length > 0;
  const label = gt`Scheduled tasks`;

  const leave = () => {
    setOpen(false);
    if (isMobile) setOpenMobile(false);
  };
  const openSettings = (search: { readonly create?: true }) => {
    leave();
    void navigate({ to: "/settings/scheduled-tasks", search });
  };

  return (
    <SidebarMenuItem className="min-w-0 *:max-w-full">
      <Popover open={open} onOpenChange={setOpen}>
        <SharedTooltipTrigger
          render={
            <PopoverTrigger
              render={
                <SidebarMenuButton
                  aria-label={
                    hasFailed ? gt`Scheduled tasks. The last run of a task failed` : label
                  }
                  isActive={open}
                  size="icon"
                  type="button"
                />
              }
            />
          }
          label={label}
          side={placement.side}
        >
          <CalendarClockIcon />
          {hasFailed ? (
            <span
              aria-hidden
              className="absolute top-1 right-1 size-2 rounded-full bg-destructive ring-2 ring-sidebar"
            />
          ) : null}
        </SharedTooltipTrigger>
        <PopoverPopup
          {...placement}
          align={hasRail ? "start" : "center"}
          padding="compact"
          width="md"
        >
          <div className="flex items-center justify-between">
            <PopoverTitle>{label}</PopoverTitle>
            <SharedTooltipTrigger
              render={
                <Button
                  aria-label={gt`New task`}
                  onClick={() => openSettings({ create: true })}
                  size="icon-xs"
                  variant="ghost"
                />
              }
              label={gt`New task`}
            >
              <PlusIcon />
            </SharedTooltipTrigger>
          </div>
          <TaskSection title={gt({ context: "scheduled task run status" })`Failed`}>
            {overview.failed.map((entry) => (
              <TaskRow key={taskKey(entry)} entry={entry} kind="failed" onLeave={leave} />
            ))}
          </TaskSection>
          <TaskSection title={gt({ context: "scheduled task run status" })`Running`}>
            {overview.running.map((entry) => (
              <TaskRow key={taskKey(entry)} entry={entry} kind="running" onLeave={leave} />
            ))}
          </TaskSection>
          <TaskSection title={gt({ context: "heading above the next scheduled runs" })`Next`}>
            {overview.upcoming.slice(0, UPCOMING_LIMIT).map((entry) => (
              <TaskRow key={taskKey(entry)} entry={entry} kind="upcoming" onLeave={leave} />
            ))}
          </TaskSection>
          {overview.failed.length + overview.running.length + overview.upcoming.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">
              {results.some((result) => result._tag === "Initial") ? (
                <T>Loading scheduled tasks…</T>
              ) : results.length === 0 || lists.every((list) => list === null) ? (
                <T>Scheduled tasks are not available right now.</T>
              ) : entries.length === 0 ? (
                <T>Run a prompt on a schedule or trigger it with a webhook.</T>
              ) : (
                <T>Nothing is running or coming up.</T>
              )}
            </p>
          ) : null}
          <div className="-mx-2 mt-2 flex flex-col border-t border-border/60 pt-1.5">
            <Button variant="ghost" size="compact" onClick={() => openSettings({})}>
              <span className="me-auto">
                <T>Manage all tasks</T>
              </span>
            </Button>
          </div>
        </PopoverPopup>
      </Popover>
    </SidebarMenuItem>
  );
}

const taskKey = (entry: TaskEntry) => `${entry.environmentId}:${entry.task.id}`;

function TaskSection(props: {
  readonly title: string;
  readonly children: ReadonlyArray<ReactNode>;
}) {
  if (props.children.length === 0) return null;
  return (
    <section className="mt-3">
      <h3 className="mb-0.5 text-xs text-muted-foreground">{props.title}</h3>
      <ul>{props.children}</ul>
    </section>
  );
}

function StartedLabel({ value }: { readonly value: string | null }) {
  const messages = useMessages();
  const minute = Date.parse(`${useNowMinute()}:00Z`);
  if (value === null) return null;
  // The minute tick lags the clock, so a run from this minute would read as still to come.
  return formatRelativeTimeLabel(value, messages, Math.max(minute, Date.parse(value)));
}

function TaskRow({
  entry: { environmentId, task, timeZone },
  kind,
  onLeave,
}: {
  readonly entry: TaskEntry;
  readonly kind: "failed" | "running" | "upcoming";
  readonly onLeave: () => void;
}) {
  const gt = useGT();
  const messages = useMessages();
  const locale = useLocale();
  const navigate = useNavigate();
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  const project = useProjects().find(
    (candidate) => candidate.environmentId === environmentId && candidate.id === task.projectId,
  );
  const machine = useEnvironmentLabel(environmentId);
  const showsMachine = useConnectedEnvironmentIds().length > 1;
  const threadRef = task.threadId === null ? null : scopeThreadRef(environmentId, task.threadId);
  const hasThread = useQuietThreadShell(threadRef) !== null;
  const canRun = useAtomValue(serverEnvironment.runScheduledTaskNow.permissionAtom(environmentId));
  const run = useAtomCommand(serverEnvironment.runScheduledTaskNow, {
    label: "scheduled task run now",
  });
  const [busy, setBusy] = useState(false);

  const openTask = () => {
    onLeave();
    if (threadRef !== null && hasThread) {
      void navigate({
        to: "/$environmentId/$threadId",
        params: buildThreadRouteParams(threadRef),
      });
    } else {
      void navigate({
        to: "/settings/scheduled-tasks",
        search: { environmentId, taskId: task.id },
      });
    }
  };
  const runAgain = async () => {
    setBusy(true);
    const result = await run({ environmentId, input: { id: task.id } });
    setBusy(false);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: gt`Could not run scheduled task`,
          description: atomCommandFailureMessage(result, await getMessages()),
        }),
      );
    }
  };

  const where = [project?.title, showsMachine ? machine : null];
  const schedule =
    kind === "upcoming"
      ? scheduleLabel(task.schedule, timestampFormat, timeZone, task.nextRunAt, messages, locale)
      : null;
  return (
    <SidebarPopupRow
      title={task.title}
      details={
        kind === "failed" ? [task.lastRunError ?? gt`The last run failed`] : [...where, schedule]
      }
      problem={kind === "failed"}
      onClick={openTask}
      action={
        kind === "failed" ? (
          // A webhook task needs a request to fill in its prompt.
          canRun && task.schedule.type !== "webhook" ? (
            <Button size="xs" variant="outline" disabled={busy} onClick={() => void runAgain()}>
              <T>Run again</T>
            </Button>
          ) : null
        ) : (
          <span className="text-xs text-muted-foreground tabular-nums">
            {reportedScheduledRunStatus(task) === "queued" ? (
              gt({ context: "scheduled task run status" })`Queued`
            ) : kind === "running" ? (
              <StartedLabel value={task.lastRunAt} />
            ) : (
              <ScheduledRelativeLabel value={task.nextRunAt} />
            )}
          </span>
        )
      }
    />
  );
}
