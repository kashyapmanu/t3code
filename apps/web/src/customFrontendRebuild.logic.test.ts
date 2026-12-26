import { EnvironmentId, RunId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import { resolveRebuildPhase } from "./customFrontendRebuild.logic";

const OLD = "0.1.19-nightly.20261226.6820";
const NEW = "0.1.19-nightly.20261226.6833";
const NEWER = "0.1.19-nightly.20261227.6901";
const rebuild = {
  environmentId: EnvironmentId.make("local"),
  threadId: ThreadId.make("rebuild"),
  targetVersion: NEW,
};

type Input = Parameters<typeof resolveRebuildPhase>[0];
const thread = (
  status: NonNullable<NonNullable<Input["thread"]>["latestRun"]>["status"],
  overrides: Partial<NonNullable<Input["thread"]>> = {},
): NonNullable<Input["thread"]> => ({
  archivedAt: null,
  hasPendingApprovals: false,
  hasPendingUserInput: false,
  pendingBackgroundTasks: [],
  latestRun: {
    runId: RunId.make("run"),
    status,
    requestedAt: null,
    startedAt: null,
    completedAt: null,
    assistantMessageId: null,
  },
  ...overrides,
});
const phase = (input: Partial<Input>) =>
  resolveRebuildPhase({
    installedVersion: NEW,
    buildVersion: OLD,
    rebuild,
    thread: null,
    ...input,
  });

describe("resolveRebuildPhase", () => {
  it("offers a rebuild until one works on the installed version", () => {
    expect(phase({ rebuild: null })).toBe("behind");
    expect(phase({ thread: null })).toBe("behind");
    expect(phase({ thread: thread("running") })).toBe("running");
    expect(phase({ thread: thread("waiting", { hasPendingUserInput: true }) })).toBe("needs-you");
    expect(phase({ thread: thread("failed") })).toBe("stopped");
  });

  it("does not offer a second rebuild while one for an older nightly still runs", () => {
    expect(phase({ installedVersion: NEWER, thread: thread("running") })).toBe("running");
    expect(phase({ installedVersion: NEWER, thread: thread("completed") })).toBe("behind");
  });

  it("reports only a build that reached the rebuild's version", () => {
    expect(phase({ installedVersion: null, buildVersion: NEW })).toBe("rebuilt");
    expect(phase({ installedVersion: null, buildVersion: OLD })).toBeNull();
    expect(phase({ installedVersion: null, buildVersion: NEW, rebuild: null })).toBeNull();
  });
});
