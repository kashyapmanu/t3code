import { foldSearchText } from "@t3tools/shared/path";

const NON_ASCII = /[^\x00-\x7f]/;
const LETTER_OR_NUMBER = /[\p{L}\p{N}]/u;
const LOWERCASE_LETTER = /\p{Ll}/u;
const UPPERCASE_LETTER = /\p{Lu}/u;
// A base letter with its marks, a mark run, or Hangul jamo (which NFC composes without marks).
const TEXT_CLUSTER = /(?:[\u1100-\u11ff\uA960-\uA97f\uD7B0-\uD7FF]\p{M}*)+|\P{M}\p{M}*|\p{M}+/gu;

function isAsciiWordStart(text: string, index: number): boolean {
  if (index === 0) return true;
  const previous = text.charCodeAt(index - 1);
  const isPreviousAlphanumeric =
    (previous >= 0x30 && previous <= 0x39) ||
    (previous >= 0x41 && previous <= 0x5a) ||
    (previous >= 0x61 && previous <= 0x7a);
  if (!isPreviousAlphanumeric) return true;
  if (previous >= 0x61 && previous <= 0x7a) {
    const current = text.charCodeAt(index);
    if (current >= 0x41 && current <= 0x5a) return true;
  }
  return false;
}

function isUnicodeWordStart(text: string, index: number): boolean {
  if (index === 0) return true;
  let previousStart = index - 1;
  const previousUnit = text.charCodeAt(previousStart);
  if (previousUnit >= 0xdc00 && previousUnit <= 0xdfff && previousStart > 0) {
    const high = text.charCodeAt(previousStart - 1);
    if (high >= 0xd800 && high <= 0xdbff) previousStart -= 1;
  }
  const previous = text.slice(previousStart, index);
  if (!LETTER_OR_NUMBER.test(previous)) return true;
  if (!LOWERCASE_LETTER.test(previous)) return false;
  const current = String.fromCodePoint(text.codePointAt(index) ?? 0);
  return UPPERCASE_LETTER.test(current);
}

interface FoldedTextMap {
  readonly text: string;
  readonly sourceStartAt: readonly number[];
  readonly sourceEndAt: readonly number[];
}

function lowercaseAsciiChar(char: string): string {
  const code = char.charCodeAt(0);
  return code >= 0x41 && code <= 0x5a ? String.fromCharCode(code + 0x20) : char;
}

function foldTextWithMap(text: string): FoldedTextMap {
  const parts: string[] = [];
  const sourceStartAt: number[] = [];
  const sourceEndAt: number[] = [];
  for (const match of text.matchAll(TEXT_CLUSTER)) {
    const cluster = match[0];
    const start = match.index;
    const end = start + cluster.length;
    const folded =
      cluster.length === 1 && cluster.charCodeAt(0) < 0x80
        ? lowercaseAsciiChar(cluster)
        : foldSearchText(cluster);
    if (folded.length === 0) continue;
    parts.push(folded);
    for (let unit = 0; unit < folded.length; unit += 1) {
      sourceStartAt.push(start);
      sourceEndAt.push(end);
    }
  }
  return { text: parts.join(""), sourceStartAt, sourceEndAt };
}

function findPreferredMatch(
  foldedText: string,
  foldedQuery: string,
  map: FoldedTextMap | null,
  isWordStart: (index: number) => boolean,
): readonly [number, number] | null {
  let index = foldedText.indexOf(foldedQuery);
  if (index === -1) return null;

  let firstMatch: readonly [number, number] | null = null;
  while (index !== -1) {
    const start = map ? (map.sourceStartAt[index] ?? index) : index;
    const end = map
      ? (map.sourceEndAt[index + foldedQuery.length - 1] ?? index + foldedQuery.length)
      : index + foldedQuery.length;
    const match: readonly [number, number] = [start, end];
    if (isWordStart(start)) return match;
    firstMatch ??= match;
    index = foldedText.indexOf(foldedQuery, index + 1);
  }
  return firstMatch;
}

/** Where `query` appears in `text`, as UTF-16 offsets into `text`, or null when it does not. */
export function findComposerMenuMatch(
  text: string,
  query: string,
): readonly [start: number, end: number] | null {
  const trimmedQuery = query.trim();
  if (trimmedQuery.length === 0) return null;

  const asciiText = !NON_ASCII.test(text);
  if (asciiText && !NON_ASCII.test(trimmedQuery)) {
    return findPreferredMatch(text.toLowerCase(), trimmedQuery.toLowerCase(), null, (index) =>
      isAsciiWordStart(text, index),
    );
  }

  const foldedQuery = foldSearchText(trimmedQuery);
  if (foldedQuery.length === 0) return null;

  if (asciiText) {
    return findPreferredMatch(text.toLowerCase(), foldedQuery, null, (index) =>
      isAsciiWordStart(text, index),
    );
  }

  const map = foldTextWithMap(text);
  return findPreferredMatch(map.text, foldedQuery, map, (index) => isUnicodeWordStart(text, index));
}
