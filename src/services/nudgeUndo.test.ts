import { describe, expect, it } from "vitest";

import { undoRemoval } from "./nudgeUndo";
import type { NudgeItem } from "../types/nudge";

function item(id: string, updatedAt: string): NudgeItem {
  return {
    id,
    title: "Buy milk",
    type: "note",
    status: "open",
    updatedAt,
    createdAt: updatedAt,
    reminderNotificationIds: ["old-notification"]
  } as NudgeItem;
}

describe("undo removal", () => {
  it("puts the same record back and clears cancelled notification ids", () => {
    const removed = item("n1", "t1");
    const decision = undoRemoval([], removed);
    expect(decision.kind).toBe("restore");
    if (decision.kind === "restore") {
      expect(decision.item.title).toBe("Buy milk");
      expect(decision.item.reminderNotificationIds).toEqual([]);
      expect(decision.item.updatedAt).toBe("t1");
    }
  });

  it("does not overwrite a newer edit of the same nudge", () => {
    const removed = item("n1", "t1");
    const newer = item("n1", "t2");
    expect(undoRemoval([newer], removed).kind).toBe("left");
  });

  it("leaves an unchanged record that is already back", () => {
    const removed = item("n1", "t1");
    expect(undoRemoval([removed], removed).kind).toBe("present");
  });
});
