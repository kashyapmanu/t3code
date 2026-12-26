import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ReactNode } from "react";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import "~/index.css";

import { render } from "../../../test/render";

import { shouldTypeToFocusComposer } from "~/components/chat/composerFocusRedirect";
import { getSyntaxHighlighterPromise } from "~/lib/syntaxHighlighting";

import { formatScratchpad } from "./formatScratchpad";
import ScratchpadPanel from "./ScratchpadPanel";
import { useScratchpadStore } from "./scratchpadStore";

// The pool starts its workers before showing any code, which can outlast a cold CI browser.
// oxlint-disable-next-line t3code/no-mock-soup-in-tests -- worker startup is not under test
vi.mock(import("~/components/DiffWorkerPoolProvider"), () => ({
  DiffWorkerPoolProvider: ({ children }: { children?: ReactNode }) => <>{children}</>,
}));
// oxlint-disable-next-line t3code/no-mock-soup-in-tests -- the test decides when an answer arrives; the engines have their own test
vi.mock(import("./formatScratchpad"), () => ({ formatScratchpad: vi.fn() }));

const threadRef = {
  environmentId: EnvironmentId.make("env"),
  threadId: ThreadId.make("thread"),
};

async function setup() {
  useScratchpadStore.setState({ drafts: {} });
  localStorage.removeItem("t3code:scratchpad:language");
  vi.mocked(formatScratchpad).mockReset();
  await Promise.all(["markdown", "javascript"].map(getSyntaxHighlighterPromise));
}

const pad = (width = 520, onAddToMessage?: (text: string) => void) => (
  <div className="flex flex-col" style={{ width, height: 420 }}>
    <ScratchpadPanel threadRef={threadRef} onAddToMessage={onAddToMessage} />
  </div>
);
const content = () =>
  document
    .querySelector("diffs-container")
    ?.shadowRoot?.querySelector<HTMLElement>('[data-content][contenteditable="true"]');
const draft = () => Object.values(useScratchpadStore.getState().drafts)[0];
const ready = () => vi.waitFor(() => expect(content()?.matches(":focus")).toBe(true));

it("writes, formats, undoes, clears and keeps the text for the next visit", async () => {
  await setup();
  const redirected: string[] = [];
  const redirect = (event: KeyboardEvent) => {
    if (shouldTypeToFocusComposer(event)) redirected.push(event.key);
  };
  window.addEventListener("keydown", redirect, true);
  using _redirect = {
    [Symbol.dispose]: () => window.removeEventListener("keydown", redirect, true),
  };
  using writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  const onAdd = vi.fn();
  {
    await using screen = await render(pad(520, onAdd));
    await ready();
    const typed = "const a = [1,2]";
    await userEvent.keyboard("const a = [[1,2]");
    await vi.waitFor(() => expect(draft()?.text).toBe(typed));
    await expect
      .element(screen.getByRole("combobox", { name: "Language: Auto: JavaScript" }))
      .toBeInTheDocument();
    // Changing the colors must cost neither the focus nor the typing.
    await ready();

    await screen.getByRole("button", { name: "Copy contents" }).click();
    expect(writeText).toHaveBeenCalledWith(typed);
    await expect.element(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
    await screen.getByRole("button", { name: "Add to message" }).click();
    expect(onAdd).toHaveBeenCalledWith("```javascript\nconst a = [1,2]\n```");

    const formatted = "const a = [1, 2];\n";
    vi.mocked(formatScratchpad).mockResolvedValue({ ok: true, text: formatted });
    await userEvent.click(content()!);
    await userEvent.keyboard("{ControlOrMeta>}s{/ControlOrMeta}");
    await vi.waitFor(() => expect(draft()?.text).toBe(formatted));
    expect(formatScratchpad).toHaveBeenCalledWith(typed, "javascript");
    await userEvent.keyboard("{ControlOrMeta>}z{/ControlOrMeta}");
    await vi.waitFor(() => expect(draft()?.text).toBe(typed));

    // The history outlives the change of language: undo goes on into what was typed before it.
    await screen.getByRole("button", { name: "Clear" }).click();
    await vi.waitFor(() => expect(draft()?.text).toBe(""));
    await userEvent.keyboard("{ControlOrMeta>}z{/ControlOrMeta}");
    await vi.waitFor(() => expect(draft()?.text).toBe(typed));
    expect(redirected).toEqual([]);
  }
  await using _again = await render(pad());
  await vi.waitFor(() => expect(content()?.textContent).toContain("const a = [1,2]"));
});

it("drops a formatted answer once the text has changed", async () => {
  await setup();
  const answer = Promise.withResolvers<{ ok: true; text: string }>();
  vi.mocked(formatScratchpad).mockReturnValue(answer.promise);
  await using screen = await render(pad());
  await ready();
  await userEvent.keyboard("# one");
  await screen.getByRole("button", { name: /^Format \(/ }).click();
  await expect.element(screen.getByRole("button", { name: "Formatting…" })).toBeInTheDocument();
  await userEvent.click(content()!);
  await userEvent.keyboard("{End} two");
  answer.resolve({ ok: true, text: "# ONE\n" });
  await expect.element(screen.getByRole("button", { name: /^Format \(/ })).toBeInTheDocument();
  expect(draft()?.text).toBe("# one two");
});

it("starts a new scratchpad in the language picked last, until Auto is picked", async () => {
  await setup();
  const picker = (name: string) =>
    page.getByRole("combobox", { name: `Language: ${name}`, exact: true });
  const pick = async (from: string, to: string) => {
    await picker(from).click();
    await page.getByRole("option", { name: to, exact: true }).click();
    await expect.element(picker(to === "Auto" ? "Auto: Markdown" : to)).toBeInTheDocument();
  };
  const closeTab = () => useScratchpadStore.setState({ drafts: {} });
  {
    await using _screen = await render(pad());
    await ready();
    await pick("Auto: Markdown", "JavaScript");
  }
  closeTab();
  {
    await using _screen = await render(pad());
    await expect.element(picker("JavaScript")).toBeInTheDocument();
    await ready();
    await userEvent.keyboard("x");
    await vi.waitFor(() => expect(draft()).toEqual({ text: "x", language: "javascript" }));
  }
  closeTab();
  {
    await using _screen = await render(pad());
    await pick("JavaScript", "Auto");
  }
  closeTab();
  await using _screen = await render(pad());
  await expect.element(picker("Auto: Markdown")).toBeInTheDocument();
});
