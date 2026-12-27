import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import { msg, T, useGT, useMessages } from "gt-react";
import type { ReactNode } from "react";

import { useCopyToClipboard } from "../../hooks/useCopyToClipboard";
import { useRunningAppVersion } from "../../state/desktopUpdate";
import { T3AppIcon } from "../T3AppIcon";
import { Button, InlineButton } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { useSettingsSearchTarget } from "./settingsLayout";

const REPOSITORY_URL = "https://github.com/pingdotgg/t3code";

function CopyableVersion({ value, label }: { readonly value: string; readonly label: string }) {
  const gt = useGT();
  const messages = useMessages();
  const { copyToClipboard } = useCopyToClipboard<void>({
    target: {
      target: "version",
      unavailableMessage: msg("Clipboard API is unavailable while copying version."),
      failureMessage: msg("Failed to copy version to the clipboard."),
    },
    onError: (error) => {
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: gt`Could not copy version`,
          description: thrownErrorMessage(error, messages),
        }),
      );
    },
  });
  return (
    <SharedTooltipTrigger
      render={
        <InlineButton
          tone="muted"
          aria-label={label}
          onClick={() => copyToClipboard(value, undefined)}
        >
          <code className="text-xs [overflow-wrap:anywhere]">{value}</code>
        </InlineButton>
      }
      label={<T>Copy version</T>}
    />
  );
}

/** The app: its version, its updates and where it comes from. */
export function AboutApps({
  id,
  updateNote,
  updateAction,
}: {
  readonly id?: string | undefined;
  readonly updateNote?: ReactNode;
  readonly updateAction?: ReactNode;
}) {
  const gt = useGT();
  const version = useRunningAppVersion();
  const targetRef = useSettingsSearchTarget<HTMLElement>(id);
  return (
    <article
      id={id}
      ref={targetRef}
      tabIndex={-1}
      className="flex min-w-0 flex-col rounded-2xl border border-border/70 bg-card p-5 outline-none"
    >
      <div className="flex items-center gap-4">
        <span aria-hidden className="size-14 shrink-0">
          <T3AppIcon className="size-full rounded-xl" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">T3 Code</h2>
          <div className="flex min-w-0 items-baseline gap-1.5 text-xs text-muted-foreground">
            <span>
              <T>Version</T>
            </span>
            <CopyableVersion value={version} label={gt`Copy version ${{ version }}`} />
          </div>
        </div>
      </div>
      {updateNote ? <div className="mt-4 text-xs text-muted-foreground">{updateNote}</div> : null}
      <div className="flex flex-wrap items-center gap-2 pt-5">
        {updateAction}
        <Button
          size="sm"
          variant="outline"
          render={<a href={REPOSITORY_URL} target="_blank" rel="noreferrer noopener" />}
        >
          GitHub
        </Button>
      </div>
    </article>
  );
}
