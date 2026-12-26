import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { ModelSelection } from "@t3tools/contracts/modelSelection";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { compareSemverVersions, parseSemver } from "@t3tools/shared/semver";
import * as Schema from "effect/Schema";

/** Kept on this device: the stock server has no setting for a fork's own rebuild. */
export const REBUILD_MODEL_STORAGE_KEY = "t3code:custom-frontend-rebuild-model:v1";
export const RebuildModelSchema = Schema.NullOr(ModelSelection);

/** The rebuild this device started. It outlives the reload that a finished build causes. */
export const REBUILD_STORAGE_KEY = "t3code:custom-frontend-rebuild:v1";
export const RebuildSchema = Schema.NullOr(
  Schema.Struct({
    environmentId: EnvironmentId,
    threadId: ThreadId,
    targetVersion: Schema.String,
  }),
);
export type CustomFrontendRebuild = NonNullable<typeof RebuildSchema.Type>;

type RebuildThread = Pick<
  EnvironmentThreadShell,
  | "archivedAt"
  | "hasPendingApprovals"
  | "hasPendingUserInput"
  | "latestRun"
  | "pendingBackgroundTasks"
>;

const ACTIVE_STATUSES: ReadonlySet<string> = new Set([
  "preparing",
  "queued",
  "starting",
  "running",
  "waiting",
]);

/**
 * What the custom frontend's notice says. `installedVersion` is set only while the app is newer
 * than this build, and `thread` is the rebuild's, or null when it is gone.
 */
export function resolveRebuildPhase(input: {
  readonly installedVersion: string | null;
  readonly buildVersion: string | undefined;
  readonly rebuild: CustomFrontendRebuild | null;
  readonly thread: RebuildThread | null;
}): "behind" | "running" | "needs-you" | "stopped" | "rebuilt" | null {
  const { installedVersion, buildVersion, rebuild, thread } = input;
  if (installedVersion === null) {
    return rebuild &&
      buildVersion &&
      parseSemver(buildVersion) &&
      compareSemverVersions(buildVersion, rebuild.targetVersion) >= 0
      ? "rebuilt"
      : null;
  }
  if (!rebuild || !thread || thread.archivedAt !== null) return "behind";
  if (thread.hasPendingApprovals || thread.hasPendingUserInput) return "needs-you";
  // Also when a newer app arrived meanwhile: two rebuilds would work in one checkout.
  if (
    ACTIVE_STATUSES.has(thread.latestRun?.status ?? "") ||
    thread.pendingBackgroundTasks.length > 0
  )
    return "running";
  return rebuild.targetVersion === installedVersion ? "stopped" : "behind";
}

export function rebuildPrompt(input: {
  readonly installedVersion: string;
  readonly buildVersion: string;
}): string {
  // oxlint-disable-next-line t3code/no-untranslated-copy -- agent prompts stay English
  return `The T3 Code app is now ${input.installedVersion}, and my custom frontend was built for ${input.buildVersion}. Update my fork and rebuild it.

Follow "Rebuilding from the app's notice" in docs/custom-frontend/updating.md step by step. You have my go-ahead to merge the release, resolve conflicts, commit, build, install and push the fork's branch to origin.

Then go through the new UI with me, as that section describes.`;
}
