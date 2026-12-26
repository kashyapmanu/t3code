import { expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { readAloudController } from "../../speech/readAloud";
import { ReadAloudShortcut } from "./ReadAloudShortcut";

const press = () => userEvent.keyboard("{ControlOrMeta>}{Alt>}r{/Alt}{/ControlOrMeta}");

it("reads the reply in view, then pauses and resumes it", async () => {
  const read = vi.fn();
  const reply = (name: string, top: number) => (
    <button
      type="button"
      data-read-aloud-button
      onClick={() => read(name)}
      style={{ position: "absolute", top }}
    >
      {name}
    </button>
  );
  await using _screen = await render(
    <>
      <ReadAloudShortcut />
      <div
        data-testid="chat"
        data-thread-find-key="a"
        style={{ position: "relative", height: 200, overflow: "auto" }}
      >
        {reply("last", 900)}
        {reply("first", 20)}
        {reply("second", 120)}
      </div>
      <div data-side-chat-pane>
        <button type="button" data-read-aloud-button onClick={() => read("side")}>
          side
        </button>
      </div>
    </>,
  );
  await press();
  expect(read.mock.calls).toEqual([["second"]]);

  // Inside a long reply, whose button is still below.
  document.querySelector("[data-testid=chat]")!.scrollTop = 300;
  await press();
  expect(read).toHaveBeenLastCalledWith("last");

  using pause = vi.spyOn(readAloudController, "pause").mockImplementation(() => {});
  using resume = vi.spyOn(readAloudController, "resume").mockResolvedValue();
  using snapshot = vi.spyOn(readAloudController, "getSnapshot");
  snapshot.mockReturnValue({ id: "a", status: "playing" });
  await press();
  expect(pause).toHaveBeenCalledOnce();
  snapshot.mockReturnValue({ id: "a", status: "paused" });
  await press();
  expect(resume).toHaveBeenCalledOnce();
  expect(read).toHaveBeenCalledTimes(2);
});
