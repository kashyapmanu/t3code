import { getMessages, msg } from "gt-react";

import type { FormatFailure, FormatRequest, FormatResponse } from "./formatScratchpadProtocol";
import { scratchpadLanguage, type ScratchpadLanguageId } from "./scratchpadLanguages";

export type ScratchpadFormatResult =
  | { readonly ok: true; readonly text: string }
  /** `line` is 1-based. */
  | { readonly ok: false; readonly message: string; readonly line?: number };

// Engines are megabytes, so a remote client gets longer to download one than to run it.
const LOAD_TIMEOUT_MS = 60_000;
const FORMAT_TIMEOUT_MS = 20_000;

const FAILURE_MESSAGES = {
  unsupported: msg("Formatting is not available for this language."),
  load: msg("Could not load the formatter."),
  crash: msg("The formatter stopped unexpectedly."),
  timeout: msg("Formatting took too long."),
  syntax: msg("Could not format this text. Check it for syntax errors."),
} satisfies Record<FormatFailure | "unsupported" | "timeout", string>;

let worker: Worker | null = null;
let queue: Promise<unknown> = Promise.resolve();

async function failed(failure: keyof typeof FAILURE_MESSAGES): Promise<ScratchpadFormatResult> {
  const m = await getMessages();
  return { ok: false, message: m(FAILURE_MESSAGES[failure]) };
}

function discardWorker() {
  worker?.terminate();
  worker = null;
}

async function runInWorker(request: FormatRequest): Promise<ScratchpadFormatResult> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    worker ??= new Worker(new URL("./formatScratchpad.worker.ts", import.meta.url), {
      type: "module",
    });
    const active = worker;
    const response = await new Promise<
      Exclude<FormatResponse, { type: "loaded" }> | { readonly type: "timeout" }
    >((resolve) => {
      const startTimeout = (ms: number) => {
        clearTimeout(timer);
        timer = setTimeout(() => resolve({ type: "timeout" }), ms);
      };
      let loaded = false;
      active.addEventListener(
        "message",
        ({ data }: MessageEvent<FormatResponse>) => {
          if (data.type === "loaded") {
            loaded = true;
            startTimeout(FORMAT_TIMEOUT_MS);
          } else resolve(data);
        },
        { signal: controller.signal },
      );
      active.addEventListener(
        "error",
        () => resolve({ type: "failed", failure: loaded ? "crash" : "load" }),
        { signal: controller.signal },
      );
      startTimeout(LOAD_TIMEOUT_MS);
      active.postMessage(request, { transfer: [] });
    });
    switch (response.type) {
      case "formatted":
        return { ok: true, text: response.text };
      case "rejected":
        return {
          ok: false,
          message: response.message,
          ...(response.line === undefined ? {} : { line: response.line }),
        };
      case "timeout":
        discardWorker();
        return await failed("timeout");
      case "failed":
        if (response.failure !== "syntax") discardWorker();
        return await failed(response.failure);
    }
  } catch {
    discardWorker();
    return failed("load");
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

export async function formatScratchpad(
  text: string,
  language: ScratchpadLanguageId,
): Promise<ScratchpadFormatResult> {
  if (text.trim() === "") return { ok: true, text };
  if (!scratchpadLanguage(language).formatter) return failed("unsupported");
  const result = queue.then(() => runInWorker({ text, language }));
  queue = result;
  return result;
}
