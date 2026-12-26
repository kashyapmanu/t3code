import type { ScratchpadLanguageId } from "./scratchpadLanguages";

/** Reading more would not change the answer, and this runs while the user types. */
const SAMPLE_LENGTH = 6_000;
const MIN_SCORE = 3;

const SHEBANGS: ReadonlyArray<readonly [RegExp, ScratchpadLanguageId]> = [
  [/\b(?:ba|z|k|da|fi)?sh\b/, "shellscript"],
  [/\bpython[\d.]*\b/, "python"],
  [/\b(?:deno|bun|tsx|ts-node)\b/, "typescript"],
  [/\bnode\b/, "javascript"],
  [/\bruby\b/, "ruby"],
  [/\bphp\b/, "php"],
  [/\bpwsh\b/, "powershell"],
  [/\bRscript\b/, "r"],
  [/\blua\b/, "lua"],
  [/\belixir\b/, "elixir"],
];

type Clue = readonly [weight: number, pattern: RegExp];

const MARKDOWN: ReadonlyArray<Clue> = [
  [3, /^#{1,6} \S.*$/m],
  [4, /^(?:```|~~~)/m],
  [3, /^ {0,3}[-*+] \[[ xX]\] /m],
  [2, /^ {0,3}(?:[-*+]|\d+\.) \S.*(?:\n {0,3}(?:[-*+]|\d+\.) \S.*)+/m],
  [3, /\[[^\]\n]+\]\((?:https?:|\.|\/|#)[^)\n]*\)/],
  [2, /\*\*[^*\n]+\*\*/],
  [2, /^> \S/m],
  [3, /^\|.+\|\n\|[ :|-]+\|$/m],
];

const SCRIPT: ReadonlyArray<Clue> = [
  [3, /^\s*(?:export\s+)?(?:const|let|var)\s+(?:\w+|[[{][^=\n]*[\]}])\s*(?::[^=\n]+)?=/m],
  [3, /^\s*(?:export\s+(?:default\s+)?)?(?:async\s+)?function\s*\*?\s*\w*\s*[(<]/m],
  [3, /^\s*import\s+(?:[\w*{][^;\n]*\sfrom\s+)?["'][^"'\n]+["']/m],
  [3, /^\s*import\s*\{[^}]*\}\s*from\s*["']/m],
  [3, /^\s*export\s+(?:default|const|class|type|interface|\{)/m],
  [2, /=>\s*[{(\w[]/],
  [3, /\bconsole\.(?:log|error|warn)\(/],
  [2, /\b(?:await|new)\s+\w+[\w.]*\(/],
  [2, /[!=]==/],
  [4, /^\s*(?:export\s+)?(?:interface\s+\w+[^{\n]*\{|type\s+\w+(?:<[^=\n]*>)?\s*=)/m],
  [3, /\b(?:document|window|module\.exports|process\.env|require\(["'])/],
];

/** Any of these in a script means it is TypeScript. */
const TYPES =
  /^\s*(?:export\s+)?(?:interface\s+\w+[^{\n]*\{|type\s+\w+(?:<[^=\n]*>)?\s*=|(?:declare|enum|namespace|abstract)\s+\w+)|\b(?:const|let|var)\s+\w+\s*:\s*[\w{[(]|[(,{;]\s*(?:readonly\s+)?\w+\??\s*:\s*(?:string|number|boolean|unknown|any|void|[A-Z]\w*(?:<|\[|\s*[,)=|]))|\)\s*:\s*[\w<>[\]| ]+\s*(?:=>|\{)|\bimport\s+type\b|\bas\s+(?:const|string|number|unknown|any)\b|\bsatisfies\s+\w/m;

/** An element in expression position, so a comparison or a type argument is not one. */
const JSX_ELEMENT =
  /(?:^|[(=?:,&{]|=>|\breturn)\s*<(?:>|[A-Za-z][\w.]*(?:\s+[\w-]+=["'{]|\s*\/?>))/m;

const CLUES: Partial<Record<ScratchpadLanguageId, ReadonlyArray<Clue>>> = {
  markdown: MARKDOWN,
  javascript: SCRIPT,
  python: [
    [4, /^\s*(?:async\s+)?def\s+\w+\s*\(.*\)\s*(?:->\s*[^:\n]+)?:/m],
    [3, /^\s*class\s+\w+(?:\([^)\n]*\))?:\s*$/m],
    [3, /^from\s+[\w.]+\s+import\s+/m],
    [3, /^import\s+[\w.]+(?:\s+as\s+\w+)?(?:\s*,\s*[\w.]+)*\s*$/m],
    [2, /^\s*(?:if|elif|for|while|with|try|except|else)\b[^{;\n]*:\s*(?:#.*)?$/m],
    [2, /^\s*print\(/m],
    [2, /\bself\.\w+/],
  ],
  rust: [
    [
      4,
      /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?fn\s+\w+\s*(?:<[^>\n]*>)?\([^)]*\)\s*(?:->[^{\n]+)?\s*(?:\{|where|$)/m,
    ],
    [3, /\blet\s+mut\s+\w+/],
    [3, /^\s*(?:pub\s+)?use\s+(?:std|crate|super|\w+)::/m],
    [3, /^\s*impl(?:<[^>\n]*>)?\s+[\w:<>]+/m],
    [3, /\b(?:println|vec|format|panic)!\s*[[(]/],
    [3, /^\s*#\[\w+/m],
    [2, /&(?:mut\s+|'\w+\s+)\w/],
  ],
  go: [
    [5, /^package\s+\w+\s*$/m],
    [4, /^func\s+(?:\([^)\n]*\)\s*)?\w+\s*(?:\[[^\]\n]*\])?\([^)\n]*\)[^{\n]*\{/m],
    [2, /\b\w+\s*:=\s*\S/],
    [2, /^type\s+\w+\s+(?:struct|interface)\s*\{/m],
    [2, /\bfmt\.\w+\(/],
  ],
  java: [
    [
      4,
      /^\s*(?:public|private|protected)\s+(?:static\s+|final\s+|abstract\s+)*(?:class|interface|enum|record)\s+\w+/m,
    ],
    [4, /\bpublic\s+static\s+void\s+main\s*\(\s*String/],
    [4, /^import\s+(?:static\s+)?(?:java|javax|org|com)\.[\w.*]+;/m],
    [3, /\bSystem\.out\.print/],
    [
      3,
      /^\s*(?:public|private|protected)\s+(?:static\s+|final\s+)*[\w<>[\], ]+\s+\w+\s*(?:\([^)\n]*\)\s*(?:throws\s+\w+\s*)?\{|[=;])/m,
    ],
  ],
  csharp: [
    [4, /^\s*using\s+(?:System|Microsoft)[\w.]*;/m],
    [4, /^\s*namespace\s+[\w.]+\s*[;{]?\s*$/m],
    [4, /\bConsole\.(?:Write|Read)/],
    [3, /\{\s*get;\s*(?:(?:private|init|protected)?\s*(?:set|init)?;)?\s*\}/],
  ],
  cpp: [
    [
      4,
      /^\s*#include\s*<(?:iostream|vector|string|memory|map|algorithm|utility|functional|optional)>/m,
    ],
    [4, /\bstd::\w+/],
    [4, /^\s*template\s*</m],
    [3, /^\s*using\s+namespace\s+\w+;/m],
    [2, /^\s*(?:public|private|protected):\s*$/m],
  ],
  c: [
    [4, /^\s*#include\s*[<"][\w/.]+\.h[>"]/m],
    [3, /^\s*#(?:define|ifndef|ifdef)\s+\w+/m],
    [3, /^\s*(?:int|void)\s+main\s*\(/m],
    [2, /\b(?:printf|malloc|sizeof|free)\s*\(/],
    [3, /^\s*typedef\s+(?:struct|enum|union)\b/m],
  ],
  "objective-c": [
    [5, /^\s*@(?:interface|implementation|protocol)\s+\w+/m],
    [4, /^\s*#import\s*[<"]/m],
    [3, /@"[^"\n]*"/],
  ],
  swift: [
    [4, /^import\s+(?:SwiftUI|UIKit|Foundation|AppKit|Combine)\s*$/m],
    [
      4,
      /^\s*(?:(?:public|private|static|override|mutating)\s+)*func\s+\w+\s*(?:<[^>\n]*>)?\([^)\n]*\)\s*(?:async\s*)?(?:throws\s*)?(?:->\s*[^{\n]+)?\{/m,
    ],
    [3, /\b(?:guard|if)\s+let\s+\w+/],
    [3, /^\s*(?:@\w+\s+)+(?:private\s+)?(?:var|struct|class)\b/m],
    [2, /^\s*(?:let|var)\s+\w+\s*:\s*\[?[A-Z]\w*/m],
  ],
  kotlin: [
    [4, /^\s*(?:(?:private|override|suspend|internal|public)\s+)*fun\s+(?:[\w<>.]+\.)?\w+\s*\(/m],
    [3, /^\s*(?:data|sealed)\s+class\s+\w+/m],
    [2, /^\s*val\s+\w+(?:\s*:\s*[\w<>?]+)?\s*=/m],
  ],
  scala: [
    [4, /^\s*(?:case\s+)?(?:class|object|trait)\s+\w+.*\bextends\b/m],
    [4, /^\s*def\s+\w+\s*(?:\[[^\]\n]*\])?(?:\([^)\n]*\))*\s*(?::\s*[\w[\], ]+)?\s*=/m],
    [3, /^\s*case\s+class\s+\w+/m],
    [2, /^\s*val\s+\w+(?:\s*:\s*[\w[\]]+)?\s*=/m],
  ],
  dart: [
    [5, /^import\s+["'](?:package|dart):/m],
    [3, /\bWidget\s+build\(/],
    [2, /^\s*(?:final|late)\s+\w+[?]?\s+\w+\s*[=;]/m],
  ],
  ruby: [
    [4, /^\s*def\s+[\w.?!]+(?:\([^)\n]*\))?\s*\n[\s\S]*?^\s*end\b/m],
    [3, /\bdo\s*\|[^|\n]+\|/],
    [3, /^\s*(?:require|require_relative)\s+["']/m],
    [2, /^\s*(?:attr_(?:reader|accessor)|puts)\s+\S/m],
  ],
  elixir: [
    [5, /^\s*defmodule\s+[\w.]+\s+do/m],
    [3, /^\s*defp?\s+\w+.*\bdo\b/m],
    [2, /\|>\s*\w/],
  ],
  haskell: [
    [4, /^\w+\s*::\s*[^=\n]+(?:->|IO)\s*/m],
    [4, /^module\s+[\w.]+.*\bwhere\b/m],
    [3, /^import\s+(?:qualified\s+)?[A-Z][\w.]+(?:\s*\(|\s+as\b)/m],
  ],
  lua: [
    [4, /^\s*local\s+(?:function\s+)?\w+\s*[=(,]/m],
    [3, /^\s*(?:if|elseif)\b.*\bthen\s*$/m],
    [3, /^\s*function\s+[\w.:]+\([^)\n]*\)\s*\n[\s\S]*?^\s*end\b/m],
  ],
  zig: [
    [5, /@import\("/],
    [3, /^\s*(?:pub\s+)?fn\s+\w+\([^)\n]*\)\s*[!\w]+\s*\{/m],
  ],
  r: [
    [4, /^\s*[\w.]+\s*<-\s*(?:function\s*\(|\S)/m],
    [3, /^\s*library\(\w+\)/m],
    [2, /%>%/],
  ],
  powershell: [
    [4, /\b(?:Get|Set|New|Write|Remove|Invoke|Import|Start|Stop)-[A-Z]\w+/],
    [3, /^\s*\$\w+\s*=\s*\S/m],
    [2, /^\s*param\s*\(/im],
  ],
  shellscript: [
    [
      3,
      /^\s*(?:sudo|apt|brew|npm|pnpm|yarn|npx|git|docker|curl|cd|mkdir|chmod|echo|export|source|ssh)\s+(?:[-\w./"'$@:=~]+)(?:\s+-{1,2}\w|\s+[./~$"']|\s*$|\s+(?:install|run|add|build)\b)/m,
    ],
    [3, /^\s*if\s+\[\[?\s.*\]\]?\s*;?\s*(?:then)?\s*$/m],
    [2, /\$\{?\w+\}?.*\|\s*\w+/],
    [3, /^\s*(?:for\s+\w+\s+in\b.*;\s*do|done|fi|esac)\s*$/m],
    [2, /^\s*\w+=(?:\$\(|"\$)/m],
  ],
  sql: [
    [4, /^\s*select\b[\s\S]+?\bfrom\s+[\w."`[]+/im],
    [
      4,
      /^\s*(?:insert\s+into|create\s+(?:or\s+replace\s+)?(?:table|view|index|unique|function)|alter\s+table|delete\s+from|drop\s+table)\s+\w/im,
    ],
    [4, /^\s*update\s+[\w."`]+\s+set\s+\w+\s*=/im],
    [4, /^\s*with\s+\w+\s+as\s*\(/im],
  ],
  graphql: [
    [4, /^\s*(?:query|mutation|subscription|fragment)\s+\w+[^{\n]*\{/m],
    [
      5,
      /^\s*(?:type|input|interface)\s+\w+[^{=\n]*\{\s*\n\s*\w+(?:\([^)\n]*\))?\s*:\s*\[?(?:(?:String|Int|Float|Boolean|ID)\b|\w+!)/m,
    ],
  ],
  proto: [
    [5, /^\s*syntax\s*=\s*"proto\d"/m],
    [3, /^\s*message\s+\w+\s*\{/m],
    [3, /^\s*(?:repeated\s+|optional\s+)?\w+\s+\w+\s*=\s*\d+;/m],
  ],
  docker: [
    [4, /^FROM\s+[\w./:-]+(?:\s+AS\s+\w+)?\s*$/im],
    [3, /^(?:RUN|COPY|WORKDIR|ENTRYPOINT|CMD|EXPOSE|ENV)\s+\S/m],
  ],
  toml: [
    [3, /^\s*\[\[?[\w."-]+\]\]?\s*(?:#.*)?$/m],
    [2, /^[\w-]+\s*=\s*(?:"[^"\n]*"|\d[\d._-]*|true|false|\[)/m],
  ],
  yaml: [
    [3, /^---\s*$/m],
    [2, /^[\w-]+:\s*\n\s+(?:- )?[\w-]+:?/m],
    [2, /^[\w.-]+: *[^\s{].*\n(?:[\w.-]+:.*(?:\n|$))/m],
    [1, /^\s*- [\w-]+: \S/m],
  ],
  scss: [
    [4, /^\s*@(?:mixin|include|use|extend)\s+\S/m],
    [3, /^\s*\$[\w-]+\s*:\s*[^;\n]+;/m],
    [2, /^\s*&[:.\s-][^{\n]*\{/m],
  ],
  less: [
    [
      4,
      /^\s*@(?!media|import|charset|keyframes|supports|font-face|layer|container)[\w-]+\s*:\s*[^;\n]+;/m,
    ],
    [2, /^\s*\.[\w-]+\(\)\s*;/m],
  ],
  css: [
    [3, /^\s*(?:[.#:*]?[\w-]+[^;{}\n]*)\{\s*(?:\n\s*)?[\w-]+\s*:\s*[^;{}\n]+;/m],
    [3, /^\s*@(?:media|keyframes|font-face|supports|layer|import|container)\b/m],
    [2, /^\s*--[\w-]+\s*:\s*[^;\n]+;/m],
  ],
};

const COMPILED = Object.entries(CLUES) as ReadonlyArray<
  readonly [ScratchpadLanguageId, ReadonlyArray<Clue>]
>;

const scoreOf = (sample: string, clues: ReadonlyArray<Clue>) =>
  clues.reduce((score, [weight, pattern]) => (pattern.test(sample) ? score + weight : score), 0);

function parsesAsJson(text: string) {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

function detectJson(text: string, sample: string): ScratchpadLanguageId | null {
  if (!/^[[{]/.test(sample)) return null;
  if (text.length <= SAMPLE_LENGTH && parsesAsJson(text)) return "json";
  // Half typed, or cut off by the sample: the opening still tells.
  if (!/^(?:\[\s*)*\{\s*(?:\/\/.*\s*|\/\*[\s\S]*?\*\/\s*)*"[^"\n]*"\s*:/.test(sample)) return null;
  return /^\s*\/[/*]/m.test(sample) ? "jsonc" : "json";
}

function detectMarkup(sample: string): ScratchpadLanguageId | null {
  if (/^<\?php\b/.test(sample)) return "php";
  if (/^<\?xml\b/i.test(sample)) return "xml";
  if (/^<!doctype html\b|^<html\b/i.test(sample)) return "html";
  if (!/^<(?:[A-Za-z][\w:-]*[\s/>]|!--)/.test(sample)) return null;
  if (/^<template\b/.test(sample) || /<script\s+setup\b/.test(sample)) return "vue";
  if (/\{[#@/](?:if|each|await|snippet|render)\b|\$(?:state|props|derived)\(/.test(sample)) {
    return "svelte";
  }
  if (/^<svg\b/.test(sample)) return "xml";
  if (/\s(?:className|on[A-Z]\w+)=|=\{/.test(sample)) return "jsx";
  return /^<(?:!--|(?:a|article|body|button|div|footer|form|h[1-6]|head|header|img|input|label|li|link|main|meta|nav|ol|p|script|section|span|style|table|ul)\b)/i.test(
    sample,
  )
    ? "html"
    : "xml";
}

/** Sentences rather than code: mostly plain words, and few lines that end the way code does. */
function readsAsProse(sample: string) {
  const words = sample.split(/\s+/);
  if (words.length < 6) return false;
  const plain = words.filter((word) => /^["'(“‘]*[\p{L}\p{M}'’-]+[.,;:!?)"'”’]*$/u.test(word));
  return plain.length / words.length > 0.75 && !/[;{}]\s*$/m.test(sample);
}

/**
 * What the text looks like, or null when too little of it tells. Null is not "prose": a caller
 * that follows typing keeps what it had, so a half-written line does not change the colors.
 */
export function detectScratchpadLanguage(text: string): ScratchpadLanguageId | null {
  const sample = text.slice(0, SAMPLE_LENGTH).trimStart();
  if (sample === "") return null;

  if (sample.startsWith("#!")) {
    const line = sample.slice(0, sample.indexOf("\n") >>> 0);
    const shebang = SHEBANGS.find(([pattern]) => pattern.test(line));
    if (shebang) return shebang[1];
  }
  if (/^(?:diff --git |--- \S.*\n\+\+\+ \S|Index: \S)/.test(sample) || /^@@ -\d+/m.test(sample)) {
    return "diff";
  }
  const shaped = detectJson(text, sample) ?? detectMarkup(sample);
  if (shaped) return shaped;
  if (/^---\n[\s\S]*?\n---\n[\s\S]*</.test(sample) && /^import\s/m.test(sample)) return "astro";

  // A document is told by its own text: what it quotes in fences must not outvote it.
  const unfenced = sample.replace(/^(```|~~~)[\s\S]*?(?:^\1[ \t]*$|(?![\s\S]))/gm, "$1");
  let best: ScratchpadLanguageId | null = null;
  let bestScore = MIN_SCORE - 1;
  for (const [language, clues] of COMPILED) {
    const score = scoreOf(unfenced, clues);
    if (score > bestScore) {
      best = language;
      bestScore = score;
    }
  }
  if (best === "javascript") {
    const typed = TYPES.test(unfenced);
    if (JSX_ELEMENT.test(unfenced)) return typed ? "tsx" : "jsx";
    return typed ? "typescript" : "javascript";
  }
  if (best !== null) return best;
  return readsAsProse(unfenced) ? "markdown" : null;
}
