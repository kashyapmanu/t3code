import type { ProjectReadFileResult } from "@t3tools/contracts/project";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as AsyncResult from "effect/reactivity/AsyncResult";

/** The Dojo folder belongs to the project; its `run.mjs` and README define these files. */
export const DOJO_CURRENT_PATH = "dojo/current.json";
export const DOJO_PROBLEMS_PATH = "dojo/problems";
export const dojoProblemPath = (slug: string) => `${DOJO_PROBLEMS_PATH}/${slug}`;

/** A problem's name goes into a shell command, so nothing else is accepted. */
const DojoSlug = Schema.String.check(Schema.isPattern(/^[a-z0-9][a-z0-9-]*$/));
export const isDojoSlug = Schema.is(DojoSlug);

const DojoCurrent = Schema.Struct({ problem: Schema.NullOr(DojoSlug) });

const DojoProblem = Schema.Struct({
  title: Schema.String,
  /** One name for each input, in order. */
  params: Schema.optional(Schema.Array(Schema.String)),
  /** Set for a problem that designs a class instead of one method. */
  class: Schema.optional(Schema.String),
});
export type DojoProblem = typeof DojoProblem.Type;

const DojoTest = Schema.Struct({
  name: Schema.optional(Schema.NullOr(Schema.String)),
  by: Schema.optional(Schema.NullOr(Schema.String)),
  args: Schema.Array(Schema.Unknown),
  expected: Schema.Unknown,
  accept: Schema.optional(Schema.Array(Schema.Unknown)),
});
export type DojoTest = typeof DojoTest.Type;
export type NewDojoTest = Pick<DojoTest, "name" | "args" | "expected">;

const DojoResultTest = Schema.Struct({
  ...DojoTest.fields,
  status: Schema.Literals(["pass", "fail", "error", "timeout", "skipped"]),
  actual: Schema.optional(Schema.Unknown),
  message: Schema.optional(Schema.String),
  line: Schema.optional(Schema.Int),
  /** How long the test ran, in whole milliseconds. */
  ms: Schema.optional(Schema.Number),
  output: Schema.optional(Schema.String),
});
export type DojoResultTest = typeof DojoResultTest.Type;

const DojoResult = Schema.Struct({
  runId: Schema.NullOr(Schema.String),
  /** An ISO time, so the later of two results sorts last. */
  finishedAt: Schema.optional(Schema.String),
  codeRevision: Schema.String,
  status: Schema.Literals(["done", "compile", "error"]),
  message: Schema.optional(Schema.String),
  errors: Schema.optional(
    Schema.Array(
      Schema.Struct({
        line: Schema.Int,
        /** 1-based. */
        column: Schema.optional(Schema.Int),
        message: Schema.String,
      }),
    ),
  ),
  tests: Schema.Array(DojoResultTest),
});
export type DojoResult = typeof DojoResult.Type;

/** The agent's note on a piece of the code, which it quotes because line numbers move. */
const DojoNote = Schema.Struct({
  code: Schema.NonEmptyString,
  text: Schema.String,
  /** What the agent would write there instead. */
  suggest: Schema.optional(Schema.String),
  /** Written by this tab, for the agent to read. */
  answer: Schema.optional(Schema.Literals(["accepted", "declined", "read"])),
});
export type DojoNote = typeof DojoNote.Type;
export type DojoAnswer = NonNullable<DojoNote["answer"]>;

const decodeCurrent = Schema.decodeUnknownOption(Schema.fromJsonString(DojoCurrent));
const decodeProblem = Schema.decodeUnknownOption(Schema.fromJsonString(DojoProblem));
const decodeTests = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Array(DojoTest)));
const decodeNotes = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Array(DojoNote)));
const decodeResult = Schema.decodeUnknownOption(Schema.fromJsonString(DojoResult));

export const parseDojoCurrent = (text: string) =>
  Option.getOrNull(decodeCurrent(text))?.problem ?? null;
export const parseDojoProblem = (text: string) => Option.getOrNull(decodeProblem(text));
export const parseDojoTests = (text: string) => Option.getOrNull(decodeTests(text));
export const parseDojoResult = (text: string) => Option.getOrNull(decodeResult(text));

export const parseDojoNotes = (text: string) => Option.getOrNull(decodeNotes(text));

/** Where a note's code starts, or null when the code no longer says that in exactly one place. */
export function noteOffset(code: string, note: Pick<DojoNote, "code">): number | null {
  const at = code.indexOf(note.code);
  return at < 0 || code.includes(note.code, at + 1) ? null : at;
}

export function fileText(
  result: AsyncResult.AsyncResult<ProjectReadFileResult, unknown>,
): string | null {
  const file = AsyncResult.getOrElse(result, () => null);
  return file === null || file.exists === false ? null : file.contents;
}

export const dojoParams = (problem: DojoProblem, tests: ReadonlyArray<DojoTest>) =>
  problem.class !== undefined
    ? ["calls", "inputs"]
    : (problem.params ?? (tests[0]?.args ?? []).map((_, index) => `input ${index + 1}`));

/** Everything a test says, so a changed test no longer has a result. */
const testKey = ({ name, by, args, expected, accept }: DojoTest) =>
  JSON.stringify([name ?? null, by ?? null, args, expected, accept ?? null]);

export function resultsByTest(
  tests: ReadonlyArray<DojoTest>,
  result: DojoResult | null,
): ReadonlyArray<DojoResultTest | null> {
  const results = Map.groupBy(result?.tests ?? [], testKey);
  // Each result is given out once, so a copy of a test has none until it runs too.
  return tests.map((test) => results.get(testKey(test))?.shift() ?? null);
}

/** Tests are typed the way LeetCode shows them, which is JSON. */
export function parseTestValue(text: string): { readonly value: unknown } | null {
  try {
    return { value: JSON.parse(text) as unknown };
  } catch {
    return null;
  }
}

export const formatTestValue = (value: unknown): string =>
  Array.isArray(value)
    ? `[${value.map(formatTestValue).join(", ")}]`
    : (JSON.stringify(value) ?? "null");

export const titleFromSlug = (slug: string) =>
  slug.replace(
    /(^|-)([a-z0-9])/g,
    (_, dash: string, letter: string) => `${dash === "" ? "" : " "}${letter.toUpperCase()}`,
  );
