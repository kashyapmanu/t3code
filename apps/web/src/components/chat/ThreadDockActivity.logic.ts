import type { ThreadStructureVisibleTurnItem } from "@t3tools/client-runtime/state/shell";
import type { ThreadCheckpointSummary } from "@t3tools/client-runtime/state/thread-checkpoints";
import { turnChanges } from "@t3tools/client-runtime/state/thread-repositories";
import type { ThreadSubagentsOverview } from "@t3tools/client-runtime/state/thread-subagents";
import { isCompleteTurnItemRow } from "@t3tools/client-runtime/state/threads";
import { turnItemIsWorkspacePreparation } from "@t3tools/client-runtime/state/turn-item-presentation";
import { latestRunningWork, liveThoughtLine } from "@t3tools/client-runtime/work-log/presentation";
import type { RunId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2ProjectedTurnItem } from "@t3tools/contracts/orchestrationV2";
import { projectedWorkEntry, workLogEntryIsToolLike, type WorkLogEntry } from "../../session-logic";

/** What the thread's run has changed and has delegated. */
export function threadDockRun(input: {
  readonly runId: RunId | null;
  readonly checkpoints: ReadonlyArray<ThreadCheckpointSummary>;
  readonly agents: ThreadSubagentsOverview["rows"];
}) {
  const { runId } = input;
  if (runId === null) return { changes: null, agents: [] };
  const checkpoint = input.checkpoints.findLast(
    (entry) => entry.runId === runId && entry.status !== "stale",
  );
  const changes = checkpoint ? turnChanges(checkpoint) : null;
  return {
    changes: changes && changes.totals.count > 0 ? changes : null,
    agents: input.agents.filter((row) => row.active || row.subagent?.runId === runId),
  };
}

export type ThreadDockStep =
  | { readonly kind: "thinking" | "writing"; readonly id: string }
  | { readonly kind: "tool"; readonly id: string; readonly entry: WorkLogEntry };

/** The one thing to name out of all a run has going: its newest text, else its main tool. */
export function threadDockStep(
  rows: ReadonlyArray<ThreadStructureVisibleTurnItem>,
  runId: RunId | null,
  resolve: Parameters<typeof projectedWorkEntry>[1],
): ThreadDockStep | null {
  const running = rows.filter(({ item }) => runId !== null && item.runId === runId);
  const newest = running.at(-1)?.item;
  if (newest?.type === "reasoning") return { kind: "thinking", id: newest.id };
  if (newest?.type === "assistant_message") return { kind: "writing", id: newest.id };
  const entry = latestRunningWork(
    running.flatMap((row) =>
      isCompleteTurnItemRow(row) && !turnItemIsWorkspacePreparation(row.item)
        ? [projectedWorkEntry(row, resolve)]
        : [],
    ),
    (candidate) => (workLogEntryIsToolLike(candidate) ? candidate : null),
  );
  return entry ? { kind: "tool", id: entry.id, entry } : null;
}

const MAX_STEPS = 50;

/** The run so far, for the open pill: its latest thought or update, and its newest tool calls. */
export function threadDockHistory(
  rows: ReadonlyArray<OrchestrationV2ProjectedTurnItem>,
  runId: RunId | null,
  resolve: Parameters<typeof projectedWorkEntry>[1],
): { readonly thought: string | null; readonly steps: ReadonlyArray<WorkLogEntry> } {
  let thought: string | null = null;
  const steps: WorkLogEntry[] = [];
  if (runId === null) return { thought, steps };
  for (let index = rows.length - 1; index >= 0 && steps.length < MAX_STEPS; index -= 1) {
    const row = rows[index]!;
    const { item } = row;
    if (item.runId !== runId) continue;
    if (item.type === "user_message") {
      // A steer starts a new answer, so an older thought no longer says what happens now.
      thought ??= "";
    } else if (item.type === "reasoning" || item.type === "assistant_message") {
      thought ??= liveThoughtLine(item.text) || null;
    } else if (!turnItemIsWorkspacePreparation(item)) {
      const entry = projectedWorkEntry(row, resolve);
      if (workLogEntryIsToolLike(entry)) steps.push(entry);
    }
  }
  return { thought: thought || null, steps: steps.reverse() };
}
