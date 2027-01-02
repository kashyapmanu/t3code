import { FlaskConicalIcon } from "lucide-react";
import { T, useGT } from "gt-react";

import { isElectron } from "~/env";
import {
  updateClientSettings,
  useClientSettings,
  useClientSettingsHydrationStatus,
} from "~/hooks/useSettings";
import { isMacPlatform } from "~/lib/utils";
import { hasDesktopNotifications, hasNotificationSound } from "~/threadNotifications";
import { threadPopoutsSupported } from "~/threadPopoutStore";
import { Button } from "../ui/button";
import { Switch } from "../ui/switch";
import { ScopedSwitch } from "./ScopedSwitch";
import { DeviceSwitchRow } from "./SettingsFields";
import { SettingsNote } from "./SettingsNote";
import { SettingsPageContainer, SettingsRow, SettingsSection } from "./settingsLayout";
import { useSearchableSetting, useSettingsSubsection } from "./settingsSearch";
import { useNotificationMode } from "./useNotificationMode";
import { useScopedSettings, useUpdateScopedSettings } from "./useScopedSettings";

export function LabsSettingsPanel() {
  const subsection = useSettingsSubsection();
  return (
    <SettingsPageContainer banner={<LabsNotice />}>
      <SettingsSection {...subsection("beta")} hideTitle>
        <BroadcastModeRow />
        {threadPopoutsSupported ? <ThreadPopoutWindowsRow /> : null}
        <WorkflowsRow />
        <BackgroundCompactionRow />
        <CaptainsRow />
        <FoldBackgroundUpdatesRow />
        {isElectron && !isMacPlatform(navigator.platform) ? <KeepRunningInTrayRow /> : null}
      </SettingsSection>
    </SettingsPageContainer>
  );
}

function LabsNotice() {
  const hydrationStatus = useClientSettingsHydrationStatus();
  const dismissed = useClientSettings((settings) => settings.labsWarningAccepted);
  if (hydrationStatus === "pending" || dismissed) return null;
  return (
    <SettingsNote
      icon={FlaskConicalIcon}
      title={<T>Still being tried out</T>}
      action={
        <Button
          onClick={() => void updateClientSettings({ labsWarningAccepted: true })}
          size="sm"
          variant="outline"
        >
          <T>Got it</T>
        </Button>
      }
    >
      <T>These features can change, break, or go away.</T>
    </SettingsNote>
  );
}

function CaptainsRow() {
  const searchableSetting = useSearchableSetting();
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();
  const gt = useGT();
  return (
    <SettingsRow
      serverScoped
      {...searchableSetting("captains")}
      settingKeys={["captainsEnabled"]}
      description={
        <>
          {gt`Let one thread run your other threads for you.`}{" "}
          <T>
            Inspired by{" "}
            <a
              className="underline underline-offset-2 hover:text-foreground"
              href="https://docs.capy.ai/captains"
              target="_blank"
              rel="noreferrer noopener"
            >
              Captains in Capy
            </a>
            .
          </T>
        </>
      }
      control={
        <ScopedSwitch
          settingKeys={["captainsEnabled"]}
          checked={settings.captainsEnabled}
          onCheckedChange={(checked) => updateSettings({ captainsEnabled: Boolean(checked) })}
          aria-label={gt`T3 Captains`}
        />
      }
    />
  );
}

function BroadcastModeRow() {
  const gt = useGT();
  return (
    <DeviceSwitchRow
      id="broadcast-mode"
      settingKey="broadcastMode"
      description={gt`Hides emails, IP addresses and API keys on screen, for streaming. It can miss some. Sent and copied text stays as it is.`}
    />
  );
}

function KeepRunningInTrayRow() {
  const searchableSetting = useSearchableSetting();
  const { mode, setMode, requesting, permissionMessage } = useNotificationMode();
  const gt = useGT();
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();
  return (
    <SettingsRow
      {...searchableSetting("keep-running-in-tray")}
      devicePreference
      description={
        navigator.platform.toLowerCase().includes("linux")
          ? gt`Keep T3 Code in the system tray when closed. Quits normally if no tray exists.`
          : gt`Keep T3 Code in the system tray when closed so agents stay active.`
      }
      status={permissionMessage}
      control={
        <>
          {settings.keepRunningInTray && !hasDesktopNotifications(mode) ? (
            <Button
              size="xs"
              disabled={requesting}
              onClick={() =>
                void setMode(
                  hasNotificationSound(mode) ? "notifications-and-sound" : "notifications",
                )
              }
            >
              <T>Turn on notifications</T>
            </Button>
          ) : null}
          <Switch
            checked={settings.keepRunningInTray}
            onCheckedChange={(checked) => updateSettings({ keepRunningInTray: Boolean(checked) })}
            aria-label={gt`Keep running in tray`}
          />
        </>
      }
    />
  );
}

function ThreadPopoutWindowsRow() {
  const gt = useGT();
  return (
    <DeviceSwitchRow
      id="thread-popout-windows"
      settingKey="threadPopoutWindowsEnabled"
      description={gt`Open a thread in its own window, from its title or right-click menu.`}
    />
  );
}

function FoldBackgroundUpdatesRow() {
  const gt = useGT();
  return (
    <DeviceSwitchRow
      id="fold-background-updates"
      settingKey="foldBackgroundUpdates"
      description={gt`Fold short subagent and pull request updates once a newer reply replaces them. Expand the work duration to see them again.`}
    />
  );
}

function WorkflowsRow() {
  const searchableSetting = useSearchableSetting();
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();
  const gt = useGT();
  return (
    <SettingsRow
      serverScoped
      {...searchableSetting("workflows-beta")}
      settingKeys={["workflowsEnabled"]}
      description={gt`Run steps from files in the workflows folder of the T3 home folder. Open them from the command palette. While off, runs wait.`}
      control={
        <ScopedSwitch
          settingKeys={["workflowsEnabled"]}
          checked={settings.workflowsEnabled}
          onCheckedChange={(checked) => updateSettings({ workflowsEnabled: Boolean(checked) })}
          aria-label={gt`Workflows`}
        />
      }
    />
  );
}

function BackgroundCompactionRow() {
  const searchableSetting = useSearchableSetting();
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();
  const gt = useGT();
  return (
    <SettingsRow
      serverScoped
      {...searchableSetting("background-compaction-beta")}
      settingKeys={["backgroundCompactionEnabled"]}
      description={gt`Shortens context while the agent works, so it pauses less. For Codex, Claude, Pi and OpenCode, from the next turn or server start.`}
      control={
        <ScopedSwitch
          settingKeys={["backgroundCompactionEnabled"]}
          checked={settings.backgroundCompactionEnabled}
          onCheckedChange={(checked) =>
            updateSettings({ backgroundCompactionEnabled: Boolean(checked) })
          }
          aria-label={gt`Background compaction`}
        />
      }
    />
  );
}
