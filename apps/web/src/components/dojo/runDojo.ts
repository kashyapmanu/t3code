import {
  executeAtomQuery,
  runAtomCommand,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import { terminalOutputText } from "@t3tools/client-runtime/state/terminal";
import { type EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { getMessages, msg } from "gt-react";

import { randomUUID } from "~/lib/utils";
import { appAtomRegistry } from "~/rpc/atomRegistry";
import { terminalEnvironment } from "~/state/terminal";
import { attachedTerminalSessionAtom } from "~/state/terminalSessions";

import { dojoProblemPath, fileText, isDojoSlug, parseDojoResult } from "./dojoFiles";
import { dojoFileAtom } from "./dojoState";

/** Not a thread: its terminals stay out of every thread's own list and status. */
const DOJO_THREAD_ID = ThreadId.make("dojo-runner");
const RUN_TIMEOUT_MS = 90_000;
const QUIET = { reportFailure: false } as const;
const TERMINAL_SEQUENCES = /\u001b(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007\u001b]*(?:\u0007|\u001b\\)|.)/g;

interface DojoTarget {
  readonly environmentId: EnvironmentId;
  readonly cwd: string;
  readonly slug: string;
  /** Only checks that the code compiles, and leaves the tests' last results alone. */
  readonly compileOnly?: boolean;
}

function terminalFinished(environmentId: EnvironmentId, terminalId: string, cwd: string) {
  const atom = attachedTerminalSessionAtom(environmentId, {
    threadId: DOJO_THREAD_ID,
    terminalId,
    cwd,
  });
  return new Promise<{ readonly timedOut: boolean; readonly output: string }>((resolve) => {
    const finish = (timedOut: boolean) => {
      const { output } = appAtomRegistry.get(atom);
      clearTimeout(timer);
      unsubscribe();
      resolve({
        timedOut,
        output: terminalOutputText(output).replace(TERMINAL_SEQUENCES, "").trim(),
      });
    };
    const timer = setTimeout(() => finish(true), RUN_TIMEOUT_MS);
    const look = () => {
      const { status, version } = appAtomRegistry.get(atom);
      // Before the first reply only a failed connection says anything.
      if (version === 0 ? status === "error" : status !== "running" && status !== "starting") {
        finish(false);
      }
    };
    const unsubscribe = appAtomRegistry.subscribe(atom, look);
    look();
  });
}

/**
 * Runs the problem's tests on the environment's machine and refreshes `result.json`, or compiles it
 * and refreshes `compile.json`. A web client
 * has no command of its own for that, so the project's runner goes through a terminal that closes
 * with it. Resolves to what went wrong, or null.
 */
export async function runDojo(target: DojoTarget): Promise<string | null> {
  const m = await getMessages();
  if (!isDojoSlug(target.slug)) return m(msg("This problem's folder has a name Dojo cannot run."));
  // Right after the server starts, a shell sometimes ends before it reads the command.
  const first = await attemptRun(target, m);
  return first?.retry ? ((await attemptRun(target, m))?.message ?? null) : (first?.message ?? null);
}

async function attemptRun(
  { environmentId, cwd, slug, compileOnly = false }: DojoTarget,
  m: Awaited<ReturnType<typeof getMessages>>,
): Promise<{ readonly message: string; readonly retry: boolean } | null> {
  const failed = (message: string, retry = false) => ({ message, retry });
  const runId = randomUUID();
  const terminal = { threadId: DOJO_THREAD_ID, terminalId: `dojo-${runId}` };
  const opened = await runAtomCommand(
    appAtomRegistry,
    terminalEnvironment.open,
    { environmentId, input: { ...terminal, cwd, cols: 200, rows: 50 } },
    QUIET,
  );
  if (opened._tag === "Failure") {
    return failed(
      thrownErrorMessage(squashAtomCommandFailure(opened), m) ??
        m(msg("Could not open a terminal to run the tests.")),
    );
  }
  try {
    const wrote = await runAtomCommand(
      appAtomRegistry,
      terminalEnvironment.write,
      {
        environmentId,
        input: {
          ...terminal,
          data: ` node dojo/run.mjs ${slug}${compileOnly ? " --compile" : ""} --run-id ${runId}; exit\r`,
        },
      },
      QUIET,
    );
    if (wrote._tag === "Failure") return failed(m(msg("Could not start the tests.")));
    const { timedOut, output } = await terminalFinished(environmentId, terminal.terminalId, cwd);
    if (timedOut) return failed(m(msg("The run took too long and was stopped.")));
    const read = await executeAtomQuery(
      appAtomRegistry,
      dojoFileAtom(
        environmentId,
        cwd,
        `${dojoProblemPath(slug)}/${compileOnly ? "compile" : "result"}.json`,
      ),
      { ...QUIET, refresh: true },
    );
    const text = read._tag === "Success" ? fileText(read) : null;
    if (text !== null && parseDojoResult(text)?.runId === runId) return null;
    return failed(output.slice(-600) || m(msg("The tests ended without a result.")), true);
  } finally {
    void runAtomCommand(
      appAtomRegistry,
      terminalEnvironment.close,
      { environmentId, input: { ...terminal, deleteHistory: true } },
      QUIET,
    );
  }
}
