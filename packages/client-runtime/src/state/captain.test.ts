import type { ThreadCaptain } from "@t3tools/contracts/orchestrationV2";
import * as DateTime from "effect/DateTime";
import { describe, expect, it } from "vite-plus/test";

import { selectCaptainConversation } from "./captain.ts";

type Row = Parameters<typeof selectCaptainConversation>[0][number];

const captain = { promotedAt: "2026-01-01T00:00:00.000Z" } as ThreadCaptain;
const at = DateTime.makeUnsafe("2026-01-02T00:00:00.000Z");

const row = (id: string, item: Record<string, unknown>) =>
  ({ item: { id, startedAt: at, updatedAt: at, ...item } }) as unknown as Row;

const question = (id: string, status: string, text = id, responseMode = "message") =>
  row(id, {
    type: "user_input_request",
    status,
    responseMode,
    questions: [{ id: "q", question: text, options: [{ label: "Yes" }] }],
  });

describe("a captain's questions that closed unanswered", () => {
  const rows = [
    question("asked-again", "cancelled", "Ship it?"),
    question("closed", "cancelled"),
    question("answered", "completed"),
    question("live-mode", "cancelled", "live", "live"),
    row("approval", { type: "approval_request", status: "cancelled" }),
    question("latest", "cancelled", "Ship it?"),
  ];
  const ids = (options?: { closedQuestions: boolean }) =>
    selectCaptainConversation(rows, captain, options).map(({ item }) => item.id);

  it("keeps them for a client that draws them, once per question", () => {
    expect(ids({ closedQuestions: true })).toEqual(["closed", "latest"]);
    expect(ids()).toEqual([]);
  });
});
