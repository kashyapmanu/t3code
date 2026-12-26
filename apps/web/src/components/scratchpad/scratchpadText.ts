import type { ScratchpadLanguageId } from "./scratchpadLanguages";

export interface TextStats {
  readonly lines: number;
  readonly words: number;
  readonly characters: number;
}

/** One pass without allocating, so a pasted megabyte does not stall typing. */
export function textStats(text: string): TextStats {
  let lines = 1;
  let words = 0;
  let characters = 0;
  let inWord = false;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code === 10) lines += 1;
    // The second half of a surrogate pair belongs to the character before it.
    if (code < 0xdc00 || code > 0xdfff) characters += 1;
    const space = code <= 32 || code === 0xa0 || code === 0x3000 || code === 0x2028;
    if (!space && !inWord) words += 1;
    inWord = !space;
  }
  return { lines, words, characters };
}

/** The whole lines that differ, as offsets into `before` and their replacement. */
export function changedLines(before: string, after: string) {
  const shorter = Math.min(before.length, after.length);
  let start = 0;
  while (start < shorter && before.charCodeAt(start) === after.charCodeAt(start)) start += 1;
  start = start === 0 ? 0 : before.lastIndexOf("\n", start - 1) + 1;
  let tail = 0;
  while (
    tail < shorter - start &&
    before.charCodeAt(before.length - 1 - tail) === after.charCodeAt(after.length - 1 - tail)
  ) {
    tail += 1;
  }
  const lineBreak = before.indexOf("\n", before.length - tail);
  tail = lineBreak === -1 ? 0 : before.length - lineBreak;
  return { start, end: before.length - tail, text: after.slice(start, after.length - tail) };
}

const isWordCharacter = (code: number) =>
  (code >= 48 && code <= 57) ||
  (code >= 65 && code <= 90) ||
  (code >= 97 && code <= 122) ||
  code === 95 ||
  code > 127;

/**
 * Where a caret goes once a formatter rewrote the text: after the same word character, then past
 * the same punctuation. Formatters move spaces and punctuation around but keep the words.
 */
export function caretAfterFormat(before: string, caret: number, after: string) {
  let words = 0;
  let punctuation = "";
  for (let index = 0; index < caret; index += 1) {
    if (isWordCharacter(before.charCodeAt(index))) {
      words += 1;
      punctuation = "";
    } else if (before.charCodeAt(index) > 32) {
      punctuation += before.charAt(index);
    }
  }
  let at = 0;
  while (words > 0 && at < after.length) {
    if (isWordCharacter(after.charCodeAt(at))) words -= 1;
    at += 1;
  }
  for (const mark of punctuation) {
    let next = at;
    while (after.charCodeAt(next) <= 32) next += 1;
    if (after.charAt(next) !== mark) break;
    at = next + 1;
  }
  // At the end of a line it stays there, behind a semicolon or comma the formatter added.
  if (caret === before.length || before.charAt(caret) === "\n") {
    while (/[;,]/.test(after.charAt(at))) at += 1;
  }
  return at;
}

/** Prose goes into a message as it is; code goes in a fence longer than any it contains. */
export function messageText(text: string, language: ScratchpadLanguageId) {
  if (language === "markdown" || language === "text") return text;
  let longest = 2;
  for (const [run] of text.matchAll(/`{3,}/g)) longest = Math.max(longest, run.length);
  const fence = "`".repeat(longest + 1);
  return `${fence}${language}\n${text.replace(/\n+$/, "")}\n${fence}`;
}
