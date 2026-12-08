import type { NudgeItem } from "../types/nudge";

let parked: NudgeItem | null = null;
const listeners = new Set<() => void>();

function publish() {
  for (const listener of listeners) {
    listener();
  }
}

export function peekParkedNudge() {
  return parked;
}

export function subscribeParkedNudge(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Keep one removed nudge so it can come back. Returns the previous one, which can now be cleaned up. */
export function parkRemovedNudge(item: NudgeItem) {
  const previous = parked;
  parked = item;
  publish();
  return previous;
}

export function clearParkedNudge() {
  const previous = parked;
  parked = null;
  publish();
  return previous;
}

export type UndoRemoval =
  | { kind: "restore"; item: NudgeItem }
  | { kind: "left" }
  | { kind: "present" };

/** Restore only the removed record, and only if a newer edit has not taken its place. */
export function undoRemoval(items: readonly NudgeItem[], removed: NudgeItem): UndoRemoval {
  const live = items.find((item) => item.id === removed.id);
  if (!live) {
    return {
      kind: "restore",
      item: { ...removed, reminderNotificationIds: [] }
    };
  }
  if (live.updatedAt !== removed.updatedAt) {
    return { kind: "left" };
  }
  return { kind: "present" };
}
