import { describe, expect, it } from "vitest";

import { createItem } from "./nudgeItems";
import {
  actorMayMutate,
  CLEAR_ALL_NUDGES_SCOPE,
  clearOutcomeNotice,
  itemsActorMayClear,
  preserveUneditableItems,
  reminderIdsIfCurrent,
  retainDuringBulkClear
} from "./nudgeItemSync";
import type { NudgeCreator, NudgeItem } from "../types/nudge";

const owner: NudgeCreator = { type: "nudgee", id: "nudgee", name: "Helen" };
const supporter: NudgeCreator = { type: "supporter", id: "sup-1", name: "Sam" };

function locked(title: string, status: NudgeItem["status"] = "open"): NudgeItem {
  return createItem({
    title,
    type: "task",
    status,
    isLocked: true,
    createdBy: owner
  });
}

describe("nudge item sync", () => {
  it("does not let a rejected unauthorised edit count as a mutation", () => {
    const item = locked("Keys");
    expect(actorMayMutate(item, supporter)).toBe(false);
    expect(actorMayMutate(item, owner)).toBe(true);
    expect(actorMayMutate(undefined, supporter)).toBe(true);
  });

  it("does not let an older scheduling result replace a newer edit, completion, or deletion", () => {
    const item = createItem({ title: "Bins", type: "reminder", reminderDate: new Date(Date.now() + 3600_000).toISOString() });
    const items = [item];

    expect(reminderIdsIfCurrent(items, item.id, ["old"], 1, 2)).toBe(items);

    const completed = [{ ...item, status: "done" as const, reminderNotificationIds: [] }];
    expect(reminderIdsIfCurrent(completed, item.id, ["late"], 2, 2)[0].reminderNotificationIds).toEqual([]);

    expect(reminderIdsIfCurrent([], item.id, ["late"], 2, 2)).toEqual([]);

    const applied = reminderIdsIfCurrent(items, item.id, ["fresh"], 3, 3);
    expect(applied[0].reminderNotificationIds).toEqual(["fresh"]);
  });

  it("keeps items added or edited while a bulk clear is in progress", () => {
    const done = locked("Done one", "done");
    const open = createItem({ title: "Still open", type: "task", createdBy: owner });
    const planned = [{ id: done.id, updatedAt: done.updatedAt }];
    const editedOpen = { ...open, title: "Renamed while clearing", updatedAt: "2099-01-01T00:00:00.000Z" };
    const added = createItem({ title: "Added during cleanup", type: "note", createdBy: owner });
    const editedDone = { ...done, title: "Reopened in words", updatedAt: "2099-02-01T00:00:00.000Z" };

    const kept = retainDuringBulkClear([editedDone, editedOpen, added], planned);
    expect(kept.map((item) => item.id)).toEqual([editedDone.id, editedOpen.id, added.id]);
    expect(kept[1].title).toBe("Renamed while clearing");
  });

  it("only clears completed or typed nudges the actor is allowed to edit", () => {
    const ownDone = locked("Own", "done");
    const theirDone = { ...locked("Theirs", "done"), createdBy: supporter, isLocked: true };
    const ownOpen = createItem({ title: "Open", type: "task", createdBy: owner });

    const completed = itemsActorMayClear([ownDone, theirDone, ownOpen], supporter, (item) => item.status === "done");
    expect(completed.map((item) => item.id)).toEqual([theirDone.id]);

    const byOwner = itemsActorMayClear([ownDone, theirDone], owner, (item) => item.status === "done");
    expect(byOwner.map((item) => item.id)).toEqual([ownDone.id]);
  });

  it("does not describe a failed save as a completed clear", () => {
    expect(clearOutcomeNotice({ removed: 3, saved: false }, "Cleared 3.", "Nothing to clear.")).toMatch(/could not be saved/i);
    expect(clearOutcomeNotice({ removed: 3, saved: true }, "Cleared 3.", "Nothing to clear.")).toBe("Cleared 3.");
    expect(clearOutcomeNotice({ removed: 0, saved: true }, "Cleared 3.", "Nothing to clear.")).toBe("Nothing to clear.");
  });

  it("describes clear-all as nudges only, not an export or an account erase", () => {
    expect(CLEAR_ALL_NUDGES_SCOPE).toContain("Crew");
    expect(CLEAR_ALL_NUDGES_SCOPE).toContain("profile");
    expect(CLEAR_ALL_NUDGES_SCOPE).toContain("app lock");
    expect(CLEAR_ALL_NUDGES_SCOPE.toLowerCase()).not.toContain("export");
  });

  it("keeps locked nudges when a list is replaced", () => {
    const protectedItem = locked("Private");
    const replacement = createItem({ title: "Imported", type: "task", createdBy: supporter });
    const merged = preserveUneditableItems([protectedItem], [replacement], supporter);
    expect(merged.map((item) => item.id)).toContain(protectedItem.id);
    expect(merged.find((item) => item.id === protectedItem.id)?.title).toBe("Private");
  });
});
