import {
  rankSlashSkills,
  resolveProviderSkillSourceKind,
  type ProviderSkillSourceKind,
} from "@t3tools/client-runtime/providerSkills";

import type { ComposerTriggerKind } from "../../composer-logic";
import type { ComposerCommandItem } from "./ComposerCommandMenu";

export type ComposerMenuGroupKey =
  | "commands"
  | "skills"
  | "threads"
  | "machines"
  | "models"
  | "projects"
  | "files"
  | `skills:${ProviderSkillSourceKind}`;

export interface ComposerMenuGroups {
  /** In display order, so the arrow keys and the default highlight follow what is on screen. */
  readonly items: ComposerCommandItem[];
  /** The group each group's first item opens, by item id. Empty for the # menu. */
  readonly groupStarts: ReadonlyMap<string, ComposerMenuGroupKey>;
}

const LEADING_COMMANDS: ReadonlyArray<string> = ["model", "fork", "clear", "side"];
const PATH_GROUPS = ["threads", "machines", "models", "projects", "files"] as const;
const PATH_GROUP_LIMITS: Partial<Record<ComposerMenuGroupKey, number>> = {
  threads: 3,
  models: 3,
  projects: 2,
};
const SLASH_OVERVIEW_LIMITS: Partial<Record<ComposerMenuGroupKey, number>> = {
  commands: 4,
  skills: 4,
};

/** Everyday commands lead the / overview and the yearly recap ends it. */
function overviewRank(item: ComposerCommandItem) {
  if (item.type !== "slash-command") return LEADING_COMMANDS.length;
  if (item.command === "wrapped") return LEADING_COMMANDS.length + 1;
  const index = LEADING_COMMANDS.indexOf(item.command);
  return index < 0 ? LEADING_COMMANDS.length : index;
}

function groupKeyOf(
  item: ComposerCommandItem,
  triggerKind: ComposerTriggerKind,
): ComposerMenuGroupKey {
  switch (item.type) {
    case "more":
      return item.group;
    case "thread":
      return "threads";
    case "environment":
      return "machines";
    case "model":
      return "models";
    case "path":
      return item.id.startsWith("project:") ? "projects" : "files";
    case "skill":
      return triggerKind === "skill"
        ? `skills:${resolveProviderSkillSourceKind(item.skill)}`
        : "skills";
    default:
      return "commands";
  }
}

/** Sorts one menu's results into labeled groups and folds the long ones behind "n more". */
export function groupComposerMenuItems(input: {
  readonly items: ReadonlyArray<ComposerCommandItem>;
  readonly triggerKind: ComposerTriggerKind | null;
  readonly query: string;
  /** Groups the person opened with "n more". */
  readonly expanded: ReadonlySet<ComposerMenuGroupKey>;
  /** Item ids of recently used skills, which lead the / overview. */
  readonly recentSkillIds: ReadonlyArray<string>;
  readonly moreLabel: (count: number) => string;
}): ComposerMenuGroups {
  const { triggerKind } = input;
  if (triggerKind === null || triggerKind === "pull-request") {
    return { items: [...input.items], groupStarts: new Map() };
  }

  const groups = new Map<ComposerMenuGroupKey, ComposerCommandItem[]>();
  if (triggerKind === "path") for (const key of PATH_GROUPS) groups.set(key, []);
  const overview = triggerKind === "slash-command" && input.query === "";
  if (overview) groups.set("commands", []).set("skills", []);
  for (const item of input.items) {
    const key = groupKeyOf(item, triggerKind);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  if (overview) {
    groups.get("commands")?.sort((a, b) => overviewRank(a) - overviewRank(b));
    groups.set("skills", rankSlashSkills(groups.get("skills") ?? [], input.recentSkillIds));
  }

  const limits = triggerKind === "path" ? PATH_GROUP_LIMITS : overview ? SLASH_OVERVIEW_LIMITS : {};
  const items: ComposerCommandItem[] = [];
  const groupStarts = new Map<string, ComposerMenuGroupKey>();
  for (const [group, rows] of groups) {
    if (!rows[0]) continue;
    groupStarts.set(rows[0].id, group);
    const limit = limits[group] ?? rows.length;
    // A "1 more" row would take the place of the row it hides.
    if (input.expanded.has(group) || rows.length <= limit + 1) {
      items.push(...rows);
      continue;
    }
    items.push(...rows.slice(0, limit), {
      type: "more",
      group,
      id: `more:${group}`,
      label: input.moreLabel(rows.length - limit),
      description: "",
    });
  }
  return { items, groupStarts };
}
