import { useGT, useMessages } from "gt-react";
import { CalendarClockIcon, ChartNoAxesColumnIcon } from "lucide-react";
import {
  SIDEBAR_NAVIGATION_ENTRIES,
  SIDEBAR_NAVIGATION_ENTRY_LABELS,
  useHiddenNavigationEntries,
} from "../../hooks/useHiddenNavigationEntries";
import { IssueGlyph } from "../issue/issuePresentation";
import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import { SettingsCheckboxMenu } from "./SettingsCheckboxMenu";
import { SettingResetButton, SettingsRow } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";

const NAVIGATION_ENTRY_ICONS = {
  pullRequests: PullRequestGlyph.pullRequest,
  issues: IssueGlyph.issue,
  scheduledTasks: CalendarClockIcon,
  usage: ChartNoAxesColumnIcon,
} as const;

export function SidebarNavigationSettings() {
  const gt = useGT();
  const m = useMessages();
  const setting = useSearchableSetting()("navigation-entries");
  const [hidden, setHidden] = useHiddenNavigationEntries();
  return (
    <SettingsRow
      {...setting}
      devicePreference
      resetAction={
        hidden.length > 0 ? (
          <SettingResetButton
            ariaLabel={gt`Show all navigation entries`}
            onClick={() => setHidden([])}
          />
        ) : null
      }
      control={
        <SettingsCheckboxMenu
          label={setting.title}
          options={SIDEBAR_NAVIGATION_ENTRIES.map((key) => {
            const Icon = NAVIGATION_ENTRY_ICONS[key];
            return {
              key,
              label: m(SIDEBAR_NAVIGATION_ENTRY_LABELS[key]),
              checked: !hidden.includes(key),
              icon: <Icon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />,
            };
          })}
          onChange={(entry, checked) =>
            setHidden((current) =>
              checked ? current.filter((value) => value !== entry) : [...current, entry],
            )
          }
        />
      }
    />
  );
}
