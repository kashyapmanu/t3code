import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import * as Schema from "effect/Schema";
import { expect, it } from "vite-plus/test";

import { writeLocalStorageValue } from "./hooks/useLocalStorage";
import { selectThreadPanelOpen, useRightPanelStore } from "./rightPanelStore";

const ref = (id: string) => scopeThreadRef(EnvironmentId.make("env"), ThreadId.make(id));
const open = (id: string) =>
  selectThreadPanelOpen(
    useRightPanelStore.getState().threadPanelVisibilityByThreadKey,
    ref(id),
    "inline",
  );
const setDefault = (value: boolean) =>
  writeLocalStorageValue("t3code:thread-details:open-by-default", value, true, Schema.Boolean);

it("applies the thread details default everywhere and keeps later choices across a reload", async () => {
  const { toggleThreadPanel } = useRightPanelStore.getState();
  toggleThreadPanel(ref("closed"), "inline");
  expect([open("closed"), open("other")]).toEqual([false, true]);

  setDefault(false);
  expect([open("closed"), open("other")]).toEqual([false, false]);
  toggleThreadPanel(ref("other"), "inline");
  await useRightPanelStore.persist.rehydrate();
  expect([open("closed"), open("other")]).toEqual([false, true]);

  setDefault(true);
  expect([open("closed"), open("other")]).toEqual([true, true]);
});
