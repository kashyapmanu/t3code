import { T, useGT } from "gt-react";

import { Button } from "../ui/button";
import type { DojoAnswer, DojoNote } from "./dojoFiles";

export interface PlacedNote {
  /** Its place in the file, which answering needs. */
  readonly index: number;
  readonly note: DojoNote;
  /** Null once the code it quotes is gone. */
  readonly line: number | null;
}

function CodeLines({ sign, code }: { readonly sign: "-" | "+"; readonly code: string }) {
  return (
    <div className={sign === "-" ? "text-destructive-foreground" : "text-success-foreground"}>
      {code
        .replace(/\n$/, "")
        .split("\n")
        .map((line, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- lines are known by their place
          <div key={index} className="whitespace-pre">
            {`${sign} ${line}`}
          </div>
        ))}
    </div>
  );
}

/** The agent's notes and suggested changes. Nothing touches the code until one is accepted. */
export function DojoNotes({
  notes,
  canEdit,
  onShow,
  onAnswer,
}: {
  readonly notes: ReadonlyArray<PlacedNote>;
  readonly canEdit: boolean;
  readonly onShow: (note: DojoNote) => void;
  readonly onAnswer: (note: PlacedNote, answer: DojoAnswer) => void;
}) {
  const gt = useGT();
  return (
    <section
      aria-label={gt`Notes on your code`}
      className="max-h-1/3 shrink-0 overflow-auto border-t border-border/60 text-xs"
    >
      <ul>
        {notes.map((placed) => {
          const { index, note, line } = placed;
          return (
            <li
              key={`${index}:${note.code}`}
              className="space-y-1.5 border-b border-border/50 px-3 py-2 last:border-b-0"
            >
              <div className="flex items-start gap-2">
                {line === null ? null : (
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost-muted"
                    onClick={() => onShow(note)}
                  >
                    {gt`Line ${{ line }}`}
                  </Button>
                )}
                <p className="min-w-0 flex-1 py-1 break-words whitespace-pre-wrap">{note.text}</p>
                {note.suggest === undefined ? (
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost-muted"
                    disabled={!canEdit}
                    onClick={() => onAnswer(placed, "read")}
                  >
                    <T context="button, hides a note that was read">Got it</T>
                  </Button>
                ) : null}
              </div>
              {note.suggest === undefined ? null : (
                <>
                  <div dir="ltr" className="overflow-x-auto rounded-md bg-code px-2 py-1 font-mono">
                    <CodeLines sign="-" code={note.code} />
                    {note.suggest === "" ? null : <CodeLines sign="+" code={note.suggest} />}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={!canEdit || line === null}
                      onClick={() => onAnswer(placed, "accepted")}
                    >
                      <T context="button, applies a suggested code change">Accept</T>
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost-muted"
                      disabled={!canEdit}
                      onClick={() => onAnswer(placed, "declined")}
                    >
                      <T context="button, refuses a suggested code change">Decline</T>
                    </Button>
                    {line === null ? (
                      <span className="text-muted-foreground">
                        <T>Your code changed here, so this no longer fits.</T>
                      </span>
                    ) : null}
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
