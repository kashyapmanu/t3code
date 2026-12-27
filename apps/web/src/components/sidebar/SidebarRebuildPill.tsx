import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { useNavigate } from "@tanstack/react-router";
import { part, plural, T, useGT } from "gt-react";
import { CheckIcon, HammerIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

import { APP_VERSION } from "~/branding";
import {
  REBUILD_STORAGE_KEY,
  RebuildSchema,
  resolveRebuildPhase,
} from "~/customFrontendRebuild.logic";
import { resolveStaleCustomFrontend } from "~/customFrontendStale.logic";
import { useLocalStorage } from "~/hooks/useLocalStorage";
import { cn } from "~/lib/utils";
import { useRunningAppVersion } from "~/state/desktopUpdate";
import { useAllEnvironmentShellsBootstrapped, useQuietThreadShell } from "~/state/entities";
import { buildThreadRouteParams } from "~/threadRoutes";
import { dismissVersionMismatch, isVersionMismatchDismissed } from "~/versionSkew";
import {
  RebuildButton,
  RebuildDetails,
  RebuildMissingProject,
  RebuildSteps,
} from "../chat/CustomFrontendRebuild";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTitle, PopoverTrigger } from "../ui/popover";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import {
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebarMobile,
  useSidebarStatusPopupPlacement,
} from "../ui/sidebar";

/** Changes someone can see in this build, as its agent counted them; build.sh sets it. */
const UI_CHANGES = Number(import.meta.env.VITE_CUSTOM_FRONTEND_UI_CHANGES) || 0;

/** The custom frontend's place beside the app: behind it, being rebuilt, or just rebuilt. */
export function SidebarRebuildPill() {
  // A synchronous IPC call, so ask once per mount.
  const [customFrontend] = useState(() => window.desktopBridge?.isCustomFrontend?.() === true);
  return customFrontend ? <RebuildOffer /> : null;
}

function RebuildOffer() {
  const gt = useGT();
  const navigate = useNavigate();
  const placement = useSidebarStatusPopupPlacement();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const installedVersion = useRunningAppVersion();
  const [open, setOpen] = useState(false);
  const [, setDismissedKey] = useState<string | null>(null);
  const [rebuild, setRebuild] = useLocalStorage(REBUILD_STORAGE_KEY, null, RebuildSchema);
  const threadRef = rebuild ? scopeThreadRef(rebuild.environmentId, rebuild.threadId) : null;
  const thread = useQuietThreadShell(threadRef);
  const threadsLoaded = useAllEnvironmentShellsBootstrapped();
  // A dev server reports the manifest's version, not the release it runs beside.
  const buildVersion = import.meta.env.DEV ? undefined : APP_VERSION;
  const stale = resolveStaleCustomFrontend({
    customFrontend: true,
    installedVersion,
    buildVersion,
  });
  const phase = resolveRebuildPhase({
    installedVersion: stale?.installedVersion ?? null,
    buildVersion,
    rebuild,
    thread,
  });
  if (phase === null) return null;

  const openThread = () => {
    setOpen(false);
    if (isMobile) setOpenMobile(false);
    if (threadRef)
      void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(threadRef) });
  };

  const forget = () => {
    setOpen(false);
    setRebuild(null);
  };

  let title: string;
  let body: ReactNode = null;
  let actions: ReactNode;
  if (phase === "rebuilt") {
    const explore = UI_CHANGES > 0 && thread !== null;
    title = gt`Frontend rebuilt`;
    body = explore ? (
      <p className="mt-1 text-xs text-muted-foreground">
        {gt`${plural(
          { count: UI_CHANGES },
          {
            one: part`${{ count: UI_CHANGES }} UI change to look at`,
            other: part`${{ count: UI_CHANGES }} UI changes to look at`,
          },
        )}`}
      </p>
    ) : null;
    actions = (
      <>
        <Button size="xs" variant="ghost" onClick={forget}>
          <T>Dismiss</T>
        </Button>
        {explore ? (
          <Button
            size="xs"
            onClick={() => {
              openThread();
              setRebuild(null);
            }}
          >
            <T context="verb, looks at new features">Explore</T>
          </Button>
        ) : null}
      </>
    );
  } else if (phase !== "behind") {
    title =
      phase === "running"
        ? gt`Rebuilding your frontend`
        : phase === "needs-you"
          ? gt`The rebuild needs your answer`
          : gt`The rebuild stopped before it finished`;
    body = threadRef ? (
      <div className="text-xs">
        <RebuildSteps threadRef={threadRef} />
      </div>
    ) : null;
    actions = (
      <>
        {/* Forgets the attempt, so the button offers a new one. */}
        {phase === "stopped" ? (
          <Button size="xs" variant="ghost" onClick={() => setRebuild(null)}>
            {gt`Start over`}
          </Button>
        ) : null}
        <Button size="xs" variant="outline" onClick={openThread}>
          <T>Open thread</T>
        </Button>
      </>
    );
  } else {
    // A thread that has not loaded yet is not a missing one.
    if (!stale || (rebuild && !threadsLoaded)) return null;
    const dismissalKey = `custom-frontend:${stale.installedVersion}`;
    if (isVersionMismatchDismissed(dismissalKey)) return null;
    title = gt`Your frontend is behind the app`;
    body = (
      <div className="text-xs">
        <p className="mt-1 text-muted-foreground empty:hidden">
          <RebuildMissingProject />
        </p>
        <RebuildDetails {...stale} />
      </div>
    );
    actions = (
      <>
        <Button
          size="xs"
          variant="ghost"
          onClick={() => {
            setOpen(false);
            dismissVersionMismatch(dismissalKey);
            setDismissedKey(dismissalKey);
          }}
        >
          <T>Dismiss</T>
        </Button>
        <RebuildButton {...stale} onStarted={setRebuild} />
      </>
    );
  }

  const Icon = phase === "rebuilt" ? CheckIcon : HammerIcon;
  return (
    <SidebarMenuItem
      data-sidebar-update=""
      className="ms-auto shrink-0 [[data-sidebar-update]+&]:ms-0"
    >
      <Popover open={open} onOpenChange={setOpen}>
        <SharedTooltipTrigger
          render={
            <PopoverTrigger
              render={
                <SidebarMenuButton aria-label={title} isActive={open} size="icon" type="button" />
              }
            />
          }
          label={title}
          side={placement.side}
        >
          <Icon />
          {phase === "behind" || phase === "needs-you" || phase === "stopped" ? (
            <span
              aria-hidden
              className={cn(
                "absolute top-1 right-1 size-2 rounded-full ring-2 ring-sidebar",
                phase === "behind" && "bg-foreground",
                phase === "needs-you" && "bg-warning",
                phase === "stopped" && "bg-destructive",
              )}
            />
          ) : null}
        </SharedTooltipTrigger>
        <PopoverPopup {...placement} padding="compact" width="md">
          <PopoverTitle>{title}</PopoverTitle>
          {body}
          <div className="mt-3 flex justify-end gap-2">{actions}</div>
        </PopoverPopup>
      </Popover>
    </SidebarMenuItem>
  );
}
