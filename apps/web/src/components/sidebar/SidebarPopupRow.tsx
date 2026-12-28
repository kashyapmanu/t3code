import { Fragment, type MouseEvent, type ReactNode } from "react";

import { cn } from "~/lib/utils";
import { textDirection } from "~/textDirection";

/** A two-line row in a sidebar popup: the row opens something, and its action stands beside it. */
export function SidebarPopupRow(props: {
  readonly title: string;
  /** Joined on the second line; empty ones are left out. */
  readonly details: ReadonlyArray<string | null | undefined>;
  readonly problem?: boolean;
  readonly disabled?: boolean;
  readonly onClick: (event: MouseEvent<HTMLElement>) => void;
  readonly onAuxClick?: (event: MouseEvent<HTMLElement>) => void;
  readonly action: ReactNode;
}) {
  // A project may share its machine's name; saying it once is enough.
  const details = [...new Set(props.details.filter((detail) => detail != null && detail !== ""))];
  return (
    <li className="-mx-2 flex items-center gap-2 rounded-md pe-2 hover:bg-accent">
      <button
        type="button"
        className="min-w-0 flex-1 cursor-pointer rounded-md py-1.5 ps-2 text-start outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-default"
        disabled={props.disabled}
        onClick={props.onClick}
        onAuxClick={props.onAuxClick}
      >
        <span dir={textDirection(props.title)} className="block truncate text-sm leading-5">
          {props.title}
        </span>
        <span
          dir="auto"
          className={cn(
            "block truncate text-xs leading-4",
            props.problem ? "text-destructive-foreground" : "text-muted-foreground",
          )}
        >
          {details.map((detail, index) => (
            <Fragment key={detail}>
              {index > 0 ? " · " : null}
              <bdi>{detail}</bdi>
            </Fragment>
          ))}
        </span>
      </button>
      <div className="shrink-0">{props.action}</div>
    </li>
  );
}
