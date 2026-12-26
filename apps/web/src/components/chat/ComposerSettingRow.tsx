import type { ReactNode } from "react";

/** One line of the composer's settings list: what it is, and the control that shows and changes it. */
export function ComposerSettingRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    // A control can decide on its own to show nothing, such as effort for a model without levels.
    <div className="flex min-h-8 min-w-0 items-center gap-4 ps-2 not-has-[button,[data-composer-context-control]]:hidden">
      <span className="shrink-0 text-muted-foreground text-sm">{label}</span>
      <div className="ms-auto flex min-w-0 items-center gap-1">{children}</div>
    </div>
  );
}
