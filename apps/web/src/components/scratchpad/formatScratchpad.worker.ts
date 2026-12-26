import type { Options, Plugin } from "prettier";

import type { FormatRequest, FormatResponse } from "./formatScratchpadProtocol";
import { scratchpadLanguage, type ScratchpadLanguageId } from "./scratchpadLanguages";

/** Null when the engine accepted text it did not understand. */
type Format = () => string | null | Promise<string>;

const LINE_WIDTH = 100;

const prettierPlugins = {
  babel: () => import("prettier/plugins/babel"),
  estree: () => import("prettier/plugins/estree"),
  typescript: () => import("prettier/plugins/typescript"),
  postcss: () => import("prettier/plugins/postcss"),
  html: () => import("prettier/plugins/html"),
  markdown: () => import("prettier/plugins/markdown"),
  yaml: () => import("prettier/plugins/yaml"),
  graphql: () => import("prettier/plugins/graphql"),
  php: () => import("@prettier/plugin-php/standalone"),
  xml: () => import("@prettier/plugin-xml"),
};
type PrettierPlugin = keyof typeof prettierPlugins;

const PRETTIER_LANGUAGES: Partial<
  Record<
    ScratchpadLanguageId,
    { parser: string; plugins: ReadonlyArray<PrettierPlugin>; options?: Options }
  >
> = {
  css: { parser: "css", plugins: ["postcss"] },
  graphql: { parser: "graphql", plugins: ["graphql"] },
  html: { parser: "html", plugins: ["html", "postcss", "babel", "estree"] },
  javascript: { parser: "babel", plugins: ["babel", "estree"] },
  json: { parser: "json", plugins: ["babel", "estree"] },
  jsonc: { parser: "jsonc", plugins: ["babel", "estree"], options: { trailingComma: "none" } },
  jsx: { parser: "babel", plugins: ["babel", "estree"] },
  less: { parser: "less", plugins: ["postcss"] },
  markdown: { parser: "markdown", plugins: ["markdown"] },
  mdx: { parser: "mdx", plugins: ["markdown", "babel", "estree"] },
  // The plugin's default reads composer.json through Node.
  php: { parser: "php", plugins: ["php"], options: { phpVersion: "8.5" } },
  scss: { parser: "scss", plugins: ["postcss"] },
  tsx: { parser: "typescript", plugins: ["typescript", "estree"] },
  typescript: { parser: "typescript", plugins: ["typescript", "estree"] },
  vue: { parser: "vue", plugins: ["html", "postcss", "babel", "estree"] },
  // "strict" cannot indent at all, and "ignore" rewrites text inside elements.
  xml: { parser: "xml", plugins: ["xml"], options: { xmlWhitespaceSensitivity: "preserve" } },
  yaml: { parser: "yaml", plugins: ["yaml"] },
};

const EMBEDDED_PLUGINS: ReadonlyArray<readonly [RegExp, ReadonlyArray<PrettierPlugin>]> = [
  [/^(?:[cm]?js|jsx|javascript|json[c5]?)$/i, ["babel", "estree"]],
  [/^(?:[cm]?ts|tsx|typescript)$/i, ["typescript", "estree"]],
  [/^(?:css|scss|less)$/i, ["postcss"]],
  [/^(?:html|vue)$/i, ["html"]],
  [/^ya?ml$/i, ["yaml"]],
  [/^(?:graphql|gql)$/i, ["graphql"]],
];

function embeddedPlugins(text: string, language: ScratchpadLanguageId) {
  if (language === "vue") {
    return /\blang=["']tsx?["']/.test(text) ? (["typescript"] as const) : [];
  }
  if (language !== "markdown" && language !== "mdx") {
    return /^---\s*$/m.test(text) && /css|less|html/.test(language) ? (["yaml"] as const) : [];
  }
  const fences = Array.from(text.matchAll(/(?:`{3,}|~{3,})[ \t]*([\w-]+)/g), ([, name]) => name!);
  if (/^---\s*$/m.test(text)) fences.push("yaml");
  return EMBEDDED_PLUGINS.flatMap(([names, plugins]) =>
    fences.some((name) => names.test(name)) ? plugins : [],
  );
}

async function loadPrettier(text: string, language: ScratchpadLanguageId): Promise<Format> {
  const { parser, plugins: names, options } = PRETTIER_LANGUAGES[language]!;
  const [prettier, checkXml, ...modules] = await Promise.all([
    import("prettier/standalone"),
    language === "xml" ? loadXmlCheck() : undefined,
    ...Array.from(new Set([...names, ...embeddedPlugins(text, language)]), (name) =>
      prettierPlugins[name](),
    ),
  ]);
  const plugins = modules.map((module): Plugin => ("default" in module ? module.default : module));
  return () => {
    checkXml?.(text);
    return prettier.format(text, {
      parser,
      plugins,
      filepath: `main.${scratchpadLanguage(language).extension}`,
      printWidth: LINE_WIDTH,
      tabWidth: 2,
      proseWrap: "preserve",
      endOfLine: "auto",
      ...options,
    });
  };
}

// The XML plugin silently drops closing tags that match nothing.
async function loadXmlCheck() {
  const { SaxesParser } = await import("saxes");
  return (text: string) => {
    const parser = new SaxesParser();
    parser.on("error", (error) => {
      // Entities a DTD declares are unknown to saxes.
      if (!error.message.includes("undefined entity")) throw error;
    });
    parser.write(text).close();
  };
}

const CLANG_STYLES: Partial<Record<ScratchpadLanguageId, object>> = {
  java: {
    BasedOnStyle: "Google",
    IndentWidth: 4,
    ContinuationIndentWidth: 8,
    ColumnLimit: LINE_WIDTH,
  },
  csharp: { BasedOnStyle: "Microsoft" },
  proto: { BasedOnStyle: "Google" },
};

const clangStyle = (language: ScratchpadLanguageId) =>
  JSON.stringify({
    ...(CLANG_STYLES[language] ?? { BasedOnStyle: "LLVM" }),
    // Reordering includes can change what a C program means.
    SortIncludes: "Never",
    InsertNewlineAtEOF: true,
  });

const withoutSpace = (text: string) => text.replace(/\s+/g, "");
const SQL_JOINED_TOKENS =
  /->>|->|#>>|#>|<=>|=>|<>|<=|>=|!=|==|:=|::|\|\||&&|@>|<@|@@|!?~\*|!~|\/\/|\*\*|[@#$:]\w/g;
const sqlJoinedTokens = (text: string) => text.match(SQL_JOINED_TOKENS)?.join(" ");

async function loadSql(text: string): Promise<Format> {
  const { formatDialect, postgresql, mysql, transactsql, bigquery } = await import("sql-formatter");
  return () => {
    // PostgreSQL reads a MySQL "# comment" as an operator and would wrap the comment.
    const dialects = /(?:^|\s)#\s/m.test(text)
      ? [mysql, bigquery, postgresql, transactsql]
      : [postgresql, mysql, transactsql, bigquery];
    let failure: unknown;
    for (const dialect of dialects) {
      try {
        const formatted = formatDialect(text, { dialect, tabWidth: 2, expressionWidth: 80 });
        // The wrong dialect splits operators and names ("->>", "#temp") instead of failing.
        if (
          withoutSpace(formatted) === withoutSpace(text) &&
          sqlJoinedTokens(formatted) === sqlJoinedTokens(text)
        ) {
          return formatted.endsWith("\n") ? formatted : `${formatted}\n`;
        }
      } catch (error) {
        failure ??= error;
      }
    }
    if (failure) throw failure;
    return null;
  };
}

async function loadEngine({ text, language }: FormatRequest): Promise<Format> {
  const { formatter, extension } = scratchpadLanguage(language);
  switch (formatter) {
    case "prettier":
      return loadPrettier(text, language);
    case "ruff": {
      const [engine, { default: url }] = await Promise.all([
        import("@wasm-fmt/ruff_fmt/web"),
        import("@wasm-fmt/ruff_fmt/wasm?url"),
      ]);
      await engine.default(url);
      return () => engine.format(text, "main.py", { line_width: LINE_WIDTH });
    }
    case "gofmt": {
      const [engine, { default: url }] = await Promise.all([
        import("@wasm-fmt/gofmt/web"),
        import("@wasm-fmt/gofmt/wasm?url"),
      ]);
      await engine.default(url);
      return () => engine.format(text);
    }
    case "shfmt": {
      const [engine, { default: url }] = await Promise.all([
        import("@wasm-fmt/shfmt/web"),
        import("@wasm-fmt/shfmt/wasm?url"),
      ]);
      await engine.default(url);
      return () => engine.format(text, "main.sh", { indent: 2, switchCaseIndent: true });
    }
    case "clang-format": {
      const [engine, { default: url }] = await Promise.all([
        import("@wasm-fmt/clang-format/web"),
        import("@wasm-fmt/clang-format/wasm?url"),
      ]);
      await engine.default(url);
      return () => engine.format(text, `main.${extension}`, clangStyle(language));
    }
    case "taplo": {
      const [engine, { default: url }] = await Promise.all([
        import("@wasm-fmt/taplo_fmt/web"),
        import("@wasm-fmt/taplo_fmt/wasm?url"),
      ]);
      await engine.default(url);
      return () => {
        const formatted = engine.format(text, { column_width: LINE_WIDTH });
        // Taplo moves lines it cannot parse instead of failing; only commas may come and go.
        const content = (toml: string) => withoutSpace(toml).replaceAll(",", "");
        return content(formatted) === content(text) ? formatted : null;
      };
    }
    case "lua": {
      const [engine, { default: url }] = await Promise.all([
        import("@wasm-fmt/lua_fmt/web"),
        import("@wasm-fmt/lua_fmt/wasm?url"),
      ]);
      await engine.default(url);
      return () =>
        engine.format(text, { indent_style: "space", indent_width: 2, line_width: LINE_WIDTH });
    }
    case "sql":
      return loadSql(text);
    default:
      throw new Error("This language has no formatter");
  }
}

function errorLine(error: Error, text: string) {
  const { loc } = error as { loc?: { start?: { line?: number | null } } };
  if (loc?.start?.line) return loc.start.line;
  const offset = /at byte range (\d+)/.exec(error.message)?.[1];
  if (offset !== undefined) {
    const before = new TextEncoder().encode(text).subarray(0, Number(offset));
    return new TextDecoder().decode(before).split("\n").length;
  }
  const line =
    /^(?:main\.\w+:)?(\d+):\d+: /.exec(error.message)?.[1] ??
    /\((\d+):\d+ to \d+:\d+\)/.exec(error.message)?.[1] ??
    /at line (\d+) column \d+/.exec(error.message)?.[1];
  return line === undefined ? undefined : Number(line);
}

/** Engines append positions, code frames and grammar dumps; keep only the sentence. */
const errorMessage = (message: string) =>
  message
    .replace(/^error parsing:\s*- /, "")
    .split("\n", 1)[0]!
    .replace(/^(?:main\.\w+:)?\d+:\d+: /, "")
    .replace(/^(?:CssSyntaxError|Syntax Error|Parse Error ?): /i, "")
    .replace(/ \(\d+:\d+ to \d+:\d+\)/, "")
    .replace(/ \((?:and \d+ more errors|(?:\d+|NaN):(?:\d+|NaN))\)$/, "")
    .replace(/ (?:at line \d+ column \d+|on line \d+|at byte range \d+\.\.\d+)\.?$/, "")
    .replace(/ For more info see .*$/, "")
    .slice(0, 200);

const reply = (response: FormatResponse) => self.postMessage(response, { transfer: [] });

self.addEventListener("message", async ({ data }: MessageEvent<FormatRequest>) => {
  let format: Format;
  try {
    format = await loadEngine(data);
  } catch {
    return reply({ type: "failed", failure: "load" });
  }
  reply({ type: "loaded" });
  try {
    const text = await format();
    reply(text === null ? { type: "failed", failure: "syntax" } : { type: "formatted", text });
  } catch (error) {
    // A trap or stack overflow can leave the engine's memory unusable.
    if (
      !(error instanceof Error) ||
      error instanceof WebAssembly.RuntimeError ||
      error instanceof RangeError
    ) {
      return reply({ type: "failed", failure: "crash" });
    }
    const line = errorLine(error, data.text);
    reply({
      type: "rejected",
      message: errorMessage(error.message),
      ...(line === undefined ? {} : { line }),
    });
  }
});
