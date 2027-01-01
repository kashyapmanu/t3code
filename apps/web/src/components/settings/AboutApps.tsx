import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import { releaseChannelOf } from "@t3tools/shared/releaseResource";
import { msg, T, useGT, useMessages } from "gt-react";
import { CheckIcon, CopyIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

import { RELEASE_CHANNEL } from "../../branding";
import { useCopyToClipboard } from "../../hooks/useCopyToClipboard";
import { useRunningAppVersion } from "../../state/desktopUpdate";
import { getDesktopUpdateReleaseUrl } from "../desktopUpdate.logic";
import { T3AppIcon } from "../T3AppIcon";
import { Button, InlineButton } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { useSettingsSearchTarget } from "./settingsLayout";

const REPOSITORY_URL = "https://github.com/pingdotgg/t3code";

function CopyableVersion({
  value,
  label,
  releaseUrl = null,
}: {
  readonly value: string;
  readonly label: string;
  /** Where the value leads. It then links there, and a button beside it copies. */
  readonly releaseUrl?: string | null;
}) {
  const gt = useGT();
  const messages = useMessages();
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const { copyToClipboard, isCopied: hasCopied } = useCopyToClipboard<string>({
    target: {
      target: "version",
      unavailableMessage: msg("Clipboard API is unavailable while copying version."),
      failureMessage: msg("Failed to copy version to the clipboard."),
    },
    onCopy: setCopiedValue,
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
  const isCopied = hasCopied && copiedValue === value;
  if (releaseUrl) {
    return (
      <span className="inline-flex min-w-0 items-center gap-1">
        <SharedTooltipTrigger
          render={
            <InlineButton
              tone="muted"
              aria-label={`${value}, ${gt`View release on GitHub`}`}
              render={<a href={releaseUrl} target="_blank" rel="noreferrer noopener" />}
            >
              <code className="text-xs [overflow-wrap:anywhere]">{value}</code>
            </InlineButton>
          }
          label={gt`View release on GitHub`}
        />
        <SharedTooltipTrigger
          render={
            <Button
              size="icon-micro"
              variant="ghost-muted"
              className="shrink-0"
              aria-label={isCopied ? gt`Copied` : label}
              onClick={() => copyToClipboard(value, value)}
            />
          }
          label={isCopied ? gt`Copied` : msg("Copy version")}
        >
          {isCopied ? <CheckIcon className="size-3" /> : <CopyIcon className="size-3" />}
        </SharedTooltipTrigger>
      </span>
    );
  }
  return (
    <SharedTooltipTrigger
      render={
        <InlineButton tone="muted" aria-label={label} onClick={() => copyToClipboard(value, value)}>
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
  // Dev and unversioned builds have no release, and preview releases stay drafts that 404 for users.
  const releaseUrl =
    RELEASE_CHANNEL === "dev" ||
    RELEASE_CHANNEL === "preview" ||
    releaseChannelOf(version) === "preview" ||
    version === "0.0.0"
      ? null
      : getDesktopUpdateReleaseUrl(version);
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
            <CopyableVersion
              value={version}
              label={gt`Copy version ${{ version }}`}
              releaseUrl={releaseUrl}
            />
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
