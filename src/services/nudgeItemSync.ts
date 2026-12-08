import { canEditItem } from "./itemPermissions";
import { updateItem } from "./nudgeItems";
import type { NudgeCreator, NudgeItem } from "../types/nudge";

const CLOSED_STATUSES = new Set(["done", "cancelled", "paused"]);

/** A scheduling result may update ids only for the generation that started it. */
export function reminderIdsIfCurrent(
  items: NudgeItem[],
  itemId: string,
  ids: string[],
  generation: number,
  currentGeneration: number
): NudgeItem[] {
  if (generation !== currentGeneration) {
    return items;
  }
  const live = items.find((item) => item.id === itemId);
  if (!live || CLOSED_STATUSES.has(live.status)) {
    return items;
  }
  return updateItem(items, itemId, { reminderNotificationIds: ids });
}

/**
 * Drop only the rows that were chosen for cleanup and have not been edited since.
 * Items added during cleanup, and edits to anything still here, stay.
 */
export function retainDuringBulkClear(
  current: NudgeItem[],
  planned: Array<Pick<NudgeItem, "id" | "updatedAt">>
): NudgeItem[] {
  const stamps = new Map(planned.map((item) => [item.id, item.updatedAt]));
  return current.filter((item) => {
    const stamp = stamps.get(item.id);
    if (stamp === undefined) {
      return true;
    }
    return item.updatedAt !== stamp;
  });
}

export function itemsActorMayClear(items: NudgeItem[], actor: NudgeCreator, predicate: (item: NudgeItem) => boolean) {
  return items.filter((item) => predicate(item) && canEditItem(item, actor));
}

/** A full replace must not drop or rewrite nudges this person cannot edit. */
export function preserveUneditableItems(current: NudgeItem[], next: NudgeItem[], actor: NudgeCreator): NudgeItem[] {
  const protectedItems = current.filter((item) => !canEditItem(item, actor));
  if (!protectedItems.length) {
    return next;
  }
  const protectedById = new Map(protectedItems.map((item) => [item.id, item]));
  const merged = next.map((item) => protectedById.get(item.id) ?? item);
  const seen = new Set(merged.map((item) => item.id));
  for (const item of protectedItems) {
    if (!seen.has(item.id)) {
      merged.push(item);
    }
  }
  return merged;
}

export function actorMayMutate(existing: NudgeItem | undefined, actor: NudgeCreator) {
  return !existing || canEditItem(existing, actor);
}

export type NudgeClearResult = {
  removed: number;
  saved: boolean;
  message?: string;
};

export const NUDGE_PERSIST_FAILED =
  "That change is on the screen, but it could not be saved on this phone.";

/** Clear-all removes editable nudges only. It is not an account erase or a data export. */
export const CLEAR_ALL_NUDGES_SCOPE =
  "This removes nudges you can change. Crew, your profile, and app lock stay on this phone. A locked nudge from someone else stays. It cannot be undone.";

/** A failed save must not be described as a completed clear. */
export function clearOutcomeNotice(result: NudgeClearResult, success: string, empty: string) {
  if (!result.saved) {
    return result.message || NUDGE_PERSIST_FAILED;
  }
  return result.removed > 0 ? success : empty;
}
