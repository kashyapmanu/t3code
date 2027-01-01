import { useRef, useState } from "react";
import { expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { type ComposerCommandItem, ComposerCommandMenu } from "./ComposerCommandMenu";
import type { ComposerMenuGroupKey } from "./composerMenuGroups";
import { createComposerMenuHighlight } from "./composerMenuHighlight";

const UNAVAILABLE = "Pull requests are not available for this project.";

function Composer() {
  const composerFormRef = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(true);
  const [highlight] = useState(createComposerMenuHighlight);
  return (
    <div>
      <button type="button">Conversation</button>
      <form ref={composerFormRef}>
        <textarea aria-label="Message" defaultValue="#" />
      </form>
      {open && (
        <ComposerCommandMenu
          listId="composer-suggestions"
          composerFormRef={composerFormRef}
          items={[]}
          resolvedTheme="light"
          isLoading={false}
          triggerKind="pull-request"
          emptyStateText={UNAVAILABLE}
          highlight={highlight}
          searchKey="#"
          groupStarts={new Map()}
          query=""
          onSelect={() => {}}
          onDismiss={() => setOpen(false)}
        />
      )}
    </div>
  );
}

it("closes on a click outside the drawer and the composer, and stays open on clicks inside them", async () => {
  await using _ = await render(<Composer />);
  const notice = page.getByText(UNAVAILABLE);

  await notice.click();
  await page.getByRole("textbox", { name: "Message" }).click();
  await expect.element(notice).toBeVisible();

  await page.getByRole("button", { name: "Conversation" }).click();
  await expect.element(notice).not.toBeInTheDocument();
});

const GROUPED_ITEMS: ComposerCommandItem[] = [
  {
    id: "path:file:apps/web/src/components/chat/ComposerCommandMenu.tsx",
    type: "path",
    path: "apps/web/src/components/chat/ComposerCommandMenu.tsx",
    pathKind: "file",
    searchTarget: { environmentId: null, cwd: null, query: "comp" },
    label: "ComposerCommandMenu.tsx",
    description: "apps/web/src/components/chat",
  },
  {
    type: "more",
    group: "files",
    id: "more:files",
    label: "3 more",
    description: "",
  },
  {
    id: "project:env:compose-lab",
    type: "path",
    path: "/workspace/compose-lab",
    pathKind: "directory",
    searchTarget: { environmentId: null, cwd: null, query: "comp" },
    label: "compose-lab",
    description: "/workspace/compose-lab",
  },
];

const GROUPED_GROUP_STARTS = new Map<string, ComposerMenuGroupKey>([
  [GROUPED_ITEMS[0]!.id, "files"],
  [GROUPED_ITEMS[2]!.id, "projects"],
]);

function GroupedComposer() {
  const composerFormRef = useRef<HTMLFormElement>(null);
  const [highlight] = useState(createComposerMenuHighlight);
  const [selected, setSelected] = useState("none");
  return (
    <div>
      <form ref={composerFormRef}>
        <textarea aria-label="Message" defaultValue="@comp" />
      </form>
      <p role="status">Selected: {selected}</p>
      <ComposerCommandMenu
        listId="composer-suggestions"
        composerFormRef={composerFormRef}
        items={GROUPED_ITEMS}
        resolvedTheme="light"
        isLoading={false}
        triggerKind="path"
        highlight={highlight}
        searchKey="@comp"
        groupStarts={GROUPED_GROUP_STARTS}
        query="comp"
        onSelect={(item) => setSelected(item.label)}
        onDismiss={() => {}}
      />
    </div>
  );
}

it("labels groups, moves the highlight, and selects a more row", async () => {
  await using _ = await render(<GroupedComposer />);
  await expect.element(page.getByText("Files", { exact: true }).first()).toBeVisible();
  await expect.element(page.getByText("Projects", { exact: true }).first()).toBeVisible();

  const fileOption = page.getByRole("option", { name: /ComposerCommandMenu\.tsx/ });
  const moreOption = page.getByRole("option", { name: /3 more/ });

  await expect.element(fileOption).toHaveAttribute("aria-selected", "true");
  await expect.element(moreOption).toHaveAttribute("aria-selected", "false");

  await userEvent.hover(moreOption);
  await expect.element(moreOption).toHaveAttribute("aria-selected", "true");
  await expect.element(fileOption).toHaveAttribute("aria-selected", "false");

  await userEvent.click(moreOption);
  await expect.element(page.getByRole("status")).toHaveTextContent("Selected: 3 more");
});
