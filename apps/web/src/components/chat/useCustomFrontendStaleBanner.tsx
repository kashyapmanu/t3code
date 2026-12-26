import { useGT } from "gt-react";
import { RefreshCwIcon } from "lucide-react";
import { useState } from "react";

import { APP_VERSION } from "~/branding";
import { resolveStaleCustomFrontend } from "~/customFrontendStale.logic";
import { useRunningAppVersion } from "~/state/desktopUpdate";
import { dismissVersionMismatch, isVersionMismatchDismissed } from "~/versionSkew";
import type { ComposerBannerStackItem } from "./ComposerBannerStack";

/** Says that the desktop app has moved past this custom frontend's build. */
export function useCustomFrontendStaleBanner(): ComposerBannerStackItem | null {
  const gt = useGT();
  const installedVersion = useRunningAppVersion();
  // A synchronous IPC call, so ask once per mount.
  const [customFrontend] = useState(() => window.desktopBridge?.isCustomFrontend?.() === true);
  const [, setDismissedKey] = useState<string | null>(null);
  const stale = resolveStaleCustomFrontend({
    customFrontend,
    installedVersion,
    // A dev server reports the manifest's version, not the release it runs beside.
    buildVersion: import.meta.env.DEV ? undefined : APP_VERSION,
  });
  if (!stale) return null;
  const dismissalKey = `custom-frontend:${stale.installedVersion}`;
  if (isVersionMismatchDismissed(dismissalKey)) return null;
  return {
    id: "custom-frontend-stale",
    variant: "default",
    group: "environment",
    passive: true,
    icon: <RefreshCwIcon />,
    title: gt`Rebuild your custom frontend`,
    description: gt`The app is ${{ installedVersion: stale.installedVersion }}, this frontend was built for ${{ buildVersion: stale.buildVersion }}`,
    dismissLabel: gt`Dismiss update notice`,
    onDismiss: () => {
      dismissVersionMismatch(dismissalKey);
      setDismissedKey(dismissalKey);
    },
  };
}
