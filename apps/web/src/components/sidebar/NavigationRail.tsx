import { useLocation } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { MessagesSquareIcon } from "lucide-react";
import { memo, type MouseEvent } from "react";

import { isElectron } from "../../env";
import { useEnvironmentIdentificationMode } from "../../hooks/useSettings";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import { cn } from "../../lib/utils";
import { SidebarStageBackdrop, useSidebarStageBackdropVariant } from "../SidebarStageBackdrop";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
  useSidebarMobile,
} from "../ui/sidebar";
import { isSidebarUtilityPage, useNavigateToMainApp } from "./mainAppLocation";
import {
  SidebarAttentionBadge,
  useSidebarAttention,
  useSidebarAttentionSummary,
} from "./SidebarAttentionBadge";
import { SidebarHostPressureWarning } from "./SidebarHostPressureWarning";
import { SidebarProviderUpdatePill } from "./SidebarProviderUpdatePill";
import { SidebarThreadUndoNotice } from "./SidebarThreadUndoNotice";
import { SidebarUpdateArchitectureWarning, SidebarUpdatePill } from "./SidebarUpdatePill";
import { useNavigationDestinations, type NavigationDestination } from "./useNavigationDestinations";

function RailDestination({ destination }: { readonly destination: NavigationDestination }) {
  return (
    <SidebarMenuItem>
      <SharedTooltipTrigger
        render={
          <SidebarMenuButton
            aria-current={destination.isActive ? "page" : undefined}
            aria-label={destination.label}
            isActive={destination.isActive}
            onClick={destination.open}
            className="w-full"
            size="icon"
          >
            {destination.icon}
          </SidebarMenuButton>
        }
        label={destination.label}
        side="right"
      />
    </SidebarMenuItem>
  );
}

/** Goes back to the chats from any other page; among them, it shows or hides their list. */
function RailThreads({ threadsHidden }: { readonly threadsHidden: boolean }) {
  const gt = useGT();
  const { open, toggleSidebar } = useSidebar();
  const navigateToMainApp = useNavigateToMainApp();
  const isActive = useLocation({ select: ({ pathname }) => !isSidebarUtilityPage(pathname) });
  const attention = useSidebarAttention();
  const summary = useSidebarAttentionSummary(attention);
  // A list in view marks its own rows, so the count would only repeat them.
  const showsAttention = !open || threadsHidden;
  const label = gt`Threads`;
  const handleClick = (event: MouseEvent) => {
    if (isActive) toggleSidebar();
    else void navigateToMainApp({ fromKeyboard: event.detail === 0 });
  };
  return (
    <SidebarMenuItem>
      <SharedTooltipTrigger
        render={
          <SidebarMenuButton
            aria-current={isActive ? "page" : undefined}
            aria-label={showsAttention && summary ? `${label}. ${summary}` : label}
            isActive={isActive}
            onClick={handleClick}
            className="w-full"
            size="icon"
          >
            <MessagesSquareIcon />
          </SidebarMenuButton>
        }
        label={
          <>
            {label}
            {showsAttention && summary ? (
              <span className="block text-muted-foreground">{summary}</span>
            ) : null}
          </>
        }
        side="right"
      />
      {showsAttention ? <SidebarAttentionBadge attention={attention} surface="sidebar" /> : null}
    </SidebarMenuItem>
  );
}

/** The app's pages beside the sidebar, in view whether it is open or not. */
export const NavigationRail = memo(function NavigationRail(props: {
  /** Another list stands in the thread list's place. */
  readonly threadsHidden: boolean;
}) {
  // Phones keep these in the sidebar sheet's footer.
  return useSidebarMobile().isMobile ? null : <NavigationRailContent {...props} />;
});

function NavigationRailContent({ threadsHidden }: { readonly threadsHidden: boolean }) {
  const gt = useGT();
  const { open } = useSidebar();
  const { pages, settings } = useNavigationDestinations();
  const backdropVariant = useSidebarStageBackdropVariant(useEnvironmentIdentificationMode());
  return (
    <div
      {...workspaceAreaProps("navigation", 0, gt`Navigation`)}
      role="navigation"
      className={cn(
        // Above the sidebar, which slides out from under it. The clear border lets the page card's
        // outline show, and the padding keeps the icons centered.
        "relative z-20 hidden w-(--navigation-rail-offset) shrink-0 flex-col gap-4 border-r border-transparent bg-sidebar bg-clip-padding ps-(--navigation-rail-inset) pe-(--navigation-rail-inset-end) pb-(--sidebar-content-inset) text-sidebar-foreground surface-grain md:flex",
        "[[data-panel-animations=true]_&]:transition-[width,padding] [[data-panel-animations=true]_&]:duration-(--panel-animation-duration) [[data-panel-animations=true]_&]:ease-out",
        isElectron && "drag-region",
      )}
      data-navigation-rail=""
    >
      {backdropVariant ? (
        <div
          className={cn(
            "[[data-panel-animations=true]_&]:transition-opacity [[data-panel-animations=true]_&]:duration-(--panel-animation-duration)",
            !open && "opacity-0",
          )}
        >
          <SidebarStageBackdrop variant={backdropVariant} />
        </div>
      ) : null}
      {/* Starts level with the search row beside it. */}
      <SidebarMenu className="relative mt-[calc(var(--workspace-topbar-height)+2*var(--workspace-inset)+var(--sidebar-content-inset))]">
        <RailThreads threadsHidden={threadsHidden} />
        {pages.map((page) => (
          <RailDestination key={page.path} destination={page} />
        ))}
      </SidebarMenu>
      {/* Whatever comes and goes stacks above Settings, so Settings never moves. */}
      <div className="relative mt-auto flex flex-col gap-1">
        <SidebarMenu fadeItems className="*:mx-auto!">
          <SidebarThreadUndoNotice />
          <SidebarProviderUpdatePill />
          <SidebarUpdateArchitectureWarning />
          <SidebarHostPressureWarning />
          <SidebarUpdatePill />
        </SidebarMenu>
        <SidebarMenu>
          <RailDestination destination={settings} />
        </SidebarMenu>
      </div>
    </div>
  );
}
