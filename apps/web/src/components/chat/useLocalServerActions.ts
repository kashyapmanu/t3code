import { useAtomValue } from "@effect/atom-react";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { AuthPreviewOperateScope, AuthTerminalOperateScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { DiscoveredLocalServer } from "@t3tools/contracts/preview";
import { isLoopbackHost } from "@t3tools/shared/preview";
import { useGT, useMessages } from "gt-react";
import { type MouseEvent, useState } from "react";

import {
  resolveExternalServerUrl,
  tunnelsEnvironmentLoopback,
} from "../../browser/browserTargetResolver";
import { readLocalApi } from "../../localApi";
import { readEnvironment } from "../../state/environments";
import {
  canForwardPorts,
  forwardedUrl,
  forwardPort,
  useForwardLocality,
} from "../../state/portForwards";
import { environmentPresentations } from "../../state/presentation";
import { previewEnvironment } from "../../state/preview";
import { useEnvironmentScope } from "../../state/session";
import { useAtomCommand } from "../../state/use-atom-command";
import { openDiscoveredPort } from "../preview/openDiscoveredPort";
import { stackedThreadToast, toastManager } from "../ui/toast";

export const localServerKey = (server: DiscoveredLocalServer) => `${server.pid}:${server.port}`;

/** Like links: modified and middle clicks go to the system browser. */
export const opensServerExternally = (event: MouseEvent<HTMLElement>) =>
  event.metaKey || event.ctrlKey || event.button === 1;

/** Opening and stopping one environment's dev servers, wherever they are listed. */
export function useLocalServerActions(environmentId: EnvironmentId) {
  const m = useMessages();
  const gt = useGT();
  const canOpen = useEnvironmentScope(environmentId, AuthPreviewOperateScope);
  const canStop = useAtomValue(previewEnvironment.stopLocalServer.permissionAtom(environmentId));
  const presentationAtom = environmentPresentations.presentationAtom(environmentId);
  const supportsStop = useAtomValue(
    presentationAtom,
    (presentation) => presentation?.serverConfig?.environment.capabilities.localServerStop === true,
  );
  const canForwardEnv = useAtomValue(
    presentationAtom,
    (presentation) =>
      presentation?.connection.phase === "connected" && canForwardPorts(presentation),
  );
  const forwardable = useEnvironmentScope(environmentId, AuthTerminalOperateScope) && canForwardEnv;
  const locality = useForwardLocality(forwardable ? environmentId : null);
  const openPreview = useAtomCommand(previewEnvironment.open, { reportFailure: false });
  const stopServer = useAtomCommand(previewEnvironment.stopLocalServer, {
    label: "thread server stop",
  });
  const [stoppingKey, setStoppingKey] = useState<string | null>(null);

  const reportFailure = (title: string, error: unknown) => {
    toastManager.add(
      stackedThreadToast({
        type: "error",
        title,
        description: thrownErrorMessage(error, m) ?? String(error),
      }),
    );
  };

  const open = async (
    threadRef: ScopedThreadRef,
    server: DiscoveredLocalServer,
    event: MouseEvent<HTMLElement>,
  ) => {
    if (event.button > 1) return;
    if (opensServerExternally(event)) {
      event.preventDefault();
      // This machine's browser reaches another environment's loopback only through a forward.
      // Starting a forward runs the probe; only a confirmed local environment opens directly.
      const forwarding = forwardable && locality !== "local";
      const url = forwarding
        ? await forwardPort(environmentId, server.port, m).then(
            (forward) => forwardedUrl(forward, server.url),
            (error: unknown) => {
              reportFailure(gt`Could not forward port ${{ port: server.port }}`, error);
              return null;
            },
          )
        : resolveExternalServerUrl(environmentId, server.url);
      if (url === null) return;
      // Without a forward, a remote environment's localhost would open this machine's instead.
      if (
        !forwarding &&
        locality !== "local" &&
        tunnelsEnvironmentLoopback(readEnvironment(environmentId)?.entry.target) &&
        isLoopbackHost(new URL(url).hostname)
      ) {
        reportFailure(
          gt`Unable to open in browser`,
          new Error(
            gt`localhost:${{ port: server.port }} runs on another machine, and port forwarding isn't available for it right now.`,
          ),
        );
        return;
      }
      await readLocalApi()
        ?.shell.openExternal(url)
        .catch((error: unknown) => reportFailure(gt`Unable to open in browser`, error));
      return;
    }
    const result = await openDiscoveredPort({ threadRef, port: server, openPreview });
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      reportFailure(gt`Unable to open preview`, squashAtomCommandFailure(result));
    }
  };

  const stop = async (server: DiscoveredLocalServer) => {
    if (server.pid === null || stoppingKey !== null) return;
    setStoppingKey(localServerKey(server));
    const result = await stopServer({
      environmentId,
      input: { pid: server.pid, port: server.port },
    });
    setStoppingKey(null);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      reportFailure(gt`Could not stop server`, squashAtomCommandFailure(result));
    }
  };

  return {
    canOpen,
    canForward: locality === "remote",
    isStoppable: (server: DiscoveredLocalServer) => canStop && supportsStop && server.pid !== null,
    open,
    reportFailure,
    stop,
    stoppingKey,
  };
}
