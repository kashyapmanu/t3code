import { useAtomValue } from "@effect/atom-react";
import { revisionedQuery } from "@t3tools/client-runtime/state/revisionedQuery";
import { AuthFilesystemReadScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ProjectReadFileResult } from "@t3tools/contracts/project";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import { create } from "zustand";

import { projectEnvironment } from "~/state/projects";
import { useEnvironmentScope } from "~/state/session";

import { DOJO_CURRENT_PATH, fileText } from "./dojoFiles";

const NO_FILE_ATOM = Atom.make(AsyncResult.initial<ProjectReadFileResult, never>(false));

export const dojoFileAtom = (environmentId: EnvironmentId, cwd: string, relativePath: string) =>
  projectEnvironment.readFile({ environmentId, input: { cwd, relativePath, allowMissing: true } });

/** An optional file's text, read again whenever the thread changes the workspace. */
export function useDojoFile(
  environmentId: EnvironmentId,
  cwd: string,
  relativePath: string | null,
  revision: string | null,
) {
  const result = useAtomValue(
    relativePath === null
      ? NO_FILE_ATOM
      : revisionedQuery(dojoFileAtom(environmentId, cwd, relativePath), revision),
  );
  return { text: fileText(result), pending: result._tag === "Initial" };
}

/** A project has a Dojo once its folder says which problem is open, even if that is none. */
export function useDojoAvailable(
  environmentId: EnvironmentId | null,
  cwd: string | null | undefined,
): boolean {
  const canRead = useEnvironmentScope(environmentId, AuthFilesystemReadScope);
  return useAtomValue(
    environmentId !== null && cwd && canRead
      ? dojoFileAtom(environmentId, cwd, DOJO_CURRENT_PATH)
      : NO_FILE_ATOM,
    (result) => fileText(result) !== null,
  );
}

interface DojoPick {
  readonly slug: string;
  /** The problem the project had open then. A new one there ends the pick. */
  readonly over: string | null;
}

/** Problems picked by hand, kept while the tab is hidden. */
export const useDojoPicks = create<{
  readonly picks: Readonly<Record<string, DojoPick>>;
  readonly pick: (key: string, pick: DojoPick) => void;
}>()((set) => ({
  picks: {},
  pick: (key, pick) => set(({ picks }) => ({ picks: { ...picks, [key]: pick } })),
}));
