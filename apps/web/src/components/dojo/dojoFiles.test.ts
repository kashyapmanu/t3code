import { describe, expect, it } from "vite-plus/test";

import { parseDojoResult, resultsByTest, type DojoTest } from "./dojoFiles";

const example: DojoTest = { name: "Example 1", by: "example", args: [[2, 7], 9], expected: [0, 1] };

/** What the runner writes for these tests, in the same order. */
const resultOf = (...rows: ReadonlyArray<readonly [DojoTest, "pass" | "fail"]>) =>
  parseDojoResult(
    JSON.stringify({
      runId: null,
      codeRevision: "1:a",
      status: "done",
      tests: rows.map(([test, status]) => ({ name: null, ...test, status })),
    }),
  );
const statuses = (tests: ReadonlyArray<DojoTest>, result: ReturnType<typeof resultOf>) =>
  resultsByTest(tests, result).map((test) => test?.status ?? null);

describe("resultsByTest", () => {
  it("leaves a copy of a tested case unrun", () => {
    const mine: DojoTest = { by: "me", args: example.args, expected: example.expected };
    const result = resultOf([example, "pass"]);
    expect(statuses([example, mine], result)).toEqual(["pass", null]);
    expect(statuses([mine, example], result)).toEqual([null, "pass"]);
    expect(statuses([example, example], result)).toEqual(["pass", null]);
  });

  it("keeps cases apart that differ only in the other answers they accept", () => {
    const first = { ...example, accept: [[3, 4]] };
    const second = { ...example, accept: [[1, 0]] };
    const result = resultOf([first, "fail"], [second, "pass"]);
    expect(statuses([first, second], result)).toEqual(["fail", "pass"]);
    expect(statuses([second, first], result)).toEqual(["pass", "fail"]);
  });

  it("drops the result of a changed case and keeps the others", () => {
    const other: DojoTest = { by: "me", args: [[3, 3], 6], expected: [0, 1] };
    const result = resultOf([example, "pass"], [other, "fail"]);
    for (const change of [{ args: [[2, 7], 8] }, { expected: [1, 0] }, { accept: [[1, 0]] }]) {
      expect(statuses([{ ...example, ...change }, other], result)).toEqual([null, "fail"]);
    }
    expect(statuses([other], result)).toEqual(["fail"]);
  });
});
