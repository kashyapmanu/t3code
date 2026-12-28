/** One step of indentation, as the starter files and the formatter write it. */
export const JAVA_INDENT = 4;

const CLOSERS: Readonly<Record<string, string>> = { "(": ")", "[": "]", "{": "}" };
const OPENERS: Readonly<Record<string, string>> = { ")": "(", "]": "[", "}": "{" };
const QUOTES: ReadonlySet<string> = new Set(['"', "'"]);

/** Replaces `start` to `end` with `text`, then puts the caret at `caret` in the new text. */
export interface TypingEdit {
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly caret: number;
}

type Place = "code" | "//" | "/*" | '"' | "'" | '"""';

/** What the caret is in, and which brackets are open there. Quotes and comments hold no brackets. */
function scanJava(text: string, caret: number) {
  let place = "code" as Place;
  let since = 0;
  let caretPlace = "code" as Place;
  let caretSince = 0;
  /** Closing brackets minus opening ones in the whole text, by opening bracket. */
  const surplus: Record<string, number> = { "(": 0, "[": 0, "{": 0 };
  const open: Array<number> = [];
  let enclosing: number | null = null;
  const enter = (next: Place, at: number) => {
    place = next;
    since = at;
  };
  for (let at = 0; at <= text.length;) {
    if (at <= caret) {
      caretPlace = place;
      caretSince = since;
      enclosing = open.at(-1) ?? null;
    }
    const char = text[at] ?? "";
    let length = 1;
    if (place === "code") {
      const next = text.startsWith('"""', at) ? '"""' : text.slice(at, at + 2);
      if (next === '"""' || next === "//" || next === "/*") {
        enter(next, at);
        length = next.length;
      } else if (char === '"' || char === "'") {
        enter(char, at);
      } else if (char in CLOSERS) {
        surplus[char]! -= 1;
        open.push(at);
      } else if (char in OPENERS) {
        surplus[OPENERS[char]!]! += 1;
        open.pop();
      }
    } else if (char === "\\" && place !== "//" && place !== "/*") {
      length = 2;
    } else if (place === "/*" ? text.startsWith("*/", at) : text.startsWith(place, at)) {
      if (place !== "//") {
        length = place === "/*" ? 2 : place.length;
        enter("code", at + length);
      }
    } else if (char === "\n" && place !== "/*" && place !== '"""') {
      enter("code", at + 1);
    }
    at += length;
  }
  return { place: caretPlace, since: caretSince, surplus, enclosing };
}

const lineStart = (text: string, at: number) => text.lastIndexOf("\n", at - 1) + 1;
const indentAt = (text: string, at: number) => /^[ \t]*/.exec(text.slice(lineStart(text, at)))![0];
const onlySpaces = (text: string) => /^ +$/.test(text);

/** A typed character that closes a pair, steps over its end, or lines up a closing brace. */
export function typeCharacter(text: string, caret: number, char: string): TypingEdit | null {
  const closer = CLOSERS[char];
  const opener = OPENERS[char];
  const quote = QUOTES.has(char);
  if (closer === undefined && opener === undefined && !quote) return null;
  const { place, surplus, enclosing } = scanJava(text, caret);
  const before = text[caret - 1] ?? "";
  const after = text[caret] ?? "";
  const stepOver = { start: caret, end: caret, text: "", caret: caret + 1 };
  if (quote && place === char) {
    const escaped = /\\*$/.exec(text.slice(0, caret))![0].length % 2 === 1;
    return after === char && !escaped ? stepOver : null;
  }
  if (place !== "code") return null;
  if (opener !== undefined) {
    // With one missing, the typed bracket is the one the code still needs.
    if (after === char && surplus[opener]! >= 0) return stepOver;
    const start = lineStart(text, caret);
    if (char !== "}" || enclosing === null || text[enclosing] !== "{") return null;
    if (text.slice(start, caret).trim() !== "") return null;
    const line = `${indentAt(text, enclosing)}}`;
    return { start, end: caret, text: line, caret: start + line.length };
  }
  if (after !== "" && !/[\s)\]};,.]/.test(after)) return null;
  if (quote ? /[\w$"']/.test(before) : surplus[char]! > 0) return null;
  return { start: caret, end: caret, text: char + (closer ?? char), caret: caret + 1 };
}

/** Enter after an opening bracket: one step deeper, with the closing one on its own line. */
export function typeEnter(text: string, caret: number): TypingEdit | null {
  const before = text.slice(lineStart(text, caret), caret).trimEnd();
  const closer = CLOSERS[before.at(-1) ?? ""];
  if (closer === undefined || scanJava(text, caret).place !== "code") return null;
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const indent = indentAt(text, caret);
  const inner = `${eol}${indent}${indent.includes("\t") ? "\t" : " ".repeat(JAVA_INDENT)}`;
  const gap = /^[ \t]*/.exec(text.slice(caret))![0].length;
  return {
    start: caret,
    end: caret + gap,
    text: text[caret + gap] === closer ? `${inner}${eol}${indent}` : inner,
    caret: caret + inner.length,
  };
}

/** Backspace over an empty pair or a step of indentation. */
export function typeBackspace(text: string, caret: number): TypingEdit | null {
  const before = text[caret - 1] ?? "";
  const after = text[caret] ?? "";
  if (CLOSERS[before] === after || (QUOTES.has(before) && before === after)) {
    const { place, since, surplus } = scanJava(text, caret);
    const empty = QUOTES.has(before)
      ? place === before && since === caret - 1
      : place === "code" && surplus[before]! >= 0;
    if (empty) return { start: caret - 1, end: caret + 1, text: "", caret: caret - 1 };
  }
  const start = stepLeft(text, caret);
  return start === null ? null : { start, end: caret, text: "", caret: start };
}

/** Tab moves the code after the caret to the next stop. */
export function typeTab(text: string, caret: number): TypingEdit | null {
  const line = text.slice(lineStart(text, caret), caret);
  if (indentAt(text, caret).includes("\t") || line.includes("\t")) return null;
  const spaces = " ".repeat(JAVA_INDENT - (line.length % JAVA_INDENT));
  return { start: caret, end: caret, text: spaces, caret: caret + spaces.length };
}

/** The tab stop before the caret when only spaces come before it on the line. */
export function stepLeft(text: string, caret: number): number | null {
  const start = lineStart(text, caret);
  if (!onlySpaces(text.slice(start, caret))) return null;
  return start + Math.floor((caret - start - 1) / JAVA_INDENT) * JAVA_INDENT;
}

/** The tab stop after the caret when only spaces lead up to it. */
export function stepRight(text: string, caret: number): number | null {
  const start = lineStart(text, caret);
  const stop = start + (Math.floor((caret - start) / JAVA_INDENT) + 1) * JAVA_INDENT;
  return stop <= text.length && onlySpaces(text.slice(start, stop)) ? stop : null;
}
