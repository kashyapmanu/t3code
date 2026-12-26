import { useGT } from "gt-react";

import {
  DEFAULT_THREAD_DETAILS_OPEN,
  useThreadDetailsOpenByDefault,
} from "../../threadDetailsPreferences";
import { Switch } from "../ui/switch";
import { SettingResetButton, SettingsRow } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";

export function ThreadDetailsOpenRow() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const [open, setOpen] = useThreadDetailsOpenByDefault();
  return (
    <SettingsRow
      {...searchableSetting("thread-details-open")}
      description={gt`Open the thread details card in every thread that has room for it. You can still show or hide it in each thread.`}
      resetAction={
        open !== DEFAULT_THREAD_DETAILS_OPEN ? (
          <SettingResetButton
            ariaLabel={gt`Reset showing thread details to default`}
            onClick={() => setOpen(DEFAULT_THREAD_DETAILS_OPEN)}
          />
        ) : null
      }
      control={
        <Switch
          checked={open}
          onCheckedChange={(checked) => setOpen(Boolean(checked))}
          aria-label={gt`Show thread details by default`}
        />
      }
    />
  );
}
