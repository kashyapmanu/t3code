import { expect, it } from "vite-plus/test";

import { formatScratchpad } from "./formatScratchpad";
import type { ScratchpadLanguageId } from "./scratchpadLanguages";

const samples: ReadonlyArray<readonly [ScratchpadLanguageId, string, string]> = [
  ["javascript", "const a={b:1}", "const a = { b: 1 };\n"],
  ["tsx", "const a:A=<b   c='1'/>", 'const a: A = <b c="1" />;\n'],
  ["json", '{"a":[1,2]}', '{ "a": [1, 2] }\n'],
  ["jsonc", '{\n"a":1 // x\n}', '{\n  "a": 1 // x\n}\n'],
  ["scss", "a{b{color:red}}", "a {\n  b {\n    color: red;\n  }\n}\n"],
  [
    "html",
    "<div><p>a</p><style>a{b:c}</style></div>",
    "<div>\n  <p>a</p>\n  <style>\n    a {\n      b: c;\n    }\n  </style>\n</div>\n",
  ],
  [
    "vue",
    '<script lang="ts">\nlet a:A=1\n</script>',
    '<script lang="ts">\nlet a: A = 1;\n</script>\n',
  ],
  [
    "markdown",
    "---\na:   1\n---\n* a\n* b\n\n```ts\nlet a:A=1\n```\n\n```python\nx=1\n```",
    "---\na: 1\n---\n\n- a\n- b\n\n```ts\nlet a: A = 1;\n```\n\n```python\nx=1\n```\n",
  ],
  ["mdx", "export const a=1\n\n* b", "export const a = 1;\n\n- b\n"],
  ["yaml", "a:   1\nb:  [1,2]", "a: 1\nb: [1, 2]\n"],
  ["graphql", "type A{b:C}", "type A {\n  b: C\n}\n"],
  ["php", "<?php\n$a=[1,2];", "<?php\n$a = [1, 2];\n"],
  ["xml", "<a><b>x  y</b><c/></a>", "<a>\n  <b>x  y</b>\n  <c />\n</a>\n"],
  ["python", "def f( a ):\n   return {'a':1}", 'def f(a):\n    return {"a": 1}\n'],
  ["go", "package a\nfunc b(){\nc:=1}", "package a\n\nfunc b() {\n\tc := 1\n}\n"],
  ["shellscript", "if true;then\necho   a\nfi", "if true; then\n  echo a\nfi\n"],
  [
    "c",
    '#include "z.h"\n#include "a.h"\nint a(){return   0;}',
    '#include "z.h"\n#include "a.h"\nint a() { return 0; }\n',
  ],
  ["java", "class A{int b;}", "class A {\n    int b;\n}\n"],
  ["csharp", "class A{int b;}", "class A\n{\n    int b;\n}\n"],
  ["objective-c", "@interface A:B\n@end", "@interface A : B\n@end\n"],
  ["proto", "message A{string b=1;}", "message A {\n  string b = 1;\n}\n"],
  ["toml", "b=1\na  = [1,2,]", "b = 1\na = [1, 2]\n"],
  ["lua", "if a then b('c') end", 'if a then\n  b("c")\nend\n'],
  ["sql", "select a->>'b' from c", "select\n  a ->> 'b'\nfrom\n  c\n"],
  ["sql", "select [a b] from #t where c=@d", "select\n  [a b]\nfrom\n  #t\nwhere\n  c = @d\n"],
  ["sql", "select `a` from b # x from y", "select\n  `a`\nfrom\n  b # x from y\n"],
];

it("formats each language without changing what the text means", async () => {
  for (const [language, input, text] of samples) {
    expect(await formatScratchpad(input, language), language).toEqual({ ok: true, text });
  }
});

it("reports a syntax error on one line, with its line number where the engine knows it", async () => {
  const failures: ReadonlyArray<readonly [ScratchpadLanguageId, string, string, number?]> = [
    ["typescript", "let a\nlet b: = 1", "Type expected.", 2],
    ["css", "a{\n b:c;\n}}", "Unexpected }", 3],
    ["php", "<?php\n$a = ;", "syntax error, unexpected ';'", 2],
    ["xml", "<a>\n<b></c></a>", "unexpected close tag.", 2],
    ["python", "é=1\nif x\n  y", "Expected `:`, found newline", 2],
    ["go", "package a\nfunc b({\n}", "expected ')', found '{'", 2],
    ["shellscript", "echo\nif true; then\n", "`then` must be followed by a statement list", 2],
    ["lua", "a=1\nif x the", "unexpected token `the`, expected `then` after condition", 2],
    ["sql", "select\n (1", "Parse error at token: «EOF»", 2],
    ["toml", "a=1\nb = = 2", "Could not format this text. Check it for syntax errors."],
  ];
  for (const [language, input, message, line] of failures) {
    expect(await formatScratchpad(input, language), language).toEqual({
      ok: false,
      message,
      ...(line === undefined ? {} : { line }),
    });
  }
});
