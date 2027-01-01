import { describe, expect, it } from "vite-plus/test";

import { findComposerMenuMatch } from "./composerMenuMatches";

type MatchCase = readonly [
  name: string,
  text: string,
  query: string,
  expected: readonly [number, number] | null,
];

const cases: readonly MatchCase[] = [
  ["empty query", "fileName", "", null],
  ["whitespace query", "fileName", " \t ", null],
  ["no match", "fileName", "zzz", null],
  ["first occurrence fallback", "preformat", "format", [3, 9]],
  ["prefers word start over earlier occurrence", "preformat format", "format", [10, 16]],
  ["word start after separator", "snake_case", "case", [6, 10]],
  ["word start after punctuation", "format.test", "test", [7, 11]],
  ["camelCase hump", "fileName", "name", [4, 8]],
  ["prefers camelCase hump over earlier occurrence", "rename fileName", "name", [11, 15]],
  ["digit is not a word boundary", "xname v2name name", "name", [13, 17]],
  ["case-insensitive query", "Composer", "mPOS", [2, 6]],
  ["trims outer whitespace", "format", "  mat ", [3, 6]],
  ["accent-insensitive precomposed", "café", "CAFE", [0, 4]],
  ["accent match covers whole letter", "café", "e", [3, 4]],
  ["decomposed mark not split", "cafe\u0301", "e", [3, 5]],
  ["decomposed query matches precomposed", "café", "cafe\u0301", [0, 4]],
  ["offsets after decomposed contraction", "cafe\u0301 file", "file", [6, 10]],
  ["sharp s expands to ss", "straße", "strasse", [0, 6]],
  ["sharp s partial match covers whole letter", "straße", "ss", [4, 5]],
  ["offsets after sharp s expansion", "straße file", "file", [7, 11]],
  ["dotted capital I contraction", "İstanbul", "istan", [0, 5]],
  ["surrogate pair match after emoji", "foo😀bar", "bar", [5, 8]],
  ["surrogate pair emoji query", "foo😀bar", "😀", [3, 5]],
  ["match ending in surrogate pair", "foo😀bar", "o😀", [2, 5]],
  ["curly apostrophe folded like search", "don’t", "don't", [0, 5]],
];

describe("findComposerMenuMatch", () => {
  it.each(cases)("%s", (_name, text, query, expected) => {
    expect(findComposerMenuMatch(text, query)).toEqual(expected);
  });
});
