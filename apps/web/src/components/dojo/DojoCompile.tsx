import { T, useGT } from "gt-react";
import { CheckIcon } from "lucide-react";

import { Button } from "../ui/button";
import type { DojoResult } from "./dojoFiles";

export type ShowLine = (line: number, column?: number) => void;

/** Where something went wrong in the code, and the way there. */
export function LineButton({
  line,
  column,
  onShowLine,
}: {
  readonly line: number;
  readonly column?: number | undefined;
  readonly onShowLine: ShowLine;
}) {
  const gt = useGT();
  return (
    <Button type="button" size="xs" variant="ghost-muted" onClick={() => onShowLine(line, column)}>
      {gt`Line ${{ line }}`}
    </Button>
  );
}

/** What the compiler said the last time the code was compiled or run. */
export function DojoCompile({
  result,
  stale,
  onShowLine,
}: {
  readonly result: DojoResult;
  /** The code changed since. */
  readonly stale: boolean;
  readonly onShowLine: ShowLine;
}) {
  if (result.status === "done") {
    return (
      <p
        role="status"
        className="flex shrink-0 items-center gap-2 border-t border-border/60 px-3 py-2 text-xs"
      >
        <CheckIcon aria-hidden="true" className="size-3.5 text-success" />
        <T>Compiles without errors</T>
      </p>
    );
  }
  return (
    <div
      role="alert"
      className="max-h-2/5 shrink-0 overflow-auto border-t border-border/60 px-3 py-2 text-xs"
    >
      {stale ? (
        <p className="pb-1 text-muted-foreground">
          <T>Code changed since this check</T>
        </p>
      ) : null}
      {result.message === undefined ? null : (
        <p className="whitespace-pre-wrap text-destructive">{result.message}</p>
      )}
      <ul className="space-y-1">
        {result.errors?.map(({ line, column, message }) => (
          <li key={`${line}:${column}:${message}`} className="flex items-start gap-1">
            <LineButton line={line} column={column} onShowLine={onShowLine} />
            <span className="min-w-0 flex-1 py-1 break-words whitespace-pre-wrap text-destructive">
              {message}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
