import { EnvironmentId, RunId, RuntimeRequestId, ThreadId } from "@t3tools/contracts/baseSchemas";
import * as DateTime from "effect/DateTime";
import * as Atom from "effect/reactivity/Atom";
import { type ComponentProps, useState } from "react";
import { createPortal } from "react-dom";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import "~/index.css";

import { DEFAULT_RESOLVED_KEYBINDINGS } from "@t3tools/shared/keybindings";

import { render } from "../../../test/render";
import { serverEnvironment } from "../../state/server";
import { type ComposerBannerStackItem, DockNotices } from "./ComposerBannerStack";
import { ComposerSpeechStatus } from "./ComposerSpeechButton";
import { ThreadStatusDock } from "./ThreadStatusDock";
import { useChatShortcuts } from "./useChatShortcuts";

type SpeechState = ComponentProps<typeof ComposerSpeechStatus>["state"];

const IDLE = { phase: "idle", error: null, errorAction: null } as SpeechState;
const speech = (state: Partial<SpeechState>) => ({ ...IDLE, ...state }) as SpeechState;
const actions = {
  onStart: vi.fn(),
  onCancel: vi.fn(),
  onCancelDownload: vi.fn(),
  onSkipPostProcessing: vi.fn(),
};

const WORKING = {
  working: true,
  label: null,
  startedAt: null,
  completed: false,
  runId: null,
  workspaceRoot: undefined,
  agents: [],
  changes: null,
  background: null,
  onAgents: vi.fn(),
  onChanges: undefined,
};

function Dock({ state, working = true }: { state: SpeechState; working?: boolean }) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  return (
    <div className="w-150 p-4">
      <ThreadStatusDock
        environmentId={EnvironmentId.make("local")}
        threadRef={null}
        questionHostRef={() => {}}
        noticeHostRef={() => {}}
        speechHostRef={setHost}
        hasQuestion={false}
        approvals={[]}
        respondingRequestIds={[]}
        canOperateThread
        onRespondToApproval={async () => {}}
        onOpenThread={() => {}}
        activity={working ? WORKING : null}
        scroll={null}
      />
      {host
        ? createPortal(
            <ComposerSpeechStatus
              ownerKey="draft"
              working={working}
              state={state}
              download={null}
              {...actions}
            />,
            host,
          )
        : null}
    </div>
  );
}

it("dictation takes the working pill's place, then gives it back", async () => {
  await using screen = await render(<Dock state={IDLE} />);
  const working = page.getByText("Working");
  await expect.element(working).toBeVisible();

  for (const phase of ["recording", "transcribing", "post-processing"] as const) {
    await screen.rerender(<Dock state={speech({ phase })} />);
    await expect.element(working).not.toBeVisible();
    expect(screen.container.querySelector(`[data-dock-speech="${phase}"]`)).not.toBeNull();
  }

  await screen.rerender(<Dock state={IDLE} />);
  await expect.element(working).toBeVisible();
});

it("a failed transcript says why in the pill and can be dismissed", async () => {
  await using screen = await render(
    <Dock working={false} state={speech({ phase: "error", error: "The microphone is in use" })} />,
  );
  await expect
    .element(screen.getByRole("status", { name: "The microphone is in use" }))
    .toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: /dismiss|cancel/i }));
  expect(actions.onCancel).toHaveBeenCalled();
});

it("one frame holds the working state, its details and the way back to the end", async () => {
  const onScroll = vi.fn();
  const activity = {
    ...WORKING,
    runId: RunId.make("run-1"),
    changes: {
      rootFiles: [],
      repositories: [],
      totals: { count: 3, additions: 12, deletions: 4 },
    },
  };
  const dock = (props: Partial<ComponentProps<typeof ThreadStatusDock>>) => (
    <div className="flex h-100 w-150 items-end">
      <div className="w-full">
        <ThreadStatusDock
          environmentId={EnvironmentId.make("local")}
          threadRef={null}
          questionHostRef={() => {}}
          noticeHostRef={() => {}}
          speechHostRef={() => {}}
          hasQuestion={false}
          approvals={[]}
          respondingRequestIds={[]}
          canOperateThread
          onRespondToApproval={async () => {}}
          onOpenThread={() => {}}
          activity={activity}
          scroll={null}
          {...props}
        />
      </div>
    </div>
  );
  await using screen = await render(dock({}));
  const frame = screen.container.querySelector<HTMLElement>('[data-activity="frame"]')!;
  const pill = screen.getByRole("button", { name: "Working" });
  await expect.element(pill).toHaveAttribute("aria-expanded", "false");
  await expect.poll(() => frame.offsetHeight).toBe(32);

  await pill.click();
  await expect.element(screen.getByText("3 files changed")).toBeVisible();
  await expect.poll(() => frame.offsetHeight).toBeGreaterThan(60);
  await userEvent.click(document.body, { position: { x: 5, y: 5 } });
  await expect.poll(() => frame.offsetHeight).toBe(32);

  await screen.rerender(dock({ scroll: { summary: null, onClick: onScroll } }));
  await userEvent.click(screen.getByRole("button", { name: "Scroll to end" }));
  expect(onScroll).toHaveBeenCalledOnce();

  await screen.rerender(dock({ activity: { ...activity, working: false, completed: true } }));
  await expect.element(screen.getByRole("button", { name: /3 files changed/ })).toBeVisible();

  await screen.rerender(dock({ activity: null }));
  await expect.element(frame).not.toBeVisible();
  expect(screen.container.querySelector('[data-activity="frame"]')).toBe(frame);
});

it("the pill names what the agent waits on and opens each subagent and command", async () => {
  const onOpenThread = vi.fn();
  const onStop = vi.fn();
  const subagent = (id: string, title: string) => ({
    id: `item-${id}`,
    type: "subagent",
    subagentId: id,
    childThreadId: `${id}-thread`,
    title,
    prompt: "",
    runId: "run-1",
    status: "running",
    startedAt: DateTime.makeUnsafe("2026-11-09T00:00:00Z"),
  });
  const task = (id: string) => ({ taskId: id, itemId: `item-${id}`, kind: "subagent" });
  const dock = (ids: ReadonlyArray<string>, commands: ReadonlyArray<object> = []) => (
    <div className="flex h-100 w-150 items-end">
      <div className="w-full">
        <ThreadStatusDock
          environmentId={EnvironmentId.make("local")}
          threadRef={null}
          questionHostRef={() => {}}
          noticeHostRef={() => {}}
          speechHostRef={() => {}}
          hasQuestion={false}
          approvals={[]}
          respondingRequestIds={[]}
          canOperateThread
          onRespondToApproval={async () => {}}
          onOpenThread={() => {}}
          activity={{
            ...WORKING,
            working: false,
            background: {
              environmentId: EnvironmentId.make("local"),
              threadId: ThreadId.make("parent"),
              tasks: [...ids.map(task), ...commands] as never,
              turnItems: ids.map((id) => subagent(id, `Council, ${id} round 7`)) as never,
              runIsLive: false,
              stopDisabled: false,
              stopping: false,
              onStop,
              onOpenThread,
            },
          }}
          scroll={null}
        />
      </div>
    </div>
  );
  await using screen = await render(dock(["Opus", "Gemini"]));
  const pill = screen.getByRole("button", { name: /^Waiting on Opus round 7 and Gemini round 7/ });
  await expect.element(pill).toBeVisible();
  await expect
    .element(screen.getByRole("button", { name: "Stop", exact: true }))
    .not.toBeInTheDocument();
  await pill.click();
  await screen.getByRole("button", { name: "Open subagent: Council, Gemini round 7" }).click();
  expect(onOpenThread).toHaveBeenCalledWith("Gemini-thread", "local", "primary");
  await screen.getByRole("button", { name: "Stop", exact: true }).click();
  expect(onStop).toHaveBeenCalledOnce();

  await screen.rerender(dock(["Opus", "Gemini", "Sol"]));
  await expect
    .element(screen.getByRole("button", { name: /^Waiting on 3 subagents/ }))
    .toBeVisible();

  const command = "cd /private/tmp/worktree && make ci";
  await screen.rerender(
    dock([], [{ taskId: "ci", kind: "command", description: command, command, awaited: true }]),
  );
  await expect.element(screen.getByRole("button", { name: /^Waiting on make ci/ })).toBeVisible();
  await expect.element(screen.getByText(command)).toBeVisible();
});

it("a notice takes the pill, with what the agent waits on behind it and its label in place", async () => {
  const onDismiss = vi.fn();
  const branch: ComposerBannerStackItem = {
    id: "branch",
    variant: "info",
    icon: null,
    title: "Branch changed from main",
    dismissLabel: "Dismiss",
    onDismiss,
  };
  function NoticeDock({ items }: { items: ReadonlyArray<ComposerBannerStackItem> }) {
    const [host, setHost] = useState<HTMLDivElement | null>(null);
    return (
      <div className="flex h-100 w-150 items-end">
        <div className="w-full">
          <ThreadStatusDock
            environmentId={EnvironmentId.make("local")}
            threadRef={null}
            questionHostRef={() => {}}
            noticeHostRef={setHost}
            speechHostRef={() => {}}
            hasQuestion={false}
            approvals={[]}
            respondingRequestIds={[]}
            canOperateThread
            onRespondToApproval={async () => {}}
            onOpenThread={() => {}}
            activity={{
              ...WORKING,
              working: false,
              background: {
                environmentId: EnvironmentId.make("local"),
                threadId: ThreadId.make("parent"),
                tasks: [
                  { taskId: "git", kind: "command", command: "git status", awaited: true },
                ] as never,
                turnItems: [],
                runIsLive: false,
                stopDisabled: false,
                stopping: false,
                onStop: () => {},
                onOpenThread: () => {},
              },
            }}
            scroll={null}
          />
          {host ? createPortal(<DockNotices items={items} />, host) : null}
        </div>
      </div>
    );
  }
  const center = (element: Element) => {
    const { left, width } = element.getBoundingClientRect();
    return left + width / 2;
  };
  // Wider than the open pill, or pressing it scrolls the page sideways.
  await page.viewport(800, 600);
  await using screen = await render(<NoticeDock items={[branch]} />);
  const frame = screen.container.querySelector<HTMLElement>('[data-activity="frame"]')!;
  const waiting = screen.getByText("Waiting on git");
  let ghosts = 0;
  const watchGhosts = new MutationObserver(() => {
    if (frame.querySelector("[data-dock-ghost] [data-activity='details']")) ghosts += 1;
  });
  watchGhosts.observe(frame, { childList: true });
  await expect.element(screen.getByText("Branch changed from main")).toBeVisible();
  await expect.element(waiting).not.toBeVisible();
  await expect.poll(() => frame.offsetHeight).toBe(32);
  await screen.getByRole("button", { name: "Show details" }).click();
  await expect.element(waiting).toBeVisible();
  await screen.getByRole("button", { name: "Dismiss" }).click();
  expect(onDismiss).toHaveBeenCalledOnce();

  await screen.rerender(<NoticeDock items={[]} />);
  await expect.element(waiting).toBeVisible();
  await expect.poll(() => frame.offsetHeight).toBe(32);
  const main = screen.getByRole("button", { name: /^Waiting on git/ });
  const closed = center(waiting.element());
  await main.click();
  await expect.element(screen.getByRole("button", { name: "Stop", exact: true })).toBeVisible();
  expect(Math.abs(center(waiting.element()) - closed)).toBeLessThan(1);

  // Closing, what was open fades with the frame instead of leaving it empty.
  await main.click();
  await expect.poll(() => frame.querySelector("[data-dock-ghost]")).toBeNull();
  expect(ghosts).toBeGreaterThan(0);
});

function Shortcuts({ onStop }: { onStop: () => void }) {
  useChatShortcuts({
    enabled: true,
    keybindings: DEFAULT_RESOLVED_KEYBINDINGS.filter(({ command }) => command === "thread.stop"),
    scriptKeybindings: [],
    getShortcutContext: (target) => ({
      // The default binding stops from an editor only when it is the empty composer.
      editableFocus: target instanceof HTMLTextAreaElement,
      composerFocus: target instanceof HTMLTextAreaElement,
      composerEmpty: target instanceof HTMLTextAreaElement && target.value === "",
      terminalFocus: false,
      terminalOpen: false,
      previewFocus: false,
      previewOpen: false,
      isWeb: true,
      isDesktop: false,
      modelPickerOpen: false,
    }),
    threadFindActive: false,
    composerRef: { current: null },
    branchToolbarRef: { current: null },
    closeThreadFind: () => {},
    commands: { "thread.stop": onStop },
    fallback: () => undefined,
  });
  return <textarea aria-label="Composer" />;
}

it("Escape closes what is open in the pill before it stops the agent", async () => {
  const onStop = vi.fn();
  const dock = (approval: boolean) => (
    <div className="flex h-100 w-150 flex-col justify-end">
      <ThreadStatusDock
        environmentId={EnvironmentId.make("local")}
        threadRef={null}
        questionHostRef={() => {}}
        noticeHostRef={() => {}}
        speechHostRef={() => {}}
        hasQuestion={false}
        approvals={
          approval
            ? [
                {
                  requestId: RuntimeRequestId.make("approval-1"),
                  requestKind: "command",
                  createdAt: "2026-12-26T00:00:00Z",
                  responseCapability: "live",
                },
              ]
            : []
        }
        respondingRequestIds={[]}
        canOperateThread
        onRespondToApproval={async () => {}}
        onOpenThread={() => {}}
        activity={{
          ...WORKING,
          onChanges: () => {},
          changes: {
            rootFiles: [],
            repositories: [],
            totals: { count: 3, additions: 12, deletions: 4 },
          },
        }}
        scroll={null}
      />
      <Shortcuts onStop={onStop} />
    </div>
  );
  await using screen = await render(dock(false));
  const pill = screen.getByRole("button", { name: "Working" });
  const composer = screen.getByRole("textbox", { name: "Composer" });

  // From inside the pill, focus goes back to its button.
  await pill.click();
  const row = screen.getByRole("button", { name: /3 files changed/ });
  (row.element() as HTMLElement).focus();
  await expect.element(row).toHaveFocus();
  await userEvent.keyboard("{Escape}");
  await expect.element(pill).toHaveAttribute("aria-expanded", "false");
  await expect.element(pill).toHaveFocus();
  expect(onStop).not.toHaveBeenCalled();
  await userEvent.keyboard("{Escape}");
  expect(onStop).toHaveBeenCalledTimes(1);

  // From the empty composer and the page body, focus stays put.
  for (const focusComposer of [true, false]) {
    onStop.mockClear();
    await pill.click();
    if (focusComposer) (composer.element() as HTMLElement).focus();
    else (document.activeElement as HTMLElement).blur();
    await expect.element(pill).toHaveAttribute("aria-expanded", "true");
    const focused = focusComposer ? composer.element() : document.body;
    expect(document.activeElement).toBe(focused);
    await userEvent.keyboard("{Escape}");
    await expect.element(pill).toHaveAttribute("aria-expanded", "false");
    expect(document.activeElement).toBe(focused);
    expect(onStop).not.toHaveBeenCalled();
    await userEvent.keyboard("{Escape}");
    expect(onStop).toHaveBeenCalledOnce();
  }

  // A menu over the pill or thread find takes the key, so the pill stays open.
  for (const attribute of ['data-slot="menu-popup" data-open', "data-thread-find-bar"]) {
    onStop.mockClear();
    await pill.click();
    document.body.insertAdjacentHTML("beforeend", `<div data-above ${attribute}></div>`);
    await userEvent.keyboard("{Escape}");
    await expect.element(pill).toHaveAttribute("aria-expanded", "true");
    expect(onStop).not.toHaveBeenCalled();
    document.querySelector("[data-above]")!.remove();
    await userEvent.keyboard("{Escape}");
    await expect.element(pill).toHaveAttribute("aria-expanded", "false");
  }

  // An open pill that something else has taken the place of does not spend a press.
  onStop.mockClear();
  await pill.click();
  const face = document.querySelector<HTMLElement>("[data-dock-face]")!;
  face.style.display = "none";
  await userEvent.keyboard("{Escape}");
  expect(onStop).toHaveBeenCalledOnce();
  face.style.display = "";
  await userEvent.keyboard("{Escape}");

  onStop.mockClear();
  await screen.rerender(dock(true));
  const card = screen.getByRole("button", { name: "Command approval", exact: true });
  await expect.element(card).toHaveAttribute("aria-expanded", "true");
  await composer.click();
  await userEvent.keyboard("{Escape}");
  await expect.element(card).toHaveAttribute("aria-expanded", "false");
  expect(onStop).not.toHaveBeenCalled();
  await userEvent.keyboard("{Escape}");
  expect(onStop).toHaveBeenCalledOnce();
});

it("an agent on another machine shows the logo of the provider it runs on there", async () => {
  const startedAt = DateTime.makeUnsafe("2026-11-09T00:00:00Z");
  const environmentId = EnvironmentId.make("mac");
  const providers = Atom.make([{ instanceId: "claude", driver: "claudeAgent" }]);
  const none = Atom.make([]);
  using _providers = vi
    .spyOn(serverEnvironment, "providersValueAtom")
    .mockImplementation((id) => (id === environmentId ? providers : none) as never);
  const agent = {
    key: "remote",
    childThreadId: null,
    childShell: null,
    workflowGroup: null,
    subagent: {
      driver: "remote",
      providerInstanceId: "claude",
      title: "Update the skill",
      prompt: "",
      remoteChild: { environmentId, threadId: "remote-thread", label: "MacBook Pro" },
    },
    status: "completed",
    active: false,
    startedAt,
    completedAt: DateTime.add(startedAt, { seconds: 16 }),
  };
  await using screen = await render(
    <div className="w-150 pt-40">
      <ThreadStatusDock
        environmentId={EnvironmentId.make("local")}
        threadRef={null}
        questionHostRef={() => {}}
        noticeHostRef={() => {}}
        speechHostRef={() => {}}
        hasQuestion={false}
        approvals={[]}
        respondingRequestIds={[]}
        canOperateThread
        onRespondToApproval={async () => {}}
        onOpenThread={() => {}}
        activity={{ ...WORKING, agents: [agent] as never }}
        scroll={null}
      />
    </div>,
  );
  await screen.getByRole("button", { name: "Working" }).click();
  const row = screen.getByRole("button", { name: /^Update the skill/ });
  await expect.element(row).toBeVisible();
  expect(row.element().querySelector('svg[viewBox="0 0 256 257"]')).not.toBeNull();
});
