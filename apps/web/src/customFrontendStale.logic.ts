import { compareSemverVersions, parseSemver } from "@t3tools/shared/semver";

/**
 * A custom frontend keeps its old build when the desktop app updates itself. Returns both
 * versions when the installed app is newer than that build, and null when either is unknown.
 */
export function resolveStaleCustomFrontend(input: {
  readonly customFrontend: boolean;
  readonly installedVersion: string | undefined;
  readonly buildVersion: string | undefined;
}): { readonly installedVersion: string; readonly buildVersion: string } | null {
  const { customFrontend, installedVersion, buildVersion } = input;
  // "0.0.0" is APP_VERSION's placeholder for a build that was given none.
  if (!customFrontend || !installedVersion || !buildVersion || buildVersion === "0.0.0")
    return null;
  if (!parseSemver(installedVersion) || !parseSemver(buildVersion)) return null;
  return compareSemverVersions(installedVersion, buildVersion) > 0
    ? { installedVersion, buildVersion }
    : null;
}
