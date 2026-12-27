import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { useNavigate } from "@tanstack/react-router";
import { part, plural, T, useGT } from "gt-react";
import { CheckIcon, RefreshCwIcon } from "lucide-react";
import { useState } from "react";

import { APP_VERSION } from "~/branding";
import {
  REBUILD_STORAGE_KEY,
  RebuildSchema,
  resolveRebuildPhase,
} from "~/customFrontendRebuild.logic";
import { resolveStaleCustomFrontend } from "~/customFrontendStale.logic";
import { useLocalStorage } from "~/hooks/useLocalStorage";
import { useRunningAppVersion } from "~/state/desktopUpdate";
import { useAllEnvironmentShellsBootstrapped, useQuietThreadShell } from "~/state/entities";
import { buildThreadRouteParams } from "~/threadRoutes";
import { dismissVersionMismatch, isVersionMismatchDismissed } from "~/versionSkew";
import { Button } from "../ui/button";
import type { ComposerBannerStackItem } from "./ComposerBannerStack";
import {
  RebuildButton,
  RebuildDetails,
  RebuildInlinePickers,
  RebuildMissingProject,
  RebuildSteps,
} from "./CustomFrontendRebuild";

/** Changes someone can see in this build, as its agent counted them; build.sh sets it. */
const UI_CHANGES = Number(import.meta.env.VITE_CUSTOM_FRONTEND_UI_CHANGES) || 0;

/** The custom frontend's place beside the app: behind it, being rebuilt, or just rebuilt. */
export function useCustomFrontendStaleBanner(): ComposerBannerStackItem | null {
  const gt = useGT();
  const navigate = useNavigate();
  const installedVersion = useRunningAppVersion();
  // A synchronous IPC call, so ask once per mount.
  const [customFrontend] = useState(() => window.desktopBridge?.isCustomFrontend?.() === true);
  const [, setDismissedKey] = useState<string | null>(null);
  const [rebuild, setRebuild] = useLocalStorage(REBUILD_STORAGE_KEY, null, RebuildSchema);
  const threadRef =
    customFrontend && rebuild ? scopeThreadRef(rebuild.environmentId, rebuild.threadId) : null;
  const thread = useQuietThreadShell(threadRef);
  const threadsLoaded = useAllEnvironmentShellsBootstrapped();
  // A dev server reports the manifest's version, not the release it runs beside.
  const buildVersion = import.meta.env.DEV ? undefined : APP_VERSION;
  if (!customFrontend) return null;
  const stale = resolveStaleCustomFrontend({ customFrontend, installedVersion, buildVersion });
  const phase = resolveRebuildPhase({
    installedVersion: stale?.installedVersion ?? null,
    buildVersion,
    rebuild,
    thread,
  });
  if (phase === null) return null;

  const openThread = () => {
    if (threadRef)
      void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(threadRef) });
  };
  const item = {
    id: `custom-frontend-${phase}`,
    variant: "default",
    group: "environment",
    passive: true,
    startsClosed: true,
  } as const;
  const openThreadButton = (
    <Button size="xs-pill" variant="ghost-muted" onClick={openThread}>
      <T>Open thread</T>
    </Button>
  );

  if (phase === "rebuilt") {
    const explore = UI_CHANGES > 0 && thread !== null;
    return {
      ...item,
      icon: <CheckIcon />,
      title: gt`Frontend rebuilt`,
      description: explore
        ? gt`${plural(
            { count: UI_CHANGES },
            {
              one: part`${{ count: UI_CHANGES }} UI change to look at`,
              other: part`${{ count: UI_CHANGES }} UI changes to look at`,
            },
          )}`
        : undefined,
      actions: explore ? (
        <Button
          size="xs-pill"
          onClick={() => {
            openThread();
            setRebuild(null);
          }}
        >
          <T context="verb, looks at new features">Explore</T>
        </Button>
      ) : undefined,
      dismissLabel: gt`Dismiss update notice`,
      onDismiss: () => setRebuild(null),
    };
  }
  if (phase === "running" || phase === "needs-you" || phase === "stopped") {
    return {
      ...item,
      icon: <RefreshCwIcon />,
      title:
        phase === "running"
          ? gt`Rebuilding your frontend`
          : phase === "needs-you"
            ? gt`The rebuild needs your answer`
            : gt`The rebuild stopped before it finished`,
      children: threadRef ? <RebuildSteps threadRef={threadRef} /> : undefined,
      actions: openThreadButton,
      // Forgets the attempt, so the notice offers a new one.
      ...(phase === "stopped"
        ? { dismissLabel: gt`Start over`, onDismiss: () => setRebuild(null) }
        : {}),
    };
  }
  // A thread that has not loaded yet is not a missing one.
  if (!stale || (rebuild && !threadsLoaded)) return null;
  const dismissalKey = `custom-frontend:${stale.installedVersion}`;
  if (isVersionMismatchDismissed(dismissalKey)) return null;
  return {
    ...item,
    icon: <RefreshCwIcon />,
    title: gt`Your frontend is behind the app`,
    description: <RebuildMissingProject />,
    children: <RebuildDetails {...stale} />,
    actions: (
      <>
        <RebuildInlinePickers />
        <RebuildButton {...stale} onStarted={setRebuild} />
      </>
    ),
    dismissLabel: gt`Dismiss update notice`,
    onDismiss: () => {
      dismissVersionMismatch(dismissalKey);
      setDismissedKey(dismissalKey);
    },
  };
}
