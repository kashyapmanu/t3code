import { reportedScheduledRunStatus, type ScheduledTask } from "@t3tools/contracts/scheduledTask";

/** Where each task stands now: a task is in one list at most, and quiet ones are in none. */
export function scheduledTaskOverview<Entry extends { readonly task: ScheduledTask }>(
  entries: ReadonlyArray<Entry>,
) {
  const failed: Array<Entry> = [];
  const running: Array<Entry> = [];
  const upcoming: Array<Entry & { readonly nextRunAt: string }> = [];
  for (const entry of entries) {
    const { task } = entry;
    const status = reportedScheduledRunStatus(task);
    if (status === "running" || status === "queued") {
      running.push(entry);
    } else if (status === "failed" && (task.enabled || task.schedule.type === "once")) {
      // Pausing a repeating task answers its failure. A one-time task turns itself off when it runs.
      failed.push(entry);
    } else if (task.enabled && task.nextRunAt !== null && task.blockedByPolicy === undefined) {
      upcoming.push({ ...entry, nextRunAt: task.nextRunAt });
    }
  }
  upcoming.sort((a, b) => Date.parse(a.nextRunAt) - Date.parse(b.nextRunAt));
  return { failed, running, upcoming };
}
