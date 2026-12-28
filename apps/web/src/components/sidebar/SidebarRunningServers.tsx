import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { DiscoveredLocalServer } from "@t3tools/contracts/preview";
import { useNavigate } from "@tanstack/react-router";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import { T, useGT } from "gt-react";
import { ServerIcon } from "lucide-react";
import { type MouseEvent, useState } from "react";

import { useProjects, useQuietThreadShell } from "../../state/entities";
import { environmentIdsKey } from "../../state/environmentAtomList";
import { useConnectedEnvironmentIds, useEnvironmentLabel } from "../../state/environments";
import { previewEnvironment } from "../../state/preview";
import { environmentThreadShells } from "../../state/threads";
import { buildThreadRouteParams } from "../../threadRoutes";
import {
  localServerKey,
  opensServerExternally,
  useLocalServerActions,
} from "../chat/useLocalServerActions";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTitle, PopoverTrigger } from "../ui/popover";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import {
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebarMobile,
  useSidebarStatusPopupPlacement,
} from "../ui/sidebar";
import { SidebarPopupRow } from "./SidebarPopupRow";

interface ThreadServer {
  readonly threadRef: ScopedThreadRef;
  readonly server: DiscoveredLocalServer;
}

const threadServersAtom = Atom.family((key: string) =>
  Atom.make((get) => {
    const environmentIds = key === "" ? [] : (key.split("\n") as Array<EnvironmentId>);
    return environmentIds.flatMap((environmentId): ReadonlyArray<ThreadServer> => {
      const result = get(previewEnvironment.discoveredServers({ environmentId, input: {} }));
      const list = AsyncResult.getOrElse(result, () => null);
      return (list?.servers ?? []).flatMap((server) => {
        const threadId = server.terminal?.threadId ?? server.agent?.threadId;
        if (!threadId) return [];
        const threadRef = scopeThreadRef(environmentId, threadId);
        // Another T3 Code on the same machine marks its servers the same way; those are not ours to stop.
        return get(environmentThreadShells.quietThreadShellAtom(threadRef)) === null
          ? []
          : [{ threadRef, server }];
      });
    });
  }).pipe(Atom.withLabel(`web-sidebar-thread-servers:${key}`)),
);

/** Dev servers that threads started, on every connected machine. Gone while none run. */
export function SidebarRunningServers() {
  const gt = useGT();
  const placement = useSidebarStatusPopupPlacement();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const [open, setOpen] = useState(false);
  const servers = useAtomValue(threadServersAtom(environmentIdsKey(useConnectedEnvironmentIds())));
  // An open popup outlives its last server, so stopping it does not pull the popup away.
  if (servers.length === 0 && !open) return null;
  const label = gt`Running servers`;
  const leave = () => {
    setOpen(false);
    if (isMobile) setOpenMobile(false);
  };
  return (
    <SidebarMenuItem className="shrink-0">
      <Popover open={open} onOpenChange={setOpen}>
        <SharedTooltipTrigger
          render={
            <PopoverTrigger
              render={
                <SidebarMenuButton aria-label={label} isActive={open} size="icon" type="button" />
              }
            />
          }
          label={label}
          side={placement.side}
        >
          <ServerIcon />
        </SharedTooltipTrigger>
        <PopoverPopup {...placement} padding="compact" width="md">
          <PopoverTitle>{label}</PopoverTitle>
          {servers.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">
              <T>No servers are running.</T>
            </p>
          ) : (
            <ul className="mt-1.5">
              {servers.map(({ threadRef, server }) => (
                <ServerRow
                  key={`${threadRef.environmentId}:${localServerKey(server)}`}
                  threadRef={threadRef}
                  server={server}
                  onLeave={leave}
                />
              ))}
            </ul>
          )}
        </PopoverPopup>
      </Popover>
    </SidebarMenuItem>
  );
}

function ServerRow({
  threadRef,
  server,
  onLeave,
}: ThreadServer & { readonly onLeave: () => void }) {
  const gt = useGT();
  const navigate = useNavigate();
  const { canOpen, isStoppable, open, stop, stoppingKey } = useLocalServerActions(
    threadRef.environmentId,
  );
  const thread = useQuietThreadShell(threadRef);
  const project = useProjects().find(
    (candidate) =>
      candidate.environmentId === threadRef.environmentId && candidate.id === thread?.projectId,
  );
  const machine = useEnvironmentLabel(threadRef.environmentId);
  const showsMachine = useConnectedEnvironmentIds().length > 1;
  const address = `localhost:${server.port}`;

  const openServer = async (event: MouseEvent<HTMLElement>) => {
    if (event.button > 1) return;
    if (!opensServerExternally(event)) {
      onLeave();
      // The browser panel belongs to the thread, so show that first.
      await navigate({
        to: "/$environmentId/$threadId",
        params: buildThreadRouteParams(threadRef),
      });
    }
    await open(threadRef, server, event);
  };

  return (
    <SidebarPopupRow
      title={address}
      details={[
        // First, because an agent's own tools listen too, and their name tells them apart.
        server.processName,
        thread?.title,
        project?.title,
        showsMachine ? machine : null,
      ]}
      disabled={!canOpen}
      onClick={(event) => void openServer(event)}
      onAuxClick={(event) => void openServer(event)}
      action={
        isStoppable(server) ? (
          <Button
            aria-label={gt`Stop localhost:${{ port: server.port }}`}
            disabled={stoppingKey !== null}
            onClick={() => void stop(server)}
            size="xs"
            variant="outline"
          >
            <T context="verb, stops a dev server">Stop</T>
          </Button>
        ) : null
      }
    />
  );
}
