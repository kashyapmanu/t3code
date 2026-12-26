import type { ScratchpadLanguageId } from "./scratchpadLanguages";

export interface FormatRequest {
  readonly text: string;
  readonly language: ScratchpadLanguageId;
}

export type FormatFailure = "load" | "crash" | "syntax";

export type FormatResponse =
  | { readonly type: "loaded" }
  | { readonly type: "formatted"; readonly text: string }
  /** The engine's own message, in English. */
  | { readonly type: "rejected"; readonly message: string; readonly line?: number }
  | { readonly type: "failed"; readonly failure: FormatFailure };
