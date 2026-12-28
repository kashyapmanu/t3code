import { describe, expect, it } from "vite-plus/test";

import {
  stepLeft,
  stepRight,
  typeBackspace,
  typeCharacter,
  typeEnter,
  typeTab,
  type TypingEdit,
} from "./javaTyping";

/** `|` marks the caret. Null means the editor's own behaviour. */
const press = (marked: string, key: (text: string, caret: number) => TypingEdit | null) => {
  const caret = marked.indexOf("|");
  const text = marked.replace("|", "");
  const edit = key(text, caret);
  if (edit === null) return null;
  const next = text.slice(0, edit.start) + edit.text + text.slice(edit.end);
  return `${next.slice(0, edit.caret)}|${next.slice(edit.caret)}`;
};
const type = (marked: string, char: string) =>
  press(marked, (text, caret) => typeCharacter(text, caret, char));

describe("typing Java", () => {
  it.each([
    ["foo|", "(", "foo(|)"],
    ["foo(|)", "[", "foo([|])"],
    ["foo(|)", '"', 'foo("|")'],
    ["char c = |;", "'", "char c = '|';"],
    // Before other code, only the bracket itself.
    ["|foo", "(", null],
    ["foo|)", "(", null],
    // Text, comments and apostrophes are not code.
    ['"a |"', "(", null],
    ["// don|", "'", null],
    ["/* | */", "{", null],
    ['""|', '"', null],
    ['"""\n|\n"""', "(", null],
  ])("%s then %s", (before, char, after) => expect(type(before, char)).toBe(after));

  it.each([
    ["foo(|)", ")", "foo()|"],
    ['"abc|"', '"', '"abc"|'],
    // The code still needs this one.
    ["foo(bar(x|)", ")", null],
    ['"abc\\|"', '"', null],
    // A bracket in quotes does not count.
    ["foo('(', x|)", ")", "foo('(', x)|"],
  ])("closes %s with %s", (before, char, after) => expect(type(before, char)).toBe(after));

  it("lines up a closing brace with the line that opened it", () => {
    expect(type("    if (a) {\n        b();\n        |", "}")).toBe(
      "    if (a) {\n        b();\n    }|",
    );
  });

  it.each([
    ["    if (a) {|}", "    if (a) {\n        |\n    }"],
    ["    if (a) {|\n    }", "    if (a) {\n        |\n    }"],
    ["\tif (a) {|}", "\tif (a) {\n\t\t|\n\t}"],
    ["if (a) {|}\r\n", "if (a) {\r\n    |\r\n}\r\n"],
    ["    // {|", null],
    ["    a();|", null],
  ])("Enter in %j", (before, after) => expect(press(before, typeEnter)).toBe(after));

  it.each([
    ["foo(|)", "foo|"],
    ['foo("|")', "foo(|)"],
    ["foo((|)", null],
    ['"\\"|"', null],
    ["        |a", "    |a"],
    ["      |a", "    |a"],
    ["    a |", null],
  ])("Backspace in %j", (before, after) => expect(press(before, typeBackspace)).toBe(after));

  it("moves by whole steps in the indentation", () => {
    expect(press("  |a", typeTab)).toBe("    |a");
    expect(press("a|", typeTab)).toBe("a   |");
    expect(press("\t|a", typeTab)).toBeNull();
    const text = "x\n        a";
    expect([stepLeft(text, 10), stepLeft(text, 8), stepLeft(text, 2)]).toEqual([6, 6, null]);
    expect([stepRight(text, 2), stepRight(text, 7), stepRight(text, 10)]).toEqual([6, 10, null]);
  });
});
