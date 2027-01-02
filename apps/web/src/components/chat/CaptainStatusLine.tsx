import { captainStatusText, type CaptainStatus } from "@t3tools/client-runtime/state/captain";
import { T, useMessages } from "gt-react";

import { InlineButton } from "../ui/button";
import { TraceSignal } from "./TraceSignal";

/** The last line of a captain's chat while anything is still going on, or went wrong. */
export function CaptainStatusLine(props: {
  readonly status: CaptainStatus;
  readonly onShowActivity: () => void;
}) {
  const m = useMessages();
  const { status } = props;
  return (
    <div
      data-captain-status={status.kind}
      className="mx-auto flex h-10 w-full max-w-(--chat-content-max-width) items-start px-1 pt-1 text-xs text-muted-foreground"
    >
      {status.kind === "working" ? (
        // The pill above the composer shows it. The line keeps its room, so nothing jumps.
        <span role="status" className="sr-only">
          {captainStatusText(status, m)}
        </span>
      ) : status.kind === "threads" ? (
        <span role="status" className="flex h-4 items-center gap-1.5 tabular-nums">
          {status.needsYou ? (
            <TraceSignal pattern="ask" className="size-3.5 text-warning" />
          ) : (
            <TraceSignal pattern="work" live className="size-3.5" />
          )}
          {status.label.replaceAll(" · ", ", ")}
        </span>
      ) : (
        <span className="flex items-center gap-1.5">
          {captainStatusText(status, m)}
          <InlineButton onClick={props.onShowActivity}>
            <T>Show its activity</T>
          </InlineButton>
        </span>
      )}
    </div>
  );
}
