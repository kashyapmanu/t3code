import { describe, expect, it } from "vite-plus/test";

import { resolveStaleCustomFrontend } from "./customFrontendStale.logic";

const build = "0.1.19-nightly.20261226.6820";

const resolve = (installedVersion: string | undefined, buildVersion: string | undefined = build) =>
  resolveStaleCustomFrontend({ customFrontend: true, installedVersion, buildVersion });

describe("resolveStaleCustomFrontend", () => {
  it("reports an installed nightly newer than the build", () => {
    const installedVersion = "0.1.19-nightly.20261227.6901";
    expect(resolve(installedVersion)).toEqual({ installedVersion, buildVersion: build });
    expect(resolve("0.1.19-nightly.20261226.6821")).not.toBeNull();
    expect(resolve("0.1.19")).not.toBeNull();
  });

  it("stays quiet for the same or an older app", () => {
    expect(resolve(build)).toBeNull();
    expect(resolve("0.1.19-nightly.20261225.6700")).toBeNull();
  });

  it("stays quiet when a version is unknown or the frontend is not custom", () => {
    expect(resolve(undefined)).toBeNull();
    expect(resolve("unknown")).toBeNull();
    expect(resolve(build, "0.0.0")).toBeNull();
    expect(
      resolveStaleCustomFrontend({
        customFrontend: true,
        installedVersion: build,
        buildVersion: undefined,
      }),
    ).toBeNull();
    expect(
      resolveStaleCustomFrontend({
        customFrontend: false,
        installedVersion: "0.2.0",
        buildVersion: build,
      }),
    ).toBeNull();
  });
});
