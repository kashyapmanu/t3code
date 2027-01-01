import { describe, expect, it } from "vite-plus/test";

import type { ComposerCommandItem } from "./ComposerCommandMenu";
import { groupComposerMenuItems, type ComposerMenuGroupKey } from "./composerMenuGroups";

function command(name: string): ComposerCommandItem {
  return {
    id: `slash:${name}`,
    type: "slash-command",
    command: name,
    label: `/${name}`,
    description: name,
  } as ComposerCommandItem;
}

function skill(name: string, options: { scope?: string; path?: string } = {}): ComposerCommandItem {
  return {
    id: `skill:claude:${name}`,
    type: "skill",
    provider: "claude",
    skill: {
      name,
      path: options.path ?? `/skills/${name}/SKILL.md`,
      ...(options.scope === undefined ? {} : { scope: options.scope }),
      enabled: true,
    },
    label: `/skill:${name}`,
    description: `Skill ${name}`,
  } as ComposerCommandItem;
}

function pathRow(id: string): ComposerCommandItem {
  return {
    id,
    type: "path",
    path: id.startsWith("project:") ? `/projects/${id}` : `/repo/${id}`,
    pathKind: "file",
    searchTarget: { environmentId: "env", cwd: null, query: "" },
    label: id,
    description: "",
  } as ComposerCommandItem;
}

function threadRow(id: string): ComposerCommandItem {
  return { id, type: "thread", label: id, description: "Thread" } as ComposerCommandItem;
}

function machineRow(id: string): ComposerCommandItem {
  return { id, type: "environment", label: id, description: "Machine" } as ComposerCommandItem;
}

function modelRow(id: string): ComposerCommandItem {
  return { id, type: "model", label: id, description: "Provider" } as ComposerCommandItem;
}

function pullRequestRow(id: string): ComposerCommandItem {
  return { id, type: "pull-request", label: id, description: "" } as ComposerCommandItem;
}

describe("groupComposerMenuItems", () => {
  it("orders the / overview commands, ranks skills by recent use, and folds with the one-over rule", () => {
    const commands = [
      command("model"),
      command("wrapped"),
      command("secret"),
      command("side"),
      command("btw"),
      command("fork"),
      command("clear"),
    ];
    const skills = [
      skill("alpha"),
      skill("beta"),
      skill("gamma"),
      skill("delta"),
      skill("epsilon"),
    ];
    const inputItems = [...commands, ...skills];
    const input = {
      items: inputItems,
      triggerKind: "slash-command" as const,
      query: "",
      expanded: new Set<ComposerMenuGroupKey>(),
      recentSkillIds: ["skill:claude:gamma", "skill:claude:alpha"],
      moreLabel: (count: number) => `${count} more`,
    };

    const result = groupComposerMenuItems(input);
    expect(result.items.map((item) => item.id)).toEqual([
      "slash:model",
      "slash:fork",
      "slash:clear",
      "slash:side",
      "more:commands",
      "skill:claude:gamma",
      "skill:claude:alpha",
      "skill:claude:beta",
      "skill:claude:delta",
      "skill:claude:epsilon",
    ]);
    expect(result.items.find((item) => item.id === "more:commands")).toEqual({
      type: "more",
      group: "commands",
      id: "more:commands",
      label: "3 more",
      description: "",
    });
    expect(result.items.some((item) => item.id === "more:skills")).toBe(false);
    expect([...result.groupStarts.entries()]).toEqual([
      ["slash:model", "commands"],
      ["skill:claude:gamma", "skills"],
    ]);
    expect(input.items).toEqual(inputItems);

    const expanded = groupComposerMenuItems({
      ...input,
      expanded: new Set<ComposerMenuGroupKey>(["commands"]),
    });
    expect(expanded.items.slice(0, 7).map((item) => item.id)).toEqual([
      "slash:model",
      "slash:fork",
      "slash:clear",
      "slash:side",
      "slash:secret",
      "slash:btw",
      "slash:wrapped",
    ]);
    expect(expanded.items.some((item) => item.id === "more:commands")).toBe(false);
  });

  it("orders / search groups by best hit without reordering or folding inside them", () => {
    const result = groupComposerMenuItems({
      items: [
        skill("s1"),
        command("wrapped"),
        skill("s2"),
        command("model"),
        skill("s3"),
        skill("s4"),
        skill("s5"),
        skill("s6"),
      ],
      triggerKind: "slash-command",
      query: "s",
      expanded: new Set(),
      recentSkillIds: [],
      moreLabel: (count) => `${count} more`,
    });
    expect(result.items.map((item) => item.id)).toEqual([
      "skill:claude:s1",
      "skill:claude:s2",
      "skill:claude:s3",
      "skill:claude:s4",
      "skill:claude:s5",
      "skill:claude:s6",
      "slash:wrapped",
      "slash:model",
    ]);
    expect([...result.groupStarts.entries()]).toEqual([
      ["skill:claude:s1", "skills"],
      ["slash:wrapped", "commands"],
    ]);

    const commandsFirst = groupComposerMenuItems({
      items: [command("wrapped"), skill("s1"), command("model")],
      triggerKind: "slash-command",
      query: "s",
      expanded: new Set(),
      recentSkillIds: [],
      moreLabel: (count) => `${count} more`,
    });
    expect(commandsFirst.items.map((item) => item.id)).toEqual([
      "slash:wrapped",
      "slash:model",
      "skill:claude:s1",
    ]);
  });

  it("groups $ skills by source in first-item order without recent ranking or folding", () => {
    const items = [
      skill("personal-1", { scope: "personal" }),
      skill("repo-1", { scope: "repo" }),
      skill("personal-2", { scope: "personal" }),
      skill("app-1", { path: "/home/me/.codex/plugins/app/SKILL.md" }),
      skill("provider-1"),
      skill("system-1", { scope: "system" }),
      skill("personal-3", { scope: "personal" }),
      skill("personal-4", { scope: "personal" }),
      skill("personal-5", { scope: "personal" }),
      skill("personal-6", { scope: "personal" }),
    ];
    const result = groupComposerMenuItems({
      items,
      triggerKind: "skill",
      query: "",
      expanded: new Set(),
      recentSkillIds: ["skill:claude:personal-6"],
      moreLabel: (count) => `${count} more`,
    });
    expect(result.items.map((item) => item.id)).toEqual([
      "skill:claude:personal-1",
      "skill:claude:personal-2",
      "skill:claude:personal-3",
      "skill:claude:personal-4",
      "skill:claude:personal-5",
      "skill:claude:personal-6",
      "skill:claude:repo-1",
      "skill:claude:app-1",
      "skill:claude:provider-1",
      "skill:claude:system-1",
    ]);
    expect([...result.groupStarts.entries()]).toEqual([
      ["skill:claude:personal-1", "skills:personal"],
      ["skill:claude:repo-1", "skills:repo"],
      ["skill:claude:app-1", "skills:app"],
      ["skill:claude:provider-1", "skills:other"],
      ["skill:claude:system-1", "skills:system"],
    ]);
    expect(result.items.some((item) => item.type === "more")).toBe(false);
  });

  it("orders @ groups, folds threads and projects, keeps one-over models whole, and expands groups", () => {
    const items = [
      threadRow("thread:1"),
      threadRow("thread:2"),
      threadRow("thread:3"),
      threadRow("thread:4"),
      threadRow("thread:5"),
      machineRow("environment:1"),
      machineRow("environment:2"),
      machineRow("environment:3"),
      modelRow("model:1"),
      modelRow("model:2"),
      modelRow("model:3"),
      modelRow("model:4"),
      pathRow("project:env:p1"),
      pathRow("project:env:p2"),
      pathRow("project:env:p3"),
      pathRow("project:env:p4"),
      pathRow("path:file:a.ts"),
      pathRow("path:file:b.ts"),
      pathRow("path:file:c.ts"),
      pathRow("path:file:d.ts"),
    ];
    const input = {
      items,
      triggerKind: "path" as const,
      query: "re",
      expanded: new Set<ComposerMenuGroupKey>(),
      recentSkillIds: [],
      moreLabel: (count: number) => `${count} more`,
    };

    const result = groupComposerMenuItems(input);
    expect(result.items.map((item) => item.id)).toEqual([
      "thread:1",
      "thread:2",
      "thread:3",
      "more:threads",
      "environment:1",
      "environment:2",
      "environment:3",
      "model:1",
      "model:2",
      "model:3",
      "model:4",
      "project:env:p1",
      "project:env:p2",
      "more:projects",
      "path:file:a.ts",
      "path:file:b.ts",
      "path:file:c.ts",
      "path:file:d.ts",
    ]);
    expect(result.items.find((item) => item.id === "more:threads")).toEqual({
      type: "more",
      group: "threads",
      id: "more:threads",
      label: "2 more",
      description: "",
    });
    expect(result.items.find((item) => item.id === "more:projects")).toEqual({
      type: "more",
      group: "projects",
      id: "more:projects",
      label: "2 more",
      description: "",
    });
    expect([...result.groupStarts.entries()]).toEqual([
      ["thread:1", "threads"],
      ["environment:1", "machines"],
      ["model:1", "models"],
      ["project:env:p1", "projects"],
      ["path:file:a.ts", "files"],
    ]);

    const expanded = groupComposerMenuItems({
      ...input,
      expanded: new Set<ComposerMenuGroupKey>(["threads", "projects"]),
    });
    expect(expanded.items.some((item) => item.type === "more")).toBe(false);
    expect(expanded.items.map((item) => item.id)).toEqual([
      "thread:1",
      "thread:2",
      "thread:3",
      "thread:4",
      "thread:5",
      "environment:1",
      "environment:2",
      "environment:3",
      "model:1",
      "model:2",
      "model:3",
      "model:4",
      "project:env:p1",
      "project:env:p2",
      "project:env:p3",
      "project:env:p4",
      "path:file:a.ts",
      "path:file:b.ts",
      "path:file:c.ts",
      "path:file:d.ts",
    ]);
  });

  it("leaves pull request and null menus untouched with no group starts", () => {
    const items = [pullRequestRow("pull-request:1"), pullRequestRow("pull-request:2")];
    for (const triggerKind of ["pull-request", null] as const) {
      const result = groupComposerMenuItems({
        items,
        triggerKind,
        query: "12",
        expanded: new Set(),
        recentSkillIds: [],
        moreLabel: (count) => `${count} more`,
      });
      expect(result.items).toEqual(items);
      expect(result.groupStarts.size).toBe(0);
    }
  });
});
