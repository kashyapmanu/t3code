import { describe, expect, it } from "vite-plus/test";

import { detectScratchpadLanguage } from "./detectScratchpadLanguage";

describe("detectScratchpadLanguage", () => {
  it.each([
    ["shellscript", "#!/usr/bin/env bash\nset -e\n"],
    ["python", "#!/usr/bin/env python3\nx = 1\n"],
    ["json", '{"a": [1, 2]}'],
    ["json", '{\n  "a": 1,\n  "b'],
    ["jsonc", '{\n  // why\n  "a": 1,\n}'],
    ["javascript", "const total = items.reduce((a, b) => a + b, 0);"],
    ["typescript", "interface User {\n  name: string;\n}\n"],
    ["typescript", "export const add = (a: number, b: number): number => a + b;"],
    ["tsx", "export function A({ n }: { n: number }) {\n  return <div className='x'>{n}</div>;\n}"],
    ["python", "def main(argv):\n    for a in argv:\n        print(a)\n"],
    ["go", 'package main\n\nfunc main() {\n\tfmt.Println("hi")\n}\n'],
    ["rust", 'fn main() {\n    let mut x = 1;\n    println!("{x}");\n}\n'],
    ["java", "public class Main {\n  public static void main(String[] args) {}\n}"],
    ["cpp", "#include <vector>\n\nint main() {\n  std::vector<int> v;\n}"],
    ["c", '#include <stdio.h>\n\nint main(void) {\n  printf("hi");\n}'],
    ["sql", "select id, name\nfrom users\nwhere id = 1;"],
    ["css", ".card {\n  color: red;\n  margin: 0;\n}"],
    ["scss", "$gap: 4px;\n.card {\n  &:hover { margin: $gap; }\n}"],
    ["html", "<div class='x'>\n  <p>Hello</p>\n</div>"],
    ["xml", '<?xml version="1.0"?>\n<a/>'],
    ["yaml", "name: ci\non:\n  push:\n    branches: [main]\n"],
    ["toml", '[package]\nname = "x"\nversion = "1.0"\n'],
    ["diff", "diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n-a\n+b\n"],
    ["docker", "FROM node:24\nWORKDIR /app\nRUN npm ci\n"],
    ["shellscript", "git clone https://example.com/x.git\ncd x\nnpm install\n"],
    ["markdown", "# Plan\n\n- one\n- two\n"],
    ["markdown", "Use this:\n\n```ts\nconst a: number = 1;\nexport default a;\n```\n"],
    [
      "markdown",
      "Please select the rows from the table and update the summary, then let me know if the class is full.",
    ],
    [
      "markdown",
      "Import the new files and export the old ones. For every one of them, write a note.",
    ],
  ] as const)("recognizes %s", (language, text) => {
    expect(detectScratchpadLanguage(text)).toBe(language);
  });

  it("does not guess from a few words, so typing does not flip the colors", () => {
    for (const text of ["", "  \n", "con", "hello there", "x = ", "123", "import"]) {
      expect(detectScratchpadLanguage(text)).toBeNull();
    }
  });

  it("answers for text far larger than it reads", () => {
    expect(detectScratchpadLanguage("const a = () => 1;\n".repeat(100_000))).toBe("javascript");
    expect(detectScratchpadLanguage(`{"a": "${"x".repeat(1_000_000)}"}`)).toBe("json");
    expect(detectScratchpadLanguage("a ".repeat(500_000))).toBe("markdown");
    expect(detectScratchpadLanguage(" ".repeat(1_000_000))).toBeNull();
  });
});
