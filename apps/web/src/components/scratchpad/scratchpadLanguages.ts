/* oxlint-disable t3code/no-untranslated-copy -- language names read the same in every interface language */

/** Which engine formats a language; languages without one still highlight. */
export type ScratchpadFormatter =
  | "prettier"
  | "ruff"
  | "gofmt"
  | "shfmt"
  | "clang-format"
  | "taplo"
  | "lua"
  | "sql";

export interface ScratchpadLanguage {
  /** The highlighter's language id. */
  readonly id: string;
  /** A product name, the same in every language. */
  readonly label: string;
  /** Without the dot; names the file the editor and formatter see. */
  readonly extension: string;
  readonly formatter?: ScratchpadFormatter;
}

export const SCRATCHPAD_LANGUAGES = [
  { id: "markdown", label: "Markdown", extension: "md", formatter: "prettier" },
  { id: "text", label: "Plain text", extension: "txt" },
  { id: "astro", label: "Astro", extension: "astro" },
  { id: "c", label: "C", extension: "c", formatter: "clang-format" },
  { id: "cpp", label: "C++", extension: "cpp", formatter: "clang-format" },
  { id: "csharp", label: "C#", extension: "cs", formatter: "clang-format" },
  { id: "css", label: "CSS", extension: "css", formatter: "prettier" },
  { id: "dart", label: "Dart", extension: "dart" },
  { id: "diff", label: "Diff", extension: "diff" },
  { id: "docker", label: "Dockerfile", extension: "dockerfile" },
  { id: "elixir", label: "Elixir", extension: "ex" },
  { id: "go", label: "Go", extension: "go", formatter: "gofmt" },
  { id: "graphql", label: "GraphQL", extension: "graphql", formatter: "prettier" },
  { id: "haskell", label: "Haskell", extension: "hs" },
  { id: "html", label: "HTML", extension: "html", formatter: "prettier" },
  { id: "java", label: "Java", extension: "java", formatter: "clang-format" },
  { id: "javascript", label: "JavaScript", extension: "js", formatter: "prettier" },
  { id: "json", label: "JSON", extension: "json", formatter: "prettier" },
  { id: "jsonc", label: "JSON with comments", extension: "jsonc", formatter: "prettier" },
  { id: "jsx", label: "JSX", extension: "jsx", formatter: "prettier" },
  { id: "kotlin", label: "Kotlin", extension: "kt" },
  { id: "less", label: "Less", extension: "less", formatter: "prettier" },
  { id: "lua", label: "Lua", extension: "lua", formatter: "lua" },
  { id: "mdx", label: "MDX", extension: "mdx", formatter: "prettier" },
  { id: "objective-c", label: "Objective-C", extension: "m", formatter: "clang-format" },
  { id: "php", label: "PHP", extension: "php", formatter: "prettier" },
  { id: "powershell", label: "PowerShell", extension: "ps1" },
  { id: "proto", label: "Protocol Buffers", extension: "proto", formatter: "clang-format" },
  { id: "python", label: "Python", extension: "py", formatter: "ruff" },
  { id: "r", label: "R", extension: "r" },
  { id: "ruby", label: "Ruby", extension: "rb" },
  { id: "rust", label: "Rust", extension: "rs" },
  { id: "scala", label: "Scala", extension: "scala" },
  { id: "scss", label: "SCSS", extension: "scss", formatter: "prettier" },
  { id: "shellscript", label: "Shell", extension: "sh", formatter: "shfmt" },
  { id: "sql", label: "SQL", extension: "sql", formatter: "sql" },
  { id: "svelte", label: "Svelte", extension: "svelte" },
  { id: "swift", label: "Swift", extension: "swift" },
  { id: "toml", label: "TOML", extension: "toml", formatter: "taplo" },
  { id: "tsx", label: "TSX", extension: "tsx", formatter: "prettier" },
  { id: "typescript", label: "TypeScript", extension: "ts", formatter: "prettier" },
  { id: "vue", label: "Vue", extension: "vue", formatter: "prettier" },
  { id: "xml", label: "XML", extension: "xml", formatter: "prettier" },
  { id: "yaml", label: "YAML", extension: "yaml", formatter: "prettier" },
  { id: "zig", label: "Zig", extension: "zig" },
] as const satisfies ReadonlyArray<ScratchpadLanguage>;

export type ScratchpadLanguageId = (typeof SCRATCHPAD_LANGUAGES)[number]["id"];

export const scratchpadLanguage = (id: ScratchpadLanguageId): ScratchpadLanguage =>
  SCRATCHPAD_LANGUAGES.find((language) => language.id === id)!;
