import { expect, it } from "vite-plus/test";

import { caretAfterFormat, changedLines, messageText } from "./scratchpadText";

it.each([
  ["", "a\n"],
  ["a\n", ""],
  ["\na", "\n\na"],
  ["a\nb\nc", "a\nB\nc"],
  ["a\na\na", "a\na"],
  ["a\na", "a\na\na\n"],
  ["x  ", "x"],
  ["one\ntwo\n", "zero\none\ntwo\n"],
])("replacing the changed lines of %j gives %j", (before, after) => {
  const { start, end, text } = changedLines(before, after);
  expect(before.slice(0, start) + text + before.slice(end)).toBe(after);
});

it("keeps the caret by the word it was at", () => {
  const before = "const a=[1,2]\nconst b=3";
  const after = "const a = [1, 2];\nconst b = 3;\n";
  const at = (marker: number) => after.slice(0, caretAfterFormat(before, marker, after));
  expect(at(0)).toBe("");
  expect(at("const a".length)).toBe("const a");
  expect(at("const a=[".length)).toBe("const a = [");
  expect(at("const a=[1,2]".length)).toBe("const a = [1, 2];");
  expect(at(before.length)).toBe("const a = [1, 2];\nconst b = 3;");
});

it("fences code for a message with a fence its own backticks cannot close", () => {
  expect(messageText("# Hi\n```js\n```", "markdown")).toBe("# Hi\n```js\n```");
  expect(messageText("a = `````\n", "python")).toBe("``````python\na = `````\n``````");
});
